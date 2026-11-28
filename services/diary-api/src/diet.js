// What the user avoids, worked out from the notes the coach saved ("vegetarian, no eggs, dairy allergy").
// Deterministic on purpose: the model is not trusted to apply diets and allergies, so the server checks
// its suggestions against this list. It only knows the categories our food table is labelled with
// (dairy, egg, chicken, fish) and cannot see hidden ingredients (ghee in a paratha, milk in bread).
import { FOOD_BY_ID } from './foods.js';

const NEGATION = /\b(no|not|avoid\w*|without|allerg\w*|intoleran\w*|don'?t|doesn'?t|never|cannot|can'?t)\b|नहीं|नही|मत|एलर्जी|एलर्जि/i;
const VEGAN = /\bvegan\b|वीगन/i;
const VEGETARIAN = /vegetarian|veggie|pure veg|\bveg\b|शाकाहारी|वेजिटेरियन|no meat|no non-?veg/i;
const WORDS = {
  egg: /\beggs?\b|अंडे|अंडा|\bande\b|\banda\b/i,
  dairy: /dairy|milk|lactose|paneer|curd|cheese|डेयरी|डेरी|दूध|पनीर|दही/i,
  chicken: /chicken|\bmeat\b|चिकन|मांस/i,
  fish: /\bfish\b|मछली|seafood/i,
};

/** The set of categories ('dairy', 'egg', 'chicken', 'fish') these notes say to avoid. */
export function avoidFromNotes(notes) {
  const avoid = new Set();
  for (const raw of notes ?? []) {
    const note = String(raw);
    if (VEGAN.test(note)) ['dairy', 'egg', 'chicken', 'fish'].forEach((c) => avoid.add(c));
    if (VEGETARIAN.test(note)) ['chicken', 'fish'].forEach((c) => avoid.add(c));
    if (/\bmeat\b|no non-?veg/i.test(note) && NEGATION.test(note)) ['chicken', 'fish'].forEach((c) => avoid.add(c));
    if (!NEGATION.test(note)) continue; // "eats eggs" must not become "avoid eggs"
    for (const [category, re] of Object.entries(WORDS)) if (re.test(note)) avoid.add(category);
  }
  return avoid;
}

/** Suggested food ids that contain something the user avoids: [{ id, name, contains: [...] }]. */
export function clashes(suggestIds, avoid) {
  const out = [];
  for (const id of suggestIds ?? []) {
    const food = FOOD_BY_ID[id];
    const hit = food?.contains.filter((c) => avoid.has(c)) ?? [];
    if (hit.length) out.push({ id, name: food.name, contains: hit });
  }
  return out;
}
