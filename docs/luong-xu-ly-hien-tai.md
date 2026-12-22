# Luồng nhận diện và dịch phụ đề hiện tại

## 1. Tổng quan

Hệ thống thu âm từ microphone, nhận diện giọng nói và dịch phụ đề theo từng đoạn trong lúc chương trình đang chạy.

Luồng xử lý hiện tại:

```text
Khởi động chương trình
    → Tải Whisper và model dịch
    → Khởi tạo VAD và worker xử lý phụ đề
    → Mở microphone

Microphone → VAD → Lưu WAV từng đoạn → Hàng đợi
                                          ↓
                               Whisper nhận diện giọng nói
                                          ↓
                              Hiển thị văn bản nguồn
                                          ↓
                             Dịch sang hai ngôn ngữ còn lại
                                          ↓
                        Hiển thị từng bản dịch khi hoàn tất
                                          ↓
                                 Lưu kết quả của đoạn
```

Microphone tiếp tục thu âm trong lúc worker nhận diện và dịch các đoạn trước đó. Mỗi đoạn được xử lý theo thứ tự trong hàng đợi.

Pipeline Python cục bộ vẫn có thể chạy từ terminal. Ngoài ra repo hiện có demo tích hợp local gồm FE web, BE adapter SQLite/SSE, AI VAD API, STT API và Translate API. Demo này chưa kết nối với backend sản phẩm bên ngoài và chưa có authentication thật.

> **Phạm vi mô tả:** Mục 2–9 ghi lại pipeline Python cục bộ ban đầu. Mục 10 mô tả contract trên máy AI: FE POST JSON tới AI/VAD; AI gọi STT/Translate rồi POST kết quả tới BE. FE và BE chạy ở máy khác.

Đối chiếu hiện trạng với thiết kế tích hợp đã thống nhất:

| Nội dung | Pipeline Python hiện tại | Thiết kế tích hợp cần triển khai |
|---|---|---|
| Nguồn âm thanh | Python trực tiếp thu microphone | FE POST Raw PCM Int16 little-endian, 16.000 Hz, mono; mỗi chunk 100 ms, 3.200 byte đến API VAD |
| Thông tin phiên | Thư mục theo thời điểm chạy | FE gửi `session_id` và `chunk_id` cho từng gói audio; VAD tạo `segment_id` cho từng đoạn nói và giữ thông tin phiên/đoạn xuyên suốt các bước |
| Ngôn ngữ đích | Dịch sang hai ngôn ngữ còn lại trong `en`, `vi`, `ja` | Dịch theo 1–3 ngôn ngữ trong `target_langs` do FE gửi |
| Gọi các thành phần | Worker gọi model và hàm trong Python | VAD gọi API Speech-to-Text; Speech-to-Text gọi API Translate |
| Trả kết quả | In terminal và lưu file | AI POST kết quả nhận diện và bản dịch về BE |
| Hiển thị | Văn bản nguồn xuất hiện trước, rồi từng bản dịch | BE chuyển kết quả về FE qua WebSocket hoặc SSE; nguồn và bản dịch được gửi cùng một kết quả sau khi dịch xong |
| Kết thúc audio | Ctrl+C dừng thu rồi xử lý nốt hàng đợi | FE chỉ gửi audio JSON; gửi silence để VAD đóng đoạn cuối. AI tự dọn phiên sau SESSION_TIMEOUT_SECONDS, không có API Stop |

Các mục 2–9 mô tả pipeline Python cục bộ. Mục 10 mô tả hợp đồng và luồng của demo tích hợp được triển khai trong repo.

## 2. Khởi động và tải model

Người dùng chạy `src/local/pipeline.py`, có thể cấu hình microphone, model Whisper, ngôn ngữ nguồn và thiết bị chạy từng model.

Ví dụ, chạy từ thư mục gốc dự án:

```powershell
.\.venv\Scripts\Activate.ps1
python -m src.tools.audio.list_devices
python -m src.local.pipeline --device 1
```

Thay `1` bằng mã microphone thực tế. Nếu bỏ `--device`, chương trình sử dụng microphone mặc định của hệ thống.

Trước khi mở microphone, chương trình thực hiện:

1. Tải model Whisper; mặc định là `small`.
2. Tải tokenizer và model dịch từ `models/checkpoint-7500`.
3. Tạo thư mục riêng cho lần chạy tại `data/vad/<phiên>/`.
4. Khởi tạo hàng đợi, VAD và một worker xử lý phụ đề.

Hai model được giữ trong bộ nhớ và dùng lại cho các đoạn tiếp theo trong cùng lần chạy. Việc tải sẵn model không loại bỏ thời gian suy luận của từng đoạn. Khi kết thúc chương trình và chạy lại, các model được tải lại vào bộ nhớ.

Thư mục phiên được đặt tên theo thời điểm khởi tạo. Kết quả JSON hiện chưa có trường `session_id` riêng và chương trình chưa quản lý nhiều phiên người dùng đồng thời.

## 3. Thu âm và VAD tách đoạn có giọng nói

`RealtimeVADRecorder` thu âm trực tiếp từ microphone bằng `sounddevice`, sau đó dùng WebRTC VAD để xác định các frame có giọng nói.

Định dạng âm thanh đang sử dụng:

- Tần số lấy mẫu: **16.000 Hz**.
- Số kênh: **mono**.
- Dữ liệu: **PCM int16**.
- Thời lượng mỗi frame: **10 ms**.

Theo cấu hình mặc định của pipeline:

- Ngừng nói khoảng **700 ms**: kết thúc đoạn và chuyển sang xử lý.
- Nói liên tục: cắt đoạn khi đạt khoảng **8 giây**.
- Giữ bộ đệm trước lời nói khoảng **200 ms** và phần im lặng cuối đoạn tối đa **100 ms**.
- Loại bỏ đoạn có tổng thời lượng frame được VAD nhận diện là tiếng nói dưới **300 ms**, ngoại trừ phần tiếp nối ngắn ngay sau một lần cắt cưỡng bức.
- Âm thanh chỉ có im lặng không tạo đoạn để nhận diện.

Frame 10 ms, đệm trước 200 ms, đuôi im lặng 100 ms và ngưỡng tiếng nói 300 ms là các hằng số trong `src/ai/realtime_vad.py`, được VAD sử dụng trực tiếp; `pipeline.py` không truyền lại các giá trị này. Hai mốc 700 ms và 8 giây được lấy từ cấu hình CLI rồi truyền vào VAD qua `end_silence_ms` và `max_segment_seconds`.

Ngoại lệ cho phần tiếp nối sau cắt cưỡng bức đã có trong code: nếu frame gây cắt và frame ngay sau đó đều được nhận diện là tiếng nói, đoạn mới được đánh dấu bằng `segment_continues_speech`. Khi hoàn tất, đoạn tiếp nối này được phép lưu dù có dưới 300 ms tiếng nói. Nếu frame ngay sau lần cắt là im lặng, ngoại lệ này không được giữ lại cho một đoạn nói xuất hiện muộn hơn.

Các mốc 700 ms và 8 giây có thể thay đổi bằng `--end-silence-ms` và `--max-segment-seconds`. Ngưỡng cắt theo thời lượng dựa trên tổng số frame đang đệm, bao gồm cả pre-roll và im lặng nằm trong đoạn, đồng thời yêu cầu ít nhất 300 ms tiếng nói. Thời lượng WAV sau khi cắt bớt im lặng có thể ngắn hơn mốc đó.

Ranh giới đoạn dựa trên ngắt giọng hoặc giới hạn thời lượng, không bảo đảm trùng với một câu hoàn chỉnh về ngữ nghĩa. Cắt cưỡng bức có thể nằm giữa một từ hoặc câu. Việc cắt đoạn theo giới hạn thời lượng có thể làm mất ngữ cảnh giữa hai đoạn, ảnh hưởng đến độ chính xác nhận diện và bản dịch. Whisper hiện được gọi với `condition_on_previous_text=False`; pipeline chưa có cơ chế chuyển văn bản hoặc ngữ cảnh audio của đoạn trước sang đoạn sau để bù cho ranh giới cắt này.

Mỗi đoạn hợp lệ được lưu vào `data/vad/<phiên>/segments/` với tên tăng dần như `segment_001.wav`, `segment_002.wav`.

## 4. Đưa đoạn nói vào hàng đợi

Sau khi ghi xong và đóng file WAV, VAD gọi callback `on_segment`. Callback đưa đường dẫn file và thời điểm xếp hàng vào hàng đợi xử lý phụ đề.

VAD không trực tiếp chạy Whisper hoặc model dịch. Việc nhận diện và dịch do worker riêng thực hiện, để luồng thu âm tiếp tục nhận âm thanh.

Worker lấy từng đoạn theo thứ tự FIFO. Với mỗi đoạn, worker thực hiện xong nhận diện và dịch rồi mới lấy đoạn tiếp theo. Hai ngôn ngữ đích cũng được dịch lần lượt trong cùng worker.

Sau khi thêm đoạn, callback kiểm tra `pending.qsize() >= 3` để in cảnh báo phụ đề đang bị trễ. Con số này chỉ đếm các đoạn còn trong hàng đợi, không tính đoạn worker đã lấy ra và đang nhận diện hoặc dịch. Vì worker có thể lấy đoạn đồng thời với callback, đây là số lượng quan sát tại thời điểm kiểm tra, có thể thay đổi ngay sau đó.

Hàng đợi đoạn nói `pending` chưa giới hạn số đoạn và chưa tự bỏ các đoạn cũ khi xử lý chậm. Hàng đợi frame audio của VAD là một hàng đợi khác, có giới hạn 300 frame; nếu đầy, callback audio bỏ frame mới và in cảnh báo.

## 5. Whisper nhận diện giọng nói

Worker đọc WAV bằng thư viện `wave`, chuyển dữ liệu PCM int16 thành mảng `float32` rồi truyền trực tiếp cho Whisper. Nhánh xử lý này không cần gọi tiến trình `ffmpeg` để đọc từng WAV do VAD tạo ra.

Whisper nhận diện bằng chế độ `transcribe`, tạo văn bản nguồn và thông tin ngôn ngữ. Đây là bước chuyển giọng nói thành văn bản; việc dịch được thực hiện ở bước sau.

Ngôn ngữ nguồn có thể cấu hình bằng `--source-lang`:

- `auto`: Whisper tự xác định ngôn ngữ cho từng đoạn; đây là mặc định.
- `en`, `vi`, `ja`: cố định ngôn ngữ nguồn theo lựa chọn của người dùng.

Không có model nhận diện ngôn ngữ riêng trong pipeline; khi dùng `auto`, Whisper đảm nhiệm việc này.

Nếu kết quả rỗng, đoạn được ghi nhận với trạng thái `empty` và không tiếp tục dịch. Nếu ngôn ngữ được nhận diện nằm ngoài `en`, `vi`, `ja`, đoạn được ghi nhận với trạng thái `unsupported_language` và không tiếp tục dịch.

Với đoạn có văn bản và ngôn ngữ được hỗ trợ, chương trình hiển thị văn bản nguồn trong terminal ngay sau bước nhận diện, trước khi chờ dịch.

## 6. Dịch văn bản

Worker gọi `translate_long_text()` trong `src/translation/translate.py`, sử dụng model dịch đã được tải khi khởi động.

Các ngôn ngữ đang được hỗ trợ là tiếng Anh (`en`), tiếng Việt (`vi`) và tiếng Nhật (`ja`). Mỗi đoạn được dịch sang **hai ngôn ngữ còn lại**:

| Ngôn ngữ nguồn | Ngôn ngữ đích |
|---|---|
| Tiếng Anh | Tiếng Việt và tiếng Nhật |
| Tiếng Việt | Tiếng Anh và tiếng Nhật |
| Tiếng Nhật | Tiếng Anh và tiếng Việt |

Pipeline hiện chưa có tùy chọn chọn riêng một ngôn ngữ đích.

Ngưỡng **256 token là giới hạn do code ứng dụng đặt ra**: `translate()` từ chối đầu vào dài hơn ngưỡng này, còn `translate_long_text()` chia văn bản thành các phần có độ dài token hóa không vượt ngưỡng rồi dịch và ghép kết quả. Đây không phải giá trị `model_max_length` của tokenizer; file `models/checkpoint-7500/tokenizer_config.json` hiện đặt giá trị đó là **1.024**.

Các lời gọi tokenizer không tắt `add_special_tokens`, nên số token được đếm có bao gồm token đặc biệt. Kiểm tra tokenizer cục bộ của checkpoint cho thấy bộ xử lý thêm hai token đặc biệt. Vì vậy, ngưỡng 256 không có nghĩa là 256 token nội dung cộng thêm token đặc biệt. Tham số `max_new_tokens=256` ở bước sinh bản dịch là một giới hạn đầu ra riêng.

Mỗi bản dịch được in ra terminal ngay khi bản dịch đó hoàn tất. Chương trình không đợi dịch xong cả hai ngôn ngữ mới hiển thị bản dịch đầu tiên.

## 7. Hiển thị và lưu kết quả

Với một đoạn xử lý thành công, thứ tự hiển thị là:

1. Mã đoạn và văn bản nguồn sau khi Whisper nhận diện xong.
2. Bản dịch thứ nhất sau khi dịch xong ngôn ngữ đích thứ nhất.
3. Bản dịch thứ hai sau khi dịch xong ngôn ngữ đích thứ hai.

Sau khi xử lý đoạn, worker lưu một bản ghi kết quả. Các trường chính gồm:

| Trường | Nội dung |
|---|---|
| `segment` | Tên đoạn, ví dụ `segment_001` |
| `audio` | Đường dẫn WAV của đoạn |
| `source_language` | Ngôn ngữ nguồn |
| `source_text` | Văn bản được nhận diện |
| `translations` | Các bản dịch, ánh xạ theo mã ngôn ngữ đích |
| `status` | `ok`, `empty`, `unsupported_language` hoặc `error` |

Bản ghi còn có thông tin thời lượng audio, thời gian chờ hàng đợi và thời gian xử lý của các bước đã thực hiện. Khi xử lý lỗi, bản ghi có thêm trường `error`; các bản dịch đã hoàn tất trước lỗi có thể vẫn được giữ lại.

Kết quả được lưu tại:

- `data/vad/<phiên>/subtitles.jsonl`: các bản ghi của phiên, mỗi dòng là một đối tượng JSON.
- `data/pipeline_result.json`: bản ghi của đoạn vừa xử lý gần nhất, bao gồm cả đoạn rỗng hoặc lỗi nếu có.

Lời gọi `save_caption()` nằm sau phần xử lý các trạng thái `ok`, `empty`, `unsupported_language` và `error`, nên chương trình cố gắng lưu mọi trạng thái này. Việc cập nhật file chỉ được bảo đảm khi ghi file thành công và tiến trình không bị ngắt giữa chừng. JSONL được ghi trước, sau đó file JSON mới được thay thế qua file tạm; nếu bước ghi JSON lỗi, JSONL có thể đã có bản ghi mới trong khi `pipeline_result.json` vẫn giữ kết quả trước đó. Lỗi lưu được in ra terminal, chưa có cơ chế thử lại.

File kết quả của một đoạn được ghi sau khi kết thúc xử lý đoạn đó; việc hiển thị trong terminal diễn ra sớm hơn theo từng bước. Chương trình hiện chưa gửi kết quả đến BE hoặc giao diện FE, chưa có giao diện overlay và chưa cập nhật phụ đề theo từng từ đang nói.

## 8. Dừng chương trình

Người dùng nhấn **Ctrl+C** để yêu cầu dừng thu âm.

Theo luồng hiện tại, chương trình:

1. Dừng vòng lặp thu và đóng microphone.
2. Xử lý các frame đã thu còn nằm trong hàng đợi audio.
3. Hoàn tất và đưa đoạn đang nói vào hàng đợi phụ đề nếu đoạn đó hợp lệ.
4. Gửi tín hiệu kết thúc vào cuối hàng đợi phụ đề.
5. Chờ worker nhận diện, dịch và lưu nốt các đoạn đã được xếp hàng.
6. Kết thúc sau khi worker xử lý xong.

Vì vậy, phụ đề có thể tiếp tục xuất hiện sau lần nhấn Ctrl+C đầu tiên. Thao tác này không hủy ngay tác vụ đang chạy hoặc xóa các đoạn đang chờ.

Trước khi gọi `worker.join()`, chương trình khôi phục handler SIGINT trước đó. Khi chạy CLI với handler mặc định, Ctrl+C tiếp theo trong lúc chờ có thể phát sinh `KeyboardInterrupt` ở luồng chính và làm thoát việc chờ. Nếu vẫn đang trong giai đoạn thu hoặc xả frame với handler dừng thu còn được cài, nhấn thêm Ctrl+C chỉ yêu cầu dừng thu lần nữa.

Worker được tạo với `daemon=True`, nhưng không có tín hiệu hủy riêng cho tác vụ nhận diện hoặc dịch. Ctrl+C lần hai không trực tiếp hủy tác vụ trong worker; worker vẫn có thể xử lý hoặc ghi kết quả cho đến khi tiến trình thực sự kết thúc. Luồng daemon không giữ tiến trình sống khi chỉ còn các luồng daemon; các tác vụ đang chạy có thể bị kết thúc đột ngột khi tiến trình thoát và các đoạn chưa hoàn tất có thể chưa được lưu. Vì vậy, hành vi này không đáp ứng yêu cầu Stop là vô hiệu hóa phiên và chặn ngay kết quả đến muộn của thiết kế tích hợp.

Pipeline không ghép toàn bộ âm thanh thành `speech_only.wav` khi kết thúc phiên; các WAV riêng của từng đoạn đã được lưu trong thư mục phiên.

## 9. Nguyên tắc và giới hạn hiện tại

- Mỗi lần chạy tạo một thư mục phiên riêng; tên đoạn tăng dần trong phiên. Trường nhận diện đoạn trong JSON là `segment`, chưa có cặp trường `session_id` và `segment_id` như trong thiết kế API.
- Whisper và model dịch được tải trước khi mở microphone, sau đó dùng lại trong suốt lần chạy.
- Thu âm/VAD và xử lý phụ đề chạy độc lập; worker nhận diện và dịch các đoạn theo thứ tự.
- Một đoạn gặp lỗi đọc audio, nhận diện hoặc dịch được ghi nhận lỗi; worker tiếp tục xử lý các đoạn sau. Lỗi lưu file được thông báo riêng trong terminal.
- Chưa có cơ chế gửi kết quả qua mạng, xác nhận tiếp nhận, gửi lại hoặc chống trùng phía BE.
- Sau yêu cầu dừng thông thường, chương trình xử lý nốt hàng đợi.
- Thiết kế tích hợp yêu cầu Stop vô hiệu hóa phiên và không phát thêm phụ đề. Cần triển khai quản lý trạng thái phiên, loại bỏ hàng đợi và kiểm tra trạng thái trước khi gửi, nhận hoặc hiển thị kết quả; việc ngắt chờ worker bằng Ctrl+C không thay thế được cơ chế này.
- Độ trễ gồm thời gian chờ ngắt giọng, chờ hàng đợi, nhận diện và dịch. Tải model từ đầu giúp tránh tải lại giữa các đoạn nhưng không bảo đảm xử lý đủ nhanh để theo kịp giọng nói.
- Đây là luồng phụ đề theo đoạn khi đang thu âm. Tốc độ thực tế phụ thuộc thiết bị và cấu hình model; nếu worker xử lý chậm hơn tốc độ nói, độ trễ sẽ tăng.

## 10. Quy ước tích hợp: FE POST audio trực tiếp tới AI

Phần này quy định hành vi cần triển khai cho luồng API FE → VAD → Speech-to-Text → Translate → BE → FE.

### 10.1. Định dạng âm thanh FE gửi đến API VAD

| Thuộc tính | Giá trị đã chốt |
|---|---|
| Format | Raw PCM |
| Sample format | Signed 16-bit (Int16) |
| Sample rate | 16.000 Hz |
| Channels | 1 (Mono) |
| Byte order | Little-endian |
| Chunk duration | 100 ms |
| Số mẫu mỗi chunk | 1.600 mẫu |
| Chunk size | 3.200 byte dữ liệu audio |

Cách tính: `16.000 mẫu/giây × 0,1 giây × 1 kênh × 2 byte/mẫu = 3.200 byte`.

FE phải chuyển âm thanh về đúng cấu hình này trước khi gửi. Dữ liệu audio là các byte PCM thô, không có header WAV và không phải dữ liệu âm thanh nén. Kích thước 3.200 byte chỉ tính phần audio, không tính metadata hoặc phần bao của request HTTP.

Mỗi chunk gửi bằng `application/json` với các field sau:

| Field | Kiểu | Ví dụ |
|---|---|---|
| session_id | string | session_001 |
| chunk_id | integer | 1 |
| source_lang | string | vi |
| target_langs | array[string] | ["en", "ja"] |
| pcm_chunk | string | Base64 của Raw PCM đúng 3.200 byte |

Sau khi giải mã Base64, `pcm_chunk` chứa audio Raw PCM Int16LE, 16 kHz mono, không có WAV header. `target_langs` có từ 1 đến 3 mã ngôn ngữ khác nhau trong `en`, `vi`, `ja`. Các field đều nằm trong JSON body; request không dùng các header X-Session-ID, X-Chunk-ID, X-Source-Lang hoặc X-Target-Lang.

**Quy tắc cấp `chunk_id` tại FE:**

- `chunk_id` là số nguyên dương, bắt đầu từ `1` và tăng thêm `1` cho mỗi chunk âm thanh mới trong phiên, theo đúng thứ tự thu âm.
- FE cấp ID trước khi gửi request. Thứ tự ID không phụ thuộc thứ tự request hoàn tất hoặc thứ tự AI nhận request.
- Khi gửi lại cùng một chunk, FE giữ nguyên `session_id`, `chunk_id`, dữ liệu audio và metadata; không cấp ID mới cho lần gửi lại.
- Khóa xác định duy nhất một chunk là cặp **(`session_id`, `chunk_id`)**. Các phiên khác nhau có bộ đếm chunk độc lập.

**Quy tắc tiếp nhận tại AI:**

1. Kiểm tra phiên còn hoạt động trước khi tiếp nhận chunk. AI duy trì riêng cho từng phiên bộ đệm sắp xếp và ID tiếp theo đang chờ, ban đầu là `1`.
2. Nếu chunk có đúng ID đang chờ, đưa audio vào VAD rồi tiếp tục lấy các chunk liên tiếp đã có trong bộ đệm. Chỉ chuyển các chunk sang VAD theo đúng thứ tự ID, mỗi chunk một lần.
3. Nếu chunk có ID lớn hơn ID đang chờ, lưu vào bộ đệm và ghi nhận các ID còn thiếu. Không ghép thẳng chunk đến sau vào audio trước đó khi còn khoảng trống chưa được giải quyết.
4. Nếu cùng cặp (`session_id`, `chunk_id`) đã nằm trong bộ đệm hoặc đã được xử lý, bỏ lần gửi trùng và không đưa lại vào VAD. Nếu cùng khóa nhưng dữ liệu audio hoặc metadata khác nhau, báo lỗi xung đột thay vì ghi đè.
5. Việc kiểm tra trùng, cập nhật bộ đệm và cập nhật ID tiếp theo phải được đồng bộ theo phiên để các request POST đồng thời không làm xử lý trùng hoặc đảo thứ tự.

Ví dụ: nếu AI nhận các chunk theo thứ tự `1, 3, 2, 2`, audio đưa vào VAD phải theo thứ tự `1, 2, 3`. Chunk `3` chờ trong bộ đệm đến khi có `2`; lần gửi `2` còn lại bị loại vì trùng.

`chunk_id` giúp phát hiện khoảng trống nhưng không tự khôi phục audio bị thiếu. Chính sách của API được triển khai như sau: AI giữ tối đa **50 chunk** đang chờ; từ khi phát hiện ID thiếu, AI chờ tối đa **2 giây** để FE gửi lại. Nếu hết hạn, AI đánh dấu phiên không còn hoạt động, xóa bộ đệm chunk và trả HTTP **409** cho request đến sau; FE phải khởi tạo phiên mới. API không nối audio qua khoảng trống bị thiếu.

**Phân biệt `chunk_id` và `segment_id`:**

| Trường | Thành phần cấp | Đối tượng được định danh | Mục đích |
|---|---|---|---|
| `chunk_id` | FE | Một gói audio 100 ms gửi đến API VAD | Sắp xếp audio, bỏ gói trùng và phát hiện gói thiếu trong phiên |
| `segment_id` | VAD | Một đoạn nói hợp lệ được tách từ luồng audio | Theo dõi đoạn qua Speech-to-Text, Translate, BE và FE; sắp xếp và chống trùng kết quả phụ đề |

Hai trường dùng bộ đếm độc lập trong từng phiên và không có quan hệ một-một. Một đoạn nói có thể được tạo từ nhiều chunk; ranh giới đoạn nói có thể nằm giữa một chunk. VAD cấp `segment_id` tăng dần khi hoàn tất đoạn nói, không dùng `chunk_id` thay cho `segment_id`.

**Chunk truyền tải 100 ms khác với frame VAD 10 ms.** Để dùng logic VAD hiện tại, phía AI chia mỗi chunk 3.200 byte thành **10 frame**, mỗi frame **320 byte**, rồi lần lượt đưa vào VAD. Không đưa nguyên chunk 100 ms vào hàm xử lý một frame 10 ms. Ranh giới chunk từ FE không phải ranh giới kết thúc câu nói; VAD tiếp tục ghép và tách đoạn theo khoảng im lặng hoặc giới hạn thời lượng.

API nhận chunk tại POST /v1/audio/chunks bằng `application/json`. Body gồm session_id, chunk_id, source_lang, target_langs và pcm_chunk là Base64 của đúng 3.200 byte Raw PCM. `target_langs` nhận từ 1 đến 3 ngôn ngữ trong en, vi, ja. `accepted` nghĩa là chunk đã đưa vào VAD theo thứ tự; `buffered` nghĩa là chunk đang đợi ID còn thiếu; `duplicate` và `duplicate_buffered` là lần gửi lặp cùng dữ liệu. ID đã xử lý nhưng quá cũ để còn nằm trong bộ nhớ hash trả `duplicate_expired`.

Khi gặp `chunk_id` thiếu, request POST nhận chunk ở phía sau vẫn trả `buffered` để FE tiếp tục gửi và có thể lấp khoảng trống. AI có giới hạn bộ đệm 50 chunk và bộ theo dõi hết hạn 2 giây cho mỗi gap. Nếu hết hạn, phiên bị vô hiệu hóa và worker bị yêu cầu dừng; FE phải bắt đầu phiên mới.

### 10.2. Phiên tự khởi tạo từ chunk đầu tiên

FE gọi trực tiếp một endpoint audio; không cần API Start hoặc Stop.

FE --POST /v1/audio/chunks--> AI/VAD
AI/VAD --> STT --> External text correction --> Translate
AI --POST kết quả + X-Internal-API-Key--> BE2

FE tạo session_id duy nhất cho mỗi luồng audio. Mỗi request JSON chứa session_id, chunk_id, source_lang, target_langs và pcm_chunk (Base64). Danh sách target_langs được giữ nguyên trong toàn bộ session; AI dịch từng đoạn sang từng ngôn ngữ trong danh sách rồi gửi tất cả bản dịch trong mảng translations tới BE. Chunk đầu tiên tự khởi tạo phiên AI; chunk_id bắt đầu từ 1, tăng dần và được giữ nguyên khi retry. Nếu request đến lệch thứ tự, AI đệm chunk sau cho đến khi nhận được ID còn thiếu.

Để VAD phát đoạn nói cuối, FE tiếp tục gửi ít nhất 5 chunk im lặng sau khi người nói ngừng (mặc định 500 ms, cấu hình bằng `VAD_END_SILENCE_MS`). Đoạn nói liên tục được cắt tối đa sau 6 giây (cấu hình bằng `VAD_MAX_SEGMENT_SECONDS`). Phiên được tự dọn sau khoảng không hoạt động SESSION_TIMEOUT_SECONDS; không có request Stop riêng. Khi bắt đầu luồng mới, FE phải tạo session_id mới.

AI POST tới `{BE2_BASE_URL}/api/v1/internal/sessions/{session_id}/segments` với header `X-Internal-API-Key` có cùng giá trị `INTERNAL_API_KEY` đã cấu hình ở BE2, `Content-Type: application/json`, và payload:

```json
{
  "segmentId": "seg-001",
  "sequenceNumber": 1,
  "text": "Xin chào mọi người",
  "startMs": 0,
  "endMs": 1800,
  "confidence": 0.98,
  "translations": [
    { "targetLanguageCode": "en", "translatedText": "Hello everyone" },
    { "targetLanguageCode": "ja", "translatedText": "皆さん、こんにちは" }
  ]
}
```

Trước khi dịch, STT gửi transcript và mã ngôn ngữ tới API hiệu chỉnh bên ngoài. API chỉ sửa chính tả, dấu câu và lỗi ngữ pháp rõ ràng, không dịch hoặc thêm ý. `raw_source_text` giữ nguyên kết quả Whisper để đối chiếu; `source_text` là câu đã hiệu chỉnh và được dùng cho Translate cũng như trường `text` trong callback BE. Nếu API hiệu chỉnh lỗi hoặc hết 15 giây, STT ghi log và dùng transcript gốc.

`segmentId` được tạo theo dạng `seg-{segment_id:03d}`; `sequenceNumber` là thứ tự đoạn trong phiên. `startMs`/`endMs` là thời điểm tương đối tính từ đầu audio session, lấy theo frame VAD. `confidence` là exp(avg_logprob) có trọng số từ Whisper, một điểm ước lượng chứ không phải xác suất đã hiệu chuẩn. `translations` có một phần tử cho mỗi ngôn ngữ trong `target_langs`.
