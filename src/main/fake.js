// Dati finti fissi (XA_FAKE_DATA=1) per la prova automatica: nessun comando di sistema e
// nessuna rete. I consigli escono dalla pipeline vera (catalogo finto + classifica finta).
// Nomi volutamente generici («Modello di prova …»): non sono modelli veri.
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

// Righe nella forma di loadLeaderboard (valori finti). l3, l5 e l6 sono abbinate al catalogo, le altre sono «nuove»
// (solo in «Tutti i modelli», mai consigliate).
const FAKE_FETCHED_AT = Date.parse('2026-12-28T08:00:00Z');
const LB_ROWS = [
  { key: 'lb-l1', model: 'Modello di prova L1 35B UD-Q2_K_XL', baseModel: 'Modello di prova L1 35B', quant: 'UD-Q2_K_XL', fileGb: 27.7, minVramGb: 23.1, minUnifiedGb: 34.9, index: 52.1, rank: 61, tokS: 85.1 },
  { key: 'lb-l2', model: 'Modello di prova L2 20B Q4_K_XL', baseModel: 'Modello di prova L2 20B', quant: 'UD-Q4_K_XL', fileGb: 11.6, minVramGb: 14, minUnifiedGb: 15, index: 45.6, rank: 75, tokS: 37.1 },
  { key: 'lb-l4', model: 'Modello di prova L4 14B Q4_K_M', baseModel: 'Modello di prova L4 14B', quant: 'Q4_K_M', fileGb: 8.9, minVramGb: 10.8, minUnifiedGb: 12, index: 41.2, rank: 96, tokS: 52.4 },
  { key: 'lb-l3', model: 'Modello di prova A Q4_K_M', baseModel: 'Modello di prova A', quant: 'Q4_K_M', fileGb: 5.1, minVramGb: 7.2, minUnifiedGb: 8.4, index: 38.4, rank: 112, tokS: 74.3 },
  { key: 'lb-l6', model: 'Modello di prova N Q4_K_M', baseModel: 'Modello di prova N', quant: 'Q4_K_M', fileGb: 7.4, minVramGb: 9.2, minUnifiedGb: 10, index: 34.6, rank: 131, tokS: 61.8 },
  { key: 'lb-l5', model: 'Modello di prova C Q8_0', baseModel: 'Modello di prova C', quant: 'Q8_0', fileGb: 4.3, minVramGb: 5.6, minUnifiedGb: 6, index: 30.2, rank: 160, tokS: 110.6 },
];

const SOURCE = { name: 'Valutazione di prova', url: 'https://huggingface.co/spaces/OpenEvals/local-llm-leaderboard', date: '2026-12-20' };
const TEXT_APPS = ['LM Studio', 'Ollama', 'Unsloth Studio'];

const v = (quant, file, fileGb, minVramGb, minUnifiedGb, score, { estimate = false, lbKey = null } = {}) => ({
  quant, file, fileGb, minVramGb, minUnifiedGb, score, estimate, lbKey,
});
const model = (id, name, categories, { license = 'apache-2.0', commercial = true, apps = TEXT_APPS, it, en, variants }) => ({
  id, name, categories, hfRepo: `example-org/${id}`, license, commercial, apps, note: { it, en }, scoreSource: SOURCE, variants,
});

const CATALOG = {
  schema: 1,
  updated: '2026-12-20',
  categories: [
    { id: 'agents', name: { it: 'Agenti e codice', en: 'Agents and coding' }, text: true },
    { id: 'chat', name: { it: 'Chat e scrittura', en: 'Chat and writing' }, text: true },
    { id: 'vision', name: { it: 'Visione', en: 'Vision' }, text: true },
    { id: 'image', name: { it: 'Creazione immagini', en: 'Image creation' }, text: false, needsGpu: true },
    { id: 'video', name: { it: 'Creazione video', en: 'Video creation' }, text: false, needsGpu: true },
    { id: 'stt', name: { it: 'Trascrizione vocale', en: 'Speech to text' }, text: false },
    { id: 'tts', name: { it: 'Sintesi vocale', en: 'Text to speech' }, text: false },
  ],
  models: [
    model('modello-prova-a', 'Modello di prova A', ['agents', 'chat'], {
      it: 'Modello di prova: veloce e preciso per programmare.', en: 'Test model: fast and accurate for coding.',
      variants: [
        v('Q4_K_M', 'modello-prova-a-Q4_K_M.gguf', 5.1, 7.2, 8.4, 55, { lbKey: 'lb-l3' }),
        v('Q8_0', 'modello-prova-a-Q8_0.gguf', 8.7, 10.5, 11.5, 61, { estimate: true }),
      ],
    }),
    model('modello-prova-b', 'Modello di prova B', ['chat', 'vision'], {
      it: 'Modello di prova: scrive bene e capisce le immagini.', en: 'Test model: writes well and understands images.',
      variants: [
        v('Q4_K_M', 'modello-prova-b-Q4_K_M.gguf', 9.8, 11.5, 12.5, 64),
        v('Q6_K', 'modello-prova-b-Q6_K.gguf', 13, 15, 16, 66, { estimate: true }),
      ],
    }),
    model('modello-prova-c', 'Modello di prova C', ['agents', 'chat'], {
      license: 'mit', it: 'Modello di prova piccolo: va bene anche su PC modesti.', en: 'Small test model: fine on modest PCs too.',
      variants: [v('Q8_0', 'modello-prova-c-Q8_0.gguf', 4.3, 5.6, 6, 47, { lbKey: 'lb-l5' })],
    }),
    model('modello-prova-n', 'Modello di prova N', ['agents'], {
      it: 'Modello di prova: pensato per gli agenti e gli strumenti.', en: 'Test model: built for agents and tools.',
      variants: [v('Q4_K_M', 'modello-prova-n-Q4_K_M.gguf', 7.4, 9.2, 10, 50, { lbKey: 'lb-l6' })],
    }),
    model('modello-prova-d', 'Modello di prova D 70B', ['chat'], {
      license: 'other', commercial: false, it: 'Modello di prova grande: serve molta memoria.', en: 'Large test model: needs a lot of memory.',
      variants: [v('Q4_K_M', 'modello-prova-d-70b-Q4_K_M.gguf', 40, 44, 46, 72)],
    }),
    model('modello-prova-e', 'Modello di prova visione E', ['vision'], {
      it: 'Modello di prova: legge documenti e foto.', en: 'Test model: reads documents and photos.',
      variants: [v('Q4_K_M', 'modello-prova-e-Q4_K_M.gguf', 6.4, 8, 9, 52)],
    }),
    model('modello-prova-f', 'Modello di prova immagini F', ['image'], {
      license: 'other', commercial: false, apps: ['ComfyUI'],
      it: 'Modello di prova: immagini realistiche. Uso personale.', en: 'Test model: realistic images. Personal use.',
      variants: [
        v('fp8', 'modello-prova-f-fp8.safetensors', 11.9, 11, 13, 72, { estimate: true }),
        v('Q4_0', 'modello-prova-f-Q4_0.gguf', 6.8, 8, 9, 66, { estimate: true }),
      ],
    }),
    model('modello-prova-g', 'Modello di prova immagini G', ['image'], {
      apps: ['ComfyUI', 'Draw Things'], it: 'Modello di prova: rapido, adatto per iniziare.', en: 'Test model: quick, good to start with.',
      variants: [v('fp16', 'modello-prova-g-fp16.safetensors', 6.9, 8, 9, 58)],
    }),
    model('modello-prova-h', 'Modello di prova immagini H', ['image'], {
      apps: ['ComfyUI'], it: 'Modello di prova: qualità alta, molta memoria.', en: 'Test model: high quality, lots of memory.',
      variants: [v('bf16', 'modello-prova-h-bf16.safetensors', 23.8, 24, 26, 81)],
    }),
    model('modello-prova-i', 'Modello di prova video I', ['video'], {
      apps: ['ComfyUI'], it: 'Modello di prova: clip brevi.', en: 'Test model: short clips.',
      variants: [v('fp8', 'modello-prova-i-fp8.safetensors', 14, 16, 18, 70, { estimate: true })],
    }),
    model('modello-prova-j', 'Modello di prova video J', ['video'], {
      apps: ['ComfyUI'], it: 'Modello di prova: video di qualità, molta memoria.', en: 'Test model: quality video, lots of memory.',
      variants: [v('bf16', 'modello-prova-j-bf16.safetensors', 28, 24, 30, 78)],
    }),
    model('modello-prova-k', 'Modello di prova voce K', ['stt'], {
      license: 'mit', apps: ['Whisper.cpp'], it: 'Modello di prova: trascrive l’audio in testo.', en: 'Test model: turns speech into text.',
      variants: [v('Q8_0', 'modello-prova-k-Q8_0.bin', 1.6, 3, 3.5, 74)],
    }),
    model('modello-prova-l', 'Modello di prova voce L', ['tts'], {
      apps: ['LM Studio'], it: 'Modello di prova: legge il testo ad alta voce.', en: 'Test model: reads text aloud.',
      variants: [v('fp16', 'modello-prova-l-fp16.onnx', 0.35, 1.5, 2, 62)],
    }),
    model('modello-prova-m', 'Modello di prova voce M', ['tts'], {
      apps: ['LM Studio'], it: 'Modello di prova: voce naturale in molte lingue.', en: 'Test model: natural voice in many languages.',
      variants: [v('Q8_0', 'modello-prova-m-Q8_0.gguf', 3.1, 5, 5.5, 69)],
    }),
  ],
};

// Statistiche Hugging Face finte (solo informazione nella scheda del modello).
const HF_STATS = new Map(CATALOG.models.map((m, i) => [m.hfRepo, {
  downloads: 1200 + ((i * 7919) % 90000), likes: 40 + ((i * 131) % 900), lastModified: '2026-12-01T00:00:00Z',
}]));

function createFake() {
  const advisor = createAdvisor({
    detect: async () => structuredClone(PROFILE),
    loaders: {
      catalog: async () => {
        const r = validateCatalog(structuredClone(CATALOG));
        if (!r.ok) throw new Error(`catalogo finto non valido: ${r.errors.join('; ')}`);
        return { catalog: r.catalog, source: 'bundled', updated: r.catalog.updated };
      },
      leaderboard: async () => ({ rows: structuredClone(LB_ROWS), fetchedAt: FAKE_FETCHED_AT }),
      hfStats: async () => new Map(HF_STATS),
    },
  });
  const withFake = (fn) => async () => ({ ...(await fn()), fake: true });
  return { getProfile: advisor.getProfile, getData: withFake(advisor.getData), refresh: withFake(advisor.refresh) };
}

// Modalità schermate (XA_SCREENSHOT=1, solo app non impacchettata): il PC d'esempio qui sopra con il catalogo
// VERO incluso nell'app, senza classifica né statistiche (nessuna rete): le schermate mostrano modelli veri.
// Lo stato si presenta come quello di tutti i giorni (catalogo dal sito, che è la stessa copia inclusa).
function createScreenshotSources({ bundledPath }) {
  const fs = require('node:fs');
  return createAdvisor({
    detect: async () => structuredClone(PROFILE),
    loaders: {
      catalog: async () => {
        const r = validateCatalog(JSON.parse(fs.readFileSync(bundledPath, 'utf8')));
        if (!r.ok) throw new Error(`catalogo incluso non valido: ${r.errors.join('; ')}`);
        return { catalog: r.catalog, source: 'remote', updated: r.catalog.updated };
      },
      leaderboard: async () => null,
      hfStats: async () => new Map(),
    },
  });
}

module.exports = { createFake, createScreenshotSources, PROFILE, LB_ROWS, CATALOG };
