// @vitest-environment jsdom
import { createRequire } from 'node:module';
import { createI18n } from '../../src/renderer/i18n.js';
import itDict from '../../src/renderer/locales/it.json';
import en from '../../src/renderer/locales/en.json';
import { renderAdvice } from '../../src/renderer/views/advice.js';
import { renderPc } from '../../src/renderer/views/pc.js';
import { renderModel } from '../../src/renderer/views/model.js';
import { renderAll, defaultAllState } from '../../src/renderer/views/all.js';
import { renderSettings, showLicense } from '../../src/renderer/views/settings.js';
import { statusText, fmtGb, fmtDate } from '../../src/renderer/format.js';

const require = createRequire(import.meta.url);
const { createFake } = require('../../src/main/fake.js');

const { t } = createI18n({ it: itDict, en }, 'it');
let data;

beforeAll(async () => { data = await createFake().getData(); });
afterEach(() => { document.body.replaceChildren(); });

function makeCtx(d = data, extra = {}) {
  const calls = { open: [], models: [], nav: [], all: [], toasts: [], rerender: 0 };
  const ctx = {
    t, lang: 'it', data: d, calls,
    state: { all: defaultAllState(d), languagePref: null, version: '0.1.0', update: null },
    xa: { openExternal: async (url) => { calls.open.push(url); return true; }, readLicense: async () => null },
    nav: (v) => calls.nav.push(v),
    showAll: (c) => calls.all.push(c),
    openModel: (pick, catId) => calls.models.push([pick, catId]),
    back: () => {},
    rerender: () => { calls.rerender += 1; },
    toast: (m) => calls.toasts.push(m),
    refresh: () => {},
    setLanguage: () => {},
    ...extra,
  };
  return ctx;
}

const mount = (el) => { document.body.append(el); return el; };
const text = (el) => el.textContent.replace(/\s+/g, ' ');
const byText = (root, sel, txt) => [...root.querySelectorAll(sel)].find((e) => e.textContent.trim() === txt);

describe('Il tuo PC', () => {
  it('processore, RAM, scheda video con VRAM e memoria per i modelli con il tipo', () => {
    const el = mount(renderPc(makeCtx()));
    const s = text(el);
    expect(s).toContain('Intel Core i7-13700K');
    expect(s).toContain('16 core, 24 thread');
    expect(s).toContain('32 GB');
    expect(s).toContain('NVIDIA GeForce RTX 4070');
    expect(el.querySelector('.mem-num').textContent).toBe('12');
    expect(el.querySelector('.mem-kind').textContent).toBe(t('budget.gpu'));
    expect(el.querySelector('.notes')).toBeNull();
  });

  it('memoria video non leggibile: avviso e tipo RAM', () => {
    const d = structuredClone(data);
    d.profile.notes = ['hw.vramUnknown'];
    d.profile.gpus[0].vramGb = null;
    d.budget = { kind: 'ram', gb: 16, vramGb: null, ramGb: 32, slowGb: null };
    const el = mount(renderPc(makeCtx(d)));
    expect(el.querySelector('.notes').textContent).toBe(t('hw.vramUnknown'));
    expect(el.querySelector('.mem-kind').textContent).toBe(t('budget.ram'));
    expect(text(el)).toContain(t('na')); // VRAM mancante → «non disponibile», mai un valore inventato
    // anche nella fascia dei Consigli
    expect(mount(renderAdvice(makeCtx(d))).querySelector('.brief .notes').textContent).toBe(t('hw.vramUnknown'));
  });

  it('Mac: memoria unificata', () => {
    const d = structuredClone(data);
    d.budget = { kind: 'unified', gb: 22, vramGb: null, ramGb: 36, slowGb: null };
    const el = mount(renderPc(makeCtx(d)));
    expect(el.querySelector('.mem-kind').textContent).toBe(t('budget.unified'));
  });
});

describe('Consigli', () => {
  it('fascia «Il tuo PC in breve» con la cifra grande e il tipo', () => {
    const el = mount(renderAdvice(makeCtx()));
    const brief = el.querySelector('.brief');
    expect(brief.querySelector('.brief-title').textContent).toBe('Il tuo PC in breve');
    expect(text(brief.querySelector('.mem-big'))).toBe('12GB');
    expect(brief.querySelector('.mem-kind').textContent).toBe('scheda video');
    expect(text(brief)).toContain('NVIDIA GeForce RTX 4070 · 12 GB');
  });

  it('ogni categoria: il migliore in grande con esito, punteggio e fonte, più due alternative', () => {
    const el = mount(renderAdvice(makeCtx()));
    const tiles = el.querySelectorAll('.cat');
    expect(tiles).toHaveLength(7);
    const chat = el.querySelector('.cat[data-cat="chat"]');
    expect(chat.querySelector('.winner-name').textContent).toBe('Modello di prova B');
    expect(chat.querySelector('.winner .fit').textContent).toBe('Ci sta');
    expect(chat.querySelector('.winner-score').textContent).toBe('Punteggio 64');
    expect(chat.querySelector('.winner-src').textContent).toBe('Fonte: Valutazione di prova, 20 dicembre 2026');
    expect(chat.querySelectorAll('.alt')).toHaveLength(2);
    expect([...chat.querySelectorAll('.alt-name')].map((e) => e.textContent)).toEqual(['Modello di prova A', 'Modello di prova C']);
  });

  it('i consigli sono stime e lo dicono una volta', () => {
    const el = mount(renderAdvice(makeCtx()));
    expect(el.querySelector('.view-sub').textContent).toContain('stime');
    expect((text(el).match(/Sono stime/g) || [])).toHaveLength(1);
  });

  it('reason none → «Nessun modello adatto» con il perché', () => {
    const el = mount(renderAdvice(makeCtx()));
    const video = el.querySelector('.cat[data-cat="video"]');
    expect(video.querySelector('.winner')).toBeNull();
    expect(video.querySelector('.none-title').textContent).toBe(t('advice.none'));
    expect(video.querySelector('.none-why').textContent).toBe(t('advice.none.why', { have: '12 GB' }));
  });

  it('immagini e video senza scheda grafica: il motivo lo dice', () => {
    const d = structuredClone(data);
    d.recommendations.video = { ...d.recommendations.video, best: null, alternatives: [], reason: 'noGpu' };
    const video = mount(renderAdvice(makeCtx(d))).querySelector('.cat[data-cat="video"]');
    expect(video.querySelector('.none-title').textContent).toBe(t('advice.none'));
    expect(video.querySelector('.none-why').textContent).toBe(t('advice.none.noGpu'));
    expect(t('advice.none.noGpu')).toMatch(/scheda grafica/);
  });

  it('categoria senza modelli: messaggio, non riquadro muto', () => {
    const d = structuredClone(data);
    d.recommendations.video = { best: null, alternatives: [], all: [], reason: 'none' };
    const video = mount(renderAdvice(makeCtx(d))).querySelector('.cat[data-cat="video"]');
    expect(video.querySelector('.none-why').textContent).toBe(t('advice.none.empty'));
  });

  it('slowOnly: esito ocra e spiegazione', () => {
    const d = structuredClone(data);
    d.recommendations.chat.best.fit = 'slow';
    d.recommendations.chat.reason = 'slowOnly';
    const chat = mount(renderAdvice(makeCtx(d))).querySelector('.cat[data-cat="chat"]');
    expect(chat.querySelector('.winner .fit').textContent).toBe('Funziona, ma più lento');
    expect(chat.querySelector('.cat-why').textContent).toBe(t('advice.slow.why'));
  });

  it('i modelli nuovi della classifica non sono mai consigliati: una riga porta a «Tutti i modelli»', () => {
    const ctx = makeCtx();
    const agents = mount(renderAdvice(ctx)).querySelector('.cat[data-cat="agents"]');
    expect(agents.querySelector('.winner-name').textContent).toBe('Modello di prova A');
    expect(agents.querySelector('.winner-src').textContent).toBe('Fonte: OpenEvals local-llm-leaderboard');
    expect(agents.querySelector('.tag-new')).toBeNull();
    expect(byText(agents, 'button', 'Cerca su Hugging Face')).toBeUndefined();
    const line = agents.querySelector('.cat-new');
    expect(line.textContent).toBe(t('advice.newInLeaderboard.one', { n: 1 }));
    line.click();
    expect(ctx.calls.all).toEqual(['agents']);
    // nessuna riga dove non ci sono modelli nuovi che ci stanno
    expect(mount(renderAdvice(makeCtx())).querySelector('.cat[data-cat="chat"] .cat-new')).toBeNull();
  });

  it('isNew in «Tutti i modelli»: etichetta «Nuovo in classifica»', () => {
    const ctx = makeCtx();
    const el = mount(renderAll(ctx));
    const row = [...el.querySelectorAll('tbody tr')].find((tr) => tr.textContent.includes('Modello di prova L4 14B'));
    expect(row.querySelector('.tag-new').textContent).toBe('Nuovo in classifica');
  });

  it('«Dettagli» apre la scheda, «Vedi i dettagli» va a «Il tuo PC»', () => {
    const ctx = makeCtx();
    const el = mount(renderAdvice(ctx));
    byText(el.querySelector('.cat[data-cat="image"]'), 'button', 'Dettagli').click();
    expect(ctx.calls.models[0][1]).toBe('image');
    expect(ctx.calls.models[0][0].model.name).toBe('Modello di prova immagini F');
    byText(el, 'button', 'Vedi i dettagli').click();
    expect(ctx.calls.nav).toEqual(['pc']);
  });

  it('stima → la parola «stima» accanto al valore', () => {
    const image = mount(renderAdvice(makeCtx())).querySelector('.cat[data-cat="image"]');
    expect(image.querySelector('.winner-spec').textContent).toBe('fp8 · chiede 11 GB (stima)');
  });
});

describe('Scheda del modello', () => {
  const chatBest = () => data.recommendations.chat.best;

  it('memoria richiesta contro la tua, file, dimensione contro spazio, licenza, Hugging Face', async () => {
    const ctx = makeCtx();
    const el = mount(renderModel(ctx, { pick: chatBest(), catId: 'chat' }));
    expect(el.querySelector('.view-title').textContent).toBe('Modello di prova B');
    expect(el.querySelector('.kv-need dd').textContent).toBe('11,5 GB');
    expect(text(el.querySelector('.kv-have'))).toBe('La tua memoria (scheda video)12 GB');
    expect(el.querySelector('.file-name').textContent).toBe('modello-prova-b-Q4_K_M.gguf');
    expect(el.querySelector('.kv-size dd').textContent).toBe('9,8 GB');
    expect(el.querySelector('.kv-disk dd').textContent).toBe('500 GB');
    expect(el.querySelector('.kv-license dd').textContent).toBe('apache-2.0');
    expect(el.querySelector('.kv-commercial dd').textContent).toBe('Sì');
    expect(Number(el.querySelector('.kv-downloads dd').textContent.replace(/\D/g, ''))).toBe(chatBest().model.hf.downloads);
    expect(el.querySelector('.kv-likes dd').textContent).toBe(String(chatBest().model.hf.likes));
    expect(text(el.querySelector('.card-hf'))).toContain(t('model.hfNote'));
    byText(el, 'button', 'Apri su Hugging Face').click();
    expect(ctx.calls.open).toEqual(['https://huggingface.co/example-org/modello-prova-b']);
  });

  it('«Copia nome file» copia negli appunti e lo dice', async () => {
    const written = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (s) => { written.push(s); } }, configurable: true });
    const ctx = makeCtx();
    const el = mount(renderModel(ctx, { pick: chatBest(), catId: 'chat' }));
    byText(el, 'button', 'Copia nome file').click();
    await new Promise((r) => setTimeout(r, 0));
    expect(written).toEqual(['modello-prova-b-Q4_K_M.gguf']);
    expect(ctx.calls.toasts).toEqual([t('model.copied')]);
  });

  it('variante stimata: «stima» accanto a memoria e dimensione; spazio insufficiente segnalato', () => {
    const pick = structuredClone(data.recommendations.image.best);
    pick.diskOk = false;
    const el = mount(renderModel(makeCtx(), { pick, catId: 'image' }));
    expect(el.querySelector('.kv-need dd').textContent).toBe('11 GB (stima)');
    expect(el.querySelector('.kv-size dd').textContent).toBe('11,9 GB (stima)');
    expect(el.querySelector('.disk-low').textContent).toBe(t('model.diskLow'));
    expect(el.querySelector('.kv-commercial dd').textContent).toBe('No');
  });

  const clip = () => {
    const written = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (s) => { written.push(s); } }, configurable: true });
    return written;
  };
  const tick = () => new Promise((r) => setTimeout(r, 0));

  it('visione: il file mmproj sotto il file principale, ognuno col suo «Copia nome file»', async () => {
    const written = clip();
    const pick = structuredClone(chatBest());
    pick.variant.file = 'gemma-4-31B-it-UD-Q4_K_XL.gguf';
    pick.variant.extraFiles = [{ file: 'mmproj-F16.gguf', gb: 1.2 }];
    const ctx = makeCtx();
    const el = mount(renderModel(ctx, { pick, catId: 'vision' }));
    const names = [...el.querySelectorAll('.card-file .file-name')].map((n) => n.textContent);
    expect(names).toEqual(['gemma-4-31B-it-UD-Q4_K_XL.gguf', 'mmproj-F16.gguf']);
    expect(text(el.querySelector('.card-file'))).toContain(t('model.extraFiles'));
    expect(el.querySelector('.file-extra .file-extra-size').textContent).toBe('1,2 GB');
    const copies = [...el.querySelectorAll('.card-file button')].filter((b) => b.textContent === t('model.copy'));
    expect(copies).toHaveLength(2);
    copies[1].click();
    await tick();
    expect(written).toEqual(['mmproj-F16.gguf']);
  });

  it('extraFiles come semplici nomi', () => {
    const pick = structuredClone(chatBest());
    pick.variant.extraFiles = ['mmproj-model-f16.gguf'];
    const el = mount(renderModel(makeCtx(), { pick, catId: 'vision' }));
    expect(el.querySelector('.file-extra .file-name').textContent).toBe('mmproj-model-f16.gguf');
    expect(el.querySelector('.file-extra .file-extra-size')).toBeNull();
  });

  it('file diviso in parti: «parte 1 di N», dimensione totale; cartella: scarica tutto', () => {
    const pick = structuredClone(chatBest());
    pick.variant.file = 'Qwen4-35B-A3B-QUASAR-Q8_0-00001-of-00002.gguf';
    pick.variant.fileGb = 60.37;
    let el = mount(renderModel(makeCtx(), { pick, catId: 'agents' }));
    expect(el.querySelector('.file-hint').textContent).toBe(t('model.split', { n: 2 }));
    expect(el.querySelector('.file-hint').textContent).toContain('Parte 1 di 2: scarica tutte le 2 parti');
    expect(el.querySelector('.kv-size dd').textContent).toBe('60,4 GB');
    document.body.replaceChildren();
    pick.variant.file = 'Model-Q4_K_M-00001-of-00003.gguf';
    el = mount(renderModel(makeCtx(), { pick, catId: 'agents' }));
    expect(el.querySelector('.file-hint').textContent).toBe(t('model.split', { n: 3 }));
    document.body.replaceChildren();
    // checkpoint per librerie (anche diviso, come Nemotron): serve tutto il repository
    for (const f of ['model-00001-of-00004.safetensors', 'model.safetensors', 'kokoro-v1_0.pth']) {
      pick.variant.file = f;
      el = mount(renderModel(makeCtx(), { pick, catId: 'stt' }));
      expect(el.querySelector('.file-hint').textContent, f).toBe(t('model.wholeRepo'));
      document.body.replaceChildren();
    }
    document.body.replaceChildren();
    pick.variant.file = 'UD-Q4_K_XL/';
    el = mount(renderModel(makeCtx(), { pick, catId: 'vision' }));
    expect(el.querySelector('.file-hint').textContent).toBe(t('model.folder'));
    document.body.replaceChildren();
    el = mount(renderModel(makeCtx(), { pick: chatBest(), catId: 'chat' }));
    expect(el.querySelector('.file-hint')).toBeNull();
  });

  it('«Copia link» copia l\'indirizzo della pagina su Hugging Face (o della ricerca per i nuovi)', async () => {
    const written = clip();
    const ctx = makeCtx();
    const el = mount(renderModel(ctx, { pick: chatBest(), catId: 'chat' }));
    byText(el, 'button', 'Copia link').click();
    await tick();
    expect(written).toEqual(['https://huggingface.co/example-org/modello-prova-b']);
    expect(ctx.calls.toasts).toEqual([t('model.linkCopied')]);
    const fresh = data.recommendations.agents.all.find((p) => p.model.isNew);
    const el2 = mount(renderModel(makeCtx(), { pick: fresh, catId: 'agents' }));
    byText(el2, 'button', 'Copia link').click();
    await tick();
    expect(written[1]).toBe(fresh.model.searchUrl);
    expect(written[1]).toMatch(/^https:\/\/huggingface\.co\/models\?search=/);
  });

  it('Draw Things fuori dal Mac: «(solo Mac)»; sul Mac il nome e basta', () => {
    const pick = structuredClone(data.recommendations.image.best);
    pick.model.apps = ['Unsloth Studio', 'Draw Things'];
    let el = mount(renderModel(makeCtx(), { pick, catId: 'image' })); // profilo finto: Windows
    expect(el.querySelector('.kv-apps dd').textContent).toBe('Unsloth Studio, Draw Things (solo Mac)');
    document.body.replaceChildren();
    const d = structuredClone(data);
    d.profile.os.platform = 'darwin';
    el = mount(renderModel(makeCtx(d), { pick, catId: 'image' }));
    expect(el.querySelector('.kv-apps dd').textContent).toBe('Unsloth Studio, Draw Things');
  });

  it('modello nuovo senza file: etichetta, ricerca e nessun «Copia»', () => {
    const pick = data.recommendations.agents.all.find((p) => p.model.isNew);
    const el = mount(renderModel(makeCtx(), { pick, catId: 'agents' }));
    expect(el.querySelector('.tag-new').textContent).toBe('Nuovo in classifica');
    expect(byText(el, 'button', 'Copia nome file')).toBeUndefined();
    expect(byText(el, 'button', 'Cerca su Hugging Face')).toBeTruthy();
    expect(el.querySelector('.kv-license dd').textContent).toBe(t('na'));
  });
});

describe('Tutti i modelli', () => {
  it('filtro «solo quelli che ci stanno» attivo di default; tolto mostra anche i non adatti', () => {
    const ctx = makeCtx();
    ctx.state.all.cat = 'chat';
    let el = mount(renderAll(ctx));
    const box = el.querySelector('input.fit-only');
    expect(box.checked).toBe(true);
    const fits = () => [...el.querySelectorAll('tbody .fit')].map((f) => f.dataset.fit);
    expect(fits().every((f) => f === 'ok')).toBe(true);
    box.checked = false;
    box.dispatchEvent(new Event('change'));
    expect(ctx.state.all.fitOnly).toBe(false);
    document.body.replaceChildren();
    el = mount(renderAll(ctx));
    expect(fits()).toContain('no');
    expect(text(el)).toContain('Modello di prova D 70B');
  });

  it('categoria senza modelli che ci stanno: messaggio con il suggerimento', () => {
    const ctx = makeCtx();
    ctx.state.all.cat = 'video';
    const el = mount(renderAll(ctx));
    expect(el.querySelector('.empty').textContent).toBe(t('all.empty.fit'));
  });

  it('scelta della categoria', () => {
    const ctx = makeCtx();
    const el = mount(renderAll(ctx));
    el.querySelector('.seg-btn[data-cat="tts"]').click();
    expect(ctx.state.all.cat).toBe('tts');
    expect(ctx.calls.rerender).toBe(1);
  });
});

describe('riga di stato e formati', () => {
  it('«Dati aggiornati al …» dal sito, «Offline: catalogo del …» altrimenti', () => {
    expect(statusText({ catalogSource: 'remote', catalogUpdated: '2026-12-20', lbFetchedAt: new Date(2026, 11, 28, 9).getTime(), lbStale: false }, t, 'it'))
      .toBe('Dati aggiornati al 28 dicembre 2026');
    expect(statusText({ catalogSource: 'remote', catalogUpdated: '2026-12-20', lbFetchedAt: null, lbStale: false }, t, 'it'))
      .toBe('Dati aggiornati al 20 dicembre 2026');
    expect(statusText({ catalogSource: 'cache', catalogUpdated: '2026-12-20', lbFetchedAt: null, lbStale: true }, t, 'it'))
      .toBe('Offline: catalogo del 20 dicembre 2026');
    expect(statusText(data.status, t, 'it')).toBe('Offline: catalogo del 20 dicembre 2026');
  });

  it('valori mancanti → «non disponibile»', () => {
    expect(fmtGb(null, t, 'it')).toBe('non disponibile');
    expect(fmtGb(3.333, t, 'it')).toBe('3,3 GB');
    expect(fmtDate('non è una data', t, 'it')).toBe('non disponibile');
  });
});

describe('Impostazioni', () => {
  it('lingua, aggiorna i dati, versione e licenza', () => {
    const el = mount(renderSettings(makeCtx()));
    expect(el.querySelectorAll('input[name="xa-lang"]')).toHaveLength(3);
    expect(el.querySelector('input.lang-auto').checked).toBe(true);
    expect(byText(el, 'button', 'Aggiorna i dati')).toBeTruthy();
    expect(text(el)).toContain('versione 0.1.0');
    expect(byText(el, 'button', 'Leggi la licenza')).toBeTruthy();
  });

  it('avviso di nuova versione', () => {
    const ctx = makeCtx();
    ctx.state.update = { available: true, version: '0.2.0', url: 'https://xtremepc.it/download#xtreme-ai-advisor' };
    const el = mount(renderSettings(ctx));
    expect(text(el)).toContain('È uscita la versione 0.2.0.');
    byText(el, 'button', 'Scaricala da xtremepc.it').click();
    expect(ctx.calls.open).toEqual(['https://xtremepc.it/download#xtreme-ai-advisor']);
  });

  it('licenza mancante: messaggio garbato; presente: il testo', async () => {
    showLicense(makeCtx());
    await new Promise((r) => setTimeout(r, 0));
    expect(document.querySelector('dialog').textContent).toContain(t('settings.licenseMissing'));
    document.body.replaceChildren();
    showLicense(makeCtx(data, { xa: { readLicense: async () => 'LICENZA D\'USO' } }));
    await new Promise((r) => setTimeout(r, 0));
    expect(document.querySelector('pre.license-text').textContent).toBe('LICENZA D\'USO');
  });
});

describe('testi ostili', () => {
  it('nome, nota e file del modello restano testo: nessun elemento creato', () => {
    const evil = '<img src=x onerror=alert(1)>';
    const d = structuredClone(data);
    const best = d.recommendations.chat.best;
    best.model.name = evil;
    best.model.note = { it: evil, en: evil };
    best.model.license = evil;
    best.variant.file = evil;
    d.recommendations.chat.alternatives[0].model.name = evil;
    const adv = mount(renderAdvice(makeCtx(d)));
    expect(adv.querySelector('.cat[data-cat="chat"] .winner-name').textContent).toBe(evil);
    const model = mount(renderModel(makeCtx(d), { pick: best, catId: 'chat' }));
    expect(model.querySelector('.view-title').textContent).toBe(evil);
    expect(model.querySelector('.model-note').textContent).toBe(evil);
    expect(model.querySelector('.file-name').textContent).toBe(evil);
    expect(document.querySelectorAll('img')).toHaveLength(0);
  });
});

describe('lingue', () => {
  it('italiano e inglese hanno le stesse chiavi', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(itDict).sort());
  });
});
