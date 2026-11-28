"""Daily calorie and protein targets from the user's own details.

Mifflin-St Jeor BMR x activity factor = maintenance (TDEE), then adjusted for the
goal weight with hard safety limits. The app never asks the user to type a
calorie target.
"""
from __future__ import annotations

import math

ACTIVITY_FACTORS = {
    "sedentary": 1.2,   # desk job, little exercise
    "light": 1.375,     # light exercise 1-3 days a week
    "moderate": 1.55,   # exercise 3-5 days a week
    "active": 1.725,    # hard exercise 6-7 days a week
}

MAX_DEFICIT = 500          # kcal/day, roughly 0.45 kg a week
SURPLUS = 300              # kcal/day for muscle gain
FLOOR = {"female": 1200, "male": 1500, "": 1350}
MIN_HEALTHY_BMI = 18.5
LOSS_PER_WEEK_KG = 0.45    # what a 500 kcal/day deficit gives
GAIN_PER_WEEK_KG = 0.25


def _num(v) -> float | None:
    try:
        f = float(v)
        return f if math.isfinite(f) else None
    except (TypeError, ValueError):
        return None


def validate(profile: dict) -> list[str]:
    """Missing or out-of-range fields, as short field names."""
    problems = []
    checks = {
        "age": (10, 100),
        "height_cm": (100, 230),
        "weight_kg": (25, 250),
    }
    for field, (lo, hi) in checks.items():
        v = _num(profile.get(field))
        if v is None or not lo <= v <= hi:
            problems.append(field)
    g = _num(profile.get("goal_weight_kg"))
    if profile.get("goal_weight_kg") not in (None, "") and (g is None or not 25 <= g <= 250):
        problems.append("goal_weight_kg")
    return problems


def compute(profile: dict) -> dict:
    """Return targets plus the working, or {'complete': False, 'missing': [...]}."""
    missing = validate(profile)
    if missing:
        return {"complete": False, "missing": missing}

    age = _num(profile["age"])
    height = _num(profile["height_cm"])
    weight = _num(profile["weight_kg"])
    goal = _num(profile.get("goal_weight_kg")) or weight
    sex = str(profile.get("sex") or "").lower()
    sex = sex if sex in ("male", "female") else ""
    activity = str(profile.get("activity") or "sedentary").lower()
    factor = ACTIVITY_FACTORS.get(activity, 1.2)
    conditions = " ".join(str(c).lower() for c in profile.get("conditions") or [])
    notes: list[str] = []

    # Mifflin-St Jeor. Unknown sex: average of the male and female constants.
    sex_const = {"male": 5, "female": -161, "": -78}[sex]
    bmr = 10 * weight + 6.25 * height - 5 * age + sex_const
    tdee = bmr * factor

    h_m = height / 100
    bmi = weight / (h_m * h_m)
    min_healthy_weight = math.ceil(MIN_HEALTHY_BMI * h_m * h_m)

    # Safety: never aim below a healthy BMI.
    if goal < min_healthy_weight:
        notes.append("goal_below_healthy_bmi")
        goal = max(min_healthy_weight, min(goal, weight)) if weight >= min_healthy_weight else weight

    if goal < weight - 0.5:
        mode = "lose"
    elif goal > weight + 0.5:
        mode = "gain"
    else:
        mode = "maintain"

    # No deficit for under-18s, pregnancy or underweight users.
    if mode == "lose" and (age < 18 or "pregnan" in conditions or bmi < MIN_HEALTHY_BMI):
        notes.append("no_deficit_safety")
        mode = "maintain"

    if mode == "lose":
        target = tdee - min(MAX_DEFICIT, tdee * 0.2)
    elif mode == "gain":
        target = tdee + SURPLUS
    else:
        target = tdee

    floor = FLOOR[sex]
    if target < floor:
        target = floor
        notes.append("raised_to_floor")

    # Protein: g per kg, against a sensible reference weight.
    if mode == "lose":
        protein = 1.2 * min(weight, max(goal, min_healthy_weight))
    elif mode == "gain":
        protein = 1.6 * weight
    else:
        protein = 1.0 * weight
    protein = max(50, min(180, protein))

    weeks = None
    if mode == "lose":
        weeks = math.ceil((weight - goal) / LOSS_PER_WEEK_KG)
    elif mode == "gain":
        weeks = math.ceil((goal - weight) / GAIN_PER_WEEK_KG)

    return {
        "complete": True,
        "mode": mode,
        "target_kcal": int(round(target / 10) * 10),
        "target_protein": int(round(protein)),
        "bmr": int(round(bmr)),
        "tdee": int(round(tdee)),
        "bmi": round(bmi, 1),
        "goal_weight_kg": round(goal, 1),
        "weeks_to_goal": weeks,
        "notes": notes,
    }


def apply(profile: dict) -> dict:
    """Profile with computed targets filled in (client-sent targets are ignored when details are complete)."""
    result = compute(profile)
    merged = dict(profile)
    if result["complete"]:
        merged["target_kcal"] = result["target_kcal"]
        merged["target_protein"] = result["target_protein"]
        merged["goal"] = {"lose": "lose_weight", "gain": "gain_weight", "maintain": "maintain"}[result["mode"]]
    merged["_targets"] = result
    return merged
