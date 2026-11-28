// Azure OpenAI client (chat completions on the "v1" endpoint), used when
// AZURE_OPENAI_API_KEY is set. Plain fetch, no SDK. `fetchImpl` is injectable so the
// request shape and the error handling are unit-tested without a key.

export const AZURE_DEFAULT_ENDPOINT = 'https://pre-po.cognitiveservices.azure.com/openai/v1/';
export const AZURE_DEFAULT_DEPLOYMENT = 'gpt-5.4-mini-auto-search-pqr';

/** Build the request body. `schema` (JSON Schema) turns on strict structured output. */
export function buildAzureBody({ deployment, system, content, schema, maxTokens = 2000 }) {
  const body = {
    model: deployment,
    // gpt-5 family: `max_completion_tokens` (not `max_tokens`) and no custom temperature
    max_completion_tokens: maxTokens,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content },
    ],
  };
  if (schema) {
    body.response_format = {
      type: 'json_schema',
      json_schema: { name: 'bolo_fit_reply', strict: true, schema },
    };
  }
  return body;
}

/** Pull the reply text out of a chat completion, or null if there is none to use. */
export function parseAzureReply(data) {
  const choice = data?.choices?.[0];
  if (!choice) return null;
  if (choice.message?.refusal) return null; // the model declined
  if (choice.finish_reason === 'length' || choice.finish_reason === 'content_filter') return null; // cut off or filtered
  const text = choice.message?.content;
  return typeof text === 'string' && text.trim() ? text : null;
}

/**
 * Ask the model. Returns { text } on success, or { text: null, status, rejected } on failure,
 * where `rejected` is true for 401/403 (the key is wrong or revoked).
 */
export async function askAzure({ endpoint, key, deployment, system, content, schema, timeoutMs = 20_000, fetchImpl = fetch }) {
  const url = `${endpoint.replace(/\/+$/, '')}/chat/completions`;
  try {
    const r = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify(buildAzureBody({ deployment, system, content, schema })),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) {
      let detail = '';
      try {
        const j = await r.json();
        detail = j?.error?.code || j?.error?.message || '';
      } catch {
        /* no body */
      }
      return { text: null, status: r.status, rejected: r.status === 401 || r.status === 403, detail: String(detail).slice(0, 160) };
    }
    return { text: parseAzureReply(await r.json()), status: r.status, rejected: false };
  } catch (err) {
    return { text: null, status: 0, rejected: false, detail: String(err?.cause?.code ?? err?.message ?? err).slice(0, 160) };
  }
}
