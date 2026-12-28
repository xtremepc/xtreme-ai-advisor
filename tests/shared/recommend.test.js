import { createRequire } from 'node:module';
import { describe, it, expect } from 'vitest';

const require = createRequire(import.meta.url);
const { memoryBudget } = require('../../src/shared/budget');
const { buildCandidates, recommend } = require('../../src/shared/recommend');

const CATS = [
  { id: 'agents', name: { it: 'a', en: 'a' }, text: true },
  { id: 'chat', name: { it: 'c', en: 'c' }, text: true },
  { id: 'vision', name: { it: 'v', en: 'v' }, text: true },
  { id: 'image', name: { it: 'i', en: 'i' }, text: false, needsGpu: true },
  { id: 'video', name: { it: 'vd', en: 'vd' }, text: false, needsGpu: true },
  { id: 'stt', name: { it: 'st', en: 'st' }, text: false },
  { id: 'tts', name: { it: 'ts', en: 'ts' }, text: false },
];
const variant = (quant, fileGb, minVramGb, score, lbKey = null, minUnifiedGb = minVramGb + 1) =>
  ({ quant, file: `${quant}.gguf`, fileGb, minVramGb, minUnifiedGb, score, estimate: false, lbKey });
const model = (id, categories, variants) => ({
  id, name: id, categories, hfRepo: `org/${id}`, license: 'mit', commercial: true, apps: [], note: { it: 'n', en: 'n' },
  scoreSource: { name: 's', url: 'https://huggingface.co/x', date: '2026-12-28' }, variants,
});
const CATALOG = {
  schema: 1, updated: '2026-12-28', categories: CATS,
  models: [
    model('small-chat', ['chat', 'agents'], [variant('Q4', 2, 3, 30), variant('Q8', 4, 5, 33)]),
    model('mid-chat', ['chat', 'vision'], [variant('Q4', 8, 10, 50), variant('Q8', 14, 16, 55)]),
    model('img-sd', ['image'], [variant('fp8', 6, 8, 70)]),
    model('img-flux', ['image'], [variant('fp8', 12, 14, 90)]),
    model('vid-big', ['video'], [variant('fp8', 20, 24, 80)]),
    model('voice-tts', ['tts'], [variant('fp16', 1, 2, 60)]),
    model('voice-stt', ['stt'], [variant('fp16', 1.5, 2.5, 65)]),
    model('unscored', ['chat'], [variant('Q4', 1, 1, null)]),
  ],
};
const LB = [
  { key: 'k-big', model: 'Big Q4', baseModel: 'Big Model', quant: 'Q4', fileGb: 20, minVramGb: 22, minUnifiedGb: 24, index: 60, rank: 5, tokS: 30 },
  { key: 'k-mid', model: 'Mid Q4', baseModel: 'Mid Model', quant: 'Q4', fileGb: 9, minVramGb: 11, minUnifiedGb: 12, index: 45, rank: 40, tokS: 50 },
];
const run = (profile, { lb = LB, stats = new Map(), catalog = CATALOG } = {}) => {
  const budget = memoryBudget(profile);
  return recommend(buildCandidates(catalog, lb, stats), budget, { diskFreeGb: profile.diskFreeGb, categories: catalog.categories });
};
const pc = (over) => ({ os: { platform: 'win32' }, ramGb: 32, gpus: [], apple: { silicon: false, unifiedGb: null }, diskFreeGb: 500, notes: [], ...over });
const nv = (vramGb, ramGb = 32, diskFreeGb = 500) => pc({ ramGb, diskFreeGb, gpus: [{ vendor: 'nvidia', model: 'RTX', vramGb, dedicated: true, source: 'nvidia-smi' }] });
const ids = (picks) => picks.map((p) => p.model.id);

describe('buildCandidates', () => {
  it('la classifica sovrascrive memoria e dà punteggio leaderboard; senza abbinamento resta catalogo', () => {
    const cat = structuredClone(CATALOG);
    cat.models[0].variants[0].lbKey = 'k-mid';
    const c = buildCandidates(cat, LB, new Map());
    const matched = c.find((x) => x.model.id === 'small-chat' && x.variant.quant === 'Q4');
    expect(matched).toMatchObject({ catalogScore: 30, lbIndex: 45, lbRank: 40, tokS: 50 });
    expect(matched.variant).toMatchObject({ fileGb: 9, minVramGb: 11, minUnifiedGb: 12 });
    const plain = c.find((x) => x.model.id === 'small-chat' && x.variant.quant === 'Q8');
    expect(plain).toMatchObject({ catalogScore: 33, lbIndex: null });
  });
  it('righe senza abbinamento → candidati agents isNew con link di ricerca', () => {
    const c = buildCandidates(CATALOG, LB, new Map());
    const nw = c.filter((x) => x.model.isNew);
    expect(nw).toHaveLength(2);
    expect(nw[0].model).toMatchObject({
      name: 'Big Model', categories: ['agents'], hfRepo: null,
      searchUrl: 'https://huggingface.co/models?search=Big%20Model&other=gguf',
    });
    expect(nw[0]).toMatchObject({ catalogScore: null, lbIndex: 60, categories: ['agents'] });
  });
  it('riga abbinata non diventa anche un candidato nuovo', () => {
    const cat = structuredClone(CATALOG);
    cat.models[0].variants[0].lbKey = 'k-mid';
    expect(buildCandidates(cat, LB, new Map()).filter((x) => x.model.isNew)).toHaveLength(1);
  });
  it('hfStats.gone esclude il modello; una voce assente no', () => {
    const stats = new Map([['org/small-chat', { downloads: null, likes: null, lastModified: null, gone: true }]]);
    const c = buildCandidates(CATALOG, [], stats);
    expect(c.some((x) => x.model.id === 'small-chat')).toBe(false);
    expect(c.some((x) => x.model.id === 'mid-chat')).toBe(true);
  });
  it('modello sparito con riga abbinata: né il modello né la riga riaffiorano come «nuovo»', () => {
    const cat = structuredClone(CATALOG);
    cat.models[0].variants[0].lbKey = 'k-mid';
    const stats = new Map([['org/small-chat', { downloads: null, likes: null, lastModified: null, gone: true }]]);
    const c = buildCandidates(cat, LB, stats);
    expect(c.some((x) => x.model.id === 'small-chat')).toBe(false);
    expect(c.filter((x) => x.model.isNew).map((x) => x.model.name)).toEqual(['Big Model']);
  });
  it('righe «uncensored» o «abliterated» della classifica non diventano candidati nuovi', () => {
    const lb = [
      ...LB,
      { ...LB[1], key: 'k-unc', model: 'Mid Uncensored Q4', baseModel: 'Mid Model' },
      { ...LB[1], key: 'k-abl', model: 'Abliterated Mid Q4', baseModel: 'Mid-ABLITERATED' },
    ];
    const nw = buildCandidates(CATALOG, lb, new Map()).filter((x) => x.model.isNew);
    expect(nw.map((x) => x.variant.lbKey)).toEqual(['k-big', 'k-mid']);
  });
  it('senza classifica (null/vuota) solo catalogo', () => {
    expect(buildCandidates(CATALOG, null, null).some((x) => x.model.isNew)).toBe(false);
  });
});

describe('recommend', () => {
  it('vince il punteggio più alto tra le ok; una sola variante per modello', () => {
    const r = run(nv(16), { lb: [] });
    expect(r.chat.best).toMatchObject({ model: { id: 'mid-chat' }, variant: { quant: 'Q8' }, fit: 'ok', scoreKind: 'catalog' });
    expect(ids(r.chat.all).filter((i) => i === 'mid-chat')).toHaveLength(1);
    expect(ids(r.chat.alternatives)).toEqual(['small-chat']);
  });
  it('limite: variante più pesante non ci sta, vince la più leggera dello stesso modello', () => {
    const r = run(nv(10), { lb: [] });
    expect(r.chat.best.variant.quant).toBe('Q4');
    expect(r.chat.best.model.id).toBe('mid-chat');
  });
  it('parità di punteggio → la più leggera', () => {
    const cat = structuredClone(CATALOG);
    cat.models = [model('tie-a', ['chat'], [variant('Q4', 8, 10, 40)]), model('tie-b', ['chat'], [variant('Q4', 5, 7, 40)])];
    const r = run(nv(16), { lb: [], catalog: cat });
    expect(ids([r.chat.best, ...r.chat.alternatives])).toEqual(['tie-b', 'tie-a']);
  });
  it('slowOnly e none, categoria per categoria', () => {
    const r = run(nv(8, 32), { lb: [] });
    expect(r.vision.reason).toBe('slowOnly');
    expect(r.vision.best).toMatchObject({ fit: 'slow', model: { id: 'mid-chat' } });
    expect(r.image.reason).toBe('ok'); // img-sd serve 8
    expect(r.video).toMatchObject({ reason: 'none', best: null, alternatives: [] });
    expect(r.video.all[0]).toMatchObject({ fit: 'no' }); // mai lista muta: il modello c'è, con esito «no»
  });
  it('varianti senza punteggio non entrano mai', () => {
    const r = run(nv(24), { lb: [] });
    expect(ids(r.chat.all)).not.toContain('unscored');
  });
  it('categoria del catalogo senza candidati → none', () => {
    const cat = structuredClone(CATALOG);
    cat.models = cat.models.filter((m) => !m.categories.includes('tts'));
    expect(run(nv(24), { lb: [], catalog: cat }).tts).toEqual({ best: null, alternatives: [], all: [], reason: 'none' });
  });
  it('agents senza classifica: le varianti con lbKey restano sulla scala della classifica (indice del catalogo)', () => {
    const cat = structuredClone(CATALOG);
    // small-chat ha un punteggio del catalogo alto (33) ma su un'altra scala: non deve battere l'indice 20
    cat.models.push(model('lb-only', ['agents'], [variant('Q4', 2, 3, 20, 'k-gone'), variant('Q8', 4, 5, 25)]));
    const r = run(nv(24), { lb: [], catalog: cat });
    expect(r.agents.best).toMatchObject({ model: { id: 'lb-only' }, variant: { quant: 'Q4' }, scoreKind: 'leaderboard', score: 20 });
    expect(ids(r.agents.alternatives)).toEqual([]);
    expect(r.agents.all.find((p) => p.model.id === 'small-chat')).toMatchObject({ scoreKind: 'catalog' });
  });
  it('agents: un modello abbinato della classifica ci sta → i piccoli del catalogo non compaiono in best/alternatives', () => {
    const cat = structuredClone(CATALOG);
    cat.models.push(model('mid-matched', ['agents'], [variant('Q4', 9, 11, 20, 'k-mid')]));
    const r = run(nv(12), { catalog: cat }); // mid (11) ci sta; big (22) no
    expect(r.agents.best).toMatchObject({ model: { id: 'mid-matched' }, scoreKind: 'leaderboard', score: 45 });
    expect(r.agents.alternatives).toEqual([]);
    expect(ids(r.agents.all)).toContain('small-chat'); // ma restano in all
  });
  it('agents: un modello solo della classifica (isNew) non è mai best né alternativa, solo in all', () => {
    const r = run(nv(12)); // Mid Model (11, nuovo) ci sta
    expect(r.agents.best).toMatchObject({ model: { id: 'small-chat' }, scoreKind: 'catalog' });
    expect([r.agents.best, ...r.agents.alternatives].some((p) => p.model.isNew)).toBe(false);
    expect(r.agents.all.find((p) => p.model.isNew && p.fit === 'ok')).toMatchObject({ model: { name: 'Mid Model' } });
  });
  it('agents: solo modelli nuovi → nessun best (none o slowOnly), ma restano in all', () => {
    const cat = structuredClone(CATALOG);
    cat.models = cat.models.filter((m) => !m.categories.includes('agents'));
    const r = run(nv(24), { catalog: cat });
    expect(r.agents).toMatchObject({ best: null, alternatives: [], reason: 'none' });
    expect(r.agents.all.every((p) => p.model.isNew)).toBe(true);
    expect(r.agents.all).toHaveLength(2);
  });
  it('agents: modello con una variante abbinata e una solo-catalogo → solo quella abbinata, ovunque', () => {
    const cat = structuredClone(CATALOG);
    cat.models = [model('a', ['agents', 'chat'], [variant('Q4', 5, 7, 55, 'k-mid'), variant('Q8', 8, 10, 61)])];
    const r = run(nv(24), { catalog: cat });
    expect(r.agents.best).toMatchObject({ model: { id: 'a' }, variant: { quant: 'Q4' }, scoreKind: 'leaderboard', score: 45 });
    const inAgents = [r.agents.best, ...r.agents.alternatives, ...r.agents.all].filter((p) => p.model.id === 'a');
    expect(inAgents.every((p) => p.variant.quant === 'Q4' && p.scoreKind === 'leaderboard')).toBe(true);
    expect(r.agents.all.filter((p) => p.model.id === 'a')).toHaveLength(1);
    // fuori da agents la Q8 resta: scala del catalogo
    expect(r.chat.best).toMatchObject({ model: { id: 'a' }, variant: { quant: 'Q8' }, scoreKind: 'catalog' });
  });
  it('agents: nessun modello della classifica ci sta → i piccoli del catalogo per score', () => {
    const r = run(nv(6)); // mid 11, big 22: nemmeno slow? slowGb = 6+16 = 22 → big slow, ma il catalogo ok vince
    expect(r.agents.reason).toBe('ok');
    expect(r.agents.best).toMatchObject({ model: { id: 'small-chat' }, scoreKind: 'catalog', variant: { quant: 'Q8' } });
  });
  it('agents: classifica solo slow e catalogo ok → catalogo; nulla ok → slow della classifica', () => {
    const cat = structuredClone(CATALOG);
    cat.models.push(model('mid-matched', ['agents'], [variant('Q4', 9, 11, 20, 'k-mid')]));
    const r = run(nv(2, 32), { catalog: cat }); // catalogo: small-chat Q4 serve 3 → no; slowGb 18; mid 11 slow, big 22 no
    expect(r.agents.reason).toBe('slowOnly');
    expect(r.agents.best).toMatchObject({ fit: 'slow', model: { id: 'mid-matched' }, scoreKind: 'leaderboard' });
  });
  it('file più grande del disco libero → diskOk false ma resta consigliato; null se disco ignoto', () => {
    const r = run(nv(16, 32, 5), { lb: [] });
    expect(r.chat.best).toMatchObject({ model: { id: 'mid-chat' }, diskOk: false });
    expect(r.chat.alternatives[0]).toMatchObject({ model: { id: 'small-chat' }, diskOk: true });
    expect(run(nv(16, 32, null), { lb: [] }).chat.best.diskOk).toBeNull();
  });
  it('alternatives al massimo 2', () => {
    const cat = structuredClone(CATALOG);
    cat.models = [1, 2, 3, 4].map((n) => model(`m${n}`, ['chat'], [variant('Q4', n, n, 10 * n)]));
    const r = run(nv(16), { lb: [], catalog: cat });
    expect(ids([r.chat.best, ...r.chat.alternatives])).toEqual(['m4', 'm3', 'm2']);
    expect(r.chat.all).toHaveLength(4);
  });
});

describe('scale dei punteggi', () => {
  it('fuori da agents un modello abbinato conta col punteggio del catalogo, la riga dà solo memoria', () => {
    const cat = structuredClone(CATALOG);
    cat.models = [
      model('matched', ['chat'], [variant('Q4', 3, 4, 20, 'k-mid')]), // indice classifica 45, catalogo 20
      model('plain', ['chat'], [variant('Q4', 3, 4, 30)]),
    ];
    const r = run(nv(24), { catalog: cat });
    expect(ids([r.chat.best, ...r.chat.alternatives])).toEqual(['plain', 'matched']);
    expect(r.chat.alternatives[0]).toMatchObject({ score: 20, scoreKind: 'catalog', variant: { fileGb: 9, minVramGb: 11 } });
  });
  it('abbinato ma senza punteggio di catalogo: escluso fuori da agents', () => {
    const cat = structuredClone(CATALOG);
    cat.models = [model('matched', ['chat', 'agents'], [variant('Q4', 3, 4, null, 'k-mid')])];
    const r = run(nv(24), { catalog: cat });
    expect(r.chat.all).toEqual([]);
    expect(r.agents.all.map((p) => p.model.id)).toContain('matched');
  });
  it('agents.all raggruppato: classifica per indice, poi catalogo per punteggio (ordine esatto)', () => {
    const cat = structuredClone(CATALOG);
    cat.models = [
      model('cat-hi', ['agents'], [variant('Q4', 2, 3, 99)]),
      model('cat-lo', ['agents'], [variant('Q4', 2, 3, 10)]),
      model('matched', ['agents'], [variant('Q4', 8, 10, 5, 'k-mid')]),
    ];
    const r = run(nv(24), { catalog: cat });
    expect(r.agents.all.map((p) => p.model.name)).toEqual(['Big Model', 'matched', 'cat-hi', 'cat-lo']);
    expect(r.agents.all.map((p) => p.scoreKind)).toEqual(['leaderboard', 'leaderboard', 'catalog', 'catalog']);
  });
  it('fileGb non numerico: diskOk null e a parità pesa come infinito', () => {
    const cat = structuredClone(CATALOG);
    cat.models = [
      model('bad', ['chat'], [variant('Q4', 'x', 4, 40)]),
      model('good', ['chat'], [variant('Q4', 9, 4, 40)]),
    ];
    const r = run(nv(24), { lb: [], catalog: cat });
    expect(r.chat.best).toMatchObject({ model: { id: 'good' }, diskOk: true });
    expect(r.chat.alternatives[0]).toMatchObject({ model: { id: 'bad' }, diskOk: null });
  });
});

describe('Review Focus con profili completi', () => {
  it('1: PC con 8 GB e Intel integrata → consiglio in ogni categoria di testo e «nessun adatto» dove non c è', () => {
    const profile = pc({
      ramGb: 8, diskFreeGb: 120,
      gpus: [{ vendor: 'intel', model: 'Intel UHD Graphics 770', vramGb: null, dedicated: false, source: null }],
      notes: ['hw.vramUnknown'],
    });
    const r = run(profile); // budget 4 GB
    for (const id of ['agents', 'chat', 'vision']) {
      // vision: solo mid-chat (10 GB): non c'è un consiglio e va detto, non una lista vuota muta
      expect(r[id].all.length).toBeGreaterThan(0);
    }
    expect(r.chat.best).toMatchObject({ model: { id: 'small-chat' }, fit: 'ok' });
    expect(r.agents.best).toMatchObject({ model: { id: 'small-chat' }, scoreKind: 'catalog' });
    expect(r.vision).toMatchObject({ best: null, reason: 'none' });
    expect(r.video).toMatchObject({ best: null, reason: 'noGpu' });
    expect(r.video.all.length).toBeGreaterThan(0);
    expect(r.image).toMatchObject({ best: null, reason: 'noGpu' });
    expect(r.tts.best).toMatchObject({ model: { id: 'voice-tts' } });
  });
  it('5: Mac con 8 GB → budget ≈ 3,3 GB, oltre non «Ci sta»', () => {
    const profile = pc({
      os: { platform: 'darwin' }, ramGb: 8, apple: { silicon: true, unifiedGb: 8 },
      gpus: [{ vendor: 'apple', model: 'Apple M1', vramGb: null, dedicated: false, source: null }],
    });
    const budget = memoryBudget(profile);
    expect(budget.gb).toBeCloseTo(3.33, 2);
    const r = run(profile);
    // small-chat Q4 serve minUnified 4 > 3,33; Q8 5: nessuno ci sta
    expect(r.chat.best).toBeNull();
    expect(r.chat.reason).toBe('none');
    for (const cat of Object.values(r)) {
      for (const p of cat.all) {
        if (p.variant.minUnifiedGb > budget.gb) expect(p.fit).not.toBe('ok');
      }
    }
    expect(r.tts.best).toMatchObject({ model: { id: 'voice-tts' } }); // serve 3 ≤ 3,33
  });
});

describe('immagini e video senza scheda grafica', () => {
  const igpu = pc({ ramGb: 32, gpus: [{ vendor: 'intel', model: 'Intel Iris Xe', vramGb: null, dedicated: false, source: null }] });
  it('iGPU con 32 GB: immagini e video «nessun adatto» col motivo della scheda; voce consigliata', () => {
    const r = run(igpu); // budget 16 GB: img-flux (14) e img-sd (8) ci starebbero per memoria
    for (const id of ['image', 'video']) {
      expect(r[id]).toMatchObject({ best: null, alternatives: [], reason: 'noGpu' });
      expect(r[id].all.length).toBeGreaterThan(0);
      expect(r[id].all.every((p) => p.fit === 'no')).toBe(true);
    }
    expect(r.stt).toMatchObject({ reason: 'ok', best: { model: { id: 'voice-stt' }, fit: 'ok' } });
    expect(r.tts).toMatchObject({ reason: 'ok', best: { model: { id: 'voice-tts' }, fit: 'ok' } });
    expect(r.chat.best).not.toBeNull();
  });
  it('scheda dedicata o Apple Silicon: immagini consigliate', () => {
    expect(run(nv(16)).image).toMatchObject({ reason: 'ok', best: { model: { id: 'img-flux' } } });
    const mac = pc({ os: { platform: 'darwin' }, ramGb: 32, apple: { silicon: true, unifiedGb: 32 } });
    expect(run(mac).image).toMatchObject({ reason: 'ok', best: { fit: 'ok' } });
  });
  it('catalogo incluso: immagini e video hanno needsGpu, voce no', () => {
    const real = require('../../data/catalogo.json');
    const flag = Object.fromEntries(real.categories.map((c) => [c.id, c.needsGpu === true]));
    expect(flag).toMatchObject({ image: true, video: true, stt: false, tts: false, chat: false });
    const r = run(igpu, { lb: [], catalog: real });
    expect(r.image.reason).toBe('noGpu');
    expect(r.video.reason).toBe('noGpu');
    expect(r.stt.best).not.toBeNull();
    expect(r.tts.best).not.toBeNull();
  });
});

describe('varianti dello stesso modello, modelli di base, NVFP4', () => {
  it('stesso modello, punteggio pari: la variante più pesante che ci sta; tra modelli diversi la più leggera', () => {
    const r = run(nv(16), { lb: [] });
    expect(r.chat.best).toMatchObject({ model: { id: 'mid-chat' }, variant: { quant: 'Q8' } }); // 55 > 50
    const cat = structuredClone(CATALOG);
    cat.models = [
      model('one', ['chat'], [variant('Q2', 3, 4, 40), variant('Q4', 5, 6, 40), variant('Q8', 9, 10, 40)]),
      model('two', ['chat'], [variant('Q4', 4, 5, 40)]),
    ];
    const r2 = run(nv(8), { lb: [], catalog: cat });
    expect(r2.chat.best).toMatchObject({ model: { id: 'two' }, variant: { quant: 'Q4' } }); // 4 GB < 5 GB
    expect(r2.chat.alternatives[0]).toMatchObject({ model: { id: 'one' }, variant: { quant: 'Q4' } }); // Q8 non ci sta
  });
  it('un modello di base in più repository compare una volta, con la sua variante migliore', () => {
    const cat = structuredClone(CATALOG);
    cat.models = [
      { ...model('base-a-org1', ['chat'], [variant('Q4', 5, 6, 50)]), baseModel: 'Base A' },
      { ...model('base-a-org2', ['chat'], [variant('Q4', 6, 7, 52)]), baseModel: 'Base A' },
      model('other', ['chat'], [variant('Q4', 4, 5, 45)]),
    ];
    const r = run(nv(16), { lb: [], catalog: cat });
    expect(ids([r.chat.best, ...r.chat.alternatives])).toEqual(['base-a-org2', 'other']);
    expect(ids(r.chat.all)).toEqual(['base-a-org2', 'other']);
  });
  it('righe della classifica con un base_model già nel catalogo non diventano «nuove»', () => {
    const cat = structuredClone(CATALOG);
    cat.models.push({ ...model('big-repo', ['agents'], [variant('Q8', 30, 32, 61, 'k-other')]), baseModel: 'Big Model' });
    const nw = buildCandidates(cat, LB, new Map()).filter((x) => x.model.isNew);
    expect(nw.map((x) => x.variant.lbKey)).toEqual(['k-mid']);
  });
  it('NVFP4 solo con una scheda NVIDIA', () => {
    const cat = structuredClone(CATALOG);
    cat.models = [model('nv', ['chat'], [variant('NVFP4', 4, 5, 60), variant('Q4_K_M', 6, 7, 55)])];
    const amd = pc({ gpus: [{ vendor: 'amd', model: 'RX', vramGb: 16, dedicated: true, source: 'x' }] });
    expect(run(nv(16), { lb: [], catalog: cat }).chat.best.variant.quant).toBe('NVFP4');
    expect(run(amd, { lb: [], catalog: cat }).chat.best.variant.quant).toBe('Q4_K_M');
    expect(run(amd, { lb: [], catalog: cat }).chat.all.map((p) => p.variant.quant)).toEqual(['Q4_K_M']);
  });
});

// Il catalogo vero su profili veri (senza classifica in tempo reale: vale l'indice copiato nel catalogo).
describe('catalogo incluso su PC veri', () => {
  const real = require('../../data/catalogo.json');
  const go = (profile) => run(profile, { lb: [], catalog: real });
  const mac = (gb) => pc({ os: { platform: 'darwin' }, ramGb: gb, apple: { silicon: true, unifiedGb: gb } });
  const pick = (p) => p && `${p.model.name} ${p.variant.quant}`;

  it('8 GB di RAM, grafica integrata: Granite 4.2 3B Q4_K_M in chat (non Q2_K)', () => {
    const r = go(pc({ ramGb: 8, gpus: [{ vendor: 'intel', model: 'UHD', vramGb: null, dedicated: false, source: null }] }));
    expect(pick(r.chat.best)).toBe('Granite 4.2 3B Q4_K_M');
  });
  it('RTX 4070 (12 GB): Qwen3.5 9B Q4_K_M in agents (Q8_0 col contesto da agente chiede 12,5 GB)', () => {
    const r = go(nv(12));
    expect(pick(r.agents.best)).toBe('Qwen3.5 9B Q4_K_M');
    expect(r.agents.all.find((p) => p.model.name === 'Qwen3.5 9B').variant.minVramGb).toBe(8.7);
  });
  it('Mac 36 GB: Gemma 4 31B UD-Q4_K_XL in chat; agents con tre modelli di base diversi e senza NVFP4', () => {
    const r = go(mac(36));
    expect(pick(r.chat.best)).toBe('Gemma 4 31B UD-Q4_K_XL');
    const top = [r.agents.best, ...r.agents.alternatives];
    expect(top).toHaveLength(3);
    expect(new Set(top.map((p) => p.model.baseModel)).size).toBe(3);
    for (const p of r.agents.all) expect(p.variant.quant).not.toMatch(/nvfp4/i);
  });
});
