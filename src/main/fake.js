// Dati finti fissi (XA_FAKE_DATA=1) per la prova automatica e le schermate: nessun comando di sistema e
// nessuna rete. Stesse forme dei canali veri; i task successivi estendono getData.
const PROFILE = {
  os: { platform: 'win32', name: 'Windows 11 Pro', release: '10.0.22631' },
  cpu: { brand: 'Intel Core i7-13700K', cores: 16, threads: 24 },
  ramGb: 32,
  gpus: [{ vendor: 'nvidia', model: 'NVIDIA GeForce RTX 4070', vramGb: 12, dedicated: true, source: 'nvidia-smi' }],
  apple: { silicon: false, unifiedGb: null },
  diskFreeGb: 500,
  notes: [],
};

const DATA = { schema: 1, fake: true, updated: '2026-12-28', categories: [] };

function createFake() {
  return {
    getProfile: async () => structuredClone(PROFILE),
    getData: async () => structuredClone(DATA),
  };
}

module.exports = { createFake, PROFILE, DATA };
