import test from 'node:test';
import assert from 'node:assert/strict';

// Point the store at nothing so tests never write a file, and make sure no key is set.
process.env.DATA_FILE = '';
delete process.env.SARVAM_API_KEY;
delete process.env.LLM_API_KEY;
const { app } = await import('../src/server.js');

const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api`;
test.after(() => server.close());

const post = (path, body) =>
  fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('starts with no keys and reports it', async () => {
  assert.deepEqual(await (await fetch(`${base}/status`)).json(), { sarvam: false, llm: false });
  assert.equal((await post('/tts', { text: 'hi' })).status, 503);
  assert.equal((await post('/tts', { text: 'hi' })).statusText, 'Service Unavailable');
});

test('parse -> commit -> diary totals', async () => {
  const parsed = await (await post('/parse', { text: 'aaj breakfast mein 2 aloo parantha aur ek glass doodh', hour: 9 })).json();
  const date = '2026-11-28';
  const diary = await (await post('/commit', { date, parsed })).json();
  assert.equal(diary.meals.breakfast.length, 2);
  assert.ok(diary.totals.kcal > 300);

  const water = await (await post('/commit', { date, parsed: { intent: 'log_water', ml: 500 } })).json();
  assert.equal(water.water_ml, 500);

  const undone = await (await post('/commit', { date, parsed: { intent: 'undo' } })).json();
  assert.equal(undone.water_ml, 0);
});

test('unmatched food is rejected, nothing written', async () => {
  const date = '2030-01-01';
  const r = await post('/commit', { date, parsed: { intent: 'log_food', meal: 'lunch', items: [{ raw: 'zorg', foodId: null }] } });
  assert.equal(r.status, 400);
  const diary = await (await fetch(`${base}/diary?date=${date}`)).json();
  assert.equal(diary.totals.kcal, 0);
});

test('delete entry and 404', async () => {
  const date = '2030-02-02';
  await post('/diary/water', { date, ml: 250 });
  const d = await (await fetch(`${base}/diary?date=${date}`)).json();
  assert.equal(d.water_ml, 250);
  assert.equal(d.water.length, 1); // each water entry is listed
  const after = await (await fetch(`${base}/entry/${d.water[0].id}`, { method: 'DELETE' })).json();
  assert.equal(after.water_ml, 0); // and can be removed
  assert.equal((await fetch(`${base}/entry/999999`, { method: 'DELETE' })).status, 404);
});

test('voices endpoint lists the curated picker voices', async () => {
  const r = await (await fetch(`${base}/voices`)).json();
  assert.ok(r.voices.length >= 10);
  assert.ok(r.voices.every((v) => v.id && v.label));
  assert.equal(r.default, '');
});

test('food search finds hindi alias', async () => {
  const hits = await (await fetch(`${base}/foods?q=doodh`)).json();
  assert.equal(hits[0].id, 'milk');
});

test('clearing a day empties only that day', async () => {
  await post('/commit', { date: '2026-11-20', parsed: { intent: 'log_water', ml: 300 } });
  await post('/commit', { date: '2026-11-21', parsed: { intent: 'log_water', ml: 400 } });
  const d = await (await fetch(`${base}/day/2026-11-21`, { method: 'DELETE' })).json();
  assert.equal(d.water_ml, 0);
  assert.equal((await (await fetch(`${base}/diary?date=2026-11-20`)).json()).water_ml, 300);
});
