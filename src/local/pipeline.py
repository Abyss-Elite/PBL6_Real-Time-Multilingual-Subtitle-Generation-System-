"""Load models once, then transcribe and translate VAD segments while recording."""

import argparse
import json
import queue
import signal
import sys
import threading
import time
import wave
from datetime import datetime
from pathlib import Path

import numpy as np
import torch
import whisper

from ..ai.realtime_vad import RealtimeVADRecorder, SAMPLE_RATE
from ..translation.translate import load_translation_model, translate_long_text


PROJECT_ROOT = Path(__file__).resolve().parents[2]
RESULT_PATH = PROJECT_ROOT / "data" / "pipeline_result.json"
LANGUAGE_NAMES = {"en": "Tiếng Anh", "vi": "Tiếng Việt", "ja": "Tiếng Nhật"}


def read_segment(path):
    """Read PCM WAV directly; no ffmpeg subprocess per sentence."""
    with wave.open(str(path), "rb") as audio:
        if (
            audio.getframerate() != SAMPLE_RATE
            or audio.getnchannels() != 1
            or audio.getsampwidth() != 2
        ):
            raise ValueError("VAD phải xuất WAV 16 kHz, mono, PCM int16.")
        pcm = audio.readframes(audio.getnframes())
    return np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768.0


def save_caption(caption, session_dir, result_path):
    # Full session as JSONL; most recent caption as JSON.
    with (session_dir / "subtitles.jsonl").open("a", encoding="utf-8") as output:
        output.write(json.dumps(caption, ensure_ascii=False) + "\n")
    temporary = result_path.with_suffix(".tmp")
    temporary.write_text(
        json.dumps(caption, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    temporary.replace(result_path)


def subtitle_worker(pending, asr_model, source_lang, session_dir, result_path):
    """One worker owns both models, preserving subtitle order and tokenizer state."""
    while True:
        item = pending.get()
        try:
            if item is None:
                return
            path, queued_at = item
            started = time.perf_counter()
            caption = {
                "segment": path.stem,
                "audio": str(path),
                "source_language": None,
                "source_text": "",
                "translations": {},
                "audio_seconds": None,
                "queue_wait_seconds": round(started - queued_at, 3),
            }
            try:
                audio = read_segment(path)
                caption["audio_seconds"] = len(audio) / SAMPLE_RATE
                result = asr_model.transcribe(
                    audio,
                    language=source_lang,
                    task="transcribe",
                    fp16=asr_model.device.type == "cuda",
                    verbose=None,
                    condition_on_previous_text=False,
                )
                caption["asr_inference_seconds"] = round(time.perf_counter() - started, 3)
                text = result["text"].strip()
                language = result.get("language", source_lang)
                caption.update(source_language=language, source_text=text)
                if not text:
                    caption["status"] = "empty"
                elif language not in LANGUAGE_NAMES:
                    caption["status"] = "unsupported_language"
                    print(f"\n[{path.stem}] Bỏ qua ngôn ngữ chưa hỗ trợ: {language}", flush=True)
                else:
                    # Show source text before waiting for the two translations.
                    print(f"\n[{path.stem}] {LANGUAGE_NAMES[language]}: {text}", flush=True)
                    translation_started = time.perf_counter()
                    for target in LANGUAGE_NAMES:
                        if target == language:
                            continue
                        translated = translate_long_text(text, language, target)
                        caption["translations"][target] = translated
                        print(f"  {LANGUAGE_NAMES[target]}: {translated}", flush=True)
                    caption["translation_stage_seconds"] = round(
                        time.perf_counter() - translation_started, 3
                    )
                    caption["status"] = "ok"
            except Exception as error:
                caption.update(status="error", error=str(error))
                print(f"\n[ERROR] {path.name}: {error}", file=sys.stderr, flush=True)
            caption["processing_seconds"] = round(time.perf_counter() - started, 3)
            try:
                save_caption(caption, session_dir, result_path)
            except OSError as error:
                print(f"\n[ERROR] Không lưu được phụ đề: {error}", file=sys.stderr, flush=True)
        finally:
            pending.task_done()


def parse_args():
    parser = argparse.ArgumentParser(description="Phụ đề và dịch từng đoạn từ microphone.")
    parser.add_argument("--device", type=int, default=None, help="Mã microphone; mặc định dùng mic hệ thống.")
    parser.add_argument("--asr-model", default="small", help="Tên model Whisper (mặc định: small).")
    parser.add_argument("--source-lang", choices=["auto", "en", "vi", "ja"], default="auto")
    parser.add_argument("--asr-device", choices=["auto", "cpu", "cuda"], default="auto")
    parser.add_argument("--translation-device", choices=["auto", "cpu", "cuda"], default="auto")
    parser.add_argument("--aggressiveness", type=int, choices=range(4), default=1)
    parser.add_argument("--end-silence-ms", type=int, default=700, help="Khoảng im lặng kết thúc câu.")
    parser.add_argument("--max-segment-seconds", type=float, default=8.0, help="Cắt định kỳ nếu nói liên tục.")
    args = parser.parse_args()
    if args.end_silence_ms < 10:
        parser.error("--end-silence-ms phải >= 10.")
    if not np.isfinite(args.max_segment_seconds) or args.max_segment_seconds < 0.3:
        parser.error("--max-segment-seconds phải là số hữu hạn >= 0.3.")
    return args


def resolve_device(name):
    return ("cuda" if torch.cuda.is_available() else "cpu") if name == "auto" else name


def main():
    args = parse_args()
    print("Đang tải Whisper và model dịch trước khi mở microphone...", flush=True)
    startup = time.perf_counter()
    asr_model = whisper.load_model(args.asr_model, device=resolve_device(args.asr_device))
    asr_model.eval()
    load_translation_model(compute_device=resolve_device(args.translation_device))
    print(f"Các model đã sẵn sàng sau {time.perf_counter() - startup:.2f}s.", flush=True)

    # Separate directories prevent a new session overwriting queued WAVs.
    session_dir = PROJECT_ROOT / "data" / "vad" / datetime.now().strftime("%Y%m%d_%H%M%S_%f")
    session_dir.mkdir(parents=True, exist_ok=False)
    pending = queue.Queue()

    def enqueue_segment(path):
        pending.put_nowait((path, time.perf_counter()))
        if pending.qsize() >= 3:
            print(
                f"\n[WARNING] Còn {pending.qsize()} đoạn chờ xử lý; phụ đề đang bị trễ.",
                file=sys.stderr, flush=True,
            )

    recorder = RealtimeVADRecorder(
        output_dir=session_dir,
        aggressiveness=args.aggressiveness,
        device=args.device,
        on_segment=enqueue_segment,
        save_merged=False,
        show_status=False,
        end_silence_ms=args.end_silence_ms,
        max_segment_seconds=args.max_segment_seconds,
    )
    worker = threading.Thread(
        target=subtitle_worker,
        args=(pending, asr_model, None if args.source_lang == "auto" else args.source_lang,
              session_dir, RESULT_PATH),
        name="subtitle-worker",
        daemon=True,
    )
    worker.start()

    def stop_recording(*_):
        print("\nĐang dừng thu; sẽ xử lý nốt các đoạn đã nhận...", flush=True)
        recorder.stop()

    previous_handler = signal.signal(signal.SIGINT, stop_recording)
    try:
        recorder.run()
    finally:
        recorder.stop()
        signal.signal(signal.SIGINT, previous_handler)
        pending.put(None)
        # Another Ctrl+C can interrupt a long backlog.
        worker.join()
    print(f"Phụ đề cả phiên: {session_dir / 'subtitles.jsonl'}")
    print(f"Phụ đề mới nhất: {RESULT_PATH}")


if __name__ == "__main__":
    # Windows redirected terminals may otherwise use cp1252 for Vietnamese text.
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    main()
