import contextlib
import io
import json
import queue
import sys
import tempfile
import threading
import time
import unittest
import wave
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from src.ai import realtime_vad
from src.local import pipeline
from src.translation import translate


VOICE = b"\x01\x00" * realtime_vad.FRAME_SAMPLES
SILENCE = bytes(realtime_vad.FRAME_BYTES)


class RealtimePipelineTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.directory = Path(self.temporary.name)
        self.addCleanup(self.temporary.cleanup)

    def recorder(self, **kwargs):
        recorder = realtime_vad.RealtimeVADRecorder(
            self.directory, show_status=False, **kwargs
        )
        recorder.is_speech = lambda pcm: pcm == VOICE
        return recorder

    def feed_sentence(self, recorder):
        for pcm in [VOICE] * 40 + [SILENCE] * recorder.end_silence_frames:
            recorder.process_frame(pcm)

    def test_callback_fires_before_stop_and_wav_is_ready(self):
        completed = []

        def on_segment(path):
            # Callback sees a fully closed, readable WAV and reset VAD state.
            with wave.open(str(path), "rb") as audio:
                self.assertEqual(audio.getframerate(), 16000)
                self.assertEqual(audio.getnframes(), 50 * 160)
            self.assertFalse(recorder.in_speech)
            completed.append(path)

        recorder = self.recorder(on_segment=on_segment, save_merged=False)
        with contextlib.redirect_stdout(io.StringIO()):
            self.feed_sentence(recorder)
        self.assertEqual(len(completed), 1)
        self.assertFalse(recorder.stop_event)
        self.assertEqual(recorder.saved_segments, [])

    def test_short_noise_is_not_published(self):
        completed = []
        recorder = self.recorder(on_segment=completed.append)
        for pcm in [VOICE] * 10 + [SILENCE] * recorder.end_silence_frames:
            recorder.process_frame(pcm)
        self.assertEqual(completed, [])

    def test_continuous_speech_is_split_without_frame_loss(self):
        completed = []
        recorder = self.recorder(on_segment=completed.append, max_segment_seconds=0.5)
        with contextlib.redirect_stdout(io.StringIO()):
            for _ in range(110):
                recorder.process_frame(VOICE)
            self.assertEqual(len(completed), 2)
            recorder.finalize_segment()
        self.assertEqual(len(completed), 3)
        total = 0
        for path in completed:
            with wave.open(str(path), "rb") as audio:
                total += audio.getnframes()
        self.assertEqual(total, 110 * realtime_vad.FRAME_SAMPLES)

    def test_stop_drains_captured_audio_and_publishes_last_sentence(self):
        completed = []
        recorder = self.recorder(on_segment=completed.append, save_merged=False)

        class FakeStream:
            def __init__(self, **kwargs):
                pass

            def __enter__(self):
                for _ in range(40):
                    recorder.audio_queue.put(VOICE)
                recorder.stop()
                return self

            def __exit__(self, *_):
                return False

        with patch.object(realtime_vad.sd, "InputStream", FakeStream):
            with contextlib.redirect_stdout(io.StringIO()):
                recorder.run()
        self.assertEqual(len(completed), 1)
        self.assertTrue(recorder.audio_queue.empty())
        self.assertFalse((self.directory / "speech_only.wav").exists())

    def test_recording_continues_while_translation_is_busy(self):
        pending = queue.Queue()
        translating = threading.Event()
        release = threading.Event()
        recorder = self.recorder(
            on_segment=lambda path: pending.put((path, time.perf_counter())),
            save_merged=False,
        )
        model = SimpleNamespace(
            device=SimpleNamespace(type="cpu"),
            transcribe=lambda audio, **kwargs: {"text": "Xin chào", "language": "vi"},
        )

        def slow_translate(text, source, target):
            translating.set()
            if not release.wait(5):
                raise TimeoutError("Test did not release translation")
            return f"{target}: {text}"

        worker = threading.Thread(
            target=pipeline.subtitle_worker,
            args=(pending, model, "vi", self.directory, self.directory / "latest.json"),
            daemon=True,
        )
        with patch.object(pipeline, "translate_long_text", slow_translate):
            with contextlib.redirect_stdout(io.StringIO()):
                worker.start()
                try:
                    self.feed_sentence(recorder)
                    self.assertTrue(translating.wait(5))
                    self.feed_sentence(recorder)
                    self.assertEqual(recorder.segment_index, 2)
                    self.assertEqual(pending.qsize(), 1)
                    self.assertFalse(recorder.stop_event)
                finally:
                    release.set()
                    pending.put(None)
                    worker.join(5)
        self.assertFalse(worker.is_alive())
        captions = [json.loads(line) for line in (self.directory / "subtitles.jsonl").read_text(encoding="utf-8").splitlines()]
        self.assertEqual([row["segment"] for row in captions], ["segment_001", "segment_002"])
        self.assertTrue(all(row["status"] == "ok" for row in captions))
        self.assertEqual(set(captions[0]["translations"]), {"en", "ja"})
        self.assertEqual(pending.unfinished_tasks, 0)

    def test_bad_segment_does_not_kill_worker(self):
        recorder = self.recorder()
        path = self.directory / "valid.wav"
        recorder.save_wav([VOICE] * 40, path)
        pending = queue.Queue()
        pending.put((self.directory / "missing.wav", time.perf_counter()))
        pending.put((path, time.perf_counter()))
        pending.put(None)
        model = SimpleNamespace(
            device=SimpleNamespace(type="cpu"),
            transcribe=lambda audio, **kwargs: {"text": "Hello", "language": "en"},
        )
        with patch.object(pipeline, "translate_long_text", return_value="translated"):
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                pipeline.subtitle_worker(pending, model, None, self.directory, self.directory / "latest.json")
        rows = [json.loads(line) for line in (self.directory / "subtitles.jsonl").read_text(encoding="utf-8").splitlines()]
        self.assertEqual([row["status"] for row in rows], ["error", "ok"])
        self.assertIsNone(rows[0]["audio_seconds"])
        self.assertEqual(json.loads((self.directory / "latest.json").read_text(encoding="utf-8"))["status"], "ok")

    def test_models_are_loaded_before_microphone_opens(self):
        events = []
        model = SimpleNamespace(eval=lambda: events.append("asr_eval"))

        class FakeRecorder:
            def __init__(self, **kwargs):
                events.append("recorder_created")

            def run(self):
                events.append("microphone_opened")

            def stop(self):
                pass

        def load_asr(*args, **kwargs):
            events.append("asr_loaded")
            return model

        with patch.object(pipeline, "PROJECT_ROOT", self.directory):
            with patch.object(pipeline, "RESULT_PATH", self.directory / "latest.json"):
                with patch.object(pipeline.whisper, "load_model", load_asr):
                    with patch.object(pipeline, "load_translation_model", side_effect=lambda **kwargs: events.append("translation_loaded")):
                        with patch.object(pipeline, "RealtimeVADRecorder", FakeRecorder):
                            with patch.object(sys, "argv", ["pipeline.py", "--asr-device", "cpu", "--translation-device", "cpu"]):
                                with contextlib.redirect_stdout(io.StringIO()):
                                    pipeline.main()
        self.assertEqual(events, ["asr_loaded", "asr_eval", "translation_loaded", "recorder_created", "microphone_opened"])

    def test_long_japanese_caption_preserves_content_and_token_limit(self):
        chunks = []
        class Tokenizer:
            src_lang = None

            def __call__(self, text, **kwargs):
                return {"input_ids": list(range(len(text) + 2))}

        def fake_translate(text, source, target):
            self.assertLessEqual(len(text) + 2, 256)
            chunks.append(text)
            return text

        text = "あいうえお" * 200
        with patch.object(translate, "tokenizer", Tokenizer()):
            with patch.object(translate, "load_translation_model"):
                with patch.object(translate, "translate", fake_translate):
                    translated = translate.translate_long_text(text, "ja", "vi")
        self.assertGreater(len(chunks), 1)
        self.assertEqual("".join(chunks), text)
        self.assertEqual(translated.replace(" ", ""), text)


if __name__ == "__main__":
    unittest.main()
