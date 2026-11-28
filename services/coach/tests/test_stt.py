import httpx
import pytest
from fastapi.testclient import TestClient

from app import stt
from app.main import app

client = TestClient(app)
WAV = b"RIFF" + b"\x00" * 40 + b"\x01\x00" * 800


@pytest.fixture(autouse=True)
def clean(monkeypatch):
    for key in ("SARVAM_API_KEY", "SARVAM_STT_MODEL"):
        monkeypatch.delenv(key, raising=False)


class FakeResponse:
    def __init__(self, status=200, body=None):
        self.status_code = status
        self._body = body or {}
        self.text = str(self._body)

    def json(self):
        return self._body


def fake_post(calls, status=200, body=None):
    def post(url, headers, data, files, timeout):
        calls.append({"url": url, "headers": headers, "data": data, "files": files})
        return FakeResponse(status, body if body is not None else
                            {"request_id": "x", "transcript": "आज कितनी कैलोरी बची?", "language_code": "hi-IN"})
    return post


def test_no_key_means_browser_recognition():
    assert not stt.available() and stt.transcribe(WAV) is None
    assert client.post("/api/stt?lang=hi", content=WAV, headers={"content-type": "audio/wav"}).status_code == 204
    assert client.get("/api/health").json()["stt"] == "browser"


def test_saarika_request(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    calls = []
    monkeypatch.setattr(stt.httpx, "post", fake_post(calls))
    r = client.post("/api/stt?lang=hi", content=WAV, headers={"content-type": "audio/wav"})
    assert r.status_code == 200 and r.json() == {"text": "आज कितनी कैलोरी बची?", "lang": "hi"}
    sent = calls[0]
    assert sent["url"] == "https://api.sarvam.ai/speech-to-text"
    assert sent["headers"] == {"api-subscription-key": "test-key"}
    assert sent["data"] == {"model": "saarika:v2.5", "language_code": "hi-IN"}
    name, audio, ctype = sent["files"]["file"]
    assert name == "speech.wav" and audio == WAV and ctype == "audio/wav"
    assert client.get("/api/health").json()["stt"] == "sarvam"


def test_english_toggle(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    calls = []
    monkeypatch.setattr(stt.httpx, "post", fake_post(
        calls, body={"transcript": "How many calories are left?", "language_code": "en-IN"}))
    assert stt.transcribe(WAV, "en") == {"text": "How many calories are left?", "lang": "en"}
    assert calls[0]["data"]["language_code"] == "en-IN"


def test_silence_gives_empty_text(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    monkeypatch.setattr(stt.httpx, "post", fake_post([], body={"transcript": "", "language_code": "hi-IN"}))
    assert client.post("/api/stt", content=WAV).json()["text"] == ""


def test_sarvam_error_falls_back(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "bad")
    monkeypatch.setattr(stt.httpx, "post", fake_post([], status=403))
    assert client.post("/api/stt", content=WAV).status_code == 204


def test_network_error_falls_back(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")

    def boom(*a, **k):
        raise httpx.ConnectError("offline")
    monkeypatch.setattr(stt.httpx, "post", boom)
    assert stt.transcribe(WAV) is None


def test_too_long_audio_rejected(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    calls = []
    monkeypatch.setattr(stt.httpx, "post", fake_post(calls))
    r = client.post("/api/stt", content=b"\x00" * (stt.MAX_BYTES + 1))
    assert r.status_code == 413 and not calls


def test_empty_audio(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    assert client.post("/api/stt", content=b"").status_code == 204
