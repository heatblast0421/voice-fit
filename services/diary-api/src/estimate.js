// Foods that are not in our table ("moong dal chilla" used to be one) are no longer refused.
// The LLM estimates typical home-style nutrition per 100 g and a serving size; we check the numbers
// (ranges, and that calories roughly match the macros), register it as a food marked `estimated`,
// and the user still sees it in the confirmation sheet ("andaaza") before anything is logged.
import { FOOD_BY_ID, defaultUnit, nutrientsFor, toGrams } from './foods.js';

const TIMEOUT_MS = 8000;
const UNITS = ['piece', 'katori', 'plate', 'glass', 'cup', 'handful', 'tbsp', 'tsp', 'scoop', 'bottle'];
const CONTAINS = ['dairy', 'egg', 'chicken', 'fish'];

const PROMPT = `You estimate nutrition for an Indian food diary. The user named a food that is not in the app's table.
Give typical Indian home-style values. Reply with JSON only:
{"isFood": true|false,
 "name": "<English name in Title Case, e.g. Moong Dal Chilla>",
 "nameHi": "<the name in Devanagari>",
 "unit": "<one of: ${UNITS.join(', ')}>",
 "gramsPerUnit": <grams (or ml) in one such unit as usually served>,
 "per100g": {"kcal": <n>, "carbs": <g>, "fat": <g>, "protein": <g>, "sodium": <mg>, "sugar": <g>},
 "contains": [<any of ${CONTAINS.join(', ')} that the usual recipe has>]}
isFood is false for anything that is not something people eat or drink (a brand of soap, a place, nonsense).`;

const slug = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const num = (v, lo, hi) => (Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Number(v) : null);

/** Check the model's estimate; returns a food object (not yet registered) or null. */
export function checkEstimate(out, raw) {
  if (!out || out.isFood !== true) return null;
  const name = typeof out.name === 'string' && out.name.trim() ? out.name.trim().slice(0, 60) : null;
  const n = out.per100g ?? {};
  const carbs = num(n.carbs, 0, 100), fat = num(n.fat, 0, 100), protein = num(n.protein, 0, 100);
  let kcal = num(n.kcal, 0, 900);
  if (!name || carbs == null || fat == null || protein == null || kcal == null || carbs + fat + protein > 100) return null;
  // Calories must roughly agree with the macros; if not, trust the macros.
  const fromMacros = carbs * 4 + protein * 4 + fat * 9;
  if (Math.abs(fromMacros - kcal) > Math.max(40, kcal * 0.35)) kcal = Math.round(fromMacros);
  const unit = UNITS.includes(out.unit) ? out.unit : 'piece';
  const grams = num(out.gramsPerUnit, 1, 1000) ?? 100;
  const id = `est-${slug(name) || slug(raw) || 'food'}`;
  const aliases = [...new Set([name.toLowerCase(), String(raw).toLowerCase().trim()].filter(Boolean))];
  if (typeof out.nameHi === 'string' && /[ऀ-ॿ]/.test(out.nameHi)) aliases.push(out.nameHi.trim());
  return {
    id,
    name,
    nameHi: typeof out.nameHi === 'string' && out.nameHi.trim() ? out.nameHi.trim().slice(0, 60) : name,
    aliases,
    servings: { [unit]: Math.round(grams) },
    per100: { kcal: Math.round(kcal), carbs, fat, protein, sodium: num(n.sodium, 0, 5000) ?? 0, sugar: num(n.sugar, 0, 100) ?? 0 },
    contains: (Array.isArray(out.contains) ? out.contains : []).filter((c) => CONTAINS.includes(c)),
    estimated: true,
    verified: false,
  };
}

async function askModel(raw, { env, fetchImpl }) {
  const base = env.LLM_BASE_URL.replace(/\/+$/, '');
  const res = await fetchImpl(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.LLM_API_KEY}`, 'api-key': env.LLM_API_KEY },
    body: JSON.stringify({
      model: env.LLM_MODEL,
      messages: [{ role: 'system', content: PROMPT }, { role: 'user', content: `Food: ${String(raw).slice(0, 80)}` }],
      response_format: { type: 'json_object' },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`estimate http ${res.status}`);
  return JSON.parse((await res.json()).choices?.[0]?.message?.content ?? '{}');
}

/** The parsed item for `qty` `unit` of a food (same shape the parser and LLM layer return). */
export function itemFor(food, qty = 1, unit) {
  const q = Number(qty) > 0 && Number(qty) <= 50 ? Number(qty) : 1;
  let u = unit && toGrams(food, q, unit) != null ? unit : defaultUnit(food);
  let grams = toGrams(food, q, u);
  if (!(grams > 0)) { u = defaultUnit(food); grams = toGrams(food, q, u); }
  return {
    raw: food.name, foodId: food.id, name: food.name, nameHi: food.nameHi, hadAmount: true,
    qty: q, unit: u, grams, ...nutrientsFor(food, grams), confident: true,
    ...(food.estimated ? { estimated: true } : {}),
    alternatives: [{ id: food.id, name: food.name }],
  };
}

/**
 * Resolve the unmatched items of a log_food result with AI estimates. Items the model cannot
 * estimate stay unmatched (the app then asks the user to say it differently).
 */
export async function resolveUnmatched(parsed, { store, env = process.env, fetchImpl = fetch } = {}) {
  if (parsed?.intent !== 'log_food' || !parsed.items.some((i) => !i.foodId)) return parsed;
  const items = await Promise.all(parsed.items.map(async (i) => {
    if (i.foodId) return i;
    try {
      const est = checkEstimate(await askModel(i.raw, { env, fetchImpl }), i.raw);
      if (!est) return i;
      const food = FOOD_BY_ID[est.id] ?? (store ? store.addCustomFood(est) : est);
      return itemFor(food, i.qty, i.unit);
    } catch (e) {
      console.warn('estimate failed:', e.message);
      return i;
    }
  }));
  return { ...parsed, items };
}
