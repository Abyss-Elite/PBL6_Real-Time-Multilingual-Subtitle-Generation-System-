
import base64
import json
import uuid
import requests

API_URL = "http://192.168.1.100:8100/v1/audio/chunks"

CHUNK_SIZE = 3200

with open("audio.pcm", "rb") as f:
    pcm_data = f.read()

session_id = str(uuid.uuid4())

for chunk_id, start in enumerate(range(0, len(pcm_data), CHUNK_SIZE), start=1):
    chunk = pcm_data[start:start + CHUNK_SIZE]

    # Đảm bảo mỗi chunk đủ 3200 byte
    chunk = chunk.ljust(CHUNK_SIZE, b"\x00")

    payload = {
        "session_id": session_id,
        "chunk_id": chunk_id,
        "source_lang": "vi",
        "target_langs": ["en", "ja"],
        "pcm_chunk": base64.b64encode(chunk).decode("ascii")
    }

    response = requests.post(
        API_URL,
        json=payload,
        headers={"Content-Type": "application/json"},
        timeout=60
    )

    print(f"Chunk {chunk_id}: HTTP {response.status_code}")
    print(response.text)
