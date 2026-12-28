// GET di un JSON con tempo massimo, limite di dimensione e stessa origine. Mai un'eccezione.
const DEFAULT_TIMEOUT_MS = 8000;

// -> {status, data}. status: codice HTTP, oppure 0 se la richiesta non è andata a buon fine
// (rete, tempo scaduto, origine diversa, troppo grande). data: JSON letto, o null.
async function fetchJsonStatus(url, { maxBytes, timeoutMs = DEFAULT_TIMEOUT_MS, fetch: doFetch = globalThis.fetch, headers } = {}) {
  const ctrl = new AbortController();
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => { ctrl.abort(); resolve({ status: 0, data: null }); }, timeoutMs);
  });
  const run = (async () => {
    const res = await doFetch(url, { signal: ctrl.signal, headers });
    if (!res) return { status: 0, data: null };
    // I redirect si seguono solo dentro la stessa origine.
    if (typeof res.url === 'string' && res.url && new URL(res.url).origin !== new URL(url).origin) {
      return { status: 0, data: null };
    }
    if (!res.ok) return { status: res.status ?? 0, data: null };
    const text = await res.text();
    if (typeof text !== 'string' || (maxBytes && text.length > maxBytes)) return { status: 0, data: null };
    return { status: res.status ?? 200, data: JSON.parse(text) };
  })().catch(() => ({ status: 0, data: null }));
  try {
    return await Promise.race([run, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson(url, opts) {
  const { data } = await fetchJsonStatus(url, opts);
  return data ?? null;
}

module.exports = { fetchJson, fetchJsonStatus, DEFAULT_TIMEOUT_MS };
