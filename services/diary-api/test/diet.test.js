import test from 'node:test';
import assert from 'node:assert/strict';
import { avoidFromNotes, clashes } from '../src/diet.js';

const avoid = (...notes) => [...avoidFromNotes(notes)].sort();

test('vegetarian avoids chicken and fish; eggs only when the user says so', () => {
  assert.deepEqual(avoid('vegetarian'), ['chicken', 'fish']);
  assert.deepEqual(avoid('vegetarian, no eggs'), ['chicken', 'egg', 'fish']);
  assert.deepEqual(avoid('vegetarian, eats eggs'), ['chicken', 'fish']);
});

test('allergies and "no X" notes, in English and Hindi', () => {
  assert.deepEqual(avoid('dairy allergy'), ['dairy']);
  assert.deepEqual(avoid('lactose intolerant'), ['dairy']);
  assert.deepEqual(avoid('no milk'), ['dairy']);
  assert.deepEqual(avoid('डेयरी से एलर्जी'), ['dairy']);
  assert.deepEqual(avoid('अंडे नहीं खाते'), ['egg']);
  assert.deepEqual(avoid('does not eat fish'), ['fish']);
  assert.deepEqual(avoid('no meat'), ['chicken', 'fish']);
});

test('vegan avoids everything we label; a liking is not an avoidance', () => {
  assert.deepEqual(avoid('vegan'), ['chicken', 'dairy', 'egg', 'fish']);
  assert.deepEqual(avoid('likes paneer and eggs'), []);
  assert.deepEqual(avoid('wants to lose weight', 'goal: 40 g protein a meal'), []);
  assert.deepEqual(avoid(), []);
});

test('each note is judged alone, so a "no" in one note does not turn another into an avoidance', () => {
  assert.deepEqual(avoid('eats eggs', 'no dairy'), ['dairy']);
});

test('clashes lists suggested foods that contain something avoided', () => {
  const a = avoidFromNotes(['vegetarian, no eggs, dairy allergy']);
  assert.deepEqual(clashes(['dal', 'rajma', 'chole'], a), []);
  assert.deepEqual(clashes(['paneer-paratha', 'dal', 'curd', 'egg', 'chicken-breast', 'nonsense'], a).map((c) => c.id),
    ['paneer-paratha', 'curd', 'egg', 'chicken-breast']);
  assert.deepEqual(clashes(['curd'], a)[0], { id: 'curd', name: 'Curd / Dahi', contains: ['dairy'] });
  assert.deepEqual(clashes(['curd'], new Set()), []);
});
