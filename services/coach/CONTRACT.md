# Shared data contract: meal logger ↔ coach

The meal logger (teammates) **writes** meals. The coach **reads** them to answer
questions like "aaj kitni calories bachi?". Both modules use the same shape, so
they can be merged into one app without changes.

## Where the data lives

Browser `localStorage`, key **`bolofit.v1`**, same origin (same app/domain).

```json
{
  "profile": { ... },
  "meals": [ { ... }, { ... } ]
}
```

After the logger saves a meal it should fire, in the same page:

```js
window.dispatchEvent(new Event("bolofit:meals-updated"));
```

The coach also listens to the `storage` event, so a logger in another tab of the
same origin updates the coach automatically.

## Profile

Onboarding (by voice, `POST /api/onboard`) collects only **age, height, weight
and target weight**. Gender is not asked, so the BMR formula uses the average of
the male and female constants; activity is taken as sedentary.

| Field | Type | Example | Notes |
|---|---|---|---|
| `age` | number | `30` | required for targets; also safer exercise advice (60+, 65+) |
| `height_cm` | number | `175` | required for targets |
| `weight_kg` | number | `85` | required; also used for calories-burned math |
| `goal_weight_kg` | number | `75` | the weight the user wants; decides lose / gain / maintain |
| `target_kcal` | number | `1650` | **calculated by the app** (`POST /api/targets`), not typed by the user |
| `target_protein` | number | `90` | **calculated by the app**, grams per day |
| `diet` | string | `"veg"` / `"egg"` / `"nonveg"` / `"jain"` | not asked; defaults to veg (the logger may set it) |
| `jain` | boolean | `false` | true if Jain (no onion, garlic, root veg) |
| `goal` | string | `"lose_weight"` / `"gain_muscle"` / `"stamina"` / `"stay_healthy"` | |
| `conditions` | string[] | `["diabetes", "knee injury"]` | not asked; optional, free text, lower-case match |

## Meal

```json
{
  "id": "m-1732783200000",
  "time": "2026-11-28T13:30:00+05:30",
  "meal_type": "lunch",
  "source": "voice",
  "transcript": "do roti, ek katori dal, thodi bhindi",
  "items": [
    { "food_id": "roti", "name": "Roti", "qty": 2, "unit": "piece",
      "kcal": 245, "protein": 6, "carbs": 34, "fat": 11 },
    { "food_id": "dal", "name": "Dal", "qty": 1, "unit": "katori",
      "kcal": 150, "protein": 8, "carbs": 20, "fat": 4 }
  ]
}
```

| Field | Required | Notes |
|---|---|---|
| `id` | yes | any unique string |
| `time` | yes | ISO 8601 with timezone offset; the coach only counts meals from today |
| `meal_type` | no | `breakfast` / `lunch` / `dinner` / `snack` |
| `items[].kcal`, `protein`, `carbs`, `fat` | yes | **totals for that line** (qty already multiplied in) |
| `items[].food_id` | no | id from `data/foods.json` if matched |
| `items[].name`, `qty`, `unit` | yes | for display and for the AI context |

Ghee/oil answers ("roti pe ghee tha?") should be added as their own item
(e.g. `ghee`, 1 spoon) or folded into that item's numbers.

## Food table

There is one food list for the whole app, owned by the diary service (`services/diary-api/src/foods.js`, plus the
custom foods users add in the Foods screen). The coach has no table of its own: it reads `GET /api/foods?all=1`
from the diary (`DIARY_API_URL`, refreshed every 15 s) and turns each food's per-100 g values into one default
serving. Add or fix a food there (or in the app) and the coach follows.

## Targets API

`POST /api/targets` with the profile returns
`{ complete, mode, target_kcal, target_protein, bmr, tdee, bmi, goal_weight_kg, weeks_to_goal, notes }`
(or `{ complete: false, missing: [...] }`). Mifflin-St Jeor BMR × activity factor;
deficit at most 500 kcal/day; floors of 1200 (female) / 1500 (male) kcal; no
deficit under 18, in pregnancy or when underweight; goal weight is never set
below a healthy BMI of 18.5.

## Coach API (if the logger wants to call it directly)

`POST /api/chat`

```json
{
  "message": "Aaj kitni calories bachi?",
  "lang": "hi",
  "profile": { ... },
  "meals": [ ... today's meals ... ],
  "now": "2026-11-28T14:00:00+05:30",
  "history": [ { "role": "user", "text": "..." }, { "role": "assistant", "text": "..." } ]
}
```

Response:

```json
{
  "intent": "status",
  "text": "Aaj 800 calorie hui, target 1800. Abhi 1000 calorie bachi hain. ...",
  "speak": "...short version to read aloud...",
  "lang": "hi",
  "guardrail": null,
  "source": "ai",
  "data": { "totals": { "kcal": 800, "protein": 22, "carbs": 117, "fat": 28, "meal_count": 2 },
            "target_kcal": 1800, "target_protein": 70 }
}
```

`guardrail` is set (`off_topic`, `injection`, `emergency`, `self_harm`,
`medication`, `unsafe_goal`) when a safety rule answered instead of the coach.
