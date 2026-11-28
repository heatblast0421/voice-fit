"""Text-to-speech with Sarvam AI (Bulbul v4 flash, Ritu voice).

The browser asks /api/tts for an MP3 of each reply. If no Sarvam key is set,
or Sarvam fails, the endpoint says so and the browser falls back to its own
speechSynthesis voice. The key stays on the server.
"""
from __future__ import annotations

import base64
import logging
import os
from collections import OrderedDict

import httpx

log = logging.getLogger("bolofit.tts")

SARVAM_URL = "https://api.sarvam.ai/text-to-speech"
MAX_CHARS = 1000          # Sarvam allows 2500; our replies are far shorter
CACHE_SIZE = 64           # onboarding questions and refusals repeat a lot

_cache: OrderedDict[tuple, bytes] = OrderedDict()


def settings() -> dict:
    return {
        "api_key": os.getenv("SARVAM_API_KEY", "").strip(),
        "model": os.getenv("SARVAM_TTS_MODEL", "").strip() or "bulbul:v4-flash",
        # v4-flash speakers are persona ids: plain "ritu" only exists on bulbul:v3.
        "speaker_hi": os.getenv("SARVAM_SPEAKER_HI", "").strip() or "ritu_hi_conversation",
        "speaker_en": os.getenv("SARVAM_SPEAKER_EN", "").strip() or "ritu_en_edtech",
    }


def available() -> bool:
    return bool(settings()["api_key"])


def synthesize(text: str, lang: str = "hi") -> bytes | None:
    """Return MP3 bytes for the text, or None if TTS is off or the call fails."""
    s = settings()
    text = (text or "").strip()[:MAX_CHARS]
    if not s["api_key"] or not text:
        return None
    lang = "en" if lang == "en" else "hi"
    speaker = s["speaker_en"] if lang == "en" else s["speaker_hi"]
    key = (text, lang, s["model"], speaker)
    if key in _cache:
        _cache.move_to_end(key)
        return _cache[key]

    payload = {
        "text": text,
        "language_code": "en-IN" if lang == "en" else "hi-IN",
        "model": s["model"],
        "speaker": speaker,
        "pace": 1.0,
        "output_audio_codec": "mp3",
        "speech_sample_rate": 24000,
        "enable_preprocessing": True,  # reads numbers like 800 naturally
    }
    try:
        resp = httpx.post(SARVAM_URL, json=payload, timeout=15.0,
                          headers={"api-subscription-key": s["api_key"]})
        if resp.status_code != 200:
            log.warning("Sarvam TTS error %s: %s", resp.status_code, resp.text[:300])
            return None
        audios = resp.json().get("audios") or []
        if not audios:
            return None
        audio = b"".join(base64.b64decode(a) for a in audios)  # MP3 frames concatenate
    except (httpx.HTTPError, ValueError) as e:
        log.warning("Sarvam TTS failed: %s", e)
        return None

    _cache[key] = audio
    if len(_cache) > CACHE_SIZE:
        _cache.popitem(last=False)
    return audio
