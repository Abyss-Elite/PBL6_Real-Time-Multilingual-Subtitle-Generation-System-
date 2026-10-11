from pathlib import Path
import re
import shutil
import subprocess

import librosa
import torch
from transformers import WhisperProcessor, WhisperForConditionalGeneration


PROJECT_ROOT = Path(__file__).resolve().parent.parent

MODEL_PATH = PROJECT_ROOT / "models" / "checkpoint-5352"
AUDIO_PATH = PROJECT_ROOT / "data" / "19-198-0000.flac"

device = "cuda" if torch.cuda.is_available() else "cpu"

print("Thiết bị:", device)

if not MODEL_PATH.exists():
    raise FileNotFoundError(
        f"Không tìm thấy checkpoint: {MODEL_PATH}"
    )
if not AUDIO_PATH.exists():
    raise FileNotFoundError(
        f"Không tìm thấy file âm thanh: {AUDIO_PATH}"
    )
print("Đang tải processor...")

processor = WhisperProcessor.from_pretrained(
    "openai/whisper-small"
)

print("Đang tải checkpoint-5352...")

model = WhisperForConditionalGeneration.from_pretrained(
    str(MODEL_PATH)
).to(device)

model.eval()

print("Đang đọc file âm thanh...")

audio_path_to_read = AUDIO_PATH
temp_wav = PROJECT_ROOT / "data" / "_temp_whisper_audio.wav"

if AUDIO_PATH.suffix.lower() == ".m4a" and shutil.which("ffmpeg"):
    try:
        subprocess.run(
            [
                shutil.which("ffmpeg"),
                "-y",
                "-i", str(AUDIO_PATH),
                "-ac", "1",
                "-ar", "16000",
                str(temp_wav),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        audio_path_to_read = temp_wav

    except subprocess.CalledProcessError as exc:
        raise RuntimeError(
            "Không thể chuyển file M4A sang WAV bằng FFmpeg."
        ) from exc

try:
    audio, _ = librosa.load(
        str(audio_path_to_read),
        sr=16000,
        mono=True,
    )
finally:
    if audio_path_to_read == temp_wav:
        temp_wav.unlink(missing_ok=True)

if len(audio) == 0:
    raise ValueError("File âm thanh rỗng hoặc không đọc được.")

inputs = processor(
    audio,
    sampling_rate=16000,
    return_tensors="pt",
)

input_features = inputs.input_features.to(device)

print("Đang phát hiện ngôn ngữ...")

vocab = processor.tokenizer.get_vocab()

language_token_ids = {
    token_id: token[2:-2]
    for token, token_id in vocab.items()
    if re.fullmatch(r"<\|[a-z]{2,3}\|>", token)
    and token not in {
        "<|tra|>",
        "<|not|>",
    }
}

if not language_token_ids:
    raise RuntimeError(
        "Không tìm thấy token ngôn ngữ trong tokenizer."
    )

decoder_start_id = model.generation_config.decoder_start_token_id

if decoder_start_id is None:
    decoder_start_id = processor.tokenizer.convert_tokens_to_ids(
        "<|startoftranscript|>"
    )

decoder_input_ids = torch.tensor(
    [[decoder_start_id]],
    dtype=torch.long,
    device=device,
)

with torch.no_grad():
    outputs = model(
        input_features=input_features,
        decoder_input_ids=decoder_input_ids,
        use_cache=False,
    )

next_token_logits = outputs.logits[0, -1, :]

candidate_ids = list(language_token_ids.keys())
candidate_scores = next_token_logits[candidate_ids]

best_index = candidate_scores.argmax().item()
language_token_id = candidate_ids[best_index]
language_code = language_token_ids[language_token_id]

language_names = {
    "en": "Tiếng Anh",
    "ja": "Tiếng Nhật",
    "vi": "Tiếng Việt",
    "zh": "Tiếng Trung",
    "ko": "Tiếng Hàn",
    "fr": "Tiếng Pháp",
    "de": "Tiếng Đức",
    "es": "Tiếng Tây Ban Nha",
    "it": "Tiếng Ý",
    "pt": "Tiếng Bồ Đào Nha",
    "ru": "Tiếng Nga",
    "th": "Tiếng Thái",
    "ar": "Tiếng Ả Rập",
    "hi": "Tiếng Hindi",
    "id": "Tiếng Indonesia",
    "ms": "Tiếng Mã Lai",
    "yue": "Tiếng Quảng Đông",
}

detected_language = language_names.get(
    language_code,
    f"Ngôn ngữ khác (mã: {language_code})",
)

print("Ngôn ngữ phát hiện:", detected_language)
print("Mã ngôn ngữ:", language_code)

print("Đang nhận dạng giọng nói...")

with torch.no_grad():
    predicted_ids = model.generate(
        input_features,
        task="transcribe",
        language=language_code,
        max_new_tokens=225,
    )

transcription = processor.batch_decode(
    predicted_ids,
    skip_special_tokens=True,
    clean_up_tokenization_spaces=False,
)[0].strip()

print("\n" + "=" * 45)
print("             KẾT QUẢ WHISPER")
print("=" * 45)
print("File âm thanh:", AUDIO_PATH.name)
print("Thiết bị:", device)
print("Ngôn ngữ phát hiện:", detected_language)
print("Mã ngôn ngữ:", language_code)
print("\nNội dung nhận dạng:")
print(transcription)
print("=" * 45)


