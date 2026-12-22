# Vocabulary notebook

The authenticated `POST /api/vocabulary/analyze` endpoint accepts a selected
term or phrase, transcript context, source/target language codes, and optional
session/segment IDs. BE2 verifies ownership of linked transcript records and
calls an OpenAI-compatible chat completions API. This endpoint returns an
analysis preview and does not save it.

When the user chooses to save, the client posts the same context plus the
returned `analysis` object to `POST /api/vocabulary`. BE2 stores or updates
that user's entry in `vocabulary_entries`.

Configure `VOCABULARY_API_KEY`; `VOCABULARY_API_URL` defaults to the OpenAI
chat completions URL and `VOCABULARY_MODEL` defaults to `gpt-4o-mini`. Keep the
key on BE2 and do not put it in the browser environment. The provider response
must contain a JSON object with `translation`, `definition`, `partOfSpeech`,
`pronunciation`, `exampleSentence`, `collocations`, and `relatedWords`.

Other endpoints:

- `GET /api/vocabulary?q=...` lists the authenticated user's saved entries.
- `PATCH /api/vocabulary/:id` updates the `isMastered` learning status.
- `DELETE /api/vocabulary/:id` removes an entry.

Apply migration `1797000000000-AddVocabularyNotebook` after reviewing the
database migration history. The transcript history, audio result, and live
subtitle views can open the analysis dialog and save its result directly.
