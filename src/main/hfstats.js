const { fetchJsonStatus } = require('./fetchjson');

const API = 'https://huggingface.co/api/models';
const MAX_BYTES = 512 * 1024;
const CACHE_KEY = 'hfStatsCache';
const TTL_MS = 24 * 60 * 60 * 1000;
const PARALLEL = 6;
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
// Cache 24 ore (solo risposte vere), al massimo 6 richieste in parallelo.
async function loadHfStats(repos, { fetch, store, now = Date.now(), timeoutMs, force = false } = {}) {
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
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const repo = todo[next++];
      const stat = await fetchOne(repo, { fetch, timeoutMs });
      if (stat) {
        out.set(repo, stat);
        cache[repo] = { ...stat, fetchedAt: now };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, todo.length) }, worker));
  if (todo.length) store.set(CACHE_KEY, cache);
  return out;
}

module.exports = { loadHfStats };
