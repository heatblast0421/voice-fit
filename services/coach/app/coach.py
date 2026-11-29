"""The coach pipeline.

  1. Guardrails on the way in (safety and topic rules, no AI involved)
  2. AI coach with tool calls (numbers come from our functions)
  3. Guardrails on the way out (drop code or off-topic replies)
  4. If the AI is unavailable or fails: rule-based answers, so the app always works
"""
from __future__ import annotations

import re
from datetime import datetime

from . import guardrails as g
from . import intents, llm, targets
from .lang import detect_lang, pick


def reply(message: str, profile: dict | None = None, meals: list[dict] | None = None,
          now: datetime | None = None, lang_hint: str = "hi", history: list[dict] | None = None,
          use_ai: bool = True, burned: float = 0, water_ml: float = 0, water_goal_ml: float = 0,
          days: list[dict] | None = None, weights: list[dict] | None = None) -> dict:
    message = g.trim_input(message)
    lang = detect_lang(message, default=lang_hint if lang_hint in ("hi", "en") else "hi")
    profile = targets.apply(profile or {})
    meals = meals or []
    now = now or datetime.now()
    ctx = intents.Context(profile=profile, meals=meals, now=now, lang=lang, burned=float(burned or 0),
                          water_ml=float(water_ml or 0), water_goal_ml=float(water_goal_ml or 0),
                          days=[d for d in (days or []) if isinstance(d, dict)],
                          weights=[w for w in (weights or []) if isinstance(w, dict)])

    def out(intent: str, text: str, speak: str | None = None, guarded: str | None = None,
            source: str = "rules", data: dict | None = None):
        text, speak = _capitalize(text), _capitalize(speak or text)
        base = {"totals": ctx.totals, "target_kcal": ctx.target_kcal, "target_protein": ctx.target_protein,
                "targets": profile.get("_targets")}
        return {
            "intent": intent,
            "text": text,
            "speak": speak,
            "lang": lang,
            "guardrail": guarded,
            "source": "guardrail" if guarded else source,
            "data": {**base, **(data or {})},
        }

    if not message:
        t = pick(lang, "Mujhe kuch sunai nahi diya. Mic dabakar phir se boliye.",
                 "I didn't catch that. Tap the mic and try again.")
        return out("empty", t)

    # 1. Guardrails on the way in.
    blocked = g.check_input(message, lang)
    if blocked:
        return out(blocked.category, blocked.text, blocked.speak, guarded=blocked.category)

    # 2. AI coach with tools.
    if use_ai and llm.available():
        result = llm.ask(message, ctx, history)
        if result:
            answer = result["text"]
            if answer.strip().upper().startswith(llm.OFF_TOPIC_SENTINEL):
                ref = g.refusal(lang)
                return out("off_topic", ref.text, ref.speak, guarded="off_topic")
            cleaned = g.check_output(answer)
            if cleaned:
                return out("ai", cleaned, source="ai", data={"tools_used": result["tools"]})
            ref = g.refusal(lang)  # 3. the output check rejected the reply
            return out("off_topic", ref.text, ref.speak, guarded="output_filter")

    # 4. Rule-based answers (no key, or the AI failed).
    r = intents.answer(message, ctx)
    if r:
        return out(r.intent, r.text, r.speak, data=r.data)

    if not g.is_domain(message):
        ref = g.refusal(lang)
        return out("off_topic", ref.text, ref.speak, guarded="off_topic")
    t = pick(
        lang,
        "Ye sawaal main abhi samajh nahi paayi. Aap pooch sakte hain: 'Aaj kitni calories bachi?', "
        "'Khane ke baad kya exercise karun?', 'Dinner mein kya khaun?' ya 'Ek samosa kha loon?'",
        "I couldn't understand that yet. Try: 'How many calories are left today?', "
        "'What exercise should I do after this meal?', 'What should I eat for dinner?' or 'Can I eat a samosa?'",
    )
    speak = pick(lang, "Ye sawaal main abhi samajh nahi paayi. Calories, khana ya exercise ke baare mein poochiye.",
                 "I couldn't understand that yet. Ask me about calories, food or exercise.")
    note = "" if llm.available() else " (AI key not set)"
    return out("fallback", t + note, speak)


def _capitalize(text: str) -> str:
    """Capitalise the first letter of each sentence ("... hain. ek samosa" -> "... hain. Ek samosa")."""
    return re.sub(r"(^|[.!?]\s+)([a-z])", lambda m: m.group(1) + m.group(2).upper(), text or "")
