# Vocabulary notebook

The authenticated `POST /api/vocabulary/analyze` endpoint accepts a selected
term or phrase, transcript context, source/target language codes, and optional
session/segment IDs. BE2 verifies ownership of linked transcript records,
calls an OpenAI-compatible chat completions API, and stores the structured
analysis in `vocabulary_entries`.

Configure `VOCABULARY_API_KEY`; `VOCABULARY_API_URL` defaults to the OpenAI
chat completions URL and `VOCABULARY_MODEL` defaults to `gpt-4o-mini`. Keep the
key on BE2 and do not put it in the browser environment. The provider response
must contain a JSON object with `translation`, `definition`, `partOfSpeech`,
`pronunciation`, `exampleSentence`, `collocations`, and `relatedWords`.

Other endpoints:

- `GET /api/vocabulary?q=...` lists the authenticated user's saved entries.
- `PATCH /api/vocabulary/:id` updates personal `notes`.
- `DELETE /api/vocabulary/:id` removes an entry.

Apply migration `1797000000000-AddVocabularyNotebook` after reviewing the
database migration history. The transcript history, audio result, and live
subtitle views can open the analysis dialog and save its result directly.
