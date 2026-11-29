"""Functions the AI calls for every number it speaks.

The AI understands the question and writes the reply; these functions do the
arithmetic, so totals, remaining calories and exercise minutes are always exact.
"""
from __future__ import annotations

import json

from . import intents
from . import nutrition as n

TOOL_SPECS = [
    {
        "type": "function",
        "function": {
            "name": "get_today_status",
            "description": (
                "Today's calorie and protein targets, what the user has eaten so far, what is left, "
                "the meals logged with how long ago each was, the local time, and the user's profile "
                "(weight, goal weight, goal mode, diet, health conditions). Call this for any question "
                "about the user's day, targets, progress or goals."
            ),
            "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "lookup_food",
            "description": (
                "Calories, protein, carbs and fat for a food from the app's Indian food table, for a given "
                "quantity in the food's unit (piece, katori, plate, glass, cup, scoop...). Use this before "
                "stating calories of any food."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "food": {"type": "string", "description": "Food name as the user said it, e.g. 'samosa', 'roti', 'paneer bhurji'"},
                    "quantity": {"type": "number", "description": "How many units; default 1"},
                },
                "required": ["food"],
                "additionalProperties": False,
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "calories_to_burn",
            "description": (
                "Minutes of an activity needed to burn a number of calories at the user's weight "
                "(MET formula). Returns options safe for the user's conditions and flags anything over "
                "the 45-minute single-session limit."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "kcal": {"type": "number", "description": "Calories to burn"},
                    "activity": {
                        "type": "string",
                        "enum": ["walk_slow", "walk_brisk", "cycling", "jogging", "skipping", "yoga", "stairs"],
                        "description": "Optional activity the user asked about",
                    },
                },
                "required": ["kcal"],
                "additionalProperties": False,
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "exercise_advice",
            "description": (
                "The app's safe exercise recommendation for right now, based on how long ago the last meal "
                "was, its size, the user's age and health conditions. Call this whenever the user asks what "
                "exercise or workout to do, and follow its recommendation."
            ),
            "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "suggest_meals",
            "description": (
                "Meal ideas that fit the calories left today and the user's diet (veg, egg, non-veg, Jain). "
                "Call this when the user asks what to eat or cook."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "slot": {"type": "string", "enum": ["breakfast", "lunch", "dinner", "snack"],
                             "description": "Which meal; omit to use the current time of day"},
                    "high_protein": {"type": "boolean", "description": "True if the user wants more protein"},
                    "ingredients": {"type": "array", "items": {"type": "string"},
                                    "description": "Foods the user says they have at home"},
                },
                "additionalProperties": False,
            },
        },
    },
]


def run_tool(name: str, args: dict, ctx: intents.Context) -> dict:
    fn = {
        "get_today_status": get_today_status,
        "lookup_food": lookup_food,
        "calories_to_burn": calories_to_burn,
        "exercise_advice": exercise_advice,
        "suggest_meals": suggest_meals,
    }.get(name)
    if not fn:
        return {"error": f"unknown tool {name}"}
    try:
        return fn(ctx, **(args or {}))
    except TypeError as e:
        return {"error": f"bad arguments: {e}"}


def run_tool_json(name: str, raw_args: str, ctx: intents.Context) -> str:
    try:
        args = json.loads(raw_args or "{}")
        if not isinstance(args, dict):
            args = {}
    except json.JSONDecodeError:
        args = {}
    return json.dumps(run_tool(name, args, ctx), ensure_ascii=False)


# ------------------------------------------------------------ implementations

def get_today_status(ctx: intents.Context) -> dict:
    tot = ctx.totals
    meals = []
    for m in sorted(ctx.meals, key=lambda m: str(m.get("time", ""))):
        since = n.minutes_since(m, ctx.now)
        meals.append({
            "meal_type": m.get("meal_type", "meal"),
            "minutes_ago": round(since) if since is not None else None,
            "kcal": n.meal_kcal(m),
            "items": [f"{i.get('qty', '')} {i.get('unit', '')} {i.get('name', '')}".strip() for i in m.get("items") or []],
        })
    t = ctx.profile.get("_targets") or {}
    p = ctx.profile
    return {
        "local_time": ctx.now.strftime("%H:%M"),
        "meal_slot_now": n.meal_slot(ctx.now),
        "target_kcal": ctx.target_kcal,
        "target_protein_g": ctx.target_protein,
        "eaten": {"kcal": tot["kcal"], "protein_g": tot["protein"], "carbs_g": tot["carbs"], "fat_g": tot["fat"]},
        "burned_by_exercise_kcal": round(ctx.burned),
        "remaining_kcal": ctx.remaining_kcal,
        "protein_gap_g": max(ctx.target_protein - tot["protein"], 0),
        "meals_logged_today": meals,
        "profile": {
            "name": p.get("name") or None,
            "age": p.get("age"),
            "sex": p.get("sex") or None,
            "weight_kg": p.get("weight_kg"),
            "goal_weight_kg": t.get("goal_weight_kg", p.get("goal_weight_kg")),
            "goal_mode": t.get("mode"),
            "weeks_to_goal_estimate": t.get("weeks_to_goal"),
            "bmi": t.get("bmi"),
            "bmr_kcal": t.get("bmr"),
            "maintenance_kcal": t.get("tdee"),
            "goal_type": t.get("goal_type"),
            "activity_level": t.get("activity"),
            "activity_factor": t.get("activity_factor"),
            "daily_adjustment_kcal_vs_maintenance": t.get("adjustment_kcal"),
            "expected_weekly_change_kg": t.get("weekly_change_kg"),
            "expected_body_fat_change_pct_points_per_week": t.get("bf_change_per_week"),
            "body_fat_pct": t.get("bf_pct"),
            "body_fat_is_estimated_not_measured": t.get("bf_estimated"),
            "lean_mass_kg": t.get("lean_mass_kg"),
            "fat_mass_kg": t.get("fat_mass_kg"),
            "ffmi": t.get("ffmi"),
            "ffmi_normalized": t.get("ffmi_normalized"),
            "diet": p.get("diet") or "veg",
            "conditions": p.get("conditions") or [],
            "things_user_asked_coach_to_remember": p.get("notes") or [],
            "safety_notes": t.get("notes") or [],
        },
        "profile_complete": bool(t.get("complete")),
    }


def lookup_food(ctx: intents.Context, food: str, quantity: float = 1) -> dict:
    hit = n.find_food(str(food))
    try:
        qty = float(quantity or 1)
    except (TypeError, ValueError):
        qty = 1.0
    qty = max(0.25, min(qty, 20))
    if not hit:
        return {"found": False, "food": food,
                "note": "Not in the app's food table. If you estimate, say clearly it is a rough estimate."}
    f = hit["food"]
    return {
        "found": True,
        "name": f["name"],
        "unit": f["unit"],
        "quantity": qty,
        "kcal": round(f["kcal"] * qty),
        "protein_g": round(f["protein"] * qty, 1),
        "carbs_g": round(f["carbs"] * qty, 1),
        "fat_g": round(f["fat"] * qty, 1),
        "remaining_after_kcal": ctx.remaining_kcal - round(f["kcal"] * qty),
        "is_sweet": bool(f.get("sweet")),
    }


def calories_to_burn(ctx: intents.Context, kcal: float, activity: str | None = None) -> dict:
    try:
        kcal = max(0.0, min(float(kcal), 3000))
    except (TypeError, ValueError):
        return {"error": "kcal must be a number"}
    w = ctx.weight
    wanted = [activity] if activity in n.ACTIVITIES else ["walk_brisk", "cycling", "jogging"]
    options, skipped = [], []
    for a in wanted:
        if not intents._activity_ok(a, ctx):
            skipped.append(a)
            continue
        mins = n.minutes_to_burn(kcal, n.ACTIVITIES[a]["met"], w)
        options.append({"activity": n.ACTIVITIES[a]["en"], "activity_hi": n.ACTIVITIES[a]["hi"], "minutes": mins,
                        "over_single_session_limit": mins > n.MAX_SESSION_MINUTES})
    if not options:
        mins = n.minutes_to_burn(kcal, n.ACTIVITIES["walk_brisk"]["met"], w)
        options.append({"activity": "brisk walk", "activity_hi": "tez walk", "minutes": mins,
                        "over_single_session_limit": mins > n.MAX_SESSION_MINUTES})
    return {
        "kcal": round(kcal),
        "weight_kg": round(w),
        "options": options,
        "not_safe_for_user": skipped,
        "max_single_session_minutes": n.MAX_SESSION_MINUTES,
        "rule": "If over the limit, suggest splitting across days or a lighter next meal. Never suggest more.",
    }


def exercise_advice(ctx: intents.Context) -> dict:
    r = intents.exercise("", ctx)
    last = n.last_meal(ctx.meals)
    since = n.minutes_since(last, ctx.now) if last else None
    return {
        "recommendation": r.text,
        "minutes_since_last_meal": round(since) if since is not None else None,
        "last_meal_kcal": n.meal_kcal(last) if last else None,
    }


def suggest_meals(ctx: intents.Context, slot: str | None = None, high_protein: bool = False,
                  ingredients: list[str] | None = None) -> dict:
    tot = ctx.totals
    rem = ctx.remaining_kcal
    gap = max(ctx.target_protein - tot["protein"], 0)
    diet = (ctx.profile.get("diet") or "veg").lower()
    jain = bool(ctx.profile.get("jain")) or diet == "jain"
    if diet == "jain":
        diet = "veg"
    slot = slot if slot in ("breakfast", "lunch", "dinner", "snack") else n.meal_slot(ctx.now)
    ideas = n.suggest_meals(rem, 30 if high_protein else gap, diet=diet, jain=jain, slot=slot, limit=4)
    have = [str(i).lower() for i in ingredients or []]
    if have:
        ideas.sort(key=lambda m: -sum(1 for h in have if h in m["name"].lower() or h in m["hi"].lower()))
    return {
        "slot": slot,
        "remaining_kcal": rem,
        "protein_gap_g": gap,
        "diet": "jain" if jain else diet,
        "ideas": [{"name": m["name"], "name_hinglish": m["hi"], "kcal": m["kcal"], "protein_g": m["protein"]} for m in ideas],
        "rule": "Never suggest skipping a meal. If little is left, suggest the lightest options.",
    }
