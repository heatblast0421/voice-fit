import test from 'node:test';
import assert from 'node:assert/strict';
import { VOICES, paceFor, speakerFor } from '../src/voices.js';

test('a listed voice is sent as-is to the newer model', () => {
  assert.equal(speakerFor('bulbul:v4-flash', 'ritu_hi_medical', {}), 'ritu_hi_medical');
});

test('unknown or missing voices are ignored, so the browser cannot pick an arbitrary one', () => {
  assert.equal(speakerFor('bulbul:v4-flash', 'hacker_voice', {}), undefined);
  assert.equal(speakerFor('bulbul:v4-flash', undefined, {}), undefined);
  assert.equal(speakerFor('bulbul:v4-flash', '', {}), undefined);
});

test('SARVAM_SPEAKER is the default, and a request overrides it; a bad default is ignored', () => {
  const env = { SARVAM_SPEAKER: 'simran_hi_assistant' };
  assert.equal(speakerFor('bulbul:v4-flash', undefined, env), 'simran_hi_assistant');
  assert.equal(speakerFor('bulbul:v4-flash', 'amit_hi_conversational', env), 'amit_hi_conversational');
  assert.equal(speakerFor('bulbul:v4-flash', undefined, { SARVAM_SPEAKER: 'nope' }), undefined);
});

test('the fallback model gets the plain name, or nothing when v3 has no such voice', () => {
  assert.equal(speakerFor('bulbul:v3', 'ritu_hi_conversation', {}), 'ritu');
  assert.equal(speakerFor('bulbul:v3', 'shubh_enhi_companion', {}), 'shubh');
  assert.equal(speakerFor('bulbul:v3', 'shalini_hi_companion', {}), undefined);
});

test('pace defaults to a quicker 1.2, takes a request or SARVAM_PACE, and stays in range', () => {
  assert.equal(paceFor(undefined, {}), 1.2);
  assert.equal(paceFor(1.4, {}), 1.4);
  assert.equal(paceFor(undefined, { SARVAM_PACE: '1.1' }), 1.1);
  assert.equal(paceFor('1.4', { SARVAM_PACE: '1.1' }), 1.4);
  assert.equal(paceFor(9, {}), 1.6);
  assert.equal(paceFor(0.1, {}), 0.7);
  assert.equal(paceFor('fast', {}), 1.2);
});

test('every listed voice has an id, a name and a description', () => {
  assert.ok(VOICES.length >= 10);
  for (const v of VOICES) assert.ok(v.id && v.label && v.description, JSON.stringify(v));
  assert.equal(new Set(VOICES.map((v) => v.id)).size, VOICES.length);
});

test('every voice is tagged with its coach language, and both languages default to Ritu', async () => {
  const { DEFAULT_VOICE } = await import('../src/voices.js');
  assert.ok(VOICES.every((v) => v.lang === 'hi' || v.lang === 'en'));
  assert.ok(VOICES.filter((v) => v.lang === 'en').length >= 8);
  assert.equal(speakerFor('bulbul:v4-flash', DEFAULT_VOICE.en), 'ritu_en_medical');
  assert.equal(speakerFor('bulbul:v4-flash', DEFAULT_VOICE.hi), 'ritu_hi_conversation');
});
