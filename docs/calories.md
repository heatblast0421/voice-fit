# How Bolo Fit estimates calories

Code: `web/src/coach/calories.ts` (tests: `calories.test.ts`, `components/calories.render.test.tsx`). Full research, with a link for every claim: `research_notes/Calorie estimation/calories.md`.

## The number we show

**Active (net) calories**, as a rounded range:

> **About 35 kcal** (roughly 25 to 50)
> Active calories, estimated for 70 kg. Real burn varies by 30% or more.

```
net kcal = (MET - 1) x body weight (kg) x active hours
```

- **MET** comes from the 2024 Compendium of Physical Activities (Herrmann et al., *J Sport Health Sci* 2024), the standard reference. The "- 1" removes the resting energy you would burn sitting anyway, so we do not inflate the number.
- **Active time** is measured: the seconds the camera saw you in position and exercising (plank: seconds held). Rest between sets is not counted.
- **Body weight** is what you tell us (home screen, or say "my weight is 70"), stored only on your device. If you haven't, we use 60 kg (between the ICMR-NIN reference adults, 65 kg man and 55 kg woman) and say so on screen.

## Which MET we use

The Compendium has no code for individual bodyweight exercises, only group codes. We map each exercise to the nearest group code and pick the tier from **your measured rep rate**.

| Exercise | Light | Moderate | Vigorous | Rep rate (per min) for light / moderate | Codes |
|---|---|---|---|---|---|
| Squats | 3.0 | 3.8 | 6.5 | up to 8 / up to 15 | 02056, 02022, 02057 |
| Push-ups | 3.0 | 3.8 | 7.5 | up to 6 / up to 12 | 02056, 02022, 02020 |
| Lunges | 3.0 | 3.8 | 6.5 | up to 8 / up to 14 | 02056, 02022, 02057 |
| Jumping jacks | 3.8 | 5.0 | 7.5 | up to 30 / up to 50 | 02022, 02035, 02020 |
| Plank | 2.8 | 2.8 | 2.8 | n/a (time held) | 02024 |
| Easier versions | 2.8-3.0 | 3.0-4.8 | 3.8-4.8 | same | one step lower (no code exists; our inference) |

The values come from the official Compendium. **The mapping of exercise to code, the rep-rate cut-offs and the easier-version values are our own choices**, because the Compendium doesn't specify them.

## Cross-check

For squats and push-ups there is a lab measurement of the cost per repetition (Nakagata et al. 2022, *J Strength Cond Res*: about 0.50 kcal per squat and 0.77 per push-up for 66 kg men at a slow tempo). We compute a second estimate from the rep count. If the two differ by more than 2x we show the **lower** one with a **wider range**.

## Why a range, and why 30%

- Wrist wearables miss calories by 27% to 93% (Shcherbina et al. 2017, Stanford); a 158-study review found no brand within accepted limits (Fuller et al. 2020).
- Even in lab studies of identical young adults, the person-to-person spread is 18-28%.
- The Compendium itself says its values don't replace direct measurement for an individual.

So the range is about -30% to +40% around the estimate (the upside is larger because group METs under-state slow, strict reps), rounded to the nearest 5 (nearest 10 from 100).

## What we deliberately leave out

| Left out | Why |
|---|---|
| Afterburn (EPOC) | Small: about 40 kcal even after an all-out 4-minute Tabata (Olson 2013), a few kcal after a typical home session; far below the uncertainty |
| Calories during rest | The Compendium doesn't say whether group codes include rest, and there's no sourced rest MET; leaving it out under-promises |
| Food equivalents ("a samosa") | No official per-item values, and "guilt food" comparisons are the framing that worries eating-disorder researchers |
| Age and sex adjustments | The Compendium has none; they'd add false precision |

## Presentation rules

Evidence links calorie displays in fitness apps with disordered-eating symptoms in some people (Simpson & Mazzeo 2017; a 2025 systematic review; the evidence is correlational, causation is disputed). Design guidance favours performance and enjoyment over calorie burn (Eikey 2021). So:

- Calories are a **secondary stat** on the end screens, never the headline; the headline is reps, form and progress.
- Always **"about"**, always a range, always the weight it was estimated for.
- **Never** "burn off", "earn", "deserve", "cancel out" or food-compensation wording. A test checks this.
- No calorie targets, streaks or badges tied to calories.
- A **switch to hide calories entirely** on the home screen ("Show calorie estimates").

## Known limits

- No published validation exists for an "exercise type + time + weight" calculator for home bodyweight workouts. The 30% range is a lower bound on the typical error, not a measured one.
- No peer-reviewed per-rep or per-minute data exist for lunges, jumping jacks or planks.
- The Compendium plank value (2.8) comes from a mixed "light calisthenics" row, so it is a placeholder.
- The ICMR-NIN 60 kg default is a healthy-BMI reference, not a population mean, and likely under-states many adult users; that's why we ask for the real weight.
