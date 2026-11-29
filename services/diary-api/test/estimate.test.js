import test from 'node:test';
import assert from 'node:assert/strict';
import { checkEstimate, resolveUnmatched } from '../src/estimate.js';
import { FOOD_BY_ID } from '../src/foods.js';
import { parseUtterance } from '../src/parser.js';
import { Store } from '../src/store.js';

const env = { LLM_API_KEY: 'k', LLM_BASE_URL: 'http://llm.test/v1', LLM_MODEL: 'm' };
const fakeFetch = (content) => async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(content) } }] }) });
const GOOD = {
  isFood: true, name: 'Ragi Dosa', nameHi: 'रागी डोसा', unit: 'piece', gramsPerUnit: 100,
  per100g: { kcal: 180, carbs: 30, fat: 4, protein: 5, sodium: 300, sugar: 1 }, contains: [],
};

test('moong dal chilla is in the table and matched as one food (not plain dal)', () => {
  for (const text of ['2 moong dal chilla', 'moong daal cheela', 'मूंग दाल चीला']) {
    const r = parseUtterance(text, { hour: 9 });
    assert.equal(r.intent, 'log_food', text);
    assert.equal(r.items[0].foodId, 'moong-dal-chilla', text);
  }
  assert.equal(FOOD_BY_ID['moong-dal-chilla'].servings.piece, 80);
});

test('a sane estimate becomes an estimated food; nonsense and non-food are rejected', () => {
  const f = checkEstimate(GOOD, 'ragi dosa');
  assert.equal(f.id, 'est-ragi-dosa');
  assert.equal(f.estimated, true);
  assert.deepEqual(f.servings, { piece: 100 });
  assert.equal(checkEstimate({ ...GOOD, isFood: false }, 'soap'), null);
  assert.equal(checkEstimate({ ...GOOD, per100g: { ...GOOD.per100g, carbs: 90, fat: 40 } }, 'x'), null); // > 100 g of macros
  // calories that disagree with the macros are recomputed from them
  const fixed = checkEstimate({ ...GOOD, per100g: { ...GOOD.per100g, kcal: 800 } }, 'ragi dosa');
  assert.equal(fixed.per100.kcal, 30 * 4 + 5 * 4 + 4 * 9);
});

test('unmatched foods are resolved with an estimate, saved, and can be committed', async () => {
  const store = new Store('');
  const parsed = { intent: 'log_food', meal: 'breakfast', items: [{ raw: 'ragi dosa', qty: 2, foodId: null, confident: false, alternatives: [] }] };
  const r = await resolveUnmatched(parsed, { store, env, fetchImpl: fakeFetch(GOOD) });
  const item = r.items[0];
  assert.equal(item.foodId, 'est-ragi-dosa');
  assert.equal(item.estimated, true);
  assert.equal(item.grams, 200);
  assert.equal(item.kcal, 360);
  assert.ok(FOOD_BY_ID['est-ragi-dosa'], 'registered for commit');
  assert.equal(store.data.customFoods.length, 1);
  const entry = store.addFood({ date: '2026-11-29', meal: 'breakfast', foodId: item.foodId, qty: item.qty, unit: item.unit });
  assert.equal(entry.estimated, true);
  // next time it is matched by the rule parser too
  assert.equal(parseUtterance('ragi dosa', { hour: 9 }).items[0].foodId, 'est-ragi-dosa');
});

test('a failed estimate leaves the item unmatched (the app asks again)', async () => {
  const parsed = { intent: 'log_food', meal: 'lunch', items: [{ raw: 'blorp', qty: 1, foodId: null, confident: false, alternatives: [] }] };
  const r = await resolveUnmatched(parsed, { store: new Store(''), env, fetchImpl: fakeFetch({ isFood: false }) });
  assert.equal(r.items[0].foodId, null);
});
