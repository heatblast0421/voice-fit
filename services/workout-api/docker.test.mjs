import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The Docker image copies api files by name. A new module that server.mjs imports but the
// Dockerfile doesn't copy makes the container crash on start (and judges run it from a clean clone).
test('every local module the server imports is copied into the Docker image', () => {
  const imports = new Set();
  for (const f of ['server.mjs', 'lib.mjs', 'llm.mjs']) {
    for (const m of readFileSync(new URL(`./${f}`, import.meta.url), 'utf8').matchAll(/from\s+'\.\/([\w.-]+\.mjs)'/g)) imports.add(m[1]);
  }
  const docker = readFileSync(new URL('./Dockerfile', import.meta.url), 'utf8');
  const copied = docker.split('\n').filter((l) => l.startsWith('COPY') && l.includes('./')).join(' ');
  assert.ok(imports.size >= 2, 'found the imports');
  for (const mod of [...imports, 'server.mjs']) assert.ok(copied.includes(mod), `${mod} is imported but not in the Dockerfile COPY line`);
});

// Request handlers must go through the provider switch (askLlm). Calling the Claude-only
// helper directly crashes when only an Azure key is configured.
test('request handlers use askLlm, not a provider-specific function', () => {
  const src = readFileSync(new URL('./server.mjs', import.meta.url), 'utf8');
  assert.equal([...src.matchAll(/await askClaude\(/g)].length, 0, 'handlers must not await askClaude directly');
  assert.equal([...src.matchAll(/return askClaude\(/g)].length, 1, 'only askLlm itself delegates to askClaude');
  assert.ok((src.match(/await askLlm\(/g) ?? []).length >= 2, 'plan and coach handlers call askLlm');
});
