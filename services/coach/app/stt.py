"""Speech-to-text with Sarvam AI (Saarika v2.5).

The browser records the mic as a 16 kHz mono WAV and posts it to /api/stt.
We forward it to Sarvam and return the transcript (Hindi comes back in
Devanagari, which the coach and onboarding parsers already understand).
If no key is set or Sarvam fails, the browser falls back to Chrome's own
speech recognition, or asks the user to type.
"""
from __future__ import annotations

import logging
import os

import httpx

log = logging.getLogger("bolofit.stt")

SARVAM_URL = "https://api.sarvam.ai/speech-to-text"
MAX_BYTES = 2_000_000   # about 60 s of 16 kHz 16-bit mono; the browser stops at 25 s


def settings() -> dict:
    return {
        "api_key": os.getenv("SARVAM_API_KEY", "").strip(),
        "model": os.getenv("SARVAM_STT_MODEL", "").strip() or "saarika:v2.5",
    }


def available() -> bool:
    return bool(settings()["api_key"])


def transcribe(audio: bytes, lang: str = "hi", content_type: str = "audio/wav") -> dict | None:
    """Return {'text': str, 'lang': 'hi'|'en'} or None if STT is off or the call fails.

    An empty 'text' means Sarvam heard no speech.
    """
    s = settings()
    if not s["api_key"] or not audio or len(audio) > MAX_BYTES:
        return None
    language_code = "en-IN" if lang == "en" else "hi-IN"  # hi-IN also handles Hinglish
    ext = "webm" if "webm" in content_type else "wav"
    try:
        resp = httpx.post(
            SARVAM_URL,
            headers={"api-subscription-key": s["api_key"]},
            data={"model": s["model"], "language_code": language_code},
            files={"file": (f"speech.{ext}", audio, content_type)},
            timeout=20.0,
        )
        if resp.status_code != 200:
            log.warning("Sarvam STT error %s: %s", resp.status_code, resp.text[:300])
            return None
        body = resp.json()
    except (httpx.HTTPError, ValueError) as e:
        log.warning("Sarvam STT failed: %s", e)
        return None
    text = str(body.get("transcript") or "").strip()
    detected = str(body.get("language_code") or language_code)
    return {"text": text, "lang": "en" if detected.startswith("en") else "hi"}
