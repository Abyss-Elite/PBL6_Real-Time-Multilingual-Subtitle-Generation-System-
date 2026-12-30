# A Real-Time Multilingual Subtitle Generation System

## 📌 Introduction

This project develops a **real-time multilingual subtitle generation system** that converts spoken audio into subtitles and translates them into another language.

## 🎯 Main Functions

- 🎙️ Capture audio from a microphone in real time
- 🗣️ Convert speech to text using **Automatic Speech Recognition (ASR)**
- 🌐 Translate the recognized text into another language
- 💬 Display subtitles in real time
- ⏱️ Support **streaming and low-latency processing**

## 🔄 Basic Pipeline

```text
Microphone
    ↓
Audio Streaming
    ↓
Voice Activity Detection (VAD)
    ↓
Language Identification (LID)
    ↓
Speech-to-Text (ASR)
    ↓
Machine Translation
    ↓
Real-Time Multilingual Subtitles
```

## 🚀 Goal

The goal is to build a system that can provide **fast, continuous, and multilingual subtitles** for spoken conversations or videos in real time.

## Python source layout

```text
src/
  ai/                  VAD API and realtime VAD
  stt/                 Whisper speech-to-text API
  translation/          NLLB API and translation functions
  backend_demo/         Local BE demo adapter (not needed on the AI machine)
  local/                Legacy microphone-to-subtitle pipeline
  tools/audio/          Audio tests, device listing, noise dataset helpers
  tools/evaluation/     ASR evaluation utilities
  tools/model_experiments/ Whisper experiment scripts
  run_service.py        Service launcher
  settings.py           Project .env loader
```

## Chạy các API trên máy AI (FE gọi trực tiếp)

Máy này chỉ chạy AI/VAD, STT và Translate. FE gửi request trực tiếp tới AI/VAD; AI xử lý đoạn nói, gọi STT rồi Translate, sau đó POST kết quả tới API callback của BE. Không cần chạy FE hoặc BE trên máy AI.

Cài dependency:

```powershell
python -m pip install -r requirements.txt
```

Sửa `src/.env` trước khi chạy:

- `AI_HOST=0.0.0.0`, `AI_PORT=8100`: cho phép FE truy cập AI/VAD qua địa chỉ mạng của máy AI.
- AI/VAD mở CORS cho mọi origin để FE ở máy khác có thể gọi trực tiếp; không cần cấu hình `FE_ALLOWED_ORIGINS`.
- `STT_API_URL` và `TRANSLATE_API_URL`: giữ `127.0.0.1` khi cả ba service chạy trên cùng máy AI.
- `BE2_BASE_URL`: địa chỉ gốc của BE2, ví dụ `http://<BE-host>:8200`; AI tự thêm route callback và `session_id`.
- `INTERNAL_API_KEY`: cùng secret đã cấu hình ở BE2; AI gửi bằng header `X-Internal-API-Key`.
- `TRANSCRIPTION_CORRECTION_API_KEY`: API key của dịch vụ hiệu chỉnh văn bản; transcript được gửi tới API này trước khi dịch.
- `TRANSCRIPTION_CORRECTION_API_URL` và `TRANSCRIPTION_CORRECTION_MODEL`: mặc định dùng Chat Completions tương thích OpenAI với model `gpt-6-luna`.

Mở ba PowerShell terminal tại thư mục gốc và chạy từng service:

```powershell
python -m src.run_service translate
```

```powershell
python -m src.run_service stt
```

```powershell
python -m src.run_service ai
```

FE gọi `POST http://<IP-hoặc-hostname-máy-AI>:8100/v1/audio/chunks` với `application/json`. Body gồm `session_id`, `chunk_id`, `source_lang`, `target_langs` và `pcm_chunk`. `target_langs` nhận từ 1 đến 3 ngôn ngữ không trùng nhau trong `en`, `vi`, `ja`. `pcm_chunk` là Base64 của đúng 3.200 byte Raw PCM 16 kHz mono Int16LE sau khi giải mã; không có WAV header. FE tạo `session_id` ổn định cho luồng audio và tăng `chunk_id` từ 1. AI tự tạo phiên khi nhận chunk đầu tiên; không cần endpoint Start/Stop.

Ví dụ gửi từ trình duyệt:

```javascript
const pcmBase64 = btoa(String.fromCharCode(...new Uint8Array(pcmBytes)));
await fetch("http://<IP-máy-AI>:8100/v1/audio/chunks", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    session_id: sessionId,
    chunk_id: chunkId,
    source_lang: "vi",
    target_langs: ["en", "ja"],
    pcm_chunk: pcmBase64,
  }),
});
```

`pcmBytes` phải là đúng 3.200 byte Raw PCM. Với buffer lớn hơn, tránh spread toàn bộ bytes vào `String.fromCharCode`; hãy dùng hàm chuyển Base64 theo từng khối.

Khi hết lời nói, FE gửi ít nhất 5 chunk im lặng để VAD phát hiện mặc định 500 ms im lặng và đóng đoạn cuối. VAD cũng tự cắt nếu một đoạn nói liên tục vượt 6 giây. Các mốc này đổi được bằng `VAD_END_SILENCE_MS` và `VAD_MAX_SEGMENT_SECONDS`. Khi FE ngừng gửi, AI tự dọn phiên theo `SESSION_TIMEOUT_SECONDS`.

`ASR_DEVICE=auto` và `TRANSLATION_DEVICE=auto` tự chọn CUDA khi PyTorch nhận diện được GPU, nếu không thì chạy CPU. `WHISPER_MODEL=small` được giữ để ưu tiên độ chính xác; máy hiện không có CUDA nên phần nhận diện/dịch vẫn có thể chậm trên CPU.

### Bật NVIDIA GPU cho máy AI

Máy dùng GTX 1650 4 GB. Với wheel CUDA 12.6 bên dưới, cập nhật driver NVIDIA lên ít nhất **560.76** (hoặc cài driver mới nhất còn hỗ trợ GTX 1650), rồi khởi động lại Windows. PyTorch CUDA đã cài trong `.venv`; không cần cài CUDA Toolkit riêng.

```powershell
.\.venv\Scripts\python.exe -m pip install --force-reinstall torch==2.14.0 --index-url https://download.pytorch.org/whl/cu126
```

Xác minh CUDA trước khi chạy service:

```powershell
.\.venv\Scripts\python.exe -c "import torch; print(torch.__version__, torch.version.cuda, torch.cuda.is_available()); print(torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'CUDA unavailable')"
```

Chỉ chạy AI/STT/Translate khi lệnh báo `True`. Các biến `ASR_DEVICE=auto` và `TRANSLATION_DEVICE=auto` trong `src/.env` sẽ tự chọn GPU. NLLB được chuyển sang FP16 trên CUDA để giảm VRAM; GTX 1650 4 GB vẫn có thể chạm giới hạn bộ nhớ khi Whisper và NLLB cùng tải, khi đó giảm Whisper xuống `base` hoặc chỉ để một model trên GPU.

AI gọi STT tại `/v1/transcriptions`.

STT kiểm tra mức âm và độ phẳng phổ để loại im lặng và nhiễu trắng trước khi chạy Whisper. Nếu cả đoạn thiếu tín hiệu lời nói hoặc Whisper báo xác suất không có lời nói cao ở tất cả các phân đoạn, STT trả `status=empty` và ghi `stage=stt_empty`. Hệ thống bỏ qua hiệu chỉnh, dịch và gửi phụ đề cho BE.

Trong `src/.env`, `STT_MIN_SPEECH_DBFS` mặc định là `-55`. Nếu mic thu giọng quá nhỏ, có thể hạ xuống `-60`. Ngưỡng `STT_NO_SPEECH_THRESHOLD` mặc định là `0.6`. Tăng ngưỡng này để giữ lại nhiều đoạn hơn. Khởi động lại STT sau khi thay đổi.

Khi API hiệu chỉnh trả HTTP 429 do hết hạn mức, STT dùng bản nhận dạng gốc và tạm ngừng hiệu chỉnh theo thời gian chờ do API trả về (`Retry-After` tính bằng giây hoặc `retryDelay`), mặc định 60 giây nếu thiếu thông tin. Có thể tắt hiệu chỉnh bằng `TRANSCRIPTION_CORRECTION_ENABLED=false`.

STT giữ `raw_source_text`, gọi API hiệu chỉnh để sửa chính tả/ngữ pháp trong ngôn ngữ gốc, rồi dùng `source_text` đã hiệu chỉnh làm đầu vào Translate và gửi BE. Nếu API hiệu chỉnh lỗi hoặc hết timeout, hệ thống ghi log rồi dùng transcript gốc để không chặn phụ đề.

Health/docs trên máy AI: `http://<AI-host>:8100/health` và `/docs`; STT/Translate bind vào loopback theo mặc định và chỉ dành cho gọi nội bộ trên máy AI. Cho phép kết nối từ FE tới port 8100; STT/Translate không cần mở ra ngoài. `AI_BASE_URL` và `BE_DATABASE` là cấu hình BE, không cần trên máy AI.
Swagger UI: `http://<AI-host>:8100/docs` for AI/VAD. On the AI machine, open `http://127.0.0.1:8101/docs` for STT and `http://127.0.0.1:8102/docs` for Translate; those two services bind to loopback.
