from pathlib import Path
import os

import torch
from transformers import AutoTokenizer, AutoModelForSeq2SeqLM

from .. import settings as _settings


# =========================
# CONFIG
# =========================

PROJECT_ROOT = Path(__file__).resolve().parents[2]
MODEL_PATH = Path(os.getenv("TRANSLATE_MODEL_PATH", PROJECT_ROOT / "models" / "checkpoint-7500"))

LANGUAGE_MAP = {
    "en": "eng_Latn",
    "vi": "vie_Latn",
    "ja": "jpn_Jpan",
}

device = "cuda" if torch.cuda.is_available() else "cpu"

tokenizer = None
model = None


# =========================
# LOAD TRANSLATION MODEL
# =========================

def load_translation_model(compute_device=None):
    global tokenizer, model, device

    # Hai lần dịch dùng chung model, không tải lại.
    if model is not None:
        if compute_device is not None and compute_device != device:
            raise ValueError("Model dịch đã được tải trên thiết bị khác.")
        return

    if compute_device is not None:
        device = compute_device

    if not MODEL_PATH.is_dir():
        raise FileNotFoundError(
            f"Không tìm thấy checkpoint: {MODEL_PATH}"
        )

    print("\nLoading translation model...")

    loaded_tokenizer = AutoTokenizer.from_pretrained(
        str(MODEL_PATH),
        local_files_only=True,
    )

    loaded_model = AutoModelForSeq2SeqLM.from_pretrained(
        str(MODEL_PATH),
        local_files_only=True,
    )

    # The 4 GB GTX 1650 cannot hold this checkpoint in FP32 alongside Whisper.
    # Use half precision for inference on CUDA; retain FP32 on CPU.
    if str(device).startswith("cuda"):
        loaded_model = loaded_model.half()
    loaded_model = loaded_model.to(device)
    loaded_model.eval()

    tokenizer = loaded_tokenizer
    model = loaded_model

    print("Translation model loaded successfully!")
    print("Device:", device)
    print("Dtype:", next(loaded_model.parameters()).dtype)


# =========================
# TRANSLATE
# =========================

def translate(text, source_lang, target_lang):
    if source_lang not in LANGUAGE_MAP:
        raise ValueError(
            f"Ngôn ngữ nguồn chưa được hỗ trợ: {source_lang}"
        )

    if target_lang not in LANGUAGE_MAP:
        raise ValueError(
            f"Ngôn ngữ đích chưa được hỗ trợ: {target_lang}"
        )

    if not isinstance(text, str) or not text.strip():
        raise ValueError("Không có văn bản để dịch.")

    if source_lang == target_lang:
        return text.strip()

    load_translation_model()

    tokenizer.src_lang = LANGUAGE_MAP[source_lang]

    inputs = tokenizer(
        text,
        return_tensors="pt",
        truncation=False,
    )

    # Không âm thầm cắt mất nội dung dài.
    if inputs["input_ids"].shape[-1] > 256:
        raise ValueError(
            "Văn bản vượt quá 256 token. "
            "Hãy chia thành các đoạn ngắn hơn trước khi dịch."
        )

    inputs = {
        key: value.to(device)
        for key, value in inputs.items()
    }

    target_token_id = tokenizer.convert_tokens_to_ids(
        LANGUAGE_MAP[target_lang]
    )

    if (
        target_token_id is None
        or target_token_id == tokenizer.unk_token_id
    ):
        raise ValueError(
            f"Tokenizer thiếu mã ngôn ngữ: "
            f"{LANGUAGE_MAP[target_lang]}"
        )

    with torch.inference_mode():
        output = model.generate(
            **inputs,
            forced_bos_token_id=target_token_id,
            max_new_tokens=256,
            do_sample=False,
        )

    return tokenizer.batch_decode(
        output,
        skip_special_tokens=True,
    )[0].strip()


def translate_long_text(text, source_lang, target_lang):
    """Split long captions instead of losing a segment at 256 tokens."""
    if source_lang not in LANGUAGE_MAP or target_lang not in LANGUAGE_MAP:
        raise ValueError("Ngôn ngữ chưa được hỗ trợ.")
    if not isinstance(text, str) or not text.strip():
        raise ValueError("Không có văn bản để dịch.")
    if source_lang == target_lang:
        return text.strip()
    load_translation_model()
    tokenizer.src_lang = LANGUAGE_MAP[source_lang]
    chunks = []
    pending = [text.strip()]
    while pending:
        part = pending.pop()
        if len(tokenizer(part, truncation=False)["input_ids"]) <= 256:
            chunks.append(part)
            continue
        if len(part) <= 1:
            raise ValueError("Một ký tự vượt giới hạn token của model dịch.")
        midpoint = len(part) // 2
        # Prefer word/sentence boundaries; also works for Japanese without spaces.
        boundary = max(part.rfind(separator, 0, midpoint + 1) for separator in " \n。！？.!?")
        cut = boundary + 1 if boundary >= midpoint // 2 else midpoint
        pending.extend(piece for piece in (part[cut:].strip(), part[:cut].strip()) if piece)
    return " ".join(translate(chunk, source_lang, target_lang) for chunk in chunks)


# Chỉ chạy ví dụ khi chạy trực tiếp translate.py.
if __name__ == "__main__":
    example = "Tôi thích lập trình bằng Python."

    print("\nVI → EN:")
    print(translate(example, "vi", "en"))

    print("\nVI → JA:")
    print(translate(example, "vi", "ja"))
