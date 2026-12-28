const fs = require('node:fs');
const { fetchJson } = require('./fetchjson');
const { validateCatalog } = require('../shared/catalog-schema');

const CATALOG_URL = 'https://xtremepc.it/ai-advisor/catalogo.json';
const MAX_BYTES = 2 * 1024 * 1024;
const CACHE_KEY = 'catalogCache';

const valid = (json) => {
  const r = validateCatalog(json);
  return r.ok ? r.catalog : null;
};

// Catalogo: remoto valido (salvato in cache) → cache valida → copia inclusa.
// Una copia remota o in cache più vecchia di quella inclusa non la sostituisce.
async function loadCatalog({ fetch, store, bundledPath, now = Date.now() }) {
  const bundled = valid(JSON.parse(fs.readFileSync(bundledPath, 'utf8')));
  if (!bundled) throw new Error('catalogo incluso non valido');
  const notOlder = (c) => c && c.updated >= bundled.updated;

  const remote = valid(await fetchJson(CATALOG_URL, { maxBytes: MAX_BYTES, fetch }));
  if (notOlder(remote)) {
    store.set(CACHE_KEY, { catalog: remote, fetchedAt: now });
    return { catalog: remote, source: 'remote', updated: remote.updated };
  }
  const cached = valid(store.get(CACHE_KEY)?.catalog);
  if (notOlder(cached)) return { catalog: cached, source: 'cache', updated: cached.updated };
  return { catalog: bundled, source: 'bundled', updated: bundled.updated };
}

module.exports = { loadCatalog, CATALOG_URL };
