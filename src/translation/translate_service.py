"""NLLB translation HTTP service. Loads checkpoint/tokenizer once per process."""
import asyncio
import logging
import os
import threading
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

import torch
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from .. import settings as _settings
from .translate import LANGUAGE_MAP, MODEL_PATH, load_translation_model, translate_long_text

LOGGER = logging.getLogger("uvicorn.error")


def resolve_device(configured_device):
    configured_device = configured_device.strip().lower()
    if configured_device == "auto":
        return "cuda" if torch.cuda.is_available() else "cpu"
    if configured_device == "cuda" and not torch.cuda.is_available():
        raise RuntimeError("TRANSLATION_DEVICE=cuda nhưng PyTorch/CUDA không có GPU khả dụng; hãy dùng TRANSLATION_DEVICE=auto hoặc cài CUDA-enabled PyTorch.")
    return configured_device


DEVICE = resolve_device(os.getenv("TRANSLATION_DEVICE", os.getenv("AI_DEVICE", "auto")))
lock = threading.Lock()
ready = False


class TranslationRequest(BaseModel):
    model_config = {"json_schema_extra": {"examples": [{
        "session_id": "session_001", "segment_id": 1,
        "source_lang": "vi", "target_lang": "en", "source_text": "Xin chào, bạn khỏe không?"
    }]}}

    session_id: str = Field(min_length=1, max_length=128, description="ID phiên do FE tạo.")
    segment_id: int = Field(ge=1, description="ID đoạn nói do VAD tạo.")
    source_lang: str = Field(pattern="^(en|vi|ja)$", description="en, vi hoặc ja.")
    target_lang: str = Field(pattern="^(en|vi|ja)$", description="en, vi hoặc ja.")
    source_text: str = Field(min_length=1, max_length=100000, description="Văn bản đã được STT nhận diện.")


class TranslationResponse(BaseModel):
    status: Literal["ok", "unchanged"]
    session_id: str
    segment_id: int
    source_lang: str
    target_lang: str
    translated_text: str


@asynccontextmanager
async def lifespan(app):
    global ready
    LOGGER.info("stage=translation_model_loading model_path=%s device=%s", MODEL_PATH, DEVICE)
    if DEVICE == "cpu":
        LOGGER.warning("stage=translation_running_on_cpu model_path=%s; inference may be slower than realtime", MODEL_PATH)
    else:
        gpu = torch.cuda.get_device_properties(0)
        LOGGER.info(
            "stage=translation_gpu_selected gpu=%s vram_mb=%s precision=float16",
            gpu.name, round(gpu.total_memory / (1024 * 1024)),
        )
    await asyncio.to_thread(load_translation_model, compute_device=DEVICE)
    ready = True
    LOGGER.info("stage=translation_model_ready model_path=%s device=%s", MODEL_PATH, DEVICE)
    yield


app = FastAPI(
    title="Realtime Subtitle AI - Translation API",
    description="Dịch văn bản nguồn bằng model NLLB đã tải khi service khởi động.",
    version="1.0.0",
    openapi_tags=[{"name": "health", "description": "Tình trạng model dịch."},
                  {"name": "translation", "description": "Dịch một đoạn văn bản."}],
    lifespan=lifespan,
)


@app.get("/health", tags=["health"], summary="Kiểm tra Translate")
async def health():
    return {"status": "ok", "model_ready": ready, "model_path": str(MODEL_PATH), "device": DEVICE}


@app.post(
    "/v1/translations",
    tags=["translation"],
    summary="Dịch đoạn văn bản",
    response_model=TranslationResponse,
    responses={422: {"description": "Ngôn ngữ hoặc nội dung không hợp lệ."},
                503: {"description": "Model dịch chưa sẵn sàng."}, 504: {"description": "Model dịch hết thời gian xử lý."}},
)
async def translate_segment(payload: TranslationRequest):
    if not ready:
        raise HTTPException(503, "Translation model not ready")
    if payload.source_lang not in LANGUAGE_MAP or payload.target_lang not in LANGUAGE_MAP:
        raise HTTPException(422, "Unsupported language")

    started_at = time.monotonic()
    LOGGER.info(
        "stage=translate_request_received session_id=%s segment_id=%s source_lang=%s target_lang=%s text_chars=%s",
        payload.session_id, payload.segment_id, payload.source_lang, payload.target_lang, len(payload.source_text),
    )

    def run():
        with lock:
            if payload.source_lang == payload.target_lang:
                return payload.source_text
            return translate_long_text(payload.source_text, payload.source_lang, payload.target_lang)

    try:
        LOGGER.info(
            "stage=translation_inference_started session_id=%s segment_id=%s target_lang=%s",
            payload.session_id, payload.segment_id, payload.target_lang,
        )
        translated = await asyncio.wait_for(asyncio.to_thread(run), timeout=120)
    except asyncio.TimeoutError as exc:
        LOGGER.error(
            "stage=translation_inference_timeout session_id=%s segment_id=%s target_lang=%s",
            payload.session_id, payload.segment_id, payload.target_lang,
        )
        raise HTTPException(504, "Translation timed out") from exc
    LOGGER.info(
        "stage=translation_inference_completed session_id=%s segment_id=%s target_lang=%s text_chars=%s elapsed_ms=%s",
        payload.session_id, payload.segment_id, payload.target_lang, len(translated),
        round((time.monotonic() - started_at) * 1000),
    )
    LOGGER.info(
        "stage=translation_text session_id=%s segment_id=%s target_lang=%s text=%r",
        payload.session_id, payload.segment_id, payload.target_lang, translated,
    )
    return {"status": "ok" if payload.source_lang != payload.target_lang else "unchanged",
            "session_id": payload.session_id, "segment_id": payload.segment_id,
            "source_lang": payload.source_lang, "target_lang": payload.target_lang,
            "translated_text": translated}
