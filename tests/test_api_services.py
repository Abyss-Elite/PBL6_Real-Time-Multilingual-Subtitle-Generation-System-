import asyncio
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from fastapi.testclient import TestClient

from src.ai import api_service


class ApiSessionFlowTests(unittest.TestCase):
    def setUp(self):
        api_service.sessions.clear()
        api_service.models_ready = True
        self.client = TestClient(api_service.app)

    def tearDown(self):
        for session in list(api_service.sessions.values()):
            asyncio.run(api_service.invalidate(session))
        api_service.sessions.clear()

    def post_chunk(self, chunk_id, audio=None):
        return self.client.post('/v1/audio/chunks', data={
            'session_id': 'test-session', 'chunk_id': str(chunk_id),
            'source_lang': 'vi', 'target_lang': 'en',
        }, files={
            'pcm_chunk': ('chunk.pcm', audio if audio is not None else bytes(3200), 'application/octet-stream')
        })

    def test_out_of_order_chunks_are_released_in_sequence(self):
        self.assertEqual(self.post_chunk(1).json()['status'], 'accepted')
        order=[]
        recorder=api_service.sessions['test-session'].recorder
        original=recorder.process_frame
        def track(frame):
            order.append(frame)
            original(frame)
        recorder.process_frame=track
        self.assertEqual(self.post_chunk(3).json()['status'], 'buffered')
        result=self.post_chunk(2).json()
        self.assertEqual(result['processed_chunk_ids'], [2,3])
        self.assertEqual(len(order), 30)

    def test_duplicate_and_conflicting_chunk(self):
        self.assertEqual(self.post_chunk(1).json()['status'], 'accepted')
        self.assertEqual(self.post_chunk(1).json()['status'], 'duplicate')
        self.assertEqual(self.post_chunk(1, b'\x01'+bytes(3199)).status_code, 409)

    def test_first_chunk_creates_session_automatically(self):
        response = self.post_chunk(1)
        self.assertEqual(response.status_code, 200)
        self.assertIn('test-session', api_service.sessions)
        self.assertEqual(api_service.sessions['test-session'].expected, 2)
        self.assertNotIn('/v1/sessions/start', api_service.app.openapi()['paths'])
        self.assertNotIn('/v1/sessions/stop', api_service.app.openapi()['paths'])

    def test_raw_pcm_length_and_language_metadata_are_validated(self):
        self.assertEqual(self.post_chunk(1, bytes(3199)).status_code, 422)
        self.assertEqual(self.post_chunk(1).status_code,200)
        self.assertEqual(self.post_chunk(2).status_code,200)

    def test_gap_timeout_invalidates_session_and_discards_buffer(self):
        self.assertEqual(self.post_chunk(2).json()['status'], 'buffered')
        session=api_service.sessions['test-session']
        session.gap_since=0.0
        old_timeout=api_service.GAP_TIMEOUT
        api_service.GAP_TIMEOUT=0
        try:
            asyncio.run(api_service.gap_expiry(session,1))
            self.assertFalse(session.active)
            self.assertEqual(session.pending,{})
            self.assertEqual(self.post_chunk(1).status_code,409)
        finally:
            api_service.GAP_TIMEOUT=old_timeout


if __name__ == '__main__':
    unittest.main()
