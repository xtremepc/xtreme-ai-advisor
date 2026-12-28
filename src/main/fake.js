// Dati finti fissi (XA_FAKE_DATA=1) per la prova automatica e le schermate: nessun comando di sistema e
// nessuna rete. I consigli escono dalla pipeline vera (catalogo incluso + classifica finta).
const fs = require('node:fs');
const path = require('node:path');
const { createAdvisor } = require('./advisor');
const { validateCatalog } = require('../shared/catalog-schema');

const PROFILE = {
  os: { platform: 'win32', name: 'Windows 11 Pro', release: '10.0.22631' },
  cpu: { brand: 'Intel Core i7-13700K', cores: 16, threads: 24 },
  ramGb: 32,
  gpus: [{ vendor: 'nvidia', model: 'NVIDIA GeForce RTX 4070', vramGb: 12, dedicated: true, source: 'nvidia-smi' }],
  apple: { silicon: false, unifiedGb: null },
  diskFreeGb: 500,
  notes: [],
};

// Righe nella forma di loadLeaderboard (valori in stile fixture, finti).
const FAKE_FETCHED_AT = Date.parse('2026-12-28T08:00:00Z');
const LB_ROWS = [
  { key: 'qwen4-q2', model: 'Qwen4 UD-Q2_K_XL (llama.cpp, high)', baseModel: 'Qwen4-35B-A3B', quant: 'UD-Q2_K_XL', fileGb: 27.68, minVramGb: 23.1, minUnifiedGb: 34.9, index: 52.1, rank: 61, tokS: 85.1 },
  { key: 'inkling-q4', model: 'Inkling 2 Mini UD-Q4_K_XL (llama.cpp, high)', baseModel: 'Inkling 2 Mini', quant: 'UD-Q4_K_XL', fileGb: 17.63, minVramGb: 23, minUnifiedGb: 23.5, index: 45.6, rank: 75, tokS: 37.1 },
  { key: 'qwen4-8b-q4', model: 'Qwen4 8B Q4_K_M (llama.cpp, high)', baseModel: 'Qwen4-8B', quant: 'Q4_K_M', fileGb: 5.1, minVramGb: 7.2, minUnifiedGb: 8.4, index: 38.4, rank: 112, tokS: 74.3 },
];

function createFake({ bundledPath = path.join(__dirname, '..', '..', 'data', 'catalogo.json') } = {}) {
  const advisor = createAdvisor({
    detect: async () => structuredClone(PROFILE),
    loaders: {
      catalog: async () => {
        const r = validateCatalog(JSON.parse(fs.readFileSync(bundledPath, 'utf8')));
        if (!r.ok) throw new Error('catalogo incluso non valido');
        // Il catalogo incluso può avere punteggi vuoti: nei dati finti li riempiamo (mai nell'app vera).
        let n = 0;
        for (const m of r.catalog.models) {
          for (const v of m.variants) if (v.score === null) v.score = 40 + (n++ % 5) * 6;
        }
        return { catalog: r.catalog, source: 'bundled', updated: r.catalog.updated };
      },
      leaderboard: async () => ({ rows: structuredClone(LB_ROWS), fetchedAt: FAKE_FETCHED_AT }),
      hfStats: async () => new Map(),
    },
  });
  const withFake = (fn) => async () => ({ ...(await fn()), fake: true });
  return { getProfile: advisor.getProfile, getData: withFake(advisor.getData), refresh: withFake(advisor.refresh) };
}

module.exports = { createFake, PROFILE, LB_ROWS };
