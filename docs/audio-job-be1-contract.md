# Audio job contract between BE2 and BE1

BE2 decodes every accepted upload using FFmpeg and passes BE1 a canonical WAV
file containing PCM signed 16-bit little-endian, mono, 16,000 Hz audio. The
BE1 request uses `Content-Type: audio/wav`, plus `X-Audio-Codec: pcm_s16le`,
`X-Audio-Sample-Rate: 16000` and `X-Audio-Channels: 1`. This applies to both
uploaded audio and audio extracted from video. Configure `BE1_AUDIO_FILE_URL`
with BE1's endpoint and `BE2_PUBLIC_URL` with an address that BE1 can reach.
The request has these headers:

| Header | Meaning |
| --- | --- |
| `X-Audio-Job-Id` | Audio job UUID; idempotency/correlation key for audio uploads |
| `X-Video-Job-Id` | Video job UUID; set for audio extracted from a video |
| `X-Media-Kind` | `audio` or `video` |
| `X-Session-Id` | BE2 subtitle session UUID used for segment callbacks |
| `X-Source-Language` | ISO language code or `auto` |
| `X-Target-Languages` | Comma separated ISO language codes |
| `X-Callback-Url` | POST completed session callback after all segments are flushed |
| `X-Failure-Callback-Url` | POST failure status callback |
| `X-Progress-Callback-Url` | POST `{ "progressPercent": 35 }` while processing (0–99) |

BE1 should accept the upload with a 2xx response and process it asynchronously.
For each recognized segment, POST to
`/api/internal/sessions/{sessionId}/segments` using `X-Internal-API-Key`:

```json
{
  "segmentId": "segment-1",
  "sequenceNumber": 1,
  "text": "Recognized source text",
  "startMs": 0,
  "endMs": 1800,
  "confidence": 0.98,
  "speakerLabel": "Speaker 1",
  "translations": [
    { "targetLanguageCode": "vi", "translatedText": "Văn bản đã dịch" },
    { "targetLanguageCode": "ja", "translatedText": "翻訳された文章" }
  ]
}
```

Segments must use contiguous sequence numbers starting at 1. After all segment
callbacks succeed, POST `{ "status": "completed" }` to the supplied callback
URL with the same internal API key. On a terminal processing failure, POST
`{ "errorCode": "...", "errorMessage": "..." }` to the failure callback URL.
Segment translations support up to 20 distinct target languages.

BE1 should return 2xx after accepting the upload; a timeout or non-2xx response
marks the job failed in BE2. BE1 must retry callbacks after transient errors.
The internal key is configured as `INTERNAL_API_KEY` in BE2 and must be shared
with BE1 through its secret configuration. It is never included in callback URLs.

The browser may upload WAV, MP3, M4A or FLAC; video uploads may use MP4, MOV,
MKV or WebM. BE2 uses FFmpeg to normalize/extract the audio before dispatch.
Configure the executable using `FFMPEG_PATH`. The UI caps duration at 2 hours;
BE2 can override the upload size cap with `MEDIA_MAX_UPLOAD_BYTES`.
