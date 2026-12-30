import os
import requests
from pathlib import Path
from dotenv import load_dotenv

# Load đúng file src/.env
BASE_DIR = Path(__file__).resolve().parent
ENV_PATH = BASE_DIR / "src" / ".env"

print("=" * 60)
print("OPENAI CORRECTION API TEST")
print("=" * 60)

print("ENV path:", ENV_PATH)
print("ENV exists:", ENV_PATH.exists())

loaded = load_dotenv(
    dotenv_path=ENV_PATH,
    override=True
)

print("ENV loaded:", loaded)

api_url = os.getenv("TRANSCRIPTION_CORRECTION_API_URL")
api_key = os.getenv("TRANSCRIPTION_CORRECTION_API_KEY")
model = os.getenv("TRANSCRIPTION_CORRECTION_MODEL")

print("API URL:", api_url)
print("Model:", model)
print("API Key loaded:", bool(api_key))

if not all([api_url, api_key, model]):
    raise RuntimeError("Missing correction configuration")

headers = {
    "Authorization": f"Bearer {api_key}",
    "Content-Type": "application/json"
}

raw_text = "Tôi đang liền tập tiếng Nhật và học từ vận mới."

payload = {
    "model": model,
    "messages": [
        {
            "role": "system",
            "content": (
                "Sửa lỗi chính tả và lỗi nhận dạng giọng nói. "
                "Giữ nguyên ý nghĩa và ngôn ngữ gốc. "
                "Chỉ trả về văn bản đã sửa."
            )
        },
        {
            "role": "user",
            "content": raw_text
        }
    ]
}

try:
    response = requests.post(
        api_url,
        headers=headers,
        json=payload,
        timeout=15
    )

    print("\nStatus code:", response.status_code)

    if response.status_code == 200:
        result = response.json()
        corrected_text = result["choices"][0]["message"]["content"]

        print("Model used:", result.get("model"))
        print("Raw text:", raw_text)
        print("Corrected text:", corrected_text)
        print("Correction applied:", corrected_text != raw_text)
        print("Usage:", result.get("usage"))
    else:
        print("Error:", response.text)

except Exception as e:
    print("Exception:", repr(e))