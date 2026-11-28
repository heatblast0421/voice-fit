"""Reply-language detection: Hinglish ('hi') or English ('en')."""
from __future__ import annotations

import re

from .nutrition import normalize

_DEVANAGARI = re.compile(r"[ऀ-ॿ]")
_HINDI_WORDS = {
    "kya", "kitna", "kitni", "kitne", "hai", "hain", "hua", "hui", "hue", "mein", "main", "mai",
    "aaj", "kal", "karun", "karu", "karoon", "khaun", "khau", "khaoon", "kha", "loon", "lu",
    "bacha", "bachi", "bache", "baki", "baaki", "mujhe", "mera", "meri", "kaise", "kaisa", "kab",
    "chahiye", "kar", "karna", "karne", "ke", "ki", "ka", "ko", "se", "baad", "pehle", "abhi",
    "khana", "khane", "batao", "bataiye", "bolo", "nahi", "haan", "thoda", "zyada", "kitna",
    "raat", "subah", "dopahar", "sham", "shaam", "chalna", "padega", "sakta", "sakti", "aur",
    "likh", "likho", "karo", "kardo", "kar do", "banao", "sunao", "dijiye", "hoon", "hu", "tha", "thi",
    "wala", "wali", "lun", "kaunsi", "kaunsa", "chahta", "chahti", "jao", "bhool", "mera", "apne",
}


def detect_lang(text: str, default: str = "hi") -> str:
    """'hi' for Hindi/Hinglish (Devanagari or common Roman-Hindi words), else 'en'."""
    if not text or not text.strip():
        return default
    if _DEVANAGARI.search(text):
        return "hi"
    words = normalize(text).split()
    if not words:
        return default
    hindi_hits = sum(1 for w in words if w in _HINDI_WORDS)
    return "hi" if hindi_hits >= 1 and hindi_hits / len(words) >= 0.15 else "en"


def pick(lang: str, hi: str, en: str) -> str:
    return hi if lang == "hi" else en
