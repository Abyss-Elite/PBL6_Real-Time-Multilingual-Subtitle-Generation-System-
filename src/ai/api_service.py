"""VAD/API gateway for ordered PCM chunks and per-session processing."""
import asyncio
import base64
import binascii
import hashlib
import json
import logging
import os
import secrets
import time
import threading
import uuid
import wave
from collections import OrderedDict
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal
from urllib.parse import quote

import httpx
import numpy as np
import torch
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from starlette.exceptions import HTTPException as StarletteHTTPException

from .. import settings as _settings
from .realtime_vad import FRAME_BYTES, SAMPLE_RATE, RealtimeVADRecorder

ROOT = Path(__file__).resolve().parents[2]
AUDIO_DIR = ROOT / "data" / "api_sessions"
CHUNK_BYTES = 3200
MAX_PENDING = int(os.getenv("MAX_PENDING_CHUNKS", "50"))
GAP_TIMEOUT = float(os.getenv("CHUNK_GAP_TIMEOUT", "2"))
MAX_SESSIONS = int(os.getenv("MAX_SESSIONS", "8"))
MAX_SEGMENTS = int(os.getenv("MAX_PENDING_SEGMENTS", "20"))
VAD_END_SILENCE_MS = int(os.getenv("VAD_END_SILENCE_MS", "500"))
VAD_MAX_SEGMENT_SECONDS = float(os.getenv("VAD_MAX_SEGMENT_SECONDS", "6"))
SESSION_TIMEOUT = int(os.getenv("SESSION_TIMEOUT_SECONDS", "1800"))
STT_URL = os.getenv("STT_API_URL", "http://127.0.0.1:8101/v1/transcriptions")
BE2_BASE_URL = os.getenv("BE2_BASE_URL", "").rstrip("/")
INTERNAL_API_KEY = os.getenv("INTERNAL_API_KEY", "")
BE1_API_KEY = os.getenv("BE1_API_KEY", "")
INTEGRATION_MODE = os.getenv("INTEGRATION_MODE", "false").lower() == "true"
LOGGER = logging.getLogger("uvicorn.error")
sessions = {}
registry_lock = asyncio.Lock()


@dataclass
class Session:
    session_id: str
    source_lang: str
    target_langs: tuple[str, ...]
    directory: Path
    recorder: RealtimeVADRecorder
    active: bool = True
    accepting_audio: bool = True
    stop_task: asyncio.Task | None = None
    processing_failed: bool = False
    expected: int = 1
    pending: dict = field(default_factory=dict)
    hashes: OrderedDict = field(default_factory=OrderedDict)
    gap_since: float | None = None
    last_activity: float = field(default_factory=time.monotonic)
    segments: asyncio.Queue = field(default_factory=asyncio.Queue)
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    worker: asyncio.Task | None = None
    timer: asyncio.Task | None = None


def on_segment(session, path):
    if session.active and not session.segments.full():
        LOGGER.info(
            "stage=vad_segment_ready session_id=%s segment_id=%s start_ms=%s end_ms=%s",
            session.session_id, session.recorder.segment_index,
            session.recorder.last_segment_start_ms, session.recorder.last_segment_end_ms,
        )
        session.segments.put_nowait((
            path,
            session.recorder.segment_index,
            session.recorder.last_segment_start_ms,
            session.recorder.last_segment_end_ms,
        ))
    else:
        if session.active:
            session.processing_failed = True
            session.active = False
            session.pending.clear()
            LOGGER.error("stage=segment_queue_full session_id=%s session_invalidated", session.session_id)
            try:
                session.segments.put_nowait((None, 0, 0, 0))
            except asyncio.QueueFull:
                pass
        path.unlink(missing_ok=True)


async def process_segment(session, path, segment_id, start_ms, end_ms):
    started_at = time.monotonic()
    try:
        if not session.active:
            return
        LOGGER.info("stage=segment_processing_started session_id=%s segment_id=%s", session.session_id, segment_id)
        with wave.open(str(path), "rb") as src:
            audio = np.frombuffer(src.readframes(src.getnframes()), dtype="<i2").astype(np.float32) / 32768
        body = {"session_id": session.session_id, "segment_id": segment_id,
                "source_lang": session.source_lang, "target_langs": list(session.target_langs),
                "audio_f32": audio.tolist()}
        async with httpx.AsyncClient(timeout=httpx.Timeout(150)) as client:
            LOGGER.info("stage=stt_request_started session_id=%s segment_id=%s", session.session_id, segment_id)
            response = await client.post(STT_URL, json=body)
            response.raise_for_status()
            result = response.json()
        LOGGER.info(
            "stage=stt_request_completed session_id=%s segment_id=%s status=%s translations=%s",
            session.session_id, segment_id, result.get("status"), len(result.get("translations", [])),
        )
        LOGGER.info(
            "stage=caption_text session_id=%s segment_id=%s source_lang=%s correction_applied=%s raw_transcription=%r transcription=%r translations=%r",
            session.session_id, segment_id, result.get("source_lang"), result.get("correction_applied", False),
            result.get("raw_source_text"), result.get("source_text"),
            [
                {"target_lang": item.get("target_lang"), "translated_text": item.get("translated_text")}
                for item in result.get("translations", [])
            ],
        )
        if not session.active:
            return
        if result.get("status") in {"ok", "unchanged"} and BE2_BASE_URL and INTERNAL_API_KEY:
            be_payload = {
                "segmentId": f"seg-{segment_id:03d}",
                "sequenceNumber": segment_id,
                "text": result["source_text"],
                "startMs": start_ms,
                "endMs": end_ms,
                "confidence": result.get("confidence"),
                "translations": [
                    {"targetLanguageCode": item["target_lang"], "translatedText": item["translated_text"]}
                    for item in result["translations"]
                ],
            }
            headers = {
                "X-Internal-API-Key": INTERNAL_API_KEY,
                "Content-Type": "application/json",
                "Idempotency-Key": f"{session.session_id}:{segment_id}",
            }
            outbox = ROOT / "data" / "callback_outbox"
            outbox.mkdir(parents=True, exist_ok=True)
            pending_path = outbox / f"{hashlib.sha256(headers['Idempotency-Key'].encode()).hexdigest()}.json"
            pending_path.write_text(json.dumps(be_payload, ensure_ascii=False), encoding="utf-8")
            async with httpx.AsyncClient(timeout=10) as client:
                for attempt in range(4):
                    if not session.active:
                        return
                    try:
                        callback_url = (
                            f"{BE2_BASE_URL}/api/internal/sessions/"
                            f"{quote(session.session_id, safe='')}/segments"
                        )
                        LOGGER.info(
                            "stage=be_callback_started session_id=%s segment_id=%s attempt=%s url=%s",
                            session.session_id, segment_id, attempt + 1, callback_url,
                        )
                        response = await client.post(callback_url, json=be_payload, headers=headers)
                        response.raise_for_status()
                        pending_path.unlink(missing_ok=True)
                        LOGGER.info(
                            "stage=be_callback_completed session_id=%s segment_id=%s status_code=%s",
                            session.session_id, segment_id, response.status_code,
                        )
                        break
                    except httpx.HTTPError as exc:
                        LOGGER.warning(
                            "stage=be_callback_failed session_id=%s segment_id=%s attempt=%s error=%s",
                            session.session_id, segment_id, attempt + 1, exc,
                        )
                        if attempt == 3:
                            raise
                        await asyncio.sleep(0.25 * (2 ** attempt))
        elif result.get("status") in {"ok", "unchanged"}:
            raise RuntimeError("BE2_BASE_URL or INTERNAL_API_KEY is not configured; result cannot be delivered")
        else:
            LOGGER.info(
                "stage=be_callback_skipped session_id=%s segment_id=%s stt_status=%s",
                session.session_id, segment_id, result.get("status"),
            )
    except asyncio.CancelledError:
        LOGGER.info("stage=segment_processing_cancelled session_id=%s segment_id=%s", session.session_id, segment_id)
        raise
    except Exception as exc:
        session.processing_failed = True
        LOGGER.exception(
            "stage=segment_processing_failed session_id=%s segment_id=%s elapsed_ms=%s error=%s",
            session.session_id, segment_id, round((time.monotonic() - started_at) * 1000), exc,
        )
    finally:
        LOGGER.info(
            "stage=segment_processing_finished session_id=%s segment_id=%s elapsed_ms=%s",
            session.session_id, segment_id, round((time.monotonic() - started_at) * 1000),
        )
        path.unlink(missing_ok=True)


async def segment_worker(session):
    LOGGER.info("stage=segment_worker_started session_id=%s", session.session_id)
    while session.active:
        path, segment_id, start_ms, end_ms = await session.segments.get()
        if path is None:
            session.segments.task_done()
            return
        try:
            await process_segment(session, path, segment_id, start_ms, end_ms)
        finally:
            session.segments.task_done()


async def post_session_complete(session):
    if not BE2_BASE_URL or not INTERNAL_API_KEY:
        raise RuntimeError("BE2_BASE_URL and INTERNAL_API_KEY are required to send session completion")
    url = f"{BE2_BASE_URL}/api/internal/sessions/{quote(session.session_id, safe='')}/complete"
    payload = {"status": "completed"}
    headers = {
        "X-Internal-API-Key": INTERNAL_API_KEY,
        "Content-Type": "application/json",
        "Idempotency-Key": f"{session.session_id}:complete",
    }
    async with httpx.AsyncClient(timeout=10) as client:
        for attempt in range(4):
            try:
                LOGGER.info(
                    "stage=be_session_complete_started session_id=%s attempt=%s url=%s",
                    session.session_id, attempt + 1, url,
                )
                response = await client.post(url, json=payload, headers=headers)
                response.raise_for_status()
                LOGGER.info(
                    "stage=be_session_complete_completed session_id=%s status_code=%s",
                    session.session_id, response.status_code,
                )
                return
            except httpx.HTTPError as exc:
                LOGGER.warning(
                    "stage=be_session_complete_failed session_id=%s attempt=%s error=%s response_body=%r",
                    session.session_id, attempt + 1, exc,
                    getattr(getattr(exc, "response", None), "text", "")[:1000],
                )
                if attempt == 3:
                    raise
                await asyncio.sleep(0.25 * (2 ** attempt))


async def finish_session(session):
    try:
        async with session.lock:
            if session.pending:
                session.processing_failed = True
                LOGGER.error(
                    "stage=session_stop_with_missing_chunks session_id=%s expected_chunk_id=%s pending_chunk_ids=%s",
                    session.session_id, session.expected, sorted(session.pending),
                )
                session.pending.clear()
            # Flush the final spoken phrase even when it did not end in silence.
            session.recorder.finalize_segment()
            session.accepting_audio = False
            if session.timer:
                session.timer.cancel()
                session.timer = None
        if session.active:
            await session.segments.put((None, 0, 0, 0))
        else:
            session.processing_failed = True
            while not session.segments.empty():
                path, _, _, _ = session.segments.get_nowait()
                if path is not None:
                    path.unlink(missing_ok=True)
                session.segments.task_done()
        if session.worker:
            await asyncio.gather(session.worker, return_exceptions=True)
        session.active = False
        if session.processing_failed:
            LOGGER.error(
                "stage=session_completion_blocked session_id=%s reason=segment_processing_failed",
                session.session_id,
            )
            return
        await post_session_complete(session)
    except asyncio.CancelledError:
        raise
    except Exception:
        session.processing_failed = True
        LOGGER.exception("stage=session_stop_failed session_id=%s", session.session_id)


async def invalidate(session):
    async with session.lock:
        if not session.active:
            return
        session.active = False
        session.pending.clear()
        session.recorder.segment_frames.clear()
        session.recorder.pre_buffer.clear()
        session.recorder.in_speech = False
        while not session.segments.empty():
            path, _, _, _ = session.segments.get_nowait()
            path.unlink(missing_ok=True)
            session.segments.task_done()
        if session.timer:
            session.timer.cancel()
        if session.worker:
            session.worker.cancel()
    if session.worker:
        await asyncio.gather(session.worker, return_exceptions=True)
    for path in session.directory.rglob("*.wav"):
        path.unlink(missing_ok=True)


async def gap_expiry(session, expected_id):
    await asyncio.sleep(GAP_TIMEOUT)
    if session.active and session.expected == expected_id and session.pending:
        await invalidate(session)


async def inactivity_expiry():
    while True:
        await asyncio.sleep(30)
        cutoff = time.monotonic() - SESSION_TIMEOUT
        for session in list(sessions.values()):
            if session.active and session.last_activity < cutoff:
                await invalidate(session)


@asynccontextmanager
async def lifespan(app):
    global cleanup_task
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    if INTEGRATION_MODE and not BE2_BASE_URL:
        raise RuntimeError("BE2_BASE_URL is required when INTEGRATION_MODE=true")
    if INTEGRATION_MODE and not INTERNAL_API_KEY:
        raise RuntimeError("INTERNAL_API_KEY is required when INTEGRATION_MODE=true")
    LOGGER.info(
        "stage=ai_service_ready stt_url=%s callback_configured=%s integration_mode=%s cors_origins=*",
        STT_URL, bool(BE2_BASE_URL and INTERNAL_API_KEY), INTEGRATION_MODE,
    )
    cleanup_task = asyncio.create_task(inactivity_expiry())
    yield
    cleanup_task.cancel()
    await asyncio.gather(cleanup_task, return_exceptions=True)
    for session in list(sessions.values()):
        await invalidate(session)


app = FastAPI(
    title="Realtime Subtitle AI - VAD API",
    description=(
        "API nhận PCM audio trực tiếp từ FE. Tạo phiên, gửi từng chunk 100 ms theo thứ tự, "
        "phiên được khởi tạo tự động từ metadata của chunk đầu tiên. AI/VAD gửi đoạn nói sang "
        "STT → Translate rồi POST kết quả tới BE2 callback API.\n\n"
        "Audio contract: Raw PCM signed Int16 little-endian, 16 kHz, mono, đúng 3.200 byte mỗi request, "
        "được mã hóa Base64 trong JSON field pcm_chunk. target_langs nhận từ 1 đến 3 ngôn ngữ trong en, vi, ja."
    ),
    version="1.0.0",
    openapi_tags=[
        {"name": "health", "description": "Tình trạng service AI/VAD."},
        {"name": "audio", "description": "Nhận các chunk PCM từ FE."},
        {"name": "session", "description": "Dừng phiên và chờ xử lý xong các segment đã nhận."},
    ],
    lifespan=lifespan,
)


@app.exception_handler(RequestValidationError)
async def request_validation_error(request: Request, exc: RequestValidationError):
    details = [
        {"loc": error.get("loc"), "msg": error.get("msg"), "type": error.get("type")}
        for error in exc.errors()
    ]
    LOGGER.warning(
        "stage=request_validation_failed method=%s path=%s errors=%s",
        request.method, request.url.path, details,
    )
    return JSONResponse(status_code=422, content={"detail": jsonable_encoder(exc.errors())})


@app.exception_handler(StarletteHTTPException)
async def http_error(request: Request, exc: StarletteHTTPException):
    LOGGER.warning(
        "stage=request_rejected method=%s path=%s status_code=%s reason=%s",
        request.method, request.url.path, exc.status_code, exc.detail,
    )
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail}, headers=exc.headers)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["health"], summary="Kiểm tra AI/VAD")
async def health():
    return {"status": "ok", "active_sessions": sum(s.active for s in sessions.values()),
            "callback_configured": bool(BE2_BASE_URL and INTERNAL_API_KEY)}


class AudioChunkRequest(BaseModel):
    session_id: str = Field(min_length=1, max_length=128, description="FE tạo ID ổn định cho một luồng audio.")
    chunk_id: int = Field(ge=1, description="Số nguyên tăng dần từ 1; giữ nguyên khi retry.")
    source_lang: Literal["auto", "en", "vi", "ja"] = Field(description="Ngôn ngữ nguồn: auto, en, vi hoặc ja.")
    target_langs: list[Literal["en", "vi", "ja"]] = Field(
        min_length=1, max_length=3,
        description="Danh sách 1–3 ngôn ngữ đích, chọn từ en, vi, ja; không lặp.",
    )
    pcm_chunk: str = Field(
        description="Raw PCM Int16LE 16 kHz mono, đúng 3.200 byte, được mã hóa Base64; không WAV header."
    )

    model_config = {"json_schema_extra": {"examples": [{
        "session_id": "session_001", "chunk_id": 1, "source_lang": "vi",
        "target_langs": ["en", "ja"], "pcm_chunk": "<base64-encoded-3200-pcm-bytes>"
    }]}}


class StopSessionRequest(BaseModel):
    session_id: str = Field(alias="sessionId", min_length=1, max_length=128)
    action: Literal["stop"]


@app.post(
    "/v1/audio/chunks",
    tags=["audio"],
    summary="Gửi một chunk PCM 100 ms",
    description=(
        "Đây là endpoint duy nhất FE cần gọi. Request là application/json; chunk đầu tiên tự tạo phiên. "
        "pcm_chunk là Base64 của Raw PCM Int16LE, 16 kHz mono, đúng 3.200 byte sau khi giải mã. "
        "target_langs nhận từ 1 đến 3 ngôn ngữ không trùng nhau trong en, vi, ja. Gửi chunk_id tăng dần từ 1. "
        f"VAD đóng đoạn sau {VAD_END_SILENCE_MS} ms im lặng và tự cắt đoạn liên tục sau tối đa "
        f"{VAD_MAX_SEGMENT_SECONDS:g} giây; phiên tự hết hạn nếu ngừng gửi audio."
    ),
    responses={
        409: {"description": "Metadata của session_id không khớp, session đã hết hạn, hoặc chunk ID/audio bị xung đột."},
        422: {"description": "Chunk không đúng 3.200 byte hoặc metadata không hợp lệ."},
        429: {"description": "Đã đạt giới hạn phiên hoạt động."},
    },
)
async def audio_chunk(payload: AudioChunkRequest):
    LOGGER.info(
        "stage=audio_request_received session_id=%s chunk_id=%s content_type=application/json target_langs=%s",
        payload.session_id, payload.chunk_id, payload.target_langs,
    )
    try:
        raw = base64.b64decode(payload.pcm_chunk, validate=True)
    except (binascii.Error, ValueError) as exc:
        LOGGER.warning("stage=pcm_base64_invalid session_id=%s chunk_id=%s error=%s", payload.session_id, payload.chunk_id, exc)
        raise HTTPException(422, "pcm_chunk must be a valid Base64 string") from exc
    if len(raw) != CHUNK_BYTES:
        LOGGER.warning(
            "stage=pcm_size_invalid session_id=%s chunk_id=%s decoded_bytes=%s expected_bytes=%s",
            payload.session_id, payload.chunk_id, len(raw), CHUNK_BYTES,
        )
        raise HTTPException(422, "decoded pcm_chunk must contain exactly 3200 raw PCM bytes")
    if payload.source_lang not in {"auto", "en", "vi", "ja"}:
        raise HTTPException(422, "unsupported source language")
    if not 1 <= len(payload.target_langs) <= 3:
        raise HTTPException(422, "target_langs must contain between 1 and 3 languages")
    if len(set(payload.target_langs)) != len(payload.target_langs):
        raise HTTPException(422, "target_langs must not contain duplicates")
    if any(lang not in {"en", "vi", "ja"} for lang in payload.target_langs):
        raise HTTPException(422, "unsupported target language")
    if payload.source_lang != "auto" and payload.source_lang in payload.target_langs:
        raise HTTPException(422, "source language must not appear in target_langs")
    LOGGER.info(
        "stage=request_validated session_id=%s chunk_id=%s decoded_pcm_bytes=%s targets=%s",
        payload.session_id, payload.chunk_id, len(raw), payload.target_langs,
    )

    session_id = payload.session_id
    chunk_id = payload.chunk_id
    source_lang = payload.source_lang
    target_langs = tuple(payload.target_langs)

    async with registry_lock:
        session = sessions.get(session_id)
        if session is None:
            if sum(s.active for s in sessions.values()) >= MAX_SESSIONS:
                raise HTTPException(429, "active session limit reached")
            folder = AUDIO_DIR / uuid.uuid4().hex
            folder.mkdir(parents=True)
            created = None
            recorder = RealtimeVADRecorder(folder, aggressiveness=1,
                on_segment=lambda path: on_segment(created, path), save_merged=False,
                show_status=False, end_silence_ms=VAD_END_SILENCE_MS,
                max_segment_seconds=VAD_MAX_SEGMENT_SECONDS)
            session = Session(session_id, source_lang, target_langs, folder, recorder)
            created = session
            session.segments = asyncio.Queue(maxsize=MAX_SEGMENTS)
            session.worker = asyncio.create_task(segment_worker(session))
            sessions[session_id] = session
            LOGGER.info(
                "stage=session_created session_id=%s source_lang=%s target_langs=%s vad_end_silence_ms=%s vad_max_segment_seconds=%s",
                session_id, source_lang, list(target_langs), VAD_END_SILENCE_MS, VAD_MAX_SEGMENT_SECONDS,
            )
        elif not session.active or not session.accepting_audio:
            raise HTTPException(409, "session is inactive; use a new session_id")
        elif (source_lang, target_langs) != (session.source_lang, session.target_langs):
            raise HTTPException(409, "language metadata differs from session")
        else:
            LOGGER.info("stage=session_found session_id=%s active=%s", session_id, session.active)

    digest = hashlib.sha256(raw + source_lang.encode() + b"\0" + ",".join(target_langs).encode()).digest()
    async with session.lock:
        if not session.active or not session.accepting_audio:
            raise HTTPException(409, "session is inactive")
        session.last_activity = time.monotonic()
        if chunk_id < session.expected:
            previous = session.hashes.get(chunk_id)
            if previous is None:
                LOGGER.info("stage=duplicate_expired session_id=%s chunk_id=%s", session_id, chunk_id)
                return {"status": "duplicate_expired", "chunk_id": chunk_id}
            if previous != digest:
                raise HTTPException(409, "chunk ID reused with different data")
            LOGGER.info("stage=duplicate_chunk session_id=%s chunk_id=%s", session_id, chunk_id)
            return {"status": "duplicate", "chunk_id": chunk_id}
        if chunk_id in session.pending:
            if session.pending[chunk_id][0] != digest:
                raise HTTPException(409, "chunk ID reused with different data")
            LOGGER.info("stage=duplicate_buffered session_id=%s chunk_id=%s", session_id, chunk_id)
            return {"status": "duplicate_buffered", "chunk_id": chunk_id}
        if chunk_id - session.expected > MAX_PENDING or len(session.pending) >= MAX_PENDING:
            raise HTTPException(409, "chunk reorder buffer limit exceeded")
        session.pending[chunk_id] = (digest, raw)
        processed = []
        while session.expected in session.pending:
            current = session.expected
            current_digest, chunk = session.pending.pop(current)
            session.hashes[current] = current_digest
            while len(session.hashes) > 36000:
                session.hashes.popitem(last=False)
            for offset in range(0, len(chunk), FRAME_BYTES):
                session.recorder.process_frame(chunk[offset:offset + FRAME_BYTES])
            processed.append(current)
            session.expected += 1
        if session.pending and session.gap_since is None:
            session.gap_since = time.monotonic()
            session.timer = asyncio.create_task(gap_expiry(session, session.expected))
        elif not session.pending:
            session.gap_since = None
            if session.timer:
                session.timer.cancel()
                session.timer = None
    status = "accepted" if chunk_id in processed else "buffered"
    LOGGER.info(
        "stage=chunk_%s session_id=%s chunk_id=%s processed_chunk_ids=%s next_expected_chunk_id=%s pending_chunks=%s",
        status, session_id, chunk_id, processed, session.expected, len(session.pending),
    )
    return {"status": status,
            "session_id": session_id, "chunk_id": chunk_id,
            "processed_chunk_ids": processed, "next_expected_chunk_id": session.expected}


@app.post(
    "/api/internal/sessions/{session_id}/stop",
    tags=["session"],
    summary="Dừng nhận audio và hoàn tất phiên",
    status_code=202,
    responses={
        202: {"description": "Đã nhận yêu cầu dừng; các segment đã nhận sẽ được xử lý trước khi BE2 được báo hoàn tất."},
        401: {"description": "X-Internal-API-Key không hợp lệ."},
        404: {"description": "Không tìm thấy phiên."},
        409: {"description": "Body session_id không khớp với path."},
    },
)
async def stop_session(
    session_id: str,
    payload: StopSessionRequest,
    x_internal_api_key: str | None = Header(default=None, alias="X-Internal-API-Key"),
):
    if not BE1_API_KEY:
        raise HTTPException(503, "BE1_API_KEY is not configured on AI service")
    if not x_internal_api_key or not secrets.compare_digest(x_internal_api_key, BE1_API_KEY):
        raise HTTPException(401, "invalid internal API key")
    if payload.session_id != session_id:
        raise HTTPException(409, "body sessionId must match the sessionId in the URL")

    session = sessions.get(session_id)
    if session is None:
        raise HTTPException(404, "session not found")
    if session.stop_task is None:
        async with session.lock:
            if not session.active:
                raise HTTPException(409, "session is already inactive")
            session.accepting_audio = False
            session.last_activity = time.monotonic()
        session.stop_task = asyncio.create_task(finish_session(session))
        LOGGER.info("stage=session_stop_requested session_id=%s", session_id)
        status = "stopping"
    elif session.stop_task.done():
        status = "failed" if session.processing_failed else "completed"
    else:
        LOGGER.info("stage=session_stop_duplicate session_id=%s", session_id)
        status = "stopping"
    return {"status": status, "session_id": session_id}

