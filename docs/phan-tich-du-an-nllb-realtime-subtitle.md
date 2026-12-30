# Phân tích dự án NLLB Realtime Subtitle

> Tài liệu này tổng hợp căn cứ từ source code, tài liệu Markdown, tests và kết quả đã lưu trong workspace. Đây là tài liệu phân tích, chưa phải nội dung báo cáo đồ án chính thức. Các điểm source code và tài liệu chưa khớp được ghi riêng.

## 1. Tổng quan kiến trúc hệ thống

### 1.1. Giới thiệu kiến trúc

Dự án có hai phạm vi kiến trúc cần phân biệt: pipeline Python cục bộ và bộ dịch vụ API kèm giao diện web demo. Các thành phần FE, BE demo, AI/VAD, STT và Translate đều có source code, nhưng các hợp đồng HTTP giữa một số thành phần không khớp. Vì vậy, mô tả kiến trúc ba lớp FE–BE–AI có thể dùng để trình bày **kiến trúc dự kiến**, còn trạng thái triển khai end-to-end cần ghi là chưa được xác minh.

Trong luồng web được thể hiện ở source, FE thu âm và gửi chunk đến BE demo. BE demo quản lý session cục bộ bằng SQLite, proxy audio đến AI, và có endpoint SSE để phát caption đến trình duyệt. AI/VAD nhận audio, tạo segment, gọi STT; STT nhận dạng và gọi Translate; AI sau đó gửi callback HTTP. Tuy nhiên, endpoint và payload ở các chặng FE/BE/AI/callback hiện chưa đồng nhất (mục 7).

Ngoài luồng web, `src/local/pipeline.py` chạy độc lập từ terminal: microphone → VAD → hàng đợi Python → Whisper → dịch trực tiếp bằng hàm NLLB → lưu JSON/JSONL. Luồng local không sử dụng BE, SSE hay giao diện web.

### 1.2. Các thành phần chính

| Thành phần | Công nghệ/thư mục | Trách nhiệm được thể hiện trong source |
|---|---|---|
| Frontend | HTML/JavaScript, Web Audio API, `EventSource` | Xin quyền microphone; resample về 16 kHz; encode PCM16LE; gom chunk 3.200 byte; gửi tuần tự đến BE; nhận và hiển thị caption qua SSE. Source: `src/static/app.js`, `src/static/index.html`. |
| Backend Demo | FastAPI, SQLite, `httpx`, `StreamingResponse` | Tạo session SQLite; proxy audio; nhận callback theo schema `Result`; lưu subtitle; stream dữ liệu bằng SSE. Đây là adapter demo, không phải bằng chứng kết nối BE sản phẩm. Source: `src/backend_demo/backend_service.py`. |
| AI/VAD API | FastAPI, `RealtimeVADRecorder`, `httpx`, NumPy | Nhận JSON/Base64 PCM; tạo session khi nhận chunk đầu; kiểm tra thứ tự/duplicate; xử lý VAD; đưa segment vào worker; gọi STT; gửi callback nếu cấu hình. Source: `src/ai/api_service.py`. |
| STT Service | FastAPI, OpenAI Whisper | Nhận audio float mono 16 kHz; gọi Whisper; lấy transcript và mã ngôn ngữ; tùy chọn hiệu chỉnh transcript; gọi Translate cho từng target. Source: `src/stt/stt_service.py`. |
| Translation Service | FastAPI, PyTorch, Transformers, NLLB | Nhận văn bản cùng mã nguồn/đích; dùng `translate_long_text`; trả văn bản dịch. Model được tải khi service khởi động. Source: `src/translation/translate_service.py`, `src/translation/translate.py`. |
| Local Pipeline | Python, `sounddevice`, Whisper, NLLB | Ghi âm trực tiếp, phân đoạn, chạy worker cục bộ và lưu kết quả. Source: `src/local/pipeline.py`. |

Các dependency chính được khai báo trong `requirements.txt`: FastAPI/Uvicorn, `httpx`, NumPy, PyTorch, Transformers, Whisper, `sounddevice`, WebRTC VAD và `python-dotenv`.

`src/run_service.py` đăng ký bốn service API, mỗi service chạy bằng một process Uvicorn: AI mặc định port 8100, STT 8101, Translate 8102, BE 8200.

### 1.3. Sơ đồ kiến trúc dự kiến và những ràng buộc source hiện tại

```mermaid
flowchart LR
    FE["Frontend<br/>microphone + chunking"]
    BE["Backend Demo<br/>session + SQLite + SSE"]
    AI["AI/VAD API<br/>session + VAD + worker"]
    STT["STT API<br/>Whisper + language detection"]
    TR["Translation API<br/>NLLB"]
    DB[("SQLite")]
    WAV[("Segment WAV files")]

    FE -->|"HTTP audio chunks<br/>contract hiện chưa khớp"| BE
    BE -.->|"HTTP proxy; body hiện chưa khớp"| AI
    AI --> WAV
    AI -->|"HTTP JSON audio_f32"| STT
    STT -->|"HTTP JSON, từng target"| TR
    TR -->|"translated_text"| STT
    STT -->|"response gồm transcript + translations"| AI
    AI -.->|"HTTP callback; route/schema chưa khớp BE demo"| BE
    BE --> DB
    BE -->|"SSE text/event-stream"| FE
```

Các mũi tên nét đứt đánh dấu chặng mà source code có lời gọi nhưng contract hiện không tương thích. Sơ đồ do đó mô tả ranh giới thành phần và luồng dự kiến, không xác nhận tích hợp chạy được.

### 1.4. Cổng service được cấu hình

| Service | Cổng mặc định | Chức năng |
|---|---:|---|
| AI/VAD API | 8100 | Nhận audio chunk, quản lý AI session, VAD và gọi STT |
| STT API | 8101 | Whisper, nhận diện ngôn ngữ khi `auto`, điều phối gọi Translate |
| Translation API | 8102 | NLLB translation |
| Backend Demo | 8200 | SQLite session/subtitles, proxy và SSE |

Các giá trị này được khai báo trong `src/run_service.py`; cấu hình host/port có thể được đọc từ môi trường.

## 2. Sơ đồ luồng pipeline AI

### 2.1. Tổng quan

Pipeline thực tế nên được diễn giải là:

**Audio → VAD → Segment Queue → Whisper (transcript + LID khi auto) → Transcript correction tùy chọn → NLLB Translation → HTTP callback → BE → SSE → Frontend.**

LID không phải service độc lập. Khi nguồn là `auto`, Whisper nhận `language=None` và trong kết quả trả transcript cùng trường `language`. Vì vậy LID và STT là hai chức năng của cùng lời gọi Whisper, không phải hai bước model chạy độc lập theo thứ tự `LID → Whisper`.

Giao thức cuối không phải WebSocket trong source hiện có: AI dùng HTTP callback đến BE; BE demo cung cấp SSE cho trình duyệt. Pipeline local không có web delivery.

### 2.2. Pipeline API theo source

```mermaid
flowchart LR
    A["Audio chunk<br/>PCM16LE 16 kHz mono"]
    V["RealtimeVADRecorder<br/>WebRTC VAD + segmentation"]
    Q["Session.segments<br/>async queue"]
    W["segment_worker / process_segment"]
    S["Whisper STT<br/>transcript + detected language"]
    C["Transcript correction<br/>optional configuration"]
    T["NLLB Translate API"]
    CB["AI HTTP callback"]
    B["BE Demo<br/>SQLite"]
    SSE["Server-Sent Events"]
    UI["Browser subtitle display"]

    A --> V --> Q --> W --> S --> C --> T --> CB --> B --> SSE --> UI
```

Sơ đồ biểu diễn luồng logic trong AI API và cơ chế BE/FE demo. Do request chunk, route Stop và callback hiện không khớp, đường đi xuyên suốt chưa được xác minh end-to-end.

### 2.3. Input, processing và output từng giai đoạn

| Giai đoạn | File/class/method | Input | Processing | Output/giao tiếp |
|---|---|---|---|---|
| Audio input trên web | `src/static/app.js`: `getUserMedia`, `onaudioprocess`, `resample`, `encodePcm` | Microphone browser | Đọc kênh audio, resample tuyến tính tới 16 kHz, encode signed PCM16LE little-endian; gom block 3.200 byte | FE gửi tuần tự tới `POST /api/audio/chunks` tại BE demo. |
| VAD | `RealtimeVADRecorder.audio_callback`, `process_frame`, `is_speech`, `finalize_segment` trong `src/ai/realtime_vad.py` | PCM16 mono 16 kHz; API chia chunk 100 ms thành 10 frame 10 ms | WebRTC VAD phân loại từng frame; pre-roll; theo dõi speech/silence; kết thúc theo silence hoặc max segment | WAV của segment, sau đó gọi callback `on_segment(path)`. |
| Hàng đợi segment | `Session.segments`, `on_segment`, `segment_worker`, `process_segment` trong `src/ai/api_service.py` | WAV path, segment ID, start/end time | Callback đưa segment vào `asyncio.Queue`; một worker lấy tuần tự theo session | Đọc WAV, đổi int16 thành float32 chia 32768, POST STT. |
| Whisper + LID | `stt_service.transcribe` trong `src/stt/stt_service.py` | JSON `audio_f32`, source/target langs, IDs | Gọi `model.transcribe`; `language=None` nếu `auto`; lấy `result["text"]` và `result["language"]` | Transcript thô, mã nguồn được nhận diện, confidence estimate; tiếp tục kiểm tra/dịch. |
| Hiệu chỉnh transcript | `correct_transcription` | Transcript, mã ngôn ngữ, session/segment ID | Chỉ gọi API hiệu chỉnh nếu cấu hình bật; xử lý timeout/lỗi bằng fallback transcript gốc | `source_text` cuối cùng và cờ `correction_applied`. |
| NLLB Translation | STT gọi `/v1/translations`; `translate_service.translate_segment` | Văn bản nguồn, source language, target language | STT gửi từng target tuần tự; Translate gọi `translate_long_text` trong thread có lock | `translated_text` mỗi target; STT gom thành list `translations`. |
| Subtitle delivery | AI callback HTTP, BE callback/SSE, FE `display` | Kết quả segment | Theo source AI ghi callback JSON/outbox; BE demo callback lưu SQLite và phát SSE; FE buffer theo ID | Caption hiển thị trong browser nếu contract tích hợp tương thích. |

### 2.4. Chi tiết Audio và VAD

Ở giao diện web, JavaScript lấy microphone qua `navigator.mediaDevices.getUserMedia`, đọc dữ liệu qua Web Audio API, chuyển về 16 kHz và mã hóa PCM16LE. Audio được gom thành block đúng 3.200 byte, tương ứng 100 ms tại 16 kHz mono 16-bit.

Trong `RealtimeVADRecorder`, WebRTC VAD được khởi tạo bằng `webrtcvad.Vad(aggressiveness)`. Một frame là 10 ms, 160 mẫu, 320 byte. Recorder duy trì pre-roll 200 ms, loại segment có speech dưới 300 ms, giữ tối đa 100 ms trailing silence. Default class dùng end silence 700 ms; AI API truyền mặc định 500 ms và max segment 4 giây. Pipeline local mặc định cấu hình silence 700 ms và max segment 8 giây qua CLI.

Khi segment được chốt, recorder ghi file WAV vào thư mục `segments`; callback không chạy Whisper trực tiếp mà đẩy đường dẫn segment sang queue. Điều này tách đường xử lý VAD khỏi suy luận STT.

### 2.5. Đồng bộ và bất đồng bộ

- HTTP endpoint, HTTP client, session queue và segment worker của API sử dụng `asyncio`/FastAPI.
- VAD gọi `process_frame()` đồng bộ trên từng frame khi chunk được chấp nhận.
- `segment_worker()` xử lý tuần tự các segment trong queue của một session.
- Whisper và NLLB được chạy trong thread bằng `asyncio.to_thread`; model được bảo vệ bằng lock ở service tương ứng.
- STT gọi Translate một lần cho từng target theo vòng lặp tuần tự.
- FE có queue chunk riêng trong JavaScript; hàm `flush()` chỉ cho một luồng gửi tại một thời điểm và retry cùng ID của chunk đó.

### 2.6. Pipeline local độc lập

```mermaid
flowchart LR
    Mic["Microphone / sounddevice"]
    VAD["RealtimeVADRecorder"]
    Q["queue.Queue"]
    Worker["subtitle_worker"]
    Whisper["Whisper model"]
    NLLB["translate_long_text"]
    Disk[("subtitles.jsonl<br/>pipeline_result.json")]

    Mic --> VAD --> Q --> Worker --> Whisper --> NLLB --> Disk
```

Pipeline local không gọi STT API hoặc Translation API. `subtitle_worker` gọi Whisper model đã tải trong process, in transcript, gọi `translate_long_text` tuần tự cho hai ngôn ngữ còn lại rồi lưu file. Thu âm tiếp tục trong khi worker xử lý các đoạn trước đó.

## 3. Language & Translation

### 3.1 Source language và Auto Detect

- Source language nhận `auto`, `en`, `vi`, `ja`.
- Với `auto`, code truyền `language=None` cho Whisper. Mã ngôn ngữ Whisper trả về được dùng làm `source_lang`.
- Với lựa chọn cố định, mã đó được truyền vào Whisper. Code vẫn lấy `result.get("language", payload.source_lang)`.
- Không tìm thấy class, model hoặc endpoint LID độc lập. Có thể mô tả LID là khả năng nhận diện ngôn ngữ của Whisper trong chế độ `auto`.

### 3.2 Target language và mapping

| Mã dự án | Mã NLLB |
|---|---|
| `en` | `eng_Latn` |
| `vi` | `vie_Latn` |
| `ja` | `jpn_Jpan` |

Mapping nằm trong `src/translation/translate.py`.

- AI API nhận 1–3 target language trong `en`, `vi`, `ja`.
- STT gọi Translate API một lần cho từng target, tuần tự.
- Giao diện và BE demo hiện chỉ nhận một `target_lang`, khác với contract AI/STT hỗ trợ nhiều target.
- Nếu source và target bằng nhau, Translate trả lại văn bản nguồn. Với `source_lang=auto`, target trùng source chỉ được biết sau Whisper; STT tạo entry không đổi thay vì gọi NLLB.
- Transcript rỗng có trạng thái `empty`; ngôn ngữ ngoài `en`, `vi`, `ja` có trạng thái `unsupported_language` và không dịch tiếp.

### 3.3 NLLB và văn bản dài

`translate()` kiểm tra source/target mapping, text rỗng và source=target. Khi cần dịch, đặt `tokenizer.src_lang`, token hóa văn bản, đặt `forced_bos_token_id` theo target và gọi `model.generate` với `do_sample=False`, `max_new_tokens=256`.

`translate_long_text()` chia đầu vào vượt ngưỡng 256 token thành các phần nhỏ hơn, ưu tiên ranh giới khoảng trắng/xuống dòng/dấu câu, dịch từng phần rồi nối bằng dấu cách.

```mermaid
flowchart TD
    Req["source_lang + target_langs + audio"]
    Auto{"source_lang = auto?"}
    Detect["Whisper tự nhận diện mã ngôn ngữ"]
    Fixed["Whisper nhận mã ngôn ngữ được chọn"]
    Text["Transcript + source_lang"]
    Valid{"Transcript rỗng hoặc lang ngoài en/vi/ja?"}
    Skip["Trả trạng thái empty/unsupported"]
    Correct["Hiệu chỉnh tùy chọn"]
    Targets["Duyệt target_langs tuần tự"]
    Same{"source = target?"}
    Copy["Giữ source_text"]
    NLLB["NLLB Translate API"]
    Result["Trả transcript và translations"]

    Req --> Auto
    Auto -->|Có| Detect --> Text
    Auto -->|Không| Fixed --> Text
    Text --> Valid
    Valid -->|Có| Skip
    Valid -->|Không| Correct --> Targets
    Targets --> Same
    Same -->|Có| Copy --> Targets
    Same -->|Không| NLLB --> Targets
    Targets --> Result
```

## 4. Đặc tả Realtime Subtitle

| Pha | Cơ chế hiện có |
|---|---|
| Thu âm local CLI | `sounddevice.InputStream`; callback chuyển input thành PCM int16 mono rồi đưa vào `queue.Queue(maxsize=300)`. Nếu queue đầy, frame mới bị bỏ. |
| Thu âm browser | `getUserMedia`, `AudioContext`, `createScriptProcessor`; resample tuyến tính tới 16 kHz, encode PCM16LE, gom đúng 3.200 byte. Nếu buffer chờ gửi vượt 100 chunk, FE báo lỗi và dừng session. |
| Chia chunk truyền mạng | Mỗi chunk 100 ms, 1.600 mẫu, 3.200 byte. FE gửi tuần tự, gắn session/chunk ID. |
| Ordering/dedup | AI giữ `expected`, `pending`, `hashes`; chunk đến trước bị buffer; chunk trùng và chunk ID được dùng lại với dữ liệu khác được xử lý riêng. Gap quá timeout có thể invalidate session. |
| VAD segmentation | Frame 10 ms; segment kết thúc theo silence hoặc cắt theo giới hạn; segment WAV vào queue xử lý. |
| STT và dịch | Một async worker mỗi session xử lý segment theo thứ tự. STT và Translate model chạy trong thread; các target được gọi tuần tự. |
| Lưu và gửi caption | AI callback HTTP; BE demo SQLite/idempotent insert; SSE stream dữ liệu đã lưu và cập nhật mới. |
| Hiển thị | FE buffer theo `segment_id`, bỏ duplicate và chỉ hiển thị khi nhận segment kế tiếp đúng thứ tự. |
| Stop | UI dừng microphone và gửi Stop tới BE. Route Stop giữa BE và AI không khớp; xem mục 7. AI service có route stop nội bộ riêng. |

### Sequence diagram theo luồng tích hợp dự định

```mermaid
sequenceDiagram
    participant FE as Browser FE
    participant BE as BE demo
    participant AI as AI/VAD API
    participant STT as STT/Whisper
    participant TR as Translate/NLLB

    FE->>BE: POST /api/sessions/start
    Note over BE,AI: BE gọi AI /v1/sessions/start;<br/>route này không thấy trong api_service.py
    FE->>BE: POST /api/audio/chunks<br/>raw PCM + headers
    BE->>AI: POST /v1/audio/chunks<br/>raw PCM + headers
    Note over AI: AI source hiện yêu cầu JSON/Base64
    AI->>AI: VAD frame processing + segment queue
    AI->>STT: POST /v1/transcriptions<br/>audio_f32 + language metadata
    STT->>STT: Whisper transcribe + auto language detect
    loop Mỗi target language
        STT->>TR: POST /v1/translations
        TR-->>STT: translated_text
    end
    STT-->>AI: source text + translations
    AI->>BE: HTTP callback
    Note over AI,BE: Callback path/schema không khớp<br/>endpoint BE demo hiện có
    BE-->>FE: SSE event
```

## 5.4. CLASS DIAGRAM (Sơ đồ lớp)

### 5.4.1. Tổng quan Class Diagram

Class Diagram mô tả cấu trúc tĩnh của các lớp: dữ liệu mà mỗi lớp nắm giữ, trách nhiệm của lớp và quan hệ giữa các lớp. Trong dự án này, sơ đồ tập trung vào lớp quản lý session, lớp VAD/ghi audio và các schema Pydantic được dùng để kiểm tra, định dạng dữ liệu API.

Phạm vi gồm các class thực tế trong `src/ai/api_service.py`, `src/ai/realtime_vad.py`, `src/stt/stt_service.py`, `src/translation/translate_service.py` và `src/backend_demo/backend_service.py`. Sơ đồ không đưa API endpoint hoặc module function thành class. Các bảng SQLite `sessions`, `subtitles` là database table; trạng thái trong `src/static/app.js` là biến JavaScript, không phải class. Danh sách dưới đây phản ánh source hiện tại, không đại diện cho một thiết kế suy rộng hoặc cam kết tích hợp end-to-end.

### 5.4.2. Các lớp trong hệ thống

| Class | Vai trò, thuộc tính chính | Phương thức và quan hệ |
|---|---|---|
| `Session` (`src/ai/api_service.py`) | Dataclass giữ trạng thái một phiên AI: `session_id`, `source_lang`, `target_langs`, `directory`, `recorder`, `active`, `accepting_audio`, `stop_task`, `processing_failed`, `expected`, `pending`, `hashes`, `gap_since`, `last_activity`, `segments`, `lock`, `worker`, `timer`. | Không có custom method. Thuộc tính `recorder` tham chiếu một `RealtimeVADRecorder`; session giữ state chunk, queue và task liên quan. |
| `RealtimeVADRecorder` (`src/ai/realtime_vad.py`) | Thực hiện WebRTC VAD, gom frame, phân đoạn và ghi WAV. Các thuộc tính chính gồm `on_segment`, `output_dir`, `segments_dir`, `vad`, `_aggressiveness`, `device`, `audio_queue`, `stop_event`, `pre_buffer`, `segment_frames`, `in_speech`, `speech_frames`, `silence_frames`, `segment_index`, `total_frames`, `last_segment_start_ms`, `last_segment_end_ms`, `total_speech_time`, `saved_segments`. | Có `__init__`, `audio_callback`, `is_speech`, `save_wav`, `finalize_segment`, `process_frame`, `run`, property getter/setter `vad_mode`, `stop`. Được `Session` tham chiếu để xử lý audio và trạng thái VAD. |
| `AudioChunkRequest` (`src/ai/api_service.py`) | Schema request audio gồm `session_id`, `chunk_id`, `source_lang`, `target_langs`, `pcm_chunk`. | Kế thừa `pydantic.BaseModel`; không có custom method. Được endpoint `audio_chunk` dùng để validate request. |
| `StopSessionRequest` (`src/ai/api_service.py`) | Schema yêu cầu dừng gồm `session_id` (alias `sessionId`) và `action`. | Kế thừa `pydantic.BaseModel`; không có custom method. Được endpoint `stop_session` dùng làm payload. |
| `SegmentRequest` (`src/stt/stt_service.py`) | Schema audio gửi tới STT: `session_id`, `segment_id`, `source_lang`, `target_langs`, `audio_f32`. | Kế thừa `pydantic.BaseModel`; không có custom method. Là request model cho endpoint `transcribe`. |
| `TranscriptionResponse` (`src/stt/stt_service.py`) | Schema kết quả STT: `status`, `session_id`, `segment_id`, `source_lang`, `target_langs`, `source_text`, `raw_source_text`, `correction_applied`, `translations`, `confidence`. | Kế thừa `pydantic.BaseModel`; không có custom method. Được khai báo làm `response_model` của endpoint STT. |
| `TranslationRequest` (`src/translation/translate_service.py`) | Schema dịch: `session_id`, `segment_id`, `source_lang`, `target_lang`, `source_text`. | Kế thừa `pydantic.BaseModel`; không có custom method. Là request model cho endpoint `translate_segment`. |
| `TranslationResponse` (`src/translation/translate_service.py`) | Schema kết quả dịch: `status`, `session_id`, `segment_id`, `source_lang`, `target_lang`, `translated_text`. | Kế thừa `pydantic.BaseModel`; không có custom method. Được khai báo làm `response_model` của endpoint Translate. |
| `StartBody` (`src/backend_demo/backend_service.py`) | Schema tạo phiên BE: `source_lang`, `target_lang`. | Kế thừa `pydantic.BaseModel`; không có custom method. Được endpoint `start` nhận. |
| `StopBody` (`src/backend_demo/backend_service.py`) | Schema dừng phiên BE: `session_id`. | Kế thừa `pydantic.BaseModel`; không có custom method. Được endpoint `stop` nhận. |
| `Result` (`src/backend_demo/backend_service.py`) | Schema callback subtitle: `session_id`, `segment_id`, `source_lang`, `target_lang`, `source_text`, `translated_text`. | Kế thừa `pydantic.BaseModel`; không có custom method. Được endpoint `callback` nhận và chuyển thành dict khi phát SSE. |

Đối với `RealtimeVADRecorder`, source còn khai báo state `save_merged`, `show_status`, `end_silence_frames`, `max_segment_frames`, `segment_continues_speech`, `next_frame_continues_speech`, `current_segment_start`, `current_segment_started_monotonic`, `last_segment_started_monotonic`. Các trường này được lược khỏi sơ đồ UML để dễ đọc nhưng vẫn là thuộc tính instance trong source. `vad_mode` là property có getter và setter; không phải một field dữ liệu độc lập.

### 5.4.3. Quan hệ giữa các lớp

1. **Composition giữa `Session` và `RealtimeVADRecorder`:** `Session` có thuộc tính `recorder` mang kiểu `RealtimeVADRecorder`. Trong luồng AI, recorder được tạo cho session và callback VAD gắn với session đó; sơ đồ biểu diễn quan hệ này bằng composition.
2. **Kế thừa Pydantic:** `AudioChunkRequest`, `StopSessionRequest`, `SegmentRequest`, `TranscriptionResponse`, `TranslationRequest`, `TranslationResponse`, `StartBody`, `StopBody` và `Result` kế thừa `pydantic.BaseModel`. Lớp nền được ghi là external vì không được định nghĩa trong source dự án.
3. **Schema với endpoint:** các schema là kiểu request/response được endpoint module sử dụng. Endpoint là function gắn với FastAPI `app`, không phải class nên không được biểu diễn như class hoặc quan hệ sở hữu trong UML.
4. **Quan hệ service:** AI/VAD gọi STT, STT gọi Translation, AI gửi callback đến BE qua HTTP. Đây là phụ thuộc giữa module/service. Sơ đồ lớp không chuyển các service này thành quan hệ composition hoặc kế thừa giữa các class.

### 5.4.4. Sơ đồ Class Diagram

```mermaid
classDiagram
    class Session {
        +str session_id
        +str source_lang
        +tuple target_langs
        +Path directory
        +RealtimeVADRecorder recorder
        +bool active
        +bool accepting_audio
        +Task stop_task
        +bool processing_failed
        +int expected
        +dict pending
        +OrderedDict hashes
        +float gap_since
        +float last_activity
        +Queue segments
        +Lock lock
        +Task worker
        +Task timer
    }

    class RealtimeVADRecorder {
        +on_segment
        +Path output_dir
        +Path segments_dir
        +Vad vad
        +int _aggressiveness
        +device
        +Queue audio_queue
        +bool stop_event
        +deque pre_buffer
        +list segment_frames
        +bool in_speech
        +int speech_frames
        +int silence_frames
        +int segment_index
        +int total_frames
        +int last_segment_start_ms
        +int last_segment_end_ms
        +float total_speech_time
        +list saved_segments
        +__init__(output_dir, aggressiveness, device, on_segment, save_merged, show_status, end_silence_ms, max_segment_seconds)
        +audio_callback(indata, frames, time_info, status)
        +is_speech(pcm) bool
        +save_wav(frames, path)
        +finalize_segment()
        +process_frame(pcm)
        +run()
        +vad_mode()
        +vad_mode(value)
        +stop()
    }

    class AudioChunkRequest {
        +str session_id
        +int chunk_id
        +str source_lang
        +list target_langs
        +str pcm_chunk
    }
    class StopSessionRequest {
        +str session_id
        +str action
    }
    class SegmentRequest {
        +str session_id
        +int segment_id
        +str source_lang
        +list target_langs
        +list audio_f32
    }
    class TranscriptionResponse {
        +str status
        +str session_id
        +int segment_id
        +str source_lang
        +list target_langs
        +str source_text
        +str raw_source_text
        +bool correction_applied
        +list translations
        +float confidence
    }
    class TranslationRequest {
        +str session_id
        +int segment_id
        +str source_lang
        +str target_lang
        +str source_text
    }
    class TranslationResponse {
        +str status
        +str session_id
        +int segment_id
        +str source_lang
        +str target_lang
        +str translated_text
    }
    class StartBody {
        +str source_lang
        +str target_lang
    }
    class StopBody {
        +str session_id
    }
    class Result {
        +str session_id
        +int segment_id
        +str source_lang
        +str target_lang
        +str source_text
        +str translated_text
    }
    class PydanticBaseModel {
        <<external>>
    }

    Session *-- RealtimeVADRecorder : owns recorder state
    AudioChunkRequest --|> PydanticBaseModel
    StopSessionRequest --|> PydanticBaseModel
    SegmentRequest --|> PydanticBaseModel
    TranscriptionResponse --|> PydanticBaseModel
    TranslationRequest --|> PydanticBaseModel
    TranslationResponse --|> PydanticBaseModel
    StartBody --|> PydanticBaseModel
    StopBody --|> PydanticBaseModel
    Result --|> PydanticBaseModel
```

Trong sơ đồ, các thuộc tính `end_silence_frames`, `max_segment_frames`, `save_merged`, `show_status`, `segment_continues_speech`, `next_frame_continues_speech`, `current_segment_start`, `current_segment_started_monotonic` và `last_segment_started_monotonic` được lược bớt để giảm độ dày sơ đồ; chúng vẫn có trong source. Hai mục `vad_mode()` và `vad_mode(value)` thể hiện getter/setter của property cùng tên.

### 5.4.5. Nhận xét

Các class được phân chia theo trách nhiệm dữ liệu và xử lý: `Session` giữ trạng thái phiên; `RealtimeVADRecorder` phụ trách trạng thái VAD, phân đoạn và ghi WAV; các lớp Pydantic mô tả contract dữ liệu ở biên API. Cách dùng schema riêng cho request/response giúp FastAPI/Pydantic kiểm tra kiểu và ràng buộc dữ liệu trước khi endpoint xử lý.

Class Diagram phản ánh cấu trúc class hiện có trong source. Quan hệ phụ thuộc qua HTTP giữa AI/VAD, STT, Translation và BE thuộc mức module/service nên không được thể hiện thành quan hệ lớp. Sơ đồ cũng không chứng minh các endpoint hoặc contract đã tương thích, và không khẳng định toàn bộ luồng FE–BE–AI đã tích hợp end-to-end thành công.

## 5.5. LANGUAGE & TRANSLATION (Nhận diện ngôn ngữ và dịch thuật)

### 5.5.1. Tổng quan chức năng Language & Translation

Chức năng Language & Translation tiếp nhận đoạn âm thanh đã được VAD phân đoạn, xác định hoặc sử dụng ngôn ngữ nguồn do người dùng chỉ định, tạo transcript bằng Whisper, rồi dịch văn bản sang các ngôn ngữ đích được yêu cầu. Trong kiến trúc API, nhận dạng và điều phối dịch được thực hiện tại STT Service; suy luận dịch được thực hiện bởi Translation Service. Pipeline local gọi Whisper và hàm dịch trực tiếp trong cùng process, không đi qua hai HTTP service này.

Trong source hiện tại, ba mã ngôn ngữ được hỗ trợ ở luồng xử lý là tiếng Anh (`en`), tiếng Việt (`vi`) và tiếng Nhật (`ja`). Đây là whitelist của ứng dụng; không nên suy ra từ tên/tokenizer của checkpoint rằng toàn bộ ngôn ngữ mà tokenizer có thể biểu diễn đều được hỗ trợ trong API.

Language Detection và Machine Translation là hai nhiệm vụ khác nhau. Whisper thực hiện ASR và, khi được gọi với `language=None`, trả thêm mã ngôn ngữ trong kết quả. Translation Service nhận văn bản cùng source/target language đã xác định và dùng tokenizer/model để sinh bản dịch. Không có LID service độc lập trong source.

### 5.5.2. Cơ chế nhận diện ngôn ngữ (Language Detection)

Request STT (`SegmentRequest`) cho phép `source_lang` nhận `auto`, `en`, `vi` hoặc `ja`. Trong `transcribe`, code gọi Whisper với `task="transcribe"`, `fp16=False`, `condition_on_previous_text=False`. Nếu giá trị là `auto`, tham số `language` truyền cho Whisper là `None`; nếu người dùng chọn thủ công, mã đã chọn được truyền vào tham số `language`.

Sau suy luận, code lấy transcript từ `result["text"]` và gán ngôn ngữ bằng `result.get("language", payload.source_lang)`. Do đó, ở chế độ tự động, mã ngôn ngữ nhận diện được lấy từ kết quả Whisper. Ở chế độ thủ công, lựa chọn người dùng hướng dẫn Whisper; nếu result không có trường `language`, code dùng lại mã đã chọn.

Source không đặt danh sách ngôn ngữ Whisper được phép nhận diện ở lời gọi `transcribe`; giới hạn hỗ trợ ứng dụng được áp dụng sau khi nhận kết quả. Nếu transcript rỗng, STT trả `status="empty"`. Nếu mã nguồn trả về không nằm trong `en`, `vi`, `ja`, STT trả `status="unsupported_language"` và không gọi dịch vụ hiệu chỉnh/dịch tiếp.

`confidence` trong response không phải confidence riêng của LID. Hàm `estimate_confidence` tính điểm từ `avg_logprob` các segment Whisper: lấy `exp(avg_logprob)` sau khi giới hạn log probability trong khoảng [-20, 0], tính trung bình có trọng số theo số ký tự text rồi làm tròn bốn chữ số. Nếu không có segment có `avg_logprob` dạng số, kết quả là `null`. Code mô tả đây là ước lượng chưa hiệu chuẩn; không dùng nó làm xác suất tin cậy của mã ngôn ngữ.

Nếu Whisper ở chế độ `auto` không trả trường `language`, fallback trong code là chuỗi `auto`. Chuỗi này không thuộc whitelist ngôn ngữ kết quả, nên nhánh xử lý trả `unsupported_language`; source không có cơ chế fallback nhận diện khác trong trường hợp đó.

### 5.5.3. Ánh xạ mã ngôn ngữ (Language Mapping)

| Ngôn ngữ | Mã trong ứng dụng | Mã ngôn ngữ NLLB trong `LANGUAGE_MAP` |
|---|---|---|
| English | `en` | `eng_Latn` |
| Vietnamese | `vi` | `vie_Latn` |
| Japanese | `ja` | `jpn_Jpan` |

Bảng ánh xạ được khai báo trong `src/translation/translate.py`. Trước khi token hóa, code gán `tokenizer.src_lang` bằng mã NLLB của source language. Với target language, code gọi `tokenizer.convert_tokens_to_ids` để lấy ID token ngôn ngữ đích và truyền ID đó vào `model.generate` bằng `forced_bos_token_id`. Như vậy, mã ngôn ngữ được dùng để chỉ định ngôn ngữ nguồn cho tokenizer và ép token bắt đầu tương ứng với ngôn ngữ đích khi sinh kết quả.

### 5.5.4. Cơ chế dịch bằng model được cấu hình trong source

Translation Service nạp tokenizer và model trong lifespan lúc khởi động, qua `load_translation_model`. Source gọi `AutoTokenizer.from_pretrained` và `AutoModelForSeq2SeqLM.from_pretrained` với `MODEL_PATH`, đặt `local_files_only=True`, sau đó chuyển model sang thiết bị đã chọn và gọi `eval()`. Trong service, thiết bị mặc định là CUDA nếu PyTorch nhận diện được CUDA, nếu không thì CPU; trên CUDA model được chuyển sang half precision. Model và tokenizer được giữ lại để dùng trong process, không nạp lại cho mỗi request.

Tên `facebook/nllb-200-distilled-600M` không được khai báo trực tiếp trong code nạp model. `MODEL_PATH` mặc định trỏ tới `models/checkpoint-7500` và có thể được thay bằng biến `TRANSLATE_MODEL_PATH`. Metadata checkpoint hiện có cho biết `config.json` khai báo `model_type` là `m2m_100`, `architectures` là `M2M100ForConditionalGeneration`; `tokenizer_config.json` khai báo `tokenizer_class` là `NllbTokenizer`. Metadata này chưa đủ để xác nhận tên upstream chính xác của checkpoint hoặc việc checkpoint là nguyên bản hay đã fine-tune từ model nào. Vì vậy, trong mô tả triển khai nên gọi đây là **checkpoint dịch cục bộ được service gọi là NLLB**, và ghi `[CẦN BỔ SUNG THÔNG TIN]` nếu cần xác nhận chính xác model ID `facebook/nllb-200-distilled-600M`.

Với request dịch, `TranslationRequest` chứa `session_id`, `segment_id`, `source_lang`, `target_lang` và `source_text`. `translate_segment` kiểm tra model đã sẵn sàng và mã nguồn/đích có trong `LANGUAGE_MAP`. Nếu source và target giống nhau, service trả lại `source_text` với trạng thái `unchanged`; nếu khác nhau, service chạy `translate_long_text` trong thread và dưới `threading.Lock`. Kết quả được trả bằng `TranslationResponse`, gồm `translated_text` cùng metadata session/segment và mã ngôn ngữ.

Ở hàm `translate`, code kiểm tra mã nguồn/đích, xác nhận text là chuỗi không rỗng và xử lý source=target. Với trường hợp cần dịch, code đặt `tokenizer.src_lang`, gọi tokenizer với `return_tensors="pt"` và `truncation=False`, chuyển tensor sang `device`, lấy token ID ngôn ngữ đích, rồi gọi `model.generate` trong `torch.inference_mode()` với `forced_bos_token_id`, `max_new_tokens=256` và `do_sample=False`. Cuối cùng, `tokenizer.batch_decode` giải mã đầu ra với `skip_special_tokens=True` và code loại khoảng trắng hai đầu.

Tham số trên là cách dự án gọi thư viện Transformers; không đồng nghĩa mọi chi tiết kiến trúc nội bộ của model đều được định nghĩa trong source ứng dụng.

### 5.5.5. Xử lý văn bản dài (Long Text Handling)

`translate()` không âm thầm cắt đầu vào. Sau tokenization, nếu độ dài `input_ids` vượt 256 token, hàm ném `ValueError` và yêu cầu chia đoạn. Đây là ngưỡng do code ứng dụng đặt ra; `tokenizer_config.json` của checkpoint hiện khai báo `model_max_length` là 1024, nhưng code dịch đang kiểm tra ngưỡng 256. `max_new_tokens=256` là giới hạn sinh đầu ra riêng.

Trong luồng service và pipeline local, hàm được gọi là `translate_long_text`. Hàm loại khoảng trắng hai đầu, kiểm tra ngôn ngữ và text, rồi đưa văn bản vào danh sách `pending`. Với mỗi phần, hàm tokenize để đếm độ dài. Phần không vượt 256 token được đưa vào danh sách `chunks`; phần vượt giới hạn được chia quanh midpoint, ưu tiên một ranh giới gần đó trong các ký tự khoảng trắng, xuống dòng và dấu câu được liệt kê trong source. Nếu không tìm được ranh giới phù hợp, hàm cắt tại midpoint. Việc lặp lại trên `pending` tiếp tục cho đến khi các phần đều nằm trong giới hạn.

Hàm dịch từng phần bằng `translate` theo thứ tự rồi nối kết quả bằng dấu cách. Vì vậy, dù text đầu vào được chia để phù hợp giới hạn token, code không truyền ngữ cảnh của phần trước vào phần sau. Ranh giới chia có thể tách ngữ cảnh câu; cách ghép bằng dấu cách cũng có thể ảnh hưởng khoảng trắng, đặc biệt với văn bản không dùng khoảng trắng để phân tách từ. Đây là giới hạn từ cách triển khai hiện có, không phải đánh giá chất lượng định lượng.

### 5.5.6. Luồng xử lý Language & Translation

```mermaid
flowchart TD
    A["STT nhận audio segment và metadata"]
    B{"source_lang = auto?"}
    C["Whisper được gọi với language=None"]
    D["Whisper được gọi với mã người dùng chọn"]
    E["Lấy transcript và result.language<br/>fallback về payload.source_lang"]
    F{"Transcript rỗng?"}
    G["Trả status=empty"]
    H{"source language thuộc en/vi/ja?"}
    I["Trả status=unsupported_language"]
    J["Hiệu chỉnh transcript nếu cấu hình bật"]
    K["Lặp tuần tự qua target_langs"]
    L{"source_lang = target_lang?"}
    M["Dùng lại source_text"]
    N["POST /v1/translations"]
    O["Ánh xạ source/target sang mã NLLB"]
    P["Tokenize; nếu vượt 256 token thì<br/>translate_long_text chia phần"]
    Q["model.generate với forced_bos_token_id"]
    R["batch_decode, ghép các phần dịch"]
    S["Gom translations và trả<br/>TranscriptionResponse"]

    A --> B
    B -->|Có| C --> E
    B -->|Không| D --> E
    E --> F
    F -->|Có| G
    F -->|Không| H
    H -->|Không| I
    H -->|Có| J --> K
    K --> L
    L -->|Có| M --> K
    L -->|Không| N --> O --> P --> Q --> R --> K
    K --> S
```

Trình tự theo source là: STT nhận audio segment; xác định tham số `language` cho Whisper; lấy transcript và mã ngôn ngữ; xử lý transcript rỗng/ngôn ngữ ngoài whitelist; gọi hiệu chỉnh tùy chọn; sau đó duyệt từng target. Với target trùng source, STT giữ nguyên văn bản. Với target khác source, STT gọi Translation API. Translation Service ánh xạ mã, tokenize và gọi helper xử lý văn bản dài nếu cần, sinh/giải mã bản dịch rồi trả response cho STT. STT gom các bản dịch và trả response cho AI/VAD caller.

### 5.5.7. Module, function và nhận xét

| Thành phần | Vai trò trong Language & Translation | Input/output chính |
|---|---|---|
| `src/stt/stt_service.py` — `transcribe` | Gọi Whisper, chọn chế độ source language, kiểm tra trạng thái transcript, gọi hiệu chỉnh tùy chọn và lần lượt gọi Translate API cho các target | Nhận `SegmentRequest`; trả `TranscriptionResponse` với source text, ngôn ngữ, translations và confidence estimate |
| `src/stt/stt_service.py` — `estimate_confidence` | Tính điểm ước lượng từ `avg_logprob` của Whisper; đây không phải điểm confidence LID đã hiệu chuẩn | Nhận object kết quả Whisper; trả `float` hoặc `None` |
| `src/stt/stt_service.py` — `correct_transcription` | Gọi dịch vụ hiệu chỉnh văn bản nếu cấu hình bật; fallback về transcript gốc theo logic lỗi trong function | Nhận text/ngôn ngữ/session/segment; trả text |
| `src/translation/translate.py` — `load_translation_model` | Nạp checkpoint/tokenizer cục bộ một lần và đặt thiết bị chạy | Không nhận văn bản; khởi tạo biến module `tokenizer`, `model`, `device` |
| `src/translation/translate.py` — `translate` | Kiểm tra input, ánh xạ source/target, token hóa và gọi sinh một phần văn bản trong ngưỡng | Nhận `text`, `source_lang`, `target_lang`; trả chuỗi dịch hoặc ném lỗi kiểm tra |
| `src/translation/translate.py` — `translate_long_text` | Chia đầu vào dài, gọi `translate` cho từng phần và nối kết quả | Nhận `text`, `source_lang`, `target_lang`; trả chuỗi đã dịch |
| `src/translation/translate_service.py` — `translate_segment` | Endpoint HTTP `/v1/translations`; điều phối dịch trong thread có lock và trả schema response | Nhận `TranslationRequest`; trả `TranslationResponse` |

Hệ thống giới hạn luồng ứng dụng ở ba mã `en`, `vi`, `ja`; hỗ trợ auto source bằng Whisper; và có cơ chế chia văn bản vượt ngưỡng 256 token. Model/tokenizer được tải trước khi xử lý request dịch, và Translation Service có timeout 120 giây cho lời gọi suy luận. Tuy nhiên, tốc độ thực tế phụ thuộc thiết bị và checkpoint; log cảnh báo CPU có thể chậm hơn realtime, còn source không cung cấp benchmark đủ điều kiện để khẳng định độ trễ hoặc chất lượng dịch.

Điểm cần xác nhận là danh tính checkpoint dịch: tên `facebook/nllb-200-distilled-600M` không xuất hiện trong lời gọi nạp model; metadata local ghi kiến trúc M2M100 cùng tokenizer NLLB. Nếu báo cáo cần nêu model ID cụ thể, cần đối chiếu nguồn gốc checkpoint/training artifact. Ngoài ra, giao diện và BE demo hiện nhận một `target_lang`, trong khi AI/STT API khai báo 1–3 `target_langs`; các module cũng chưa được xác minh end-to-end do contract tích hợp chưa đồng nhất. Không có cơ sở từ phần này để khẳng định toàn bộ luồng web đã chạy hoàn chỉnh.

## 5.6. REALTIME SUBTITLE (Phụ đề thời gian thực)

### 5.6.1. Tổng quan hệ thống Realtime Subtitle

Realtime Subtitle hướng đến việc tiếp nhận audio theo các chunk ngắn, dùng VAD để gom các frame có giọng nói thành segment, xử lý từng segment bằng STT và dịch, rồi phân phối subtitle cho giao diện. Trong source có các thành phần FE, BE demo, AI/VAD API, STT Service và Translation Service. Tuy nhiên, các contract giữa FE, BE và AI API hiện không đồng nhất; vì vậy cần phân biệt luồng xử lý bên trong từng service với luồng tích hợp end-to-end chưa được xác minh.

| Thành phần | Vai trò trong xử lý subtitle | Căn cứ source |
|---|---|---|
| Frontend | Thu microphone, chuyển đổi audio, tạo chunk 100 ms, gửi tuần tự; nhận SSE và dựng subtitle. | `src/static/app.js`, `src/static/index.html` |
| Backend Demo | Quản lý session demo và dữ liệu subtitle SQLite; proxy chunk; cung cấp SSE. | `src/backend_demo/backend_service.py` |
| AI/VAD API | Nhận JSON/Base64 PCM, quản lý thứ tự chunk và session, đưa frame vào VAD, xếp segment vào queue, gọi STT và callback HTTP. | `src/ai/api_service.py` |
| VAD | Phân loại frame speech/silence, tạo segment WAV và gọi callback khi segment đóng. | `src/ai/realtime_vad.py`: `RealtimeVADRecorder` |
| STT Service | Chạy Whisper, trả transcript/source language và gọi Translation API cho từng target. | `src/stt/stt_service.py`: `transcribe` |
| Translation Service | Chạy checkpoint dịch và trả kết quả theo source/target language. | `src/translation/translate_service.py`: `translate_segment` |

Luồng dự kiến là FE → BE → AI/VAD → STT → Translation → AI callback → BE → SSE → FE. Source hiện triển khai các chặng riêng, nhưng BE demo gọi một số route/payload không tương thích với AI API; Implementation Report cũng ghi network integration và browser E2E chưa chạy.

### 5.6.2. Thu âm và xử lý Audio Chunk

Ở giao diện browser, `src/static/app.js` gọi `navigator.mediaDevices.getUserMedia` với cấu hình audio một kênh cùng các tùy chọn echo cancellation, noise suppression và auto gain control. Source không cố định `AudioContext.sampleRate` khi khởi tạo. Hàm `resample` nhận sample rate hiện tại của context và tạo dữ liệu ở 16.000 Hz bằng nội suy tuyến tính.

Hàm `encodePcm` giới hạn từng sample vào [-1, 1] rồi ghi signed 16-bit little-endian qua `DataView.setInt16(..., true)`. Audio được gom thành các block đúng 3.200 byte: với mono, 16.000 sample/giây và 2 byte/sample, mỗi block biểu diễn 1.600 mẫu, tương ứng 100 ms. `pcmRemainder` giữ phần byte chưa đủ một block giữa các lần `onaudioprocess`; vì vậy ranh giới chunk được tạo theo kích thước byte, không phải một timer 100 ms độc lập.

FE dùng `createScriptProcessor(4096, 1, 1)` để nhận callback audio, đưa các chunk mới vào mảng `chunks` rồi gọi `flush()`. `flush()` chỉ cho một luồng gửi hoạt động tại một thời điểm và gửi từng chunk qua `POST /api/audio/chunks` đến BE demo. Request có body raw PCM và các header `X-User-ID`, `X-Session-ID`, `X-Chunk-ID`, `X-Source-Lang`, `X-Target-Lang`.

FE retry lỗi gửi tối đa bốn lần, với thời gian chờ tăng từ 250 ms theo hệ số nhân đôi. HTTP 409 được đánh dấu fatal và dừng phiên ngay; lỗi khác được retry đến lần cuối rồi hiển thị lỗi và gọi `stopSession(true)`. Nếu hàng đợi FE vượt 100 chunk, code cũng báo buffer quá giới hạn và dừng. Khi stop, FE xóa các chunk còn trong hàng đợi; source không có cơ chế lưu bền vững các chunk chưa gửi.

**Audio chunk** là đơn vị truyền từ FE, mỗi chunk 100 ms. **Speech segment** là đoạn do VAD tạo từ một hoặc nhiều chunk liên tiếp, dựa trên hoạt động speech/silence hoặc giới hạn thời lượng. Một chunk có thể chỉ chứa một phần của segment hoặc đi qua ranh giới segment; hai khái niệm này không đồng nhất.

Điểm không khớp: AI API hiện khai báo `POST /v1/audio/chunks` nhận `AudioChunkRequest` dạng JSON, trong đó `pcm_chunk` là Base64 của đúng 3.200 byte và metadata nằm trong JSON body. BE demo lại chuyển tiếp raw PCM cùng headers. Vì vậy, payload BE→AI hiện không khớp với schema AI API. Ngoài ra, UI gửi một `target_lang`, còn AI request yêu cầu `target_langs` dạng danh sách.

### 5.6.3. Quản lý Session và thứ tự Audio Chunk

AI API giữ các object `Session` trong dictionary `sessions` trong bộ nhớ process. Mỗi session chứa metadata ngôn ngữ, `RealtimeVADRecorder`, queue segment, worker, trạng thái nhận audio và state ordering của chunk.

| Trường | Ý nghĩa và cách dùng trong source |
|---|---|
| `session_id` | ID do caller cung cấp; AI API tạo `Session` khi nhận chunk đầu tiên nếu chưa có session cùng ID. |
| `expected` | ID chunk kế tiếp cần xử lý; khởi tạo bằng 1. |
| `pending` | Dictionary giữ chunk đến trước khi đủ chunk có ID bằng `expected`; mỗi entry giữ digest và raw PCM. |
| `hashes` | `OrderedDict` giữ digest của chunk đã xử lý để nhận diện retry/duplicate; giới hạn bộ nhớ 36.000 digest, xóa entry cũ nhất khi vượt. |
| `gap_since` | Mốc monotonic khi có gap đang chờ; khi pending được giải quyết thì reset và hủy timer gap. |
| `last_activity` | Thời điểm monotonic cập nhật khi chunk đi qua kiểm tra session; được dùng bởi inactivity expiry. |
| `accepting_audio` | Cờ ngừng nhận chunk mới khi session đang kết thúc. |
| `active` | Cờ session còn hoạt động; được kiểm tra khi nhận chunk, queue segment và worker. |
| `segments` | `asyncio.Queue` chứa các segment VAD cùng metadata; mặc định giới hạn theo `MAX_PENDING_SEGMENTS` (20). |
| `worker` | `asyncio.Task` chạy `segment_worker(session)`, xử lý queue tuần tự. |

Khi nhận chunk hợp lệ, AI tính SHA-256 trên raw PCM cộng source/target metadata. Trong `session.lock`, code so sánh `chunk_id` với `expected`:

1. Nếu `chunk_id < expected`, AI so digest với `hashes`. Digest giống nhau trả `duplicate`; khác nhau trả HTTP 409. Nếu digest cũ đã bị loại khỏi `hashes`, response là `duplicate_expired`.
2. Nếu `chunk_id` đã nằm trong `pending`, cùng digest trả `duplicate_buffered`, digest khác trả HTTP 409.
3. Nếu chunk đến trước chunk còn thiếu, AI lưu nó trong `pending`. Nếu độ lệch vượt `MAX_PENDING` hoặc buffer đã đạt giới hạn, AI trả HTTP 409.
4. Khi `expected` có trong `pending`, AI lấy chunk đó, đưa từng frame 320 byte vào `process_frame`, tăng `expected`, rồi tiếp tục lấy các chunk liên tiếp đã chờ.
5. Chunk mới được trả trạng thái `accepted` nếu được xử lý trong vòng lặp trên; nếu vẫn chờ thì trả `buffered`.

Nếu còn chunk pending nhưng thiếu `expected`, AI tạo `gap_expiry`. Mặc định `CHUNK_GAP_TIMEOUT` là 2 giây; nếu hết thời gian mà gap vẫn còn nguyên, `invalidate(session)` đánh dấu session inactive, xóa pending/segment đang giữ, hủy worker và xóa WAV trong thư mục session. Session không có activity bị dọn bởi `inactivity_expiry`, chạy kiểm tra mỗi 30 giây; timeout mặc định `SESSION_TIMEOUT_SECONDS` là 1.800 giây.

Ordering này bảo đảm các chunk được đưa vào VAD theo `chunk_id` tăng dần khi request đến lệch thứ tự. Nó không bảo đảm delivery thành công qua BE/AI hiện tại, vì contract truyền chunk đang lệch như đã nêu ở mục 5.6.2.

### 5.6.4. VAD và phân đoạn âm thanh

`RealtimeVADRecorder` tạo `webrtcvad.Vad(aggressiveness)` và nhận frame PCM. Trong API, chunk 3.200 byte được chia thành 10 frame, mỗi frame 320 byte: 16 kHz × 10 ms × 2 byte/sample, mono. `is_speech` gọi WebRTC VAD để phân loại từng frame. VAD không nhận dạng từ hoặc tạo transcript; nhiệm vụ đó thuộc Whisper ở STT Service.

Khi chưa ở trạng thái speech, `process_frame` duy trì `pre_buffer` với độ dài tối đa 200 ms. Khi gặp frame speech, buffer này được đưa vào đầu segment để giữ âm thanh ngay trước lúc phát hiện tiếng nói. Khi đang trong segment, frame tiếp theo được append; frame speech đặt lại bộ đếm silence, còn frame không speech tăng bộ đếm silence.

Segment kết thúc khi đạt ngưỡng silence hoặc giới hạn segment. Giá trị thực tế của API lấy từ cấu hình: mặc định `VAD_END_SILENCE_MS=500` và `VAD_MAX_SEGMENT_SECONDS=4`. Các hằng số trong recorder gồm pre-roll 200 ms, tối thiểu 300 ms speech và giữ tối đa 100 ms trailing silence. Segment ngắn hơn 300 ms speech bị loại, trừ nhánh continuation sau forced cut được code đánh dấu.

Khi finalize, recorder loại phần trailing silence vượt post-padding, đặt segment ID tăng dần, ghi file `segment_NNN.wav` trong thư mục `segments`, reset state rồi gọi `on_segment(path)`. AI API tạo recorder với `save_merged=False`, nên API không lưu file ghép `speech_only.wav`.

Khi Stop hợp lệ tới AI API, endpoint `POST /api/internal/sessions/{session_id}/stop` yêu cầu header `X-Internal-API-Key` và payload theo `StopSessionRequest`. `finish_session` gọi `finalize_segment()` để chốt phần lời nói cuối chưa kết thúc bằng silence, sau đó đưa sentinel vào queue để worker kết thúc sau khi xử lý các item đứng trước. Nếu session đã inactive, nhánh Stop đánh dấu lỗi và xóa queue. BE demo hiện gọi `/v1/sessions/stop` và không gửi header nội bộ này; do đó cơ chế Stop ở AI chỉ mô tả hành vi khi endpoint nội bộ được gọi đúng contract.

### 5.6.5. Xử lý bất đồng bộ và thứ tự Segment

`on_segment` được gọi sau khi WAV đã được ghi và trạng thái VAD reset. Hàm đưa tuple gồm WAV path, `segment_id`, `start_ms`, `end_ms` và thời điểm enqueue vào `session.segments`. Queue của API có giới hạn 20 segment theo mặc định cấu hình `MAX_PENDING_SEGMENTS`.

Mỗi session tạo một `asyncio.Task` chạy `segment_worker`. Worker lấy item từ queue FIFO và await `process_segment` trước khi lấy item kế tiếp. Do đó, các segment của cùng session được xử lý tuần tự; source không chạy song song nhiều segment trong một worker. Session khác có worker riêng, nhưng không nên suy ra mức concurrency/hiệu năng tổng thể nếu chưa benchmark.

`process_segment` đọc WAV, chuyển PCM int16 sang float32 chia 32768, rồi POST `audio_f32` cùng session/segment ID và language metadata đến STT. AI đặt HTTP timeout 150 giây. STT có timeout 120 giây cho Whisper; request tới Translate cũng đặt timeout 120 giây, còn Translate Service có timeout 120 giây cho inference. Nếu một lời gọi ném lỗi hoặc timeout, `process_segment` ghi log, đặt `processing_failed=True`, xóa WAV trong `finally` và worker tiếp tục vòng lặp nếu session còn active. Khi Stop kết thúc, nếu `processing_failed` đã được đặt, AI không gửi session-complete callback.

Nếu queue segment đầy, `on_segment` đánh dấu processing failure, làm session inactive, xóa pending, cố gắng gửi sentinel và xóa WAV segment hiện tại. Đây là nhánh lỗi; source không có cơ chế phục hồi segment đã bị loại.

Thứ tự segment ở phía AI được giữ bởi một worker tuần tự và `segment_index` tăng theo lúc VAD finalize. Ở phía browser, FE còn có `segmentBuffer`, `seenSegments` và `nextSegment`: duplicate bị bỏ; event đến sớm được buffer; chỉ render khi có segment ID bằng `nextSegment`, rồi tăng ID để xử lý segment kế tiếp. Nếu thiếu một ID, các ID lớn hơn sẽ tiếp tục nằm trong buffer. Source không có cơ chế tự sửa sequence gap ở FE.

### 5.6.6. Callback và cập nhật phụ đề

Sau khi STT trả `status` là `ok` hoặc `unchanged`, AI chỉ tạo callback segment nếu `BE2_BASE_URL` và `INTERNAL_API_KEY` đã được cấu hình. Payload callback AI gồm:

| Trường | Nội dung |
|---|---|
| `segmentId` | ID dạng `seg-001`, `seg-002`, … |
| `sequenceNumber` | Số thứ tự segment trong session |
| `sourceLanguageCode` | Mã ngôn ngữ nguồn từ kết quả STT |
| `text` | Source text sau hiệu chỉnh nếu correction được bật |
| `startMs`, `endMs` | Mốc thời gian segment tương đối từ frame VAD |
| `confidence` | Điểm ước lượng từ Whisper hoặc `null` |
| `translations` | Danh sách `targetLanguageCode` và `translatedText` |

AI gửi callback HTTP tới `/api/internal/sessions/{session_id}/segments`, với header `X-Internal-API-Key` và `Idempotency-Key` bằng `{session_id}:{segment_id}`. Trước khi POST, source ghi payload thành file JSON trong `data/callback_outbox`; gửi tối đa bốn lần với backoff tăng dần, xóa file khi thành công. Implementation Report nêu outbox chưa tự phục hồi/gửi lại sau khi process restart. Nếu callback thất bại sau các lần thử, lỗi được ghi nhận qua `processing_failed`.

BE demo hiện không khai báo route callback đó. Route đang có là `POST /api/subtitles/callback`, nhận schema `Result` gồm `session_id`, `segment_id`, `source_lang`, một `target_lang`, `source_text`, `translated_text`. Schema này khác cả tên trường lẫn cấu trúc `translations` dạng danh sách của AI callback. Vì vậy, callback AI hiện không khớp BE demo.

Nếu `Result` hợp lệ được gửi trực tiếp tới callback BE demo, BE kiểm tra session đang active rồi `INSERT OR IGNORE` vào bảng `subtitles`. Khóa chính là `(session_id, segment_id)`, nên chỉ một row target cho mỗi segment theo schema hiện tại. Khi insert mới, BE đưa dict kết quả vào queue subscriber; nếu insert bị ignore, response là `duplicate` và không phát event lần nữa.

FE mở `EventSource` tới `GET /api/sessions/{session_id}/events?user_id=...`. BE kiểm tra quyền sở hữu demo, phát trước các row đã lưu theo `segment_id`, sau đó chờ queue subscriber và gửi SSE dạng `data: ...\n\n`. Khi 15 giây không có event, BE gửi comment keepalive. FE parse JSON, kiểm tra session đang active và đúng `session_id`, bỏ `segment_id` đã thấy, buffer event rồi render source/target text lên DOM. Handler `eventSource.onerror` chỉ cập nhật thông báo lỗi khi session còn active; code không gọi Stop trong handler này.

Callback HTTP và SSE là hai chặng riêng: callback là AI → BE; SSE là BE → FE. Source có hai cơ chế riêng, nhưng endpoint/schema callback của AI và BE demo hiện không tương thích. Do đó không thể kết luận subtitle thực tế đã đi hết chuỗi này.

### 5.6.7. Sơ đồ luồng xử lý Realtime Subtitle

```mermaid
flowchart TD
    FE["Frontend: getUserMedia"]
    PCM["Resample 16 kHz<br/>encode PCM16LE mono"]
    CHUNK["Gom chunk 3,200 byte<br/>100 ms; chunk_id tăng dần"]
    FEQ["FE chunks queue<br/>flush tuần tự; retry lỗi"]
    BE1["BE Demo /api/audio/chunks<br/>raw PCM + headers"]
    AIIN["AI API /v1/audio/chunks<br/>expects JSON + Base64"]
    ORDER["Session ordering<br/>expected / pending / hashes"]
    VAD["RealtimeVADRecorder<br/>WebRTC VAD, 10 ms frames"]
    SEG["Finalize segment WAV<br/>segment_id tăng dần"]
    Q["Session.segments<br/>async queue"]
    WORKER["segment_worker tuần tự"]
    STT["STT: Whisper<br/>transcript + source language"]
    CORR["Correction tùy chọn"]
    TARGETS["Lặp tuần tự target_langs"]
    SAME{"source_lang = target_lang?"}
    COPY["Dùng lại source_text"]
    TRANS["Translation API / NLLB"]
    CALLBACK["AI HTTP callback<br/>/api/internal/.../segments"]
    BECALL["BE Demo callback<br/>/api/subtitles/callback"]
    DB[("SQLite subtitles")]
    SSE["SSE events endpoint"]
    DISPLAY["FE display buffer<br/>seenSegments / nextSegment"]

    FE --> PCM --> CHUNK --> FEQ --> BE1
    BE1 -.->|"Body raw PCM; AI expects JSON/Base64"| AIIN
    AIIN --> ORDER --> VAD --> SEG --> Q --> WORKER --> STT --> CORR --> TARGETS --> SAME
    SAME -->|"Có"| COPY --> TARGETS
    SAME -->|"Không"| TRANS --> TARGETS
    TARGETS --> CALLBACK
    CALLBACK -.->|"Path/schema không khớp"| BECALL
    BECALL --> DB --> SSE --> DISPLAY
```

### 5.6.8. Nhận xét và đánh giá

Chia audio thành chunk 100 ms cho phép FE gửi dữ liệu liên tục theo đơn vị nhỏ thay vì đợi kết thúc toàn bộ bản ghi. Tách chunk truyền tải khỏi segment VAD cũng cho phép VAD ghép nhiều chunk thành một đoạn nói có ý nghĩa xử lý. Ordering theo `chunk_id`, digest dedup và buffer out-of-order giúp AI phát hiện gửi lặp hoặc dữ liệu đến sai thứ tự trước khi đưa frame vào VAD.

VAD loại các đoạn không đạt ngưỡng speech, giới hạn audio được đưa sang STT và chốt segment khi có khoảng lặng hoặc đạt giới hạn segment. Queue cùng worker tuần tự giúp kết quả segment của một session được xử lý theo thứ tự, nhưng thời gian suy luận STT/dịch có thể làm queue tăng; source có giới hạn queue và khi đầy thì invalidates session thay vì loại bỏ âm thầm rồi tiếp tục.

Callback HTTP và SSE tạo hai ranh giới giao tiếp rõ: AI gửi kết quả đến BE, BE phát sự kiện đến browser. Tuy nhiên, triển khai hiện có những điểm có thể làm luồng thất bại hoặc chậm: FE→BE gửi raw PCM trong khi AI chờ JSON/Base64; BE start gọi route AI không tồn tại trong source hiện tại; callback AI và callback BE demo khác route/schema; Stop route cũng không khớp. Ngoài ra, FE retry request lỗi nhưng buffer của audio chỉ ở bộ nhớ; callback outbox chưa tự phục hồi sau restart; thiếu segment ID ở SSE có thể giữ event sau trong buffer; queue đầy làm session inactive. Đây là giới hạn code/config hiện tại, không phải kết quả benchmark.

Implementation Report đánh dấu BE–AI network integration và browser microphone/SSE E2E là `NOT RUN`. Vì vậy, phần này xác nhận cơ chế được triển khai trong từng module và các contract khai báo, nhưng không khẳng định pipeline FE–BE–AI đã hoạt động end-to-end.

## 6. Benchmark và latency

### 6.1 Số liệu có trong artifact

| Chỉ số | Giá trị ghi nhận | File | Điều kiện và giới hạn |
|---|---:|---|---|
| Whisper inference | `78.211 s` | `data/baseline_results.csv` | Một record, audio `data/19-198-0000.flac`, language `en`; thiếu metadata thiết bị và điều kiện chạy. Script hiện đặt model mặc định `small`, nhưng artifact không ghi model. |
| `asr_inference_seconds` | `78.2109503 s` | `data/pipeline_result.json` | Gần bằng CSV; điều kiện máy/runtime không được lưu kèm. |
| `asr_stage_seconds` | `94.1724417 s` | `data/pipeline_result.json` | Có trong artifact nhưng không phải metric có tên này trong code hiện tại; cần xác định phiên bản tạo file để giải nghĩa chính xác. |
| `translation_stage_seconds` | `56.7479901 s` | `data/pipeline_result.json` | Không có target-specific timing, số lần chạy hoặc cấu hình môi trường. |
| WER/CER | Không có | CSV có `reference` rỗng; script bỏ qua nếu reference trống | Không thể đánh giá độ chính xác nhận dạng từ artifact này. |

Không cộng các giá trị để suy ra tổng latency: chưa chứng minh chúng cùng một lần chạy có cùng mốc đo, cũng chưa xác định phạm vi các stage có chồng lấn hay không.

### 6.2 Metric có trong code nhưng chưa có benchmark tổng hợp

- Local pipeline lưu `queue_wait_seconds`, `asr_inference_seconds`, `translation_stage_seconds`, `processing_seconds` trên caption.
- AI API log `vad_wait_ms`, `queue_wait_ms`, `vad_segment_ms`, `segment_processing_finished elapsed_ms`.
- STT log thời gian inference Whisper theo ms; Translate service log thời gian inference theo ms.
- Chưa thấy artifact đo end-to-end từ lúc thu audio đến khi FE render caption, cũng chưa có percentile như median/p95.
- Implementation Report ghi cần chạy bốn service và browser với microphone/model thật để xác minh latency; mục này chưa chạy.

## 7. Các điểm chưa nhất quán

| STT | Vấn đề | Tài liệu mô tả | Source code hiện có | Ảnh hưởng |
|---:|---|---|---|---|
| 1 | WebSocket hay SSE | Tài liệu có nêu WebSocket hoặc SSE như phương án truyền realtime. | BE demo dùng `StreamingResponse` loại `text/event-stream`; FE dùng `EventSource`. Không thấy WebSocket. | Báo cáo code hiện tại cần gọi là SSE. |
| 2 | AI Start endpoint | Implementation Report liệt kê `POST /v1/sessions/start`. | `api_service.py` không khai báo route đó; mô tả endpoint chunk cho biết chunk đầu tự tạo session. | BE demo start đang gọi endpoint không có trong AI source. |
| 3 | Định dạng chunk BE → AI | README/AI API quy định JSON/Base64. | BE demo forward raw PCM qua headers và `content=raw`; AI endpoint yêu cầu Pydantic JSON body có `pcm_chunk`. | Payload không khớp contract AI. |
| 4 | Stop endpoint | Implementation Report nêu `/v1/sessions/stop`. | AI có `POST /api/internal/sessions/{session_id}/stop`, cần `X-Internal-API-Key` và body alias `sessionId`/`action`. BE demo gọi `/v1/sessions/stop` và không gửi header đó. | Route, schema và cơ chế xác thực không khớp. |
| 5 | Callback endpoint | Tài liệu mô tả AI gửi kết quả về BE. | AI gửi `/api/internal/sessions/{id}/segments` với `segmentId`, `sequenceNumber`, danh sách translations; BE demo chỉ khai báo `/api/subtitles/callback` nhận `Result` một target. | Callback path/schema không khớp. |
| 6 | Target languages | README/AI/STT nhận 1–3 `target_langs`. | FE/BE demo chỉ có `target_lang` đơn. | Không thể mô tả giao diện demo hỗ trợ nhiều target như AI API. |
| 7 | Plan và report | Implementation Plan khảo sát trạng thái cũ; Implementation Report mô tả adapter đã thêm. | Route/payload hiện tại vẫn không thống nhất giữa các module. | Không nên ghép các mô tả thành một kiến trúc end-to-end đã xác minh. |
| 8 | Local pipeline và API | Docs tách pipeline CLI cục bộ và tích hợp. | Hai luồng khác nhau về capture, queue, translation và delivery. | Báo cáo cần nêu rõ phạm vi từng luồng. |

Có source code cho FE, BE demo, AI/VAD, STT và Translate; tests API/unit cũng có. Tuy nhiên, route/payload/callback hiện tại không cho phép xác nhận luồng tích hợp chạy end-to-end. Implementation Report đánh dấu network integration và browser E2E là chưa chạy.

## 8. Nội dung đã đủ căn cứ và thông tin còn thiếu

### Đã đủ căn cứ để viết sau khi chốt phạm vi

- WebRTC VAD, định dạng âm thanh, kích thước frame/chunk và logic đóng segment.
- Quản lý session/chunk ở AI API, queue segment và worker.
- Cách Whisper được gọi và cơ chế `auto` nhận diện ngôn ngữ.
- Bảng mapping `en`/`vi`/`ja` sang mã NLLB.
- Xử lý source=target và văn bản dài.
- Các class Python thực tế, fields/methods và quan hệ `Session`–`RealtimeVADRecorder`.
- Cơ chế SSE trong BE demo và pipeline local độc lập.
- Các số liệu đã lưu trong CSV/JSON cùng giới hạn của phép đo.

### Cần bổ sung hoặc xác nhận

- Luồng tích hợp chuẩn cần mô tả là thiết kế mục tiêu hay source code hiện tại; các contract hiện không khớp.
- Kết quả chạy bốn service và browser E2E, nếu đã thực hiện ngoài repo.
- Máy, CPU/GPU, phiên bản model/checkpoint và điều kiện chạy benchmark.
- Log hoặc kết quả nhiều lần chạy để phân tích latency theo median/p95 và end-to-end.
- Ground-truth/reference transcript để tính WER/CER.
- Source/API contract BE sản phẩm thật nếu báo cáo cần khẳng định tích hợp với backend đó; `backend_demo` là adapter local.

Trong workspace không thấy template hoặc bản báo cáo đồ án hoàn chỉnh, cũng không thấy sơ đồ kiến trúc/class diagram đã xuất thành tài liệu. Tài liệu hiện có gồm README, Implementation Plan, Implementation Report và `docs/luong-xu-ly-hien-tai.md`.

## 9. Tham chiếu source chính

| Nội dung | Tham chiếu |
|---|---|
| AI session và xử lý segment | `src/ai/api_service.py`: `Session`, `on_segment`, `process_segment`, `segment_worker`, `audio_chunk`, `stop_session` |
| VAD | `src/ai/realtime_vad.py`: `RealtimeVADRecorder` |
| STT, auto detect, correction, translation fan-out | `src/stt/stt_service.py`: `SegmentRequest`, `TranscriptionResponse`, `transcribe`, `correct_transcription` |
| NLLB Translate | `src/translation/translate.py`, `src/translation/translate_service.py` |
| BE demo/SSE/SQLite | `src/backend_demo/backend_service.py` |
| Browser capture/display | `src/static/app.js`, `src/static/index.html` |
| Local pipeline | `src/local/pipeline.py` |
| Benchmark artifacts | `data/baseline_results.csv`, `data/pipeline_result.json` |
| Test evidence | `tests/test_api_services.py`, `tests/test_realtime_pipeline.py`, `IMPLEMENTATION_REPORT.md` |

