"""Voice onboarding: ask age, height, weight, goal, target weight and activity level, one at a time.

Stateless: the client sends the current step and the answers so far, the server
returns the next question. Steps: age -> height_cm -> weight_kg -> goal_type
-> goal_weight_kg (only for lose / gain) -> activity -> confirm -> done. At "confirm" the user can say "haan", or name a wrong field
("weight galat hai"), or correct it directly ("weight 82 hai").
"""
from __future__ import annotations

from . import guardrails as g
from . import llm, numparse, targets
from .lang import pick

FIELDS = ["age", "height_cm", "weight_kg", "goal_type", "goal_weight_kg", "activity"]
NUMERIC = {"age", "height_cm", "weight_kg", "goal_weight_kg"}
GOAL_LABEL = {
    "lose": ("weight loss", "weight loss"), "gain": ("muscle gain", "muscle gain"),
    "recomp": ("body recomposition", "body recomposition"), "maintain": ("maintaining your weight", "maintaining your weight"),
}
ACTIVITY_LABEL = {"sedentary": "Sedentary", "light": "Lightly active", "moderate": "Active", "active": "Very active"}

QUESTIONS = {
    "age": ("Aapki umar kitni hai?", "How old are you?"),
    "height_cm": ("Aapki height kitni hai? Jaise 5 foot 8 inch, ya 172 centimetre.",
                  "What is your height? For example 5 foot 8 inches, or 172 centimetres."),
    "weight_kg": ("Abhi aapka weight kitne kilo hai?", "What is your current weight in kilos?"),
    "goal_type": (
        "Aapka goal kya hai? 1: weight loss, yaani fat kam karna. 2: muscle gain, yaani muscle banana. "
        "3: body recomposition, yaani fat kam aur muscle ek saath. 4: abhi ka weight maintain karna.",
        "What is your goal? 1: Weight loss, lose fat. 2: Muscle gain, build size with a small surplus. "
        "3: Body recomposition, lose fat and build muscle together. 4: Maintain your current weight."),
    "activity": (
        "Aapki roz ki activity kitni hai? 1: Sedentary, desk job aur exercise na ke barabar. "
        "2: Lightly active, hafte mein 1 se 3 din halki exercise ya walk. "
        "3: Active, hafte mein 3 se 5 din exercise. 4: Very active, hafte mein 6 se 7 din tough training ya physical kaam.",
        "How active are you day to day? 1: Sedentary, desk job and little exercise. "
        "2: Lightly active, light exercise or walks 1 to 3 days a week. "
        "3: Active, exercise 3 to 5 days a week. 4: Very active, hard training or a physical job 6 to 7 days a week."),
    "goal_weight_kg": ("Aap kitne kilo tak pahunchna chahte hain? Yaani aapka target weight kya hai? Pata nahi to boliye, aap hi calculate karo.",
                       "What weight do you want to reach? Say it in kilos, or say: calculate it for me."),
}

RETRY = {
    "age": ("Umar samajh nahi aayi. Bas number boliye, jaise 28 saal.", "I didn't get your age. Just say a number, like 28."),
    "height_cm": ("Height samajh nahi aayi. Aise boliye: 5 foot 6 inch, ya 168 centimetre.",
                  "I didn't get your height. Say it like 5 foot 6 inches, or 168 centimetres."),
    "weight_kg": ("Weight samajh nahi aaya. Kilo mein boliye, jaise 72 kilo.", "I didn't get your weight. Say it in kilos, like 72."),
    "goal_type": ("Goal samajh nahi aaya. Boliye: weight loss, muscle gain, recomposition ya maintain. Ya 1 se 4 number.",
                  "I didn't get your goal. Say: weight loss, muscle gain, recomposition or maintain. Or a number from 1 to 4."),
    "activity": ("Activity samajh nahi aayi. Boliye: sedentary, lightly active, active ya very active. Ya 1 se 4 number.",
                 "I didn't get your activity level. Say: sedentary, lightly active, active or very active. Or a number from 1 to 4."),
    "goal_weight_kg": ("Target weight samajh nahi aaya. Kilo mein boliye, jaise 65 kilo.",
                       "I didn't get your target weight. Say it in kilos, like 65."),
}

PARSERS = {
    "age": numparse.parse_age,
    "height_cm": numparse.parse_height,
    "weight_kg": numparse.parse_weight,
    "goal_type": numparse.parse_goal_type,
    "goal_weight_kg": numparse.parse_weight,
    "activity": numparse.parse_activity,
}

# Shorter versions for the voice (the full text, with every option explained, is on screen).
SPOKEN = {
    "goal_type": ("Aapka goal kya hai? Weight loss, muscle gain, body recomposition, ya maintain?",
                  "What is your goal? Weight loss, muscle gain, body recomposition, or maintain?"),
    "activity": ("Aapki activity kitni hai? Sedentary, lightly active, active, ya very active?",
                 "How active are you? Sedentary, lightly active, active, or very active?"),
}


def _ack(field: str, value, lang: str) -> str:
    v = value if isinstance(value, str) else int(value) if float(value).is_integer() else value
    if field == "age":
        return pick(lang, f"Theek hai, {v} saal.", f"Got it, {v} years.")
    if field == "height_cm":
        return pick(lang, f"Theek hai, {v} centimetre, yaani {numparse.feet_inches(value)}.",
                    f"Got it, {v} centimetres, that's {numparse.feet_inches(value)}.")
    if field == "weight_kg":
        return pick(lang, f"Theek hai, {v} kilo.", f"Got it, {v} kilos.")
    if field == "goal_type":
        return pick(lang, f"Theek hai, goal: {GOAL_LABEL[value][0]}.", f"Got it, your goal is {GOAL_LABEL[value][1]}.")
    if field == "activity":
        return pick(lang, f"Theek hai, {ACTIVITY_LABEL[value]}.", f"Got it, {ACTIVITY_LABEL[value]}.")
    return pick(lang, f"Theek hai, target {v} kilo.", f"Got it, target {v} kilos.")


def _summary(p: dict, lang: str) -> str:
    h = p["height_cm"]
    target = ""
    if p["goal_type"] in ("lose", "gain"):
        target = pick(lang, f", target {_fmt(p['goal_weight_kg'])} kilo", f", target {_fmt(p['goal_weight_kg'])} kilos")
    return pick(
        lang,
        f"Ek baar check kar lijiye: umar {p['age']} saal, height {numparse.feet_inches(h)}, "
        f"weight {_fmt(p['weight_kg'])} kilo, goal {GOAL_LABEL[p['goal_type']][0]}{target}, "
        f"activity {ACTIVITY_LABEL[p['activity']]}. Sahi hai?",
        f"Let me check: age {p['age']}, height {numparse.feet_inches(h)}, weight {_fmt(p['weight_kg'])} kilos, "
        f"goal {GOAL_LABEL[p['goal_type']][1]}{target}, activity {ACTIVITY_LABEL[p['activity']]}. Is that right?",
    )


def _fmt(x) -> str:
    x = float(x)
    return str(int(x)) if x.is_integer() else f"{x:.1f}"


def _set(p: dict, field: str, value) -> None:
    p[field] = value
    # Switching to a goal that needs a target weight: forget the placeholder (= current weight) and ask for it.
    if field == "goal_type" and value in ("lose", "gain") and p.get("goal_weight_kg") == p.get("weight_kg"):
        p.pop("goal_weight_kg", None)


def _next_missing(p: dict) -> str | None:
    if p.get("goal_type") in ("recomp", "maintain"):
        p["goal_weight_kg"] = p.get("weight_kg", p.get("goal_weight_kg"))  # no weight target for these goals
    for f in FIELDS:
        if f == "goal_weight_kg" and p.get("goal_type") in ("recomp", "maintain"):
            continue
        if p.get(f) in (None, ""):
            return f
    return None


def _result_text(t: dict, p: dict, lang: str) -> str:
    kcal, prot = t["target_kcal"], t["target_protein"]
    adj, wk = t["adjustment_kcal"], t["weekly_change_kg"]
    maint = pick(lang, f"Aapka maintenance {t['tdee']} calorie hai.", f"Your maintenance is {t['tdee']} calories.")
    if t["mode"] == "lose":
        goal = pick(lang, f"Roz {abs(adj)} calorie ka deficit, yaani lagbhag {abs(wk):.2f} kilo har hafte, "
                    f"aur body fat lagbhag {abs(t['bf_change_per_week']):.2f} percent point har hafte kam. "
                    f"{_fmt(p['weight_kg'])} se {_fmt(t['goal_weight_kg'])} kilo tak lagbhag {t['weeks_to_goal']} hafte.",
                    f"A {abs(adj)} calorie daily deficit, about {abs(wk):.2f} kg a week, with body fat dropping about "
                    f"{abs(t['bf_change_per_week']):.2f} percentage points a week. {_fmt(p['weight_kg'])} to {_fmt(t['goal_weight_kg'])} kilos "
                    f"in about {t['weeks_to_goal']} weeks.")
    elif t["mode"] == "gain":
        weeks = f" {_fmt(t['goal_weight_kg'])} kilo tak lagbhag {t['weeks_to_goal']} hafte." if t["weeks_to_goal"] else ""
        weeks_en = f" About {t['weeks_to_goal']} weeks to {_fmt(t['goal_weight_kg'])} kilos." if t["weeks_to_goal"] else ""
        goal = pick(lang, f"Roz {adj} calorie ka surplus, yaani lagbhag {wk:.2f} kilo har hafte.{weeks}",
                    f"A {adj} calorie daily surplus, about {wk:.2f} kg a week.{weeks_en}")
    elif t["mode"] == "recomp":
        goal = pick(lang, f"Roz sirf {abs(adj)} calorie ka halka deficit aur zyada protein, taaki fat kam ho aur muscle bane. "
                    f"Body fat lagbhag {abs(t['bf_change_per_week']):.2f} percent point har hafte kam hoga.",
                    f"A small {abs(adj)} calorie deficit with high protein, so you lose fat while building muscle. "
                    f"Body fat should drop about {abs(t['bf_change_per_week']):.2f} percentage points a week.")
    else:
        goal = pick(lang, "Aapka goal abhi ka weight maintain karna hai.", "Your goal is to maintain your current weight.")
    text = pick(lang, f"Ho gaya! Aapka roz ka target {kcal} calorie aur {prot} gram protein hai. {maint} {goal}",
                f"All set! Your daily target is {kcal} calories and {prot} grams of protein. {maint} {goal}")
    notes = t.get("notes") or []
    if "goal_below_healthy_bmi" in notes:
        text += pick(lang, f" Aapka target healthy weight se kam tha, isliye maine {_fmt(t['goal_weight_kg'])} kilo rakha hai.",
                     f" Your target was below a healthy weight, so I set it to {_fmt(t['goal_weight_kg'])} kilos.")
    if "no_deficit_safety" in notes:
        text += pick(lang, " Safety ke liye abhi weight kam karne wala deficit nahi rakha, doctor se salah lein.",
                     " For safety I haven't set a weight-loss deficit; please check with a doctor.")
    text += pick(lang, " Ab aap mujhse khane aur exercise ke baare mein kuch bhi pooch sakte hain.",
                 " Now ask me anything about your food and exercise.")
    return text


def _parse(field: str, answer: str):
    value = PARSERS[field](answer)
    if value is None and field in NUMERIC and llm.available():
        value = llm.extract_number(field, answer)  # e.g. "pachasi kilo", "saade paanch foot"
        if value is not None:
            value = PARSERS[field](str(value)) if field != "height_cm" else numparse._cm(value)
    return value


def step(step_name: str | None, answer: str, profile: dict | None, lang_hint: str = "hi") -> dict:
    """Advance onboarding by one answer. Returns the next question and the updated profile."""
    p = {k: v for k, v in (profile or {}).items() if k in FIELDS and v not in (None, "")}
    answer = g.trim_input(answer or "")
    # Onboarding follows the language chosen in the UI (short answers like "30 saal" are too short to detect).
    lang = lang_hint if lang_hint in ("hi", "en") else "hi"

    def ask(next_step: str, text: str, speak: str | None = None, done: bool = False, extra: dict | None = None):
        if speak is None and next_step in SPOKEN:  # the long question is on screen, the voice reads the short one
            speak = text.replace(pick(lang, *QUESTIONS[next_step]), pick(lang, *SPOKEN[next_step]))
        return {"step": next_step, "text": text, "speak": speak or text, "profile": p, "done": done,
                "lang": lang, **(extra or {})}

    # Start (or resume) the flow.
    if not step_name or step_name == "start":
        nxt = _next_missing(p)
        intro = pick(lang, "Namaste! Aapka target set karne ke liye kuch chhote sawaal poochungi. ",
                     "Hi! I'll ask a few quick questions to set your target. ")
        if not nxt:
            return ask("confirm", _summary(p, lang))
        return ask(nxt, intro + pick(lang, *QUESTIONS[nxt]))

    # Safety rules still apply to every answer.
    blocked = g.check_input(answer, lang) if answer else None
    if blocked and blocked.category in ("emergency", "self_harm"):
        return ask(step_name, blocked.text, blocked.speak, extra={"guardrail": blocked.category})

    if step_name in FIELDS:
        current = step_name if step_name in QUESTIONS else "age"
        if blocked:  # off-topic etc.: say so, then repeat the question
            q = pick(lang, *QUESTIONS[current])
            return ask(current, blocked.speak + " " + q, extra={"guardrail": blocked.category})
        value = _parse(current, answer)
        if value is None:
            return ask(current, pick(lang, *RETRY[current]))
        _set(p, current, value)
        nxt = _next_missing(p)
        ack = _ack(current, value, lang)
        if nxt:
            return ask(nxt, f"{ack} {pick(lang, *QUESTIONS[nxt])}")
        return ask("confirm", f"{ack} {_summary(p, lang)}")

    if step_name in ("confirm", "fix"):
        field = numparse.mentioned_field(answer)
        yes, no = numparse.is_yes(answer), numparse.is_no(answer)
        if field:
            value = PARSERS[field](answer)
            # Direct correction with a new number: "nahi, weight 82 hai"
            if value is not None and value != p.get(field):
                _set(p, field, value)
                return ask("confirm", f"{_ack(field, value, lang)} {_summary(p, lang)}")
            # "weight galat hai" -> ask that one again
            if not yes:
                p.pop(field, None)
                return ask(field, pick(lang, *QUESTIONS[field]))
        if yes:
            if _next_missing(p):
                nxt = _next_missing(p)
                return ask(nxt, pick(lang, *QUESTIONS[nxt]))
            t = targets.compute(p)
            if not t["complete"]:
                nxt = t["missing"][0]
                p.pop(nxt, None)
                return ask(nxt, pick(lang, *RETRY.get(nxt, QUESTIONS["age"])))
            text = _result_text(t, p, lang)
            return ask("done", text, done=True, extra={"targets": t})
        if no:
            return ask("fix", pick(lang, "Koi baat nahi. Kya galat hai: umar, height, weight, goal, target weight ya activity?",
                                   "No problem. What's wrong: age, height, weight, goal, target weight or activity?"))
        return ask(step_name, pick(lang, "Haan ya nahi boliye. ", "Please say yes or no. ") + _summary(p, lang))

    return ask("age", pick(lang, *QUESTIONS["age"]))
