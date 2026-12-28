// Funzioni comuni agli strumenti del catalogo: API pubblica di Hugging Face (senza token) e classifica OpenEvals.
// Solo GET verso huggingface.co. GB = 10^9 byte, come la classifica.
const HF = 'https://huggingface.co';
const LB = `${HF}/spaces/OpenEvals/local-llm-leaderboard/resolve/main`;
const TIMEOUT_MS = 30_000;

export const GB = 1e9;
export const round2 = (n) => Math.round(n * 100) / 100;

// -> {status, json}. status 0 = rete. Riprova una volta su errore di rete o 5xx/429.
export async function getJson(url) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: 'application/json' } });
      if (res.status >= 500 || res.status === 429) { if (attempt === 0) continue; return { status: res.status, json: null }; }
      if (!res.ok) return { status: res.status, json: null };
      return { status: res.status, json: await res.json() };
    } catch {
      if (attempt === 1) return { status: 0, json: null };
    }
  }
  return { status: 0, json: null };
}

// Repository con l'elenco dei file e le dimensioni. -> {status, files: Map(path → byte), gated, license} | {status}
export async function repoInfo(repo) {
  const { status, json } = await getJson(`${HF}/api/models/${repo}?blobs=true`);
  if (!json || !Array.isArray(json.siblings)) return { status };
  const files = new Map();
  for (const s of json.siblings) if (s && typeof s.rfilename === 'string') files.set(s.rfilename, Number.isFinite(s.size) ? s.size : null);
  const card = json.cardData || {};
  const license = card.license === 'other' && card.license_name ? card.license_name : (card.license ?? null);
  return { status, id: json.id, files, gated: json.gated || false, license };
}

const SHARD = /^(.*)-(\d{5})-of-(\d{5})(\.[a-z]+)$/;

// Byte di un file del catalogo nel repository:
// - «cartella/» → somma dei file della cartella (i modelli spezzati in sottocartella);
// - «…-00001-of-0000N.ext» → somma di tutte le N parti, che devono esserci tutte;
// - altrimenti il file singolo.
// -> {bytes, parts} | {error}
export function sizeOf(files, file) {
  if (file.endsWith('/')) {
    const parts = [...files.keys()].filter((p) => p.startsWith(file));
    if (!parts.length) return { error: 'cartella assente' };
    if (parts.some((p) => files.get(p) === null)) return { error: 'dimensione non letta' };
    return { bytes: parts.reduce((s, p) => s + files.get(p), 0), parts };
  }
  const m = SHARD.exec(file);
  if (m) {
    const n = Number(m[3]);
    const parts = Array.from({ length: n }, (_, i) => `${m[1]}-${String(i + 1).padStart(5, '0')}-of-${m[3]}${m[4]}`);
    const missing = parts.filter((p) => !files.has(p));
    if (missing.length) return { error: `parti mancanti: ${missing.join(', ')}` };
    if (parts.some((p) => files.get(p) === null)) return { error: 'dimensione non letta' };
    return { bytes: parts.reduce((s, p) => s + files.get(p), 0), parts };
  }
  if (!files.has(file)) return { error: 'file assente' };
  if (files.get(file) === null) return { error: 'dimensione non letta' };
  return { bytes: files.get(file), parts: [file] };
}

// Classifica: righe di index.json unite a results.json per nome (`deepswe_model`, o `model`), solo llama.cpp con
// memoria numerica. -> [{key, model, baseModel, family, org, quant, fileGb, minVramGb, minUnifiedGb, index, rank}]
export async function leaderboardRows() {
  const [index, results] = await Promise.all([getJson(`${LB}/index.json`), getJson(`${LB}/results.json`)]);
  if (!index.json || !results.json || !Array.isArray(index.json.rows) || !Array.isArray(results.json.rows)) {
    throw new Error('classifica non leggibile');
  }
  const byName = new Map(results.json.rows.filter((r) => r && typeof r.model === 'string').map((r) => [r.model, r]));
  const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
  const out = [];
  for (const i of index.json.rows) {
    const r = byName.get(i.deepswe_model || i.model);
    if (!r || r.engine !== 'llama.cpp' || !isNum(r.file_gb) || !isNum(r.min_vram_gb) || !isNum(r.min_unified_gb)) continue;
    out.push({
      key: i.key, model: i.model, baseModel: r.base_model, family: r.family || null, org: r.org || null, quant: r.quant,
      fileGb: r.file_gb, minVramGb: r.min_vram_gb, minUnifiedGb: r.min_unified_gb,
      index: isNum(i.index) ? i.index : null, rank: isNum(i.rank) ? i.rank : null,
    });
  }
  return out;
}

// Esegue `fn` su ogni elemento con al massimo `n` richieste insieme.
export async function mapLimit(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
  return out;
}

export const HF_BASE = HF;
