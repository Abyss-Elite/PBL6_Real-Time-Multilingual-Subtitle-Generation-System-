# BE2 Internal Callback and SSE Contract

BE1 is not part of this repository. These endpoints define the proposed
BE1-to-BE2 contract; BE1 must implement the matching requests before integration.

## Authentication

Send `X-Internal-API-Key` on both internal endpoints. BE2 reads the expected
value from `INTERNAL_API_KEY`. If it is unset, the endpoints fail closed with
HTTP 503. Configure the same secret in BE1 so it can call BE2; keep it in
environment variables rather than hard-coding it. Do not send this key in a
URL or log it.

## Persist a subtitle segment

`POST /api/internal/sessions/{sessionId}/segments`

When BE1 calls this endpoint to save a segment, it sends the following JSON
body to BE2 (`sessionId` is supplied in the URL):

```json
{
  "segmentId": "seg-001",
  "sequenceNumber": 1,
  "text": "Xin chào mọi người",
  "startMs": 0,
  "endMs": 1800,
  "confidence": 0.98,
  "translations": [
    { "targetLanguageCode": "en", "translatedText": "Hello everyone" }
  ]
}
```

The sequence number is the idempotency key within a session. A retry with the
same sequence and identical content returns HTTP 200 with `duplicate: true`;
reusing the sequence for different content returns HTTP 409. The current schema
does not store the caller-provided `segmentId`; BE2 returns its generated
database segment ID. Persisting the external ID requires a confirmed schema
change and a new migration. New segments must arrive contiguously, starting at
sequence 1; an out-of-order callback returns HTTP 409 so BE1 can retry after
the missing earlier segment has been stored.

For a Translation Room with one language, BE1 may send an empty translations
array because no translation is needed. BE2 accepts this only when the
session has no configured target languages. For rooms with two or three
languages, the callback translations must exactly match the session targets.

Created segments return HTTP 201:

```json
{
  "data": {
    "id": "42",
    "sequenceNumber": 1,
    "duplicate": false
  }
}
```

## Complete a session

`POST /api/internal/sessions/{sessionId}/complete`

```json
{ "status": "completed" }
```

The callback is idempotent. It is accepted for active or paused sessions,
updates the status to the existing `completed` enum value, and publishes the
completion event after commit. A session still in `created` or already `failed`
returns HTTP 409.

## Stop lifecycle

`PATCH /api/subtitle-sessions/{sessionId}/stop` does not complete the
database session. The current enum has no `stopping` state, so BE2 responds with
the current status and `completionPending: true`. BE2 first calls BE1's stop
endpoint:

`POST {BE1_BASE_URL}/api/internal/sessions/{sessionId}/stop`

The request uses `X-Internal-API-Key: {BE1_INTERNAL_API_KEY}` and this body:

```json
{ "sessionId": "...", "action": "stop" }
```

BE1 should accept the request with HTTP 202, flush its remaining audio, send
all segment callbacks, and then call the completion callback above.

## Translation Room integration boundary

BE2 creates one Subtitle Session per room participant and stores the participant
mapping on that session. The existing realtime audio contract identifies the
session through `session_id`; BE2 computes `source_lang` and `target_langs`
from the room configuration. BE2 does not assume that BE1 exposes a separate
session-create API.

The repository does not contain BE1 source code, and the existing realtime
contract does not prove that BE1 supports an empty `target_langs` array. BE2
can persist and distribute one-language-room speech recognition results, but
BE1 must confirm support for `target_langs: []` before that room mode is
considered operational. If BE1 does not support it, the BE1 team must add
that support without changing the BE2 callback contract.

## SSE

`GET /api/subtitle-sessions/{sessionId}/events`

Events:

```text
event: connected
data: {"sessionId":"..."}

id: 1
event: subtitle
data: {"id":"42","sequenceNumber":1,"text":"Xin chào","startMs":0,"endMs":1000,"confidence":0.98,"translations":[{"targetLanguageCode":"en","translatedText":"Hello"}]}

event: session-completed
data: {"sessionId":"...","status":"COMPLETED"}
```

Use `Last-Event-ID` with the last subtitle sequence number to recover missed
segments. An `afterSequence` query parameter is available for clients that
cannot set that header. The persisted segment endpoint remains the source of
truth.

## Manual request examples (PowerShell)

```powershell
$headers = @{ "X-Internal-API-Key" = $env:INTERNAL_API_KEY }
$sessionId = "<session-uuid>"

Invoke-RestMethod -Method Post `
  -Uri "http://localhost:3000/api/internal/sessions/$sessionId/segments" `
  -Headers $headers -ContentType "application/json" `
  -Body '{"segmentId":"seg-001","sequenceNumber":1,"text":"Xin chào","startMs":0,"endMs":1000,"confidence":0.98,"translations":[{"targetLanguageCode":"en","translatedText":"Hello"}]}'

# Example BE1 -> BE2 call; replace the host/port with BE2's reachable address.
curl.exe --request POST `
  "http://localhost:4000/api/internal/sessions/$sessionId/segments" `
  --header "X-Internal-API-Key: $env:INTERNAL_API_KEY" `
  --header "Content-Type: application/json" `
  --data-raw '{"segmentId":"seg-001","sequenceNumber":1,"text":"Xin chào","startMs":0,"endMs":1000,"confidence":0.98,"translations":[{"targetLanguageCode":"en","translatedText":"Hello"}]}'

Invoke-RestMethod -Method Post `
  -Uri "http://localhost:3000/api/internal/sessions/$sessionId/complete" `
  -Headers $headers -ContentType "application/json" `
  -Body '{"status":"completed"}'
```

For Postman, create environment variables `baseUrl`, `sessionId`, and
`internalApiKey`. For both internal requests, set the
`X-Internal-API-Key: {{internalApiKey}}` header and use the JSON bodies above.
Create/start a session first, then post segment callbacks in sequence order,
then send the completion callback. To inspect the live SSE stream, use:

```powershell
curl.exe -N "http://localhost:3000/api/subtitle-sessions/$sessionId/events" `
  -H "Last-Event-ID: 0"
```

## Database-backed behavior still to verify

The automated tests in this change cover callback validation, API-key behavior,
publisher ordering/cleanup, and the stop lifecycle using fakes. Transaction
rollback, persistence, duplicate callbacks against PostgreSQL, SSE recovery
against saved rows, and full endpoint probes require a running database and are
not claimed as verified here.

## Live PostgreSQL inspection required before schema changes

Run these read-only checks against the configured database and review the
results with the database owner before changing entity mappings or adding
constraints:

```sql
SELECT table_name, column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN (
    'subtitle_sessions', 'session_target_languages',
    'user_default_target_languages', 'user_settings',
    'transcript_segments', 'segment_translations',
    'session_metrics', 'export_jobs'
  )
ORDER BY table_name, ordinal_position;

SELECT conrelid::regclass AS table_name, conname, contype,
       pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE connamespace = 'public'::regnamespace
  AND conrelid::regclass::text IN (
    'subtitle_sessions', 'session_target_languages',
    'user_default_target_languages', 'user_settings',
    'transcript_segments', 'segment_translations',
    'session_metrics', 'export_jobs'
  )
ORDER BY table_name, conname;

SELECT "sessionId", "sequenceNumber", count(*) AS duplicate_count
FROM transcript_segments
GROUP BY "sessionId", "sequenceNumber"
HAVING count(*) > 1;
```

The initial migration also has camelCase primary-key/scalar columns alongside
snake_case foreign-key columns. Specifically, `subtitle_sessions` has
`sourceLanguageCode`/`source_language_code` and `userId`/`user_id`;
`session_target_languages` and `user_default_target_languages` have camelCase
composite primary-key columns plus snake_case foreign-key columns;
`transcript_segments`, `segment_translations`, `session_metrics`, and
`export_jobs` repeat this scalar/relation pattern; `user_settings` has both
`userId` and `user_id`, and both source-language column variants. The entities
map scalar fields to the camelCase columns and relations to snake_case columns.
Writers that populate only the scalar can leave the FK column null; raw SQL that
populates only the snake_case columns can violate the camelCase `NOT NULL` or
primary-key constraints. The session creation path now sets both scalar and
relation values so new sessions and targets follow the checked-in migration,
but other existing writers still require a schema-aware review.

The configured database could not be queried during this task. Confirm the
live columns, FK/unique constraints, duplicate sequence rows, and migration
history before altering entities or adding a uniqueness migration. Do not run
the initial migration's `down` method: it drops application tables.
