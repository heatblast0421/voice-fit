# Design memory: Bolo Fit

## Brand tone
Warm, Indian, friendly, calm. The coach is a woman (voice: Sarvam Ritu), so first-person Hindi uses feminine
forms ("bata sakti hoon"). UI copy is Roman Hinglish, short, and never shames food choices.

## Layout and spacing
- Web app, mobile responsive. Bottom tab bar below 900px; 232px left sidebar from 900px up.
- Page max width 1180px. 16px gutters on phones, 36px on laptops. 8px grid.
- Hero card first, then quick ask, coach card, chips, and a two-column grid of cards from 1000px.

## Typography
- Plus Jakarta Sans for everything (display at 800 weight, tight letter-spacing -0.03 to -0.05em). Noto Sans Devanagari as fallback.
- Tabular numerals (`.num`) for every number.

## Colour ("Aurora Glass", Nov 2026)
- Dark only. Night navy `#070b1a` ground with a fixed cyan / violet / pink aurora (gradients on `body::before`).
- Cards are frosted glass: `rgba(255,255,255,.06)` fill, `rgba(255,255,255,.12)` border, top highlight, `backdrop-filter` blur (22px; 14px on phones).
- One accent: cyan `#5ee7ff` to violet `#7b61ff` gradient (buttons, orb, ring arc, active tab). Text on it is `#061024`.
- Data colours: protein `#4ee6a6`, carbs `#ffb86b`, fat `#ff7ab8`, water `#6aa8ff`, over goal / danger `#ff6b7a`.
- Token names from the first design are kept as roles (`--haldi` = accent, `--paper` = ground, `--surface` = glass).
- No glass over the live camera: the HUD over the video uses near-solid dark chips so pose tracking stays fast.

## Interaction patterns
- One conversation engine for all tabs; one mic at a time (Workout stops the diary mic).
- Logging food always confirms through a bottom sheet (Haan, jodo / Nahi), by voice or tap.
- Hands-free: after each reply the mic reopens. It pauses after about 3 silent rounds.
- Replies show text when the voice starts, with a small source tag (Diary, AI coach, Safety).

## Accessibility rules
- 44px touch targets, visible focus, labelled icon buttons, `aria-live` for async text.
- Reduced motion respected. Typing is always available as an alternative to voice.

## Repo conventions
- Plain CSS with tokens (no CSS-in-JS); feature CSS is scoped under a root class (`.wk` for workout).
- API calls go through `/api/<service>/…`; nginx and the Vite dev proxy strip the prefix.
