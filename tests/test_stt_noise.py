import unittest
from unittest.mock import AsyncMock, Mock, patch

import httpx
import numpy as np

from src.stt import stt_service as stt


def request(audio):
    return stt.SegmentRequest(
        session_id="mic", segment_id=1, source_lang="vi", target_langs=["ja"],
        audio_f32=audio.tolist(),
    )


class NoiseFilterTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.model = self.enterContext(patch.object(stt, "model"))
        self.correct = self.enterContext(patch.object(stt, "correct_transcription"))
        self.client = self.enterContext(patch.object(stt.httpx, "AsyncClient"))
        self.enterContext(patch.object(stt, "MIN_SPEECH_DBFS", -55))
        self.enterContext(patch.object(stt, "NO_SPEECH_THRESHOLD", 0.6))

    def assert_empty(self, result):
        response = stt.TranscriptionResponse(**result)
        self.assertEqual(response.status, "empty")
        self.assertEqual(response.source_text, "")
        self.assertEqual(response.raw_source_text, "")
        self.assertFalse(response.correction_applied)
        self.assertEqual(response.translations, [])
        self.correct.assert_not_awaited()
        self.client.assert_not_called()

    async def test_noise_does_not_reach_whisper(self):
        noise = np.random.default_rng(42).normal(0, 0.02, 58240)
        for audio in (np.zeros(58080), np.full(16000, 0.01), noise, noise * 10, noise[:100]):
            with self.subTest(samples=len(audio), peak=np.max(audio)):
                self.assert_empty(await stt.transcribe(request(audio)))
        self.model.transcribe.assert_not_called()

    async def test_whisper_no_speech_overrides_high_token_confidence(self):
        self.model.transcribe.return_value = {
            "text": "Hãy subscribe cho kênh Ghiền Mì Gõ",
            "segments": [{"no_speech_prob": 0.865, "avg_logprob": -0.32}],
        }
        audio = np.sin(2 * np.pi * 200 * np.arange(8000) / 16000) * 0.02
        self.assert_empty(await stt.transcribe(request(audio)))
        self.model.transcribe.assert_called_once()

    async def test_short_voiced_interval_in_noise_is_not_blacklisted(self):
        audio = np.random.default_rng(19).normal(0, 0.01, 58240)
        audio[8000:14400] += 0.04 * np.sin(2 * np.pi * 180 * np.arange(6400) / 16000)
        text = "Hãy subscribe cho kênh Ghiền Mì Gõ"
        self.model.transcribe.return_value = {
            "text": text, "segments": [{"no_speech_prob": 0.1}],
        }
        self.correct.return_value = text
        client = self.client.return_value.__aenter__.return_value
        client.post = AsyncMock(return_value=Mock(json=lambda: {"translated_text": "字幕"}))
        result = await stt.transcribe(request(audio))
        self.assertEqual(result["status"], "ok")
        self.assertEqual(result["source_text"], text)
        self.correct.assert_awaited_once()
        client.post.assert_awaited_once()


class CorrectionQuotaTests(unittest.IsolatedAsyncioTestCase):
    async def test_gemini_quota_pauses_other_sessions_without_waiting(self):
        response = httpx.Response(429, json=[{"error": {
            "code": 429, "message": "Quota exceeded",
            "details": [{"retryDelay": "71984.1s"}],
        }}])
        with (
            patch.object(stt, "CORRECTION_ENABLED", True),
            patch.object(stt, "CORRECTION_MIN_INTERVAL", 0),
            patch.object(stt, "last_correction_request_at", 0),
            patch.object(stt, "correction_resume_at", 0),
            patch.object(stt.httpx, "AsyncClient") as factory,
        ):
            client = factory.return_value.__aenter__.return_value
            client.post = AsyncMock(return_value=response)
            start = stt.time.monotonic()
            self.assertEqual(await stt.correct_transcription("Xin chào", "vi", "a", 1), "Xin chào")
            self.assertGreaterEqual(stt.correction_resume_at, start + 71984)
            self.assertEqual(await stt.correct_transcription("Chào bạn", "vi", "b", 1), "Chào bạn")
            client.post.assert_awaited_once()
