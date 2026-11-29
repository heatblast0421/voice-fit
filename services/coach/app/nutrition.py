"""Food lookup, daily totals and exercise math.

Every number the coach speaks is calculated here, never by the LLM.
"""
from __future__ import annotations

import json
import math
import re
import unicodedata
from datetime import datetime
from pathlib import Path

from . import foodsource

DATA_DIR = Path(__file__).resolve().parent.parent / "data"

MEAL_IDEAS: list[dict] = json.loads((DATA_DIR / "meal-ideas.json").read_text("utf-8"))["ideas"]

# MET values, approximate (Compendium of Physical Activities).
ACTIVITIES: dict[str, dict] = {
    "walk_slow": {"en": "slow walk", "hi": "halki walk", "met": 3.0},
    "walk_brisk": {"en": "brisk walk", "hi": "tez walk", "met": 4.3},
    "cycling": {"en": "cycling", "hi": "cycling", "met": 6.8},
    "jogging": {"en": "jogging", "hi": "jogging", "met": 7.0},
    "skipping": {"en": "skipping rope", "hi": "rassi kood", "met": 8.8},
    "yoga": {"en": "yoga", "hi": "yoga", "met": 2.5},
    "stairs": {"en": "climbing stairs", "hi": "seedhiyan chadhna", "met": 4.0},
}

MAX_SESSION_MINUTES = 45  # never suggest more than this in one go
DEFAULT_WEIGHT_KG = 65.0

NUMBER_WORDS = {
    "ek": 1, "one": 1, "एक": 1, "aadha": 0.5, "aadhi": 0.5, "half": 0.5, "आधा": 0.5, "आधी": 0.5,
    "do": 2, "two": 2, "दो": 2, "teen": 3, "three": 3, "तीन": 3,
    "char": 4, "chaar": 4, "four": 4, "चार": 4, "paanch": 5, "panch": 5, "five": 5,
    "पांच": 5, "पाँच": 5, "chhe": 6, "six": 6, "छह": 6,
}


def normalize(text: str) -> str:
    """Lowercase, drop punctuation, keep letters (incl. Devanagari vowel signs) and digits."""
    text = unicodedata.normalize("NFC", str(text or "")).lower()
    out = []
    for ch in text:
        cat = unicodedata.category(ch)
        if cat[0] in ("L", "M", "N") or ch == ".":
            out.append(ch)
        else:
            out.append(" ")
    text = "".join(out).replace("।", " ").replace("॥", " ")
    text = re.sub(r"(?<!\d)\.|\.(?!\d)", " ", text)  # keep dots only inside numbers
    return re.sub(r"\s+", " ", text).strip()


def _is_letter(ch: str) -> bool:
    return unicodedata.category(ch)[0] in ("L", "M")


def contains_term(haystack: str, term: str) -> int:
    """Index of `term` as a whole word in `haystack`, or -1. Works for Devanagari too."""
    start = 0
    while True:
        i = haystack.find(term, start)
        if i == -1:
            return -1
        before_ok = i == 0 or not _is_letter(haystack[i - 1])
        j = i + len(term)
        after_ok = j == len(haystack) or not _is_letter(haystack[j])
        if before_ok and after_ok:
            return i
        start = i + 1


_alias_cache: tuple = (None, [])


def _aliases() -> list[tuple[str, dict]]:
    """Longest alias first so "masala dosa" wins over "dosa". Rebuilt only when the food list changes."""
    global _alias_cache
    foods = foodsource.foods()
    if _alias_cache[0] is not foods:
        _alias_cache = (foods, sorted(((normalize(a), f) for f in foods for a in f["aliases"]),
                                      key=lambda x: len(x[0]), reverse=True))
    return _alias_cache[1]


def find_foods(text: str) -> list[dict]:
    """All known foods mentioned in `text`, in the order spoken.

    Returns [{"food": {...}, "alias": str, "qty": float}].
    """
    t = normalize(text)
    masked = t
    found: list[tuple[int, dict]] = []
    seen: set[str] = set()
    for alias, food in _aliases():
        if food["id"] in seen or not alias:
            continue
        i = contains_term(masked, alias)
        if i != -1:
            seen.add(food["id"])
            found.append((i, {"food": food, "alias": alias, "qty": quantity_before(t, i)}))
            masked = masked[:i] + " " * len(alias) + masked[i + len(alias):]
    found.sort(key=lambda x: x[0])
    return [f for _, f in found]


def quantity_before(normalized_text: str, index: int) -> float:
    """Quantity spoken just before a food: 'do samose', '3 roti', 'एक समोसा'."""
    words = normalized_text[:index].split()
    if not words:
        return 1
    last = words[-1]
    if re.fullmatch(r"\d+(\.\d+)?", last):
        return min(float(last), 20)
    return NUMBER_WORDS.get(last, 1)


def find_food(text: str) -> dict | None:
    foods = find_foods(text)
    return foods[0] if foods else None


def day_totals(meals: list[dict] | None) -> dict:
    """Totals for today's meals (shared data contract, see CONTRACT.md)."""
    kcal = protein = carbs = fat = 0.0
    for meal in meals or []:
        for item in meal.get("items") or []:
            kcal += _num(item.get("kcal"))
            protein += _num(item.get("protein"))
            carbs += _num(item.get("carbs"))
            fat += _num(item.get("fat"))
    return {
        "kcal": round(kcal),
        "protein": round(protein),
        "carbs": round(carbs),
        "fat": round(fat),
        "meal_count": len(meals or []),
    }


def meal_kcal(meal: dict | None) -> int:
    return round(sum(_num(i.get("kcal")) for i in (meal or {}).get("items") or []))


def last_meal(meals: list[dict] | None) -> dict | None:
    dated = [m for m in meals or [] if _parse_time(m.get("time"))]
    if not dated:
        return None
    return max(dated, key=lambda m: _parse_time(m["time"]))


def minutes_since(meal: dict | None, now: datetime) -> float | None:
    t = _parse_time((meal or {}).get("time"))
    if not t:
        return None
    if t.tzinfo and not now.tzinfo:
        t = t.replace(tzinfo=None)
    elif now.tzinfo and not t.tzinfo:
        now = now.replace(tzinfo=None)
    return (now - t).total_seconds() / 60


def weight_of(profile: dict | None) -> float:
    w = _num((profile or {}).get("weight_kg"))
    return w if 25 <= w <= 250 else DEFAULT_WEIGHT_KG


def minutes_to_burn(kcal: float, met: float, weight_kg: float) -> int:
    """kcal = MET x kg x hours  ->  minutes = kcal / (MET x kg) x 60."""
    return max(1, math.ceil(kcal / (met * weight_kg) * 60))


def kcal_burned(minutes: float, met: float, weight_kg: float) -> int:
    return round(met * weight_kg * minutes / 60)


_ACTIVITY_PATTERNS = [
    (r"(jog|jogging|daud|daudna|running|\brun\b|दौड़)", "jogging"),
    (r"(cycl|cycle|saikil|साइकिल)", "cycling"),
    (r"(skip|rassi|रस्सी)", "skipping"),
    (r"(yoga|योग)", "yoga"),
    (r"(stairs|seedhi|sidhi|सीढ़)", "stairs"),
    (r"(walk|chalna|chalun|chalu|chal ke|tehel|टहल|चलना|चलूं|वॉक)", "walk_brisk"),
]


def find_activity(text: str) -> str | None:
    t = normalize(text)
    for pattern, activity_id in _ACTIVITY_PATTERNS:
        if re.search(pattern, t):
            return activity_id
    return None


def meal_slot(now: datetime) -> str:
    h = now.hour
    if 5 <= h < 11:
        return "breakfast"
    if 11 <= h < 16:
        return "lunch"
    if 16 <= h < 19:
        return "snack"
    return "dinner"


def suggest_meals(remaining_kcal: float, protein_gap: float, diet: str = "veg",
                  jain: bool = False, slot: str | None = None, limit: int = 3) -> list[dict]:
    """Meal ideas that fit what is left today and the user's diet."""
    allowed = {"veg": {"veg"}, "egg": {"veg", "egg"}, "nonveg": {"veg", "egg", "nonveg"}}.get(diet, {"veg"})
    pool = [m for m in MEAL_IDEAS if m["diet"] in allowed and (not jain or m["jain"])]
    for_slot = [m for m in pool if not slot or slot in m["slots"]]
    if len(for_slot) >= 2:
        pool = for_slot

    fits = [m for m in pool if m["kcal"] <= max(remaining_kcal, 0)]
    if not fits:
        # Nothing fits: offer the lightest options. Never "skip the meal".
        return sorted(pool, key=lambda m: m["kcal"])[:limit]
    if protein_gap >= 15:
        fits.sort(key=lambda m: (-m["protein"], -m["kcal"]))
    else:
        fits.sort(key=lambda m: -m["kcal"])
    return fits[:limit]


def _num(v) -> float:
    try:
        return float(v)
    except (TypeError, ValueError):
        return 0.0


def _parse_time(value) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None
