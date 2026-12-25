# Audio job contract between FE, BE2 and BE1

The browser uploads the original audio or video file to BE2. BE2 uses FFmpeg
to decode audio files and extract the audio track from videos, then converts
the result to mono PCM signed Int16 little-endian at 16 kHz. The WAV header is
removed before chunking.

BE2 sends sequential JSON requests to BE1's `POST /v1/audio/chunks` endpoint.
Each `pcm_chunk` is Base64 encoding of exactly 3,200 raw PCM bytes (100 ms),
with no WAV header. The last partial chunk is zero-padded to 3,200 bytes.

```json
{
  "session_id": "session_001",
  "chunk_id": 1,
  "source_lang": "vi",
  "target_langs": ["en", "ja"],
  "pcm_chunk": "<Base64 of 3200 raw PCM bytes>"
}
```

`source_lang` is an ISO language code or `auto`. `target_langs` contains one
to twenty distinct ISO language codes. `chunk_id` starts at 1 and increments
for each chunk. BE1 should return a 2xx response for each accepted chunk. Once
all chunks are accepted, BE2 calls
`POST /api/internal/sessions/{sessionId}/stop` with `X-Internal-API-Key` so
BE1 can flush remaining recognition results and complete the session.

For each recognized segment, BE1 posts to
`/api/internal/sessions/{sessionId}/segments` using `X-Internal-API-Key`:

```json
{
  "segmentId": "segment-1",
  "sequenceNumber": 1,
  "sourceLanguageCode": "vi",
  "text": "Recognized source text",
  "startMs": 0,
  "endMs": 1800,
  "confidence": 0.98,
  "speakerLabel": "Speaker 1",
  "translations": [
    { "targetLanguageCode": "en", "translatedText": "Translated text" },
    { "targetLanguageCode": "ja", "translatedText": "翻訳された文章" }
  ]
}
```

When `source_lang` was `auto`, BE1 must include the detected language code in
`sourceLanguageCode` when it can identify the source language. BE2 persists this
code on the transcript session; target languages come from the session
configuration supplied with the audio chunks.

Segments must use contiguous sequence numbers starting at 1. After all segment
callbacks succeed, BE1 posts `{ "status": "completed" }` to
`/api/internal/sessions/{sessionId}/complete`. For a terminal processing
failure, BE1 posts `{ "errorCode": "...", "errorMessage": "..." }` to the
session failure callback. BE1 must retry callbacks after transient errors.

Configure `BE1_BASE_URL` and `BE1_INTERNAL_API_KEY` in BE2. Set
`BE1_AUDIO_CHUNK_URL` only when the chunk endpoint is hosted at a different
URL; otherwise BE2 uses `${BE1_BASE_URL}/v1/audio/chunks`. FE accepts WAV, MP3,
M4A and FLAC audio, and MP4, MOV, MKV and WebM video. Configure FFmpeg using
`FFMPEG_PATH`. The default upload cap is 50 MB and BE2 caps decoded media
duration at 2 hours; `MEDIA_MAX_UPLOAD_BYTES` overrides the size cap.
