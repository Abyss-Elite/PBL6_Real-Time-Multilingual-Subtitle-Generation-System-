# Implementation report

## Tổng quan

Repo ban đầu chỉ có pipeline Python cục bộ, module VAD, Whisper và Translate. Không có FE/BE, database, authentication hoặc realtime transport. Đã thêm demo tích hợp local: browser FE → BE FastAPI → AI/VAD FastAPI → STT FastAPI → Translate FastAPI → BE SQLite callback → FE qua SSE.

Đây là hệ thống demo chạy cùng máy. `X-User-ID` là định danh do client gửi, không phải authentication an toàn; không public service này trước khi tích hợp auth. Endpoint/cơ sở dữ liệu của BE production không có trong repo nên chưa thể kết nối/xác minh.

## Thay đổi

- Thêm `src/ai/api_service.py`: explicit Start/Stop, PCM contract, thứ tự/deduplicate/conflict/gap, VAD, timeout session, gọi STT, callback có retry và lưu pending JSON outbox.
- Thêm `src/stt/stt_service.py`: Whisper singleton, timeout, gọi Translate API, xử lý auto/empty/unsupported/source=target.
- Thêm `src/translation/translate_service.py`: model NLLB singleton và API dịch theo ngôn ngữ yêu cầu.
- Thêm `src/backend_demo/backend_service.py`: Start/Stop proxy, kiểm tra owner demo, callback bearer key, SQLite idempotency, SSE.
- Thêm `src/static/index.html`, `src/static/app.js`: microphone, resample/downmix PCM16LE, chunk 100 ms, gửi tuần tự và retry cùng chunk, SSE và Stop ngay tại UI.
- Thêm `.env.example`, `IMPLEMENTATION_PLAN.md`, test API và cập nhật README/design doc/requirements.
- Giữ pipeline CLI và VAD segmentation hiện hữu.

## API

- BE Start: `POST /api/sessions/start`.
- BE audio proxy: `POST /api/audio/chunks`, body Raw PCM 3200 byte, metadata headers.
- AI Start: `POST /v1/sessions/start`.
- AI VAD chunk: `POST /v1/audio/chunks`.
- AI Stop: `POST /v1/sessions/stop`.
- STT: `POST /v1/transcriptions`.
- Translate: `POST /v1/translations`.
- AI callback: URL `BE_RESULT_URL`, header Bearer API key và `Idempotency-Key`.
- FE SSE: `GET /api/sessions/{session_id}/events?user_id=...`.

## Cấu hình và chạy

Xem `.env.example` và mục “Chạy demo end-to-end” trong README. Chạy bốn process Uvicorn riêng. Model tải mỗi process khi startup; Translate/STT nên chạy một worker mỗi process.

## Kiểm thử

| Test | Kết quả | Bằng chứng |
|---|---|---|
| Unit VAD/chunk/worker | PASS | `python -m unittest discover -s tests -v`, 13 tests |
| API import/syntax | PASS | Python 3.13 `.venv`, tất cả 4 FastAPI modules import |
| Chunk ordering/retry/conflict/Stop/validation | PASS | `tests/test_api_services.py`, qua FastAPI TestClient |
| STT/Translate model inference thật | NOT RUN | Service tách được nhưng chưa gọi endpoint với model thật trong lượt này |
| BE↔AI network integration | NOT RUN | Chưa khởi chạy đồng thời bốn process |
| Browser microphone/SSE E2E | NOT RUN | Không có browser E2E runner và chưa cấp quyền microphone |
| Production BE/auth/database | NOT RUN | Backend production và credentials không có trong repository |
| GPU | NOT RUN | Môi trường này chưa xác minh GPU |

## Còn lại

- Thay adapter SQLite bằng backend/database thật và tích hợp authentication/authorization.
- Cấu hình `BE_RESULT_URL`, key, service URLs theo deployment.
- Outbox giữ pending result thành file JSON nhưng hiện chưa tự khôi phục/gửi lại sau process restart.
- Stop BE retry hiện retry trong request; cần durable stop outbox nếu AI có thể down lâu.
- Cần chạy bốn service và browser với microphone/model thật để xác minh latency, codec capture, GPU và end-to-end.
- Thêm rate limits, TLS, CORS/origin policy, quotas và cleanup chính sách production.

