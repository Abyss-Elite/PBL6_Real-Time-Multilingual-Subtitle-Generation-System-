# Implementation plan

## Khảo sát kiến trúc hiện tại

Repository hiện chỉ có ứng dụng Python cục bộ, các module VAD/Whisper/Translate và một AI FastAPI mới thêm ở `src/ai/api_service.py`. Không tìm thấy mã frontend, backend, database, schema, authentication, WebSocket/SSE hay migration. `api_service.py` hiện tự tạo phiên từ chunk đầu, gọi Whisper và Translate trong cùng worker, và callback BE chỉ chạy nếu `BE_RESULT_URL` có giá trị. Chưa có retry callback hay lưu bền vững.

Các module nền đang dùng được gồm `src/ai/realtime_vad.py`, `src/translation/translate.py`, checkpoint `models/checkpoint-7500` và pipeline CLI `src/local/pipeline.py`. Giữ nguyên CLI và thuật toán VAD, tái sử dụng model hiện có.

## Rủi ro và điểm cần làm rõ

- Không thể tích hợp với FE/BE hiện hữu vì hai thành phần và endpoint nghiệp vụ chưa có trong repository. Triển khai BE/frontend tối thiểu trong repo sẽ tạo một sản phẩm mới, không thể xác minh quyền truy cập hoặc schema của hệ thống ngoài.
- Không có thông tin đăng nhập/ủy quyền người dùng; session API không được mở công khai trong production nếu chưa có lớp xác thực.
- `STT_API_URL`, `TRANSLATE_API_URL` và `BE_RESULT_URL` phải được cấu hình theo môi trường chạy thật.
- Model nặng và máy hiện chưa xác nhận GPU; tải model lúc khởi động có thể lâu và cần RAM/VRAM đáng kể.

## Thay đổi dự kiến

1. Hoàn thiện AI API: endpoint Start, audio chunk, Stop, health; state độc lập từng session; kiểm tra PCM/header; thứ tự, duplicate, conflict, gap timeout; VAD giữ nguyên và gán `segment_id`.
2. Tách API STT và Translate thành interface HTTP độc lập, tái sử dụng model singleton; xử lý source=target, lỗi, timeout và callback idempotency.
3. Thêm BE tối thiểu trong repository nếu không có backend để nối: Start/Stop proxy, lưu SQLite, callback API key/idempotency, SSE theo session. Đánh dấu rõ đây là adapter local, chưa thay thế hệ thống BE bên ngoài.
4. Thêm FE web tối thiểu: microphone capture, resample/downmix/PCM16LE, chunk 100 ms, headers, retry giữ chunk ID, SSE, Stop tức thì.
5. Thêm cấu hình `.env.example`, hướng dẫn chạy và OpenAPI.
6. Bổ sung unit/integration/E2E có model giả; chạy các bài kiểm tra khả thi. Chạy model thật/GPU chỉ khi môi trường có dependencies, tài nguyên và model.

## File dự kiến

- Sửa: `src/ai/api_service.py`, `src/ai/realtime_vad.py` (chỉ khi cần interface frame), `requirements.txt`, `README.md`, `docs/luong-xu-ly-hien-tai.md`.
- Thêm: `src/backend_demo/backend_service.py`, `src/stt/stt_service.py`, `src/translation/translate_service.py`, `src/session_store.py`, `src/static/index.html`, `src/static/app.js`, `.env.example`, `tests/test_api_services.py`, `IMPLEMENTATION_REPORT.md`.

## Thứ tự triển khai

1. Định nghĩa contract và service boundaries.
2. Hoàn thiện AI session/chunk/VAD và endpoint Start/Stop.
3. Tách STT/Translate HTTP service.
4. Thêm callback bền vững và BE SQLite/SSE adapter.
5. Thêm FE microphone.
6. Chạy unit, integration, browser E2E khả thi; ghi chính xác phần chưa xác minh.
