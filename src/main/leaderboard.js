const { fetchJson } = require('./fetchjson');

const BASE = 'https://huggingface.co/spaces/OpenEvals/local-llm-leaderboard/resolve/main';
const MAX_BYTES = 2 * 1024 * 1024;
const CACHE_KEY = 'leaderboardCache';
const REFRESH_MS = 6 * 60 * 60 * 1000;
const RETRY_MS = 30 * 60 * 1000;
const ATTEMPT_KEY = 'leaderboardAttempt';
const MEMORY_FIELDS = ['file_gb', 'min_vram_gb', 'min_unified_gb'];

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isText = (v) => typeof v === 'string' && v.length > 0;
const rowsOf = (json) => (json && typeof json === 'object' && Array.isArray(json.rows) ? json.rows : null);

// Schema: tre file con `rows`; results.json deve avere ancora i campi di memoria (altrimenti il formato è cambiato).
function schemaOk(index, results, speed) {
  if (!index || !results || !speed) return false;
  const withMemory = results.some((r) => r && typeof r === 'object' && MEMORY_FIELDS.every((f) => Object.hasOwn(r, f)));
  return withMemory;
}

// Unisce i tre file: results → index per nome del modello (in index.json il nome della riga di results è
// `deepswe_model`, con l'harness tra parentesi; `model` se manca); solo llama.cpp con memoria numerica;
// per lo stesso file resta la riga con `index` più alto. Lo stesso file = stesso repository (org + family della
// riga) + base_model + quant: repository diversi con la stessa quantizzazione (QUASAR, ThinkingCap, Swift…)
// restano righe distinte. Senza org/family si distingue per `model`.
const fileId = (r) => (isText(r.org) && isText(r.family)
  ? `${r.org}\u0000${r.family}\u0000${r.base_model}\u0000${r.quant}`
  : `model\u0000${r.model}`);

function buildRows(index, results, speed) {
  const byModel = new Map();
  for (const r of index) {
    if (!r || typeof r.key !== 'string' || !isNum(r.index)) continue;
    const name = isText(r.deepswe_model) ? r.deepswe_model : r.model;
    if (isText(name)) byModel.set(name, r);
  }
  const tok = new Map();
  for (const r of speed) {
    if (r && typeof r.key === 'string' && isNum(r.tok_s)) tok.set(r.key, r.tok_s);
  }
  const best = new Map();
  for (const r of results) {
    if (!r || r.engine !== 'llama.cpp' || !isText(r.model) || !isText(r.base_model) || !isText(r.quant) || !MEMORY_FIELDS.every((f) => isNum(r[f]))) continue;
    const ix = byModel.get(r.model);
    if (!ix) continue;
    const id = fileId(r);
    if (best.has(id) && best.get(id).index >= ix.index) continue;
    best.set(id, {
      key: ix.key,
      model: r.model,
      baseModel: r.base_model,
      quant: r.quant,
      fileGb: r.file_gb,
      minVramGb: r.min_vram_gb,
      minUnifiedGb: r.min_unified_gb,
      index: ix.index,
      rank: isNum(ix.rank) ? ix.rank : null,
      tokS: tok.get(ix.key) ?? null,
    });
  }
  return [...best.values()].sort((a, b) => b.index - a.index);
}

// -> {rows, fetchedAt, stale?} | null. Al massimo una richiesta ogni 6 ore (cache in `store`).
// Se l'aggiornamento fallisce (rete o formato) si restituisce l'ultima classifica buona con stale: true,
// senza toccarla; null solo senza cache. `force` salta il limite di 6 ore, non quello dei 30 minuti dopo un errore. Dopo un errore non si riprova per 30 minuti.
async function loadLeaderboard({ fetch, store, now = Date.now(), force = false }) {
  const cached = cachedLeaderboard(store);
  if (!force && cached && cached.fetchedAt <= now && now - cached.fetchedAt < REFRESH_MS) return cached;
  const stale = () => (cached ? { ...cached, stale: true } : null);
  const failedAt = store.get(ATTEMPT_KEY);
  if (isNum(failedAt) && failedAt <= now && now - failedAt < RETRY_MS) return stale();

  const get = (name) => fetchJson(`${BASE}/${name}.json`, { maxBytes: MAX_BYTES, fetch });
  const [index, results, speed] = (await Promise.all([get('index'), get('results'), get('speed')])).map(rowsOf);
  const rows = schemaOk(index, results, speed) ? buildRows(index, results, speed) : [];
  if (rows.length === 0) {
    store.set(ATTEMPT_KEY, now);
    return stale();
  }
  const out = { rows, fetchedAt: now };
  store.set(CACHE_KEY, out);
  store.set(ATTEMPT_KEY, null);
  return out;
}

// Ultima classifica salvata (anche vecchia), o null: serve quando la rete non risponde.
function cachedLeaderboard(store) {
  const c = store.get(CACHE_KEY);
  return c && Array.isArray(c.rows) && isNum(c.fetchedAt) ? c : null;
}

module.exports = { loadLeaderboard, cachedLeaderboard, buildRows };
