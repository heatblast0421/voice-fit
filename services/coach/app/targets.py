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
    "moderate": 1.55,   # exercise 3-5 days a week (shown as "Active")
    "active": 1.725,    # hard exercise 6-7 days a week (shown as "Very active")
}

MAX_DEFICIT = 500          # kcal/day, roughly 0.45 kg a week
SURPLUS = 300              # kcal/day for muscle gain
FLOOR = {"female": 1200, "male": 1500, "": 1350}
MIN_HEALTHY_BMI = 18.5
KCAL_PER_KG = 7700         # energy in 1 kg of body weight change
RECOMP_DEFICIT = 250       # kcal/day cap for body recomposition (about 10 % under maintenance)
GOAL_TYPES = ("lose", "gain", "recomp", "maintain")
# Share of the weight change that is fat (the rest is lean mass). Estimates, shown as such in the app.
FAT_SHARE_LOSS = 0.8       # with enough protein and some strength training
FAT_SHARE_GAIN = 0.5
RECOMP_LEAN_GAIN_KG_WEEK = 0.1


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
    bf = _num(profile.get("body_fat_pct"))
    if profile.get("body_fat_pct") not in (None, "") and (bf is None or not 3 <= bf <= 60):
        problems.append("body_fat_pct")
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

    goal_type = str(profile.get("goal_type") or "").lower()
    goal_type = goal_type if goal_type in GOAL_TYPES else ""
    if goal_type in ("recomp", "maintain"):
        goal = weight
    if goal_type == "lose" and goal >= weight - 0.5:
        goal_type = "maintain"          # nothing to lose: the goal weight is not below today's
    if goal_type == "gain" and goal <= weight + 0.5:
        goal = weight                   # lean gain with no weight target: no end date
    if goal_type == "recomp":
        mode = "recomp"
    elif goal_type == "gain":
        mode = "gain"
    elif goal_type == "maintain":
        mode = "maintain"
    elif goal < weight - 0.5:
        mode = "lose"
    elif goal > weight + 0.5:
        mode = "gain"
    else:
        mode = "maintain"

    # No deficit for under-18s, pregnancy or underweight users.
    if mode in ("lose", "recomp") and (age < 18 or "pregnan" in conditions or bmi < MIN_HEALTHY_BMI):
        notes.append("no_deficit_safety")
        mode = "maintain"

    if mode == "lose":
        target = tdee - min(MAX_DEFICIT, tdee * 0.2)
    elif mode == "recomp":
        target = tdee - min(RECOMP_DEFICIT, tdee * 0.1)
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
    elif mode == "recomp":
        protein = 2.0 * weight
    else:
        protein = 1.0 * weight
    protein = max(50, min(180, protein))

    # Expected weekly change, from the real daily gap to maintenance (after the safety floor).
    adjustment = target - tdee
    gap_kg = adjustment * 7 / KCAL_PER_KG
    # Body composition: measured body fat if given, otherwise a BMI-based estimate (Deurenberg).
    bf_given = _num(profile.get("body_fat_pct"))
    sex_flag = {"male": 1.0, "female": 0.0, "": 0.5}[sex]
    bf = bf_given if bf_given is not None else max(5.0, min(55.0, 1.2 * bmi + 0.23 * age - 10.8 * sex_flag - 5.4))
    fat = weight * bf / 100
    lean = weight - fat
    if mode == "lose":
        d_fat, d_lean = gap_kg * FAT_SHARE_LOSS, gap_kg * (1 - FAT_SHARE_LOSS)
    elif mode == "gain":
        d_fat, d_lean = gap_kg * FAT_SHARE_GAIN, gap_kg * (1 - FAT_SHARE_GAIN)
    elif mode == "recomp":
        d_fat, d_lean = gap_kg, RECOMP_LEAN_GAIN_KG_WEEK
    else:
        d_fat = d_lean = 0.0
    weekly_kg = d_fat + d_lean
    bf_next = (fat + d_fat) / (weight + weekly_kg) * 100
    ffmi = lean / (h_m * h_m)

    weeks = None
    if mode in ("lose", "gain") and abs(weekly_kg) > 0.01 and abs(goal - weight) > 0.5:
        weeks = math.ceil(abs(goal - weight) / abs(weekly_kg))

    return {
        "complete": True,
        "mode": mode,
        "goal_type": goal_type or mode,
        "activity": activity if activity in ACTIVITY_FACTORS else "sedentary",
        "activity_factor": factor,
        "target_kcal": int(round(target / 10) * 10),
        "target_protein": int(round(protein)),
        "bmr": int(round(bmr)),
        "tdee": int(round(tdee)),
        "adjustment_kcal": int(round(adjustment)),
        "weekly_change_kg": round(weekly_kg, 2),
        "weekly_change_pct": round(weekly_kg / weight * 100, 2),
        "bf_pct": round(bf, 1),
        "bf_estimated": bf_given is None,
        "bf_change_per_week": round(bf_next - bf, 2),
        "fat_mass_kg": round(fat, 1),
        "lean_mass_kg": round(lean, 1),
        "ffmi": round(ffmi, 1),
        "ffmi_normalized": round(ffmi + 6.1 * (1.8 - h_m), 1),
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
        merged["goal"] = {"lose": "lose_weight", "gain": "gain_weight", "recomp": "body_recomposition",
                          "maintain": "maintain"}[result["mode"]]
    merged["_targets"] = result
    return merged
