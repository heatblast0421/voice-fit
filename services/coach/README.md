# Bolo Fit Coach

A voice-first fitness and nutrition coach for India. You **speak** a question in
Hindi, Hinglish or English, and it answers out loud (and on screen) using what
you ate today:

- "Aaj kitni calories bachi?" → calories and protein eaten vs target
- "Khane ke baad kya exercise karun?" → a light walk right after a meal, a proper workout later
- "Ek samosa burn karne ke liye kitna chalna padega?" → minutes of walking/cycling for your weight
- "Dinner mein kya khaun?" → 3 meals that fit what's left and your diet (veg, egg, non-veg, Jain)
- "Ek samosa kha loon?" → what it does to today's total, without shaming
- "Aaj ka summary batao" → the day in one answer

**Onboarding is by voice too.** The coach asks 4 questions out loud (age,
height, current weight, target weight), the mic turns on by itself after each
one, and answers can be natural ("30 saal", "paanch foot nau inch", "saade
paanch foot", "85 kilo"). It reads everything back, and "weight galat hai" or
"nahi, target 70 hai" fixes one answer. Then it calculates and speaks the daily
calorie and protein target.

It is part of **Bolo Fit**; the meal-logging module (built separately) writes the
meals this coach reads. See [CONTRACT.md](CONTRACT.md) for the shared data format.

## Run it

**With Docker (one command, no keys needed):**

```bash
docker compose up --build
```

Open http://localhost:8000. Use **Chrome** for voice input.

**Without Docker:**

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
.venv/bin/uvicorn app.main:app --reload
```

**AI answers:** copy `.env.example` to `.env` and set `AI_BASE_URL`,
`AI_API_KEY` and `AI_MODEL` (any OpenAI-compatible endpoint; we use an Azure
OpenAI deployment of GPT-5.4 mini). Without them the app starts normally and
answers the common questions above with built-in rules.

**Sarvam AI voice:** set `SARVAM_API_KEY` in `.env`. The user's speech is then
transcribed by Sarvam's Saarika v2.5 (built for Hindi and Hinglish; works in Chrome,
Safari and Firefox), and replies are spoken by Bulbul v4 flash in the Ritu voice (`ritu_hi_conversation` for
Hindi, `ritu_en_edtech` for English; change them with `SARVAM_SPEAKER_HI` and
`SARVAM_SPEAKER_EN`). Without a key, the browser's own speech recognition and voice are used.

## How to test

1. Open the app in Chrome and tap **🎤 Shuru karein**. Answer the 4 questions
   by voice (or type them). Then tap ⚙ and press **Sample day load karein**
   (poha + chai for breakfast, lunch 25 minutes ago).
2. Tap the mic (or press Space) and ask, or tap a suggestion chip, or type.
3. Try an off-topic request like "python code likh do": it is refused.

Run the tests:

```bash
.venv/bin/python -m pytest -q
```

## How it works

```
Mic → 16 kHz WAV → /api/stt → Sarvam Saarika v2.5 (auto-stops when you pause;
    falls back to Chrome Web Speech API with live transcript if there is no key)
  → POST /api/chat  { message, profile, today's meals, local time }
      0. Targets         → Mifflin-St Jeor BMR × activity, goal-based deficit (max 500 kcal), safe floors
      1. Guardrails in   → emergency (112), self-harm (Tele-MANAS 14416), prompt injection,
                           off-topic (code, homework, politics...), medicines, unsafe goals
      2. AI coach        → GPT-5.4 mini understands the question and calls our tools for every number:
                           get_today_status, lookup_food, calories_to_burn, exercise_advice, suggest_meals.
                           Strict system prompt: replies OFF_TOPIC for anything outside fitness and food.
      3. Guardrails out  → drops any reply with code or off-topic content, strips markdown
      4. Fallback        → if there is no key or the AI fails, rule-based answers keep the app working
  → reply text on screen + spoken by Sarvam Bulbul v4 flash (Ritu) via /api/tts,
    or the browser's speechSynthesis if there is no key (barge-in: tapping the mic stops speech)
```

- **Numbers never come from the LLM.** The AI calls tools (`app/tools.py`) for
  calories left, protein gap, food values and exercise minutes
  (`kcal = MET × weight kg × hours`); targets come from `app/targets.py`.
- **Safety:** no crash diets, no more than 45 minutes of hard exercise at once,
  light walk only right after a meal, gentler plans for knee/back injury,
  pregnancy, heart conditions and age 65+, medicine questions go to a doctor.
- **Voice errors:** no speech, no mic permission, unsupported browser and no
  network each get a spoken or on-screen message, and typing always works.

## Project layout

```
app/
  main.py        FastAPI app: /api/chat, /api/onboard, /api/stt, /api/tts, /api/health, serves the UI
  stt.py         Sarvam AI speech-to-text (Saarika v2.5), key stays on the server
  tts.py         Sarvam AI text-to-speech (Bulbul v4 flash, Ritu voice), cached, key stays on the server
  coach.py       pipeline: guardrails → AI with tools → output check → rule fallback
  onboarding.py  voice onboarding: 4 questions, read-back, corrections
  numparse.py    spoken numbers: "30 saal", "5 foot 9", "पांच फुट नौ इंच", "saade paanch", "85 kilo"
  targets.py     daily calorie and protein targets from the user's details
  tools.py       functions the AI calls for every number
  config.py      reads .env
  guardrails.py  input and output safety rules
  intents.py     rule-based answers (status, exercise, burn, what to eat, can I eat, summary)
  nutrition.py   food lookup, totals, MET math, meal suggestions
  llm.py         AI coach: OpenAI-compatible client (Azure OpenAI) with a tool-calling loop
  lang.py        Hinglish vs English detection
data/
  foods.json       ~55 Indian foods with Roman + Devanagari aliases (verify vs IFCT 2017)
  meal-ideas.json  meal suggestions with diet tags
static/            voice-first web UI (HTML, CSS, JS)
tests/             pytest suite for guardrails and intents
```

## Dependencies and what happens if they fail

| Dependency | Used for | If it fails or gets costly |
|---|---|---|
| Sarvam AI Saarika v2.5 (optional) | speech-to-text for Hindi, Hinglish and English | Chrome's own recognition takes over; typing always works |
| Browser Web Speech API | backup speech-to-text (Chrome) and backup voice | free; typing always works |
| Sarvam AI Bulbul v4 flash, Ritu voice (optional) | natural Hindi and English voice for replies | browser voice takes over automatically; repeated lines are cached to save cost |
| Azure OpenAI, GPT-5.4 mini (optional) | understanding questions, natural replies | app keeps working on built-in rules; any OpenAI-compatible model can be swapped in via `.env` |

*Not a medical device. Nutrition values are approximate and should be verified
against IFCT 2017 (National Institute of Nutrition).*
