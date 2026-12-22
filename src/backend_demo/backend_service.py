"""Local development BE adapter: SQLite session ownership, callback and SSE."""
import asyncio
import json
import os
import sqlite3
import uuid
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .. import settings as _settings

ROOT = Path(__file__).resolve().parents[2]
DB = Path(os.getenv("BE_DATABASE", str(ROOT / "data" / "subtitles.sqlite3")))
AI_BASE_URL = os.getenv("AI_BASE_URL", "http://127.0.0.1:8100")
FE_ALLOWED_ORIGINS = [origin.strip() for origin in os.getenv("FE_ALLOWED_ORIGINS", "").split(",") if origin.strip()]
subscribers = {}


def connect():
    DB.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DB, timeout=10)
    db.row_factory = sqlite3.Row
    return db


@asynccontextmanager
async def lifespan(app):
    with connect() as db:
        db.execute("CREATE TABLE IF NOT EXISTS sessions (session_id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, source_lang TEXT NOT NULL, target_lang TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)")
        db.execute("CREATE TABLE IF NOT EXISTS subtitles (session_id TEXT NOT NULL, segment_id INTEGER NOT NULL, source_lang TEXT NOT NULL, target_lang TEXT NOT NULL, source_text TEXT NOT NULL, translated_text TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(session_id, segment_id))")
    yield


app = FastAPI(title="Subtitle Backend", lifespan=lifespan)
if FE_ALLOWED_ORIGINS:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=FE_ALLOWED_ORIGINS,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type", "X-User-ID", "X-Session-ID", "X-Chunk-ID", "X-Source-Lang", "X-Target-Lang"],
    )
app.mount("/static", StaticFiles(directory=ROOT / "src" / "static"), name="static")


@app.get("/")
async def frontend():
    from fastapi.responses import FileResponse
    return FileResponse(ROOT / "src" / "static" / "index.html")


class StartBody(BaseModel):
    source_lang: str = Field(pattern="^(auto|en|vi|ja)$")
    target_lang: str = Field(pattern="^(en|vi|ja)$")


class StopBody(BaseModel):
    session_id: str


class Result(BaseModel):
    session_id: str
    segment_id: int = Field(ge=1)
    source_lang: str
    target_lang: str
    source_text: str
    translated_text: str


def owns(session_id, owner_id):
    with connect() as db:
        return db.execute("SELECT * FROM sessions WHERE session_id=? AND owner_id=?", (session_id, owner_id)).fetchone()


@app.get("/health")
async def health():
    try:
        with connect() as db: db.execute("SELECT 1")
        return {"status": "ok", "database": "ok"}
    except sqlite3.Error as exc:
        raise HTTPException(503, str(exc)) from exc


@app.post("/api/sessions/start")
async def start(body: StartBody, x_user_id: str = Header(..., alias="X-User-ID")):
    if body.source_lang != "auto" and body.source_lang == body.target_lang:
        raise HTTPException(422, "source and target languages must differ")
    session_id = str(uuid.uuid4())
    with connect() as db:
        db.execute("INSERT INTO sessions(session_id,owner_id,source_lang,target_lang,status) VALUES(?,?,?,?, 'starting')",
                   (session_id, x_user_id, body.source_lang, body.target_lang))
    async with httpx.AsyncClient(timeout=10) as client:
        try:
            response = await client.post(f"{AI_BASE_URL}/v1/sessions/start", json={"session_id": session_id, **body.model_dump()})
            response.raise_for_status()
        except httpx.HTTPError as exc:
            with connect() as db: db.execute("UPDATE sessions SET status='error' WHERE session_id=?", (session_id,))
            raise HTTPException(502, f"AI could not start session: {exc}") from exc
    with connect() as db: db.execute("UPDATE sessions SET status='active' WHERE session_id=?", (session_id,))
    return {"session_id": session_id, "status": "active"}


@app.post("/api/audio/chunks")
async def forward_chunk(request, session_id: str = Header(..., alias="X-Session-ID"),
    chunk_id: int = Header(..., alias="X-Chunk-ID", ge=1), source_lang: str = Header(..., alias="X-Source-Lang"),
    target_lang: str = Header(..., alias="X-Target-Lang"), x_user_id: str = Header(..., alias="X-User-ID")):
    session = owns(session_id, x_user_id)
    if session is None or session["status"] != "active":
        raise HTTPException(409, "session is not active or not owned by user")
    if (source_lang, target_lang) != (session["source_lang"], session["target_lang"]):
        raise HTTPException(409, "language metadata differs from session")
    raw = await request.body()
    if len(raw) != 3200: raise HTTPException(422, "Expected exactly 3200 PCM bytes")
    headers = {"X-Session-ID": session_id, "X-Chunk-ID": str(chunk_id), "X-Source-Lang": source_lang, "X-Target-Lang": target_lang}
    async with httpx.AsyncClient(timeout=10) as client:
        try:
            response = await client.post(f"{AI_BASE_URL}/v1/audio/chunks", content=raw, headers=headers)
            response.raise_for_status()
        except httpx.HTTPStatusError as exc:
            raise HTTPException(exc.response.status_code, exc.response.text) from exc
        except httpx.HTTPError as exc:
            raise HTTPException(502, f"AI audio service unavailable: {exc}") from exc
    return response.json()


@app.post("/api/subtitles/callback")
async def callback(result: Result):
    with connect() as db:
        session = db.execute("SELECT status FROM sessions WHERE session_id=?", (result.session_id,)).fetchone()
        if session is None or session["status"] != "active":
            raise HTTPException(409, "session is inactive")
        cursor = db.execute("INSERT OR IGNORE INTO subtitles(session_id,segment_id,source_lang,target_lang,source_text,translated_text) VALUES(?,?,?,?,?,?)",
            (result.session_id,result.segment_id,result.source_lang,result.target_lang,result.source_text,result.translated_text))
    if cursor.rowcount:
        for queue in subscribers.get(result.session_id, set()):
            queue.put_nowait(result.model_dump())
    return {"status": "accepted" if cursor.rowcount else "duplicate", "session_id": result.session_id, "segment_id": result.segment_id}


@app.get("/api/sessions/{session_id}/events")
async def events(session_id: str, user_id: str):
    x_user_id = user_id
    session = owns(session_id, x_user_id)
    if session is None: raise HTTPException(404, "session not found")
    queue = asyncio.Queue(maxsize=100)
    subscribers.setdefault(session_id, set()).add(queue)
    async def stream():
        try:
            with connect() as db:
                rows = db.execute("SELECT * FROM subtitles WHERE session_id=? ORDER BY segment_id", (session_id,)).fetchall()
            for row in rows:
                yield "data: " + json.dumps(dict(row), ensure_ascii=False) + "\n\n"
            while True:
                if not owns(session_id, x_user_id)["status"] == "active": return
                try: item = await asyncio.wait_for(queue.get(), timeout=15)
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"; continue
                yield "data: " + json.dumps(item, ensure_ascii=False) + "\n\n"
        finally:
            subscribers.get(session_id, set()).discard(queue)
    return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control":"no-cache", "X-Accel-Buffering":"no"})


@app.post("/api/sessions/stop")
async def stop(body: StopBody, x_user_id: str = Header(..., alias="X-User-ID")):
    session = owns(body.session_id, x_user_id)
    if session is None: raise HTTPException(404, "session not found")
    with connect() as db: db.execute("UPDATE sessions SET status='stopped' WHERE session_id=?", (body.session_id,))
    failure = None
    async with httpx.AsyncClient(timeout=10) as client:
        for attempt in range(3):
            try:
                response = await client.post(f"{AI_BASE_URL}/v1/sessions/stop", json={"session_id": body.session_id})
                response.raise_for_status()
                failure = None
                break
            except httpx.HTTPError as exc:
                failure = exc
                if attempt < 2:
                    await asyncio.sleep(0.2 * (2 ** attempt))
    if failure is not None:
        # BE remains stopped; a repeated Stop request retries AI invalidation.
        raise HTTPException(502, f"BE stopped the session; AI stop must be retried: {failure}") from failure
    return {"status":"stopped", "session_id":body.session_id}
