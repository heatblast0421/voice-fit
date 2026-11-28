# Design memory: Bolo Fit

## Brand tone
Warm, Indian, friendly, calm. The coach is a woman (voice: Sarvam Ritu), so first-person Hindi uses feminine
forms ("bata sakti hoon"). UI copy is Roman Hinglish, short, and never shames food choices.

## Layout and spacing
- Web app, mobile responsive. Bottom tab bar below 900px; 232px left sidebar from 900px up.
- Page max width 1180px. 16px gutters on phones, 36px on laptops. 8px grid.
- Hero card first, then quick ask, coach card, chips, and a two-column grid of cards from 1000px.

## Typography
- Fraunces for display text, big numbers and card titles. Plus Jakarta Sans for everything else.
- Tabular numerals (`.num`) for every number.

## Colour
- One accent, haldi (turmeric). The hero uses a turmeric gradient with dark text `#2a1800`.
- Data colours: protein mehendi green, carbs kesar, fat gulabi, water neel, over goal or danger chili.
- Light theme only for now. The camera view keeps a dark backdrop for contrast.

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
