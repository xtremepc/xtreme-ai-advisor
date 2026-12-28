const { fetchJson } = require('./fetchjson');

const BASE = 'https://huggingface.co/spaces/OpenEvals/local-llm-leaderboard/resolve/main';
const MAX_BYTES = 2 * 1024 * 1024;
const CACHE_KEY = 'leaderboardCache';
const REFRESH_MS = 6 * 60 * 60 * 1000;
const MEMORY_FIELDS = ['file_gb', 'min_vram_gb', 'min_unified_gb'];

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const rowsOf = (json) => (json && typeof json === 'object' && Array.isArray(json.rows) ? json.rows : null);

// Schema: tre file con `rows`; results.json deve avere ancora i campi di memoria (altrimenti il formato è cambiato).
function schemaOk(index, results, speed) {
  if (!index || !results || !speed) return false;
  const withMemory = results.some((r) => r && typeof r === 'object' && MEMORY_FIELDS.every((f) => Object.hasOwn(r, f)));
  return withMemory;
}

// Unisce i tre file: results → index per `model`; solo llama.cpp con memoria numerica;
// per lo stesso file (base_model + quant) resta la riga con `index` più alto.
function buildRows(index, results, speed) {
  const byModel = new Map();
  for (const r of index) {
    if (r && typeof r.model === 'string' && typeof r.key === 'string' && isNum(r.index)) byModel.set(r.model, r);
  }
  const tok = new Map();
  for (const r of speed) {
    if (r && typeof r.key === 'string' && isNum(r.tok_s)) tok.set(r.key, r.tok_s);
  }
  const best = new Map();
  for (const r of results) {
    if (!r || r.engine !== 'llama.cpp' || !MEMORY_FIELDS.every((f) => isNum(r[f]))) continue;
    const ix = byModel.get(r.model);
    if (!ix) continue;
    const id = `${r.base_model}\u0000${r.quant}`;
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

// -> {rows, fetchedAt} | null. Al massimo una richiesta ogni 6 ore (cache in `store`).
// Rete o formato non validi → null, senza toccare la cache buona.
async function loadLeaderboard({ fetch, store, now = Date.now() }) {
  const cached = store.get(CACHE_KEY);
  if (cached && Array.isArray(cached.rows) && isNum(cached.fetchedAt)
      && cached.fetchedAt <= now && now - cached.fetchedAt < REFRESH_MS) {
    return cached;
  }
  const get = (name) => fetchJson(`${BASE}/${name}.json`, { maxBytes: MAX_BYTES, fetch });
  const [index, results, speed] = (await Promise.all([get('index'), get('results'), get('speed')])).map(rowsOf);
  if (!schemaOk(index, results, speed)) return null;
  const rows = buildRows(index, results, speed);
  if (rows.length === 0) return null;
  const out = { rows, fetchedAt: now };
  store.set(CACHE_KEY, out);
  return out;
}

// Ultima classifica salvata (anche vecchia), o null: serve quando la rete non risponde.
function cachedLeaderboard(store) {
  const c = store.get(CACHE_KEY);
  return c && Array.isArray(c.rows) && isNum(c.fetchedAt) ? c : null;
}

module.exports = { loadLeaderboard, cachedLeaderboard, buildRows };
