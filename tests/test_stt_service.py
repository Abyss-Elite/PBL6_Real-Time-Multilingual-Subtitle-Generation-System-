import unittest
from unittest.mock import patch

from src.stt import stt_service


class FakeResponse:
    def __init__(self, status_code, content=None):
        self.status_code = status_code
        self._content = content or {}
        self.headers = {}
        self.text = str(self._content)
        self.is_error = status_code >= 400

    def json(self):
        return self._content

    def raise_for_status(self):
        raise RuntimeError(f"HTTP {self.status_code}")


class FakeAsyncClient:
    def __init__(self, responses):
        self.responses = iter(responses)
        self.calls = 0

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        return None

    async def post(self, *args, **kwargs):
        self.calls += 1
        return next(self.responses)


class TranscriptionCorrectionRetryTests(unittest.IsolatedAsyncioTestCase):
    async def test_retries_transient_503_and_returns_corrected_text(self):
        client = FakeAsyncClient([
            FakeResponse(503, {"error": {"message": "temporarily unavailable"}}),
            FakeResponse(200, {"choices": [{"message": {"content": "Xin chào các bạn."}}]}),
        ])
        with (
            patch.object(stt_service.httpx, "AsyncClient", return_value=client),
            patch.object(stt_service, "CORRECTION_MIN_INTERVAL", 0),
            patch.object(stt_service, "CORRECTION_MAX_RETRIES", 1),
        ):
            corrected = await stt_service.correct_transcription("Xin chao cac ban", "vi", "s", 1)

        self.assertEqual(corrected, "Xin chào các bạn.")
        self.assertEqual(client.calls, 2)

    async def test_returns_raw_text_when_transient_errors_exhaust_retries(self):
        client = FakeAsyncClient([
            FakeResponse(503, {"error": {"message": "temporarily unavailable"}}),
            FakeResponse(503, {"error": {"message": "still unavailable"}}),
        ])
        with (
            patch.object(stt_service.httpx, "AsyncClient", return_value=client),
            patch.object(stt_service, "CORRECTION_MIN_INTERVAL", 0),
            patch.object(stt_service, "CORRECTION_MAX_RETRIES", 1),
        ):
            corrected = await stt_service.correct_transcription("Xin chao cac ban", "vi", "s", 2)

        self.assertEqual(corrected, "Xin chao cac ban")
        self.assertEqual(client.calls, 2)


if __name__ == "__main__":
    unittest.main()
