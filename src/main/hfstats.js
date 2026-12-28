const { fetchJsonStatus } = require('./fetchjson');

const API = 'https://huggingface.co/api/models';
const MAX_BYTES = 512 * 1024;
const CACHE_KEY = 'hfStatsCache';
const TTL_MS = 24 * 60 * 60 * 1000;
const PARALLEL = 6;
const DEADLINE_MS = 4000;
const REPO_RE = /^[\w.-]+\/[\w.-]+$/;

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

async function fetchOne(repo, { fetch, timeoutMs }) {
  const { status, data } = await fetchJsonStatus(`${API}/${repo}`, { maxBytes: MAX_BYTES, fetch, timeoutMs });
  if (status === 404) return { downloads: null, likes: null, lastModified: null, gone: true };
  if (!data || typeof data !== 'object') return null; // errore o timeout: voce assente, non «sparito»
  return {
    downloads: isNum(data.downloads) ? data.downloads : null,
    likes: isNum(data.likes) ? data.likes : null,
    lastModified: typeof data.lastModified === 'string' ? data.lastModified : null,
    gone: false,
  };
}

// -> Map<repo, {downloads, likes, lastModified, gone}>. 404 → gone; errore/timeout → assente.
// Cache 24 ore (solo risposte vere), al massimo 6 richieste in parallelo. Tempo massimo complessivo
// `deadlineMs` (4 s): allo scadere si restituisce quello che è arrivato; i repository rimasti senza risposta
// restano senza statistiche (assenti, mai «spariti») e le risposte tardive si ignorano.
async function loadHfStats(repos, { fetch, store, now = Date.now(), timeoutMs, force = false, deadlineMs = DEADLINE_MS } = {}) {
  const cache = { ...(store.get(CACHE_KEY) || {}) };
  const out = new Map();
  const todo = [];
  for (const repo of new Set(repos)) {
    if (typeof repo !== 'string' || !REPO_RE.test(repo)) continue;
    const c = cache[repo];
    if (!force && c && isNum(c.fetchedAt) && c.fetchedAt <= now && now - c.fetchedAt < TTL_MS) {
      const { fetchedAt, ...stat } = c;
      out.set(repo, stat);
    } else {
      todo.push(repo);
    }
  }
  if (!todo.length) return out;
  let next = 0;
  let done = false;
  const worker = async () => {
    while (!done && next < todo.length) {
      const repo = todo[next++];
      const stat = await fetchOne(repo, { fetch, timeoutMs });
      if (stat && !done) {
        out.set(repo, stat);
        cache[repo] = { ...stat, fetchedAt: now };
      }
    }
  };
  let timer;
  const deadline = new Promise((resolve) => { timer = setTimeout(resolve, deadlineMs); });
  try {
    await Promise.race([Promise.all(Array.from({ length: Math.min(PARALLEL, todo.length) }, worker)), deadline]);
  } finally {
    done = true;
    clearTimeout(timer);
  }
  store.set(CACHE_KEY, cache);
  return new Map(out);
}

module.exports = { loadHfStats };
