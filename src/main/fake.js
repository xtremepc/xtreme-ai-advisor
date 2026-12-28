// Dati finti fissi (XA_FAKE_DATA=1) per la prova automatica e le schermate: nessun comando di sistema e
// nessuna rete. Stesse forme dei canali veri; i task successivi estendono getData.
const PROFILE = {
  platform: 'win32',
  cpu: { name: 'Intel Core i7-13700K', cores: 16 },
  ramGb: 32,
  gpus: [{ name: 'NVIDIA GeForce RTX 4070', vendor: 'nvidia', vramGb: 12, integrated: false }],
};

const DATA = { schema: 1, fake: true, updated: '2026-12-28', categories: [] };

function createFake() {
  return {
    getProfile: async () => structuredClone(PROFILE),
    getData: async () => structuredClone(DATA),
  };
}

module.exports = { createFake, PROFILE, DATA };
