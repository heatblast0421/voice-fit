import base64

import httpx
import pytest
from fastapi.testclient import TestClient

from app import tts
from app.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def clean(monkeypatch):
    for key in ("SARVAM_API_KEY", "SARVAM_TTS_MODEL", "SARVAM_SPEAKER_HI", "SARVAM_SPEAKER_EN"):
        monkeypatch.delenv(key, raising=False)
    tts._cache.clear()


class FakeResponse:
    def __init__(self, status=200, body=None):
        self.status_code = status
        self._body = body or {}
        self.text = str(self._body)

    def json(self):
        return self._body


def fake_post(calls, status=200, audios=("ID3fake",)):
    def post(url, json, timeout, headers):
        calls.append({"url": url, "json": json, "headers": headers})
        body = {"request_id": "x", "audios": [base64.b64encode(a.encode()).decode() for a in audios]}
        return FakeResponse(status, body)
    return post


def test_no_key_means_browser_voice():
    assert not tts.available()
    assert tts.synthesize("namaste") is None
    r = client.post("/api/tts", json={"text": "namaste", "lang": "hi"})
    assert r.status_code == 204
    assert client.get("/api/health").json()["tts"] == "browser"


def test_sarvam_request_uses_ritu_on_v4_flash(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    calls = []
    monkeypatch.setattr(tts.httpx, "post", fake_post(calls))
    r = client.post("/api/tts", json={"text": "Aaj 800 calorie hui", "lang": "hi"})
    assert r.status_code == 200 and r.headers["content-type"] == "audio/mpeg"
    assert r.content == b"ID3fake"
    sent = calls[0]
    assert sent["url"] == "https://api.sarvam.ai/text-to-speech"
    assert sent["headers"] == {"api-subscription-key": "test-key"}
    assert sent["json"]["model"] == "bulbul:v4-flash"
    assert sent["json"]["speaker"] == "ritu_hi_conversation"
    assert sent["json"]["language_code"] == "hi-IN"
    assert sent["json"]["output_audio_codec"] == "mp3"
    assert client.get("/api/health").json()["tts"] == "sarvam"


def test_english_uses_english_ritu(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    calls = []
    monkeypatch.setattr(tts.httpx, "post", fake_post(calls))
    tts.synthesize("You have 900 calories left.", "en")
    assert calls[0]["json"]["speaker"] == "ritu_en_edtech" and calls[0]["json"]["language_code"] == "en-IN"


def test_repeated_text_is_cached(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    calls = []
    monkeypatch.setattr(tts.httpx, "post", fake_post(calls))
    assert tts.synthesize("Aapki umar kitni hai?") == tts.synthesize("Aapki umar kitni hai?")
    assert len(calls) == 1


def test_multiple_chunks_are_joined(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    monkeypatch.setattr(tts.httpx, "post", fake_post([], audios=("part1", "part2")))
    assert tts.synthesize("lamba jawab") == b"part1part2"


def test_sarvam_error_falls_back(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "bad-key")
    monkeypatch.setattr(tts.httpx, "post", fake_post([], status=403))
    assert client.post("/api/tts", json={"text": "namaste"}).status_code == 204


def test_network_error_falls_back(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")

    def boom(*a, **k):
        raise httpx.ConnectError("offline")
    monkeypatch.setattr(tts.httpx, "post", boom)
    assert tts.synthesize("namaste") is None


def test_text_is_trimmed(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    calls = []
    monkeypatch.setattr(tts.httpx, "post", fake_post(calls))
    tts.synthesize("a" * 1800)
    assert len(calls[0]["json"]["text"]) == tts.MAX_CHARS
