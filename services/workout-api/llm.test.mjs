import { test } from 'node:test';
import assert from 'node:assert/strict';
import { askAzure, buildAzureBody, parseAzureReply } from './llm.mjs';
import { PLAN_SCHEMA } from './lib.mjs';

const ok = (content, extra = {}) => ({ ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content, ...extra } }] }) });

test('request body matches the Azure v1 chat-completions shape', () => {
  const b = buildAzureBody({ deployment: 'dep', system: 'S', content: 'U', schema: PLAN_SCHEMA });
  assert.equal(b.model, 'dep');
  assert.equal(b.max_completion_tokens, 2000);
  assert.equal('max_tokens' in b, false);
  assert.equal('temperature' in b, false);
  assert.deepEqual(b.messages, [{ role: 'system', content: 'S' }, { role: 'user', content: 'U' }]);
  assert.equal(b.response_format.type, 'json_schema');
  assert.equal(b.response_format.json_schema.strict, true);
  assert.match(b.response_format.json_schema.name, /^[A-Za-z0-9_-]+$/);
  assert.equal(b.response_format.json_schema.schema, PLAN_SCHEMA);
});

test('no response_format when no schema is given', () => {
  assert.equal('response_format' in buildAzureBody({ deployment: 'd', system: 's', content: 'c' }), false);
});

test('sends the key as a Bearer token to <endpoint>/chat/completions', async () => {
  let seen;
  const fetchImpl = async (url, init) => { seen = { url, init }; return ok('hello'); };
  const r = await askAzure({ endpoint: 'https://x.example/openai/v1/', key: 'KEY123', deployment: 'dep', system: 's', content: 'c', fetchImpl });
  assert.equal(seen.url, 'https://x.example/openai/v1/chat/completions');
  assert.equal(seen.init.headers.authorization, 'Bearer KEY123');
  assert.equal(r.text, 'hello');
});

test('refusals, truncation and empty replies give null, never garbage', () => {
  assert.equal(parseAzureReply({ choices: [{ finish_reason: 'stop', message: { content: 'x', refusal: 'no' } }] }), null);
  assert.equal(parseAzureReply({ choices: [{ finish_reason: 'length', message: { content: '{"a":' } }] }), null);
  assert.equal(parseAzureReply({ choices: [{ finish_reason: 'content_filter', message: { content: '' } }] }), null);
  assert.equal(parseAzureReply({ choices: [{ finish_reason: 'stop', message: { content: '   ' } }] }), null);
  assert.equal(parseAzureReply({ choices: [] }), null);
  assert.equal(parseAzureReply(null), null);
});

test('401 and 403 are reported as a rejected key; other errors are not', async () => {
  const mk = (status, code) => async () => ({ ok: false, status, json: async () => ({ error: { code } }) });
  const a = await askAzure({ endpoint: 'https://x/', key: 'k', deployment: 'd', system: 's', content: 'c', fetchImpl: mk(401, 'PermissionDenied') });
  assert.deepEqual([a.text, a.status, a.rejected], [null, 401, true]);
  const b = await askAzure({ endpoint: 'https://x/', key: 'k', deployment: 'd', system: 's', content: 'c', fetchImpl: mk(403, 'x') });
  assert.equal(b.rejected, true);
  const c = await askAzure({ endpoint: 'https://x/', key: 'k', deployment: 'd', system: 's', content: 'c', fetchImpl: mk(429, 'rate_limit') });
  assert.deepEqual([c.status, c.rejected], [429, false]);
});

test('a network failure is not treated as a rejected key', async () => {
  const r = await askAzure({ endpoint: 'https://x/', key: 'k', deployment: 'd', system: 's', content: 'c', fetchImpl: async () => { throw Object.assign(new Error('fetch failed'), { cause: { code: 'ENOTFOUND' } }); } });
  assert.deepEqual([r.text, r.rejected, r.detail], [null, false, 'ENOTFOUND']);
});

test('the key is never part of an error detail', async () => {
  const r = await askAzure({ endpoint: 'https://x/', key: 'SECRETKEY', deployment: 'd', system: 's', content: 'c', fetchImpl: async () => ({ ok: false, status: 500, json: async () => ({ error: { message: 'boom' } }) }) });
  assert.equal(JSON.stringify(r).includes('SECRETKEY'), false);
});
