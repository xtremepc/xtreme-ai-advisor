import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { validateCatalog } from '../../src/shared/catalog-schema.js';
import { loadCatalog, CATALOG_URL } from '../../src/main/catalog.js';

const variant = () => ({ quant: 'Q4_K_M', file: 'm.gguf', fileGb: 4, minVramGb: 5, minUnifiedGb: 6, score: null, estimate: true, lbKey: null });
const model = () => ({
  id: 'm1', name: 'M1', categories: ['chat'], hfRepo: 'org/m1', license: 'mit', commercial: true, apps: ['LM Studio'],
  note: { it: 'x', en: 'x' }, scoreSource: { name: 's', url: 'https://huggingface.co/x', date: '2026-01-01' }, variants: [variant()],
});
const catalog = (updated = '2026-12-28', models = [model()]) => ({
  schema: 1, updated, categories: [{ id: 'chat', name: { it: 'Chat', en: 'Chat' }, text: true }], models,
});

describe('validateCatalog', () => {
  it('catalogo minimo valido passa', () => {
    const r = validateCatalog(catalog());
    expect(r.ok).toBe(true);
    expect(r.catalog.models).toHaveLength(1);
  });
  it('catalogo incluso valido', () => {
    const json = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/catalogo.json'), 'utf8'));
    expect(validateCatalog(json).ok).toBe(true);
  });
  it('baseModel facoltativo; se c\'è deve essere testo', () => {
    expect(validateCatalog(catalog('2026-12-28', [{ ...model(), baseModel: 'Base' }])).ok).toBe(true);
    const r = validateCatalog(catalog('2026-12-28', [{ ...model(), baseModel: 3 }]));
    expect(r.errors).toContain('models[0].baseModel: non è testo');
  });
  it('extraFiles facoltativo: {file, gb} o nomi; altro → errore', () => {
    const withExtra = (extraFiles) => validateCatalog(catalog('2026-12-28', [{ ...model(), variants: [{ ...variant(), extraFiles }] }]));
    expect(withExtra([{ file: 'mmproj-F16.gguf', gb: 1.2 }]).ok).toBe(true);
    expect(withExtra(['mmproj-F16.gguf']).ok).toBe(true);
    expect(withExtra([{ file: 'mmproj-F16.gguf' }]).ok).toBe(true);
    for (const bad of ['mmproj.gguf', [{ gb: 1 }], [{ file: 'x', gb: '1' }], [3]]) {
      expect(withExtra(bad).errors).toContain('models[0].variants[0].extraFiles: non è un elenco di file');
    }
  });
  it('needsGpu facoltativo nelle categorie; se c\'è vero/falso', () => {
    const withCat = (c) => validateCatalog({ ...catalog(), categories: [{ id: 'chat', name: { it: 'Chat', en: 'Chat' }, text: true, ...c }] });
    expect(withCat({ needsGpu: true }).ok).toBe(true);
    expect(withCat({ needsGpu: false }).ok).toBe(true);
    expect(withCat({ needsGpu: 'sì' }).errors).toContain('categories[0].needsGpu: non è vero/falso');
  });
  it('manca hfRepo → errore con il percorso', () => {
    const m = model(); delete m.hfRepo;
    const r = validateCatalog(catalog('2026-12-28', [m]));
    expect(r.ok).toBe(false);
    expect(r.errors.join('\n')).toContain('models[0].hfRepo');
  });
  it('mancano le varianti → errore con il percorso', () => {
    const m = model(); delete m.variants;
    const r = validateCatalog(catalog('2026-12-28', [m]));
    expect(r.errors.join('\n')).toContain('models[0].variants');
  });
  it('categoria sconosciuta → errore', () => {
    const m = model(); m.categories = ['chat', 'musica'];
    const r = validateCatalog(catalog('2026-12-28', [m]));
    expect(r.ok).toBe(false);
    expect(r.errors.join('\n')).toContain('models[0].categories[1]');
  });
  it('fileGb non numerico → errore', () => {
    const m = model(); m.variants[0].fileGb = '4';
    const r = validateCatalog(catalog('2026-12-28', [m]));
    expect(r.ok).toBe(false);
    expect(r.errors.join('\n')).toContain('models[0].variants[0].fileGb');
  });
  it('non un oggetto, schema sbagliato → errore; chiavi sconosciute ignorate', () => {
    expect(validateCatalog('<html>').ok).toBe(false);
    expect(validateCatalog({ ...catalog(), schema: 2 }).ok).toBe(false);
    expect(validateCatalog({ ...catalog(), _prova: true, altro: 1 }).ok).toBe(true);
  });
});

const memStore = (init = {}) => {
  const data = { ...init };
  return { get: (k) => (k in data ? structuredClone(data[k]) : undefined), set: (k, v) => { data[k] = structuredClone(v); }, data };
};
const reply = (body) => vi.fn(async (url) => ({
  ok: true, status: 200, url, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
}));
const bundledFile = (updated) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xa-cat-'));
  const file = path.join(dir, 'catalogo.json');
  fs.writeFileSync(file, JSON.stringify(catalog(updated)));
  return file;
};

describe('loadCatalog', () => {
  it('remoto valido → usato e salvato in cache', async () => {
    const store = memStore();
    const fetch = reply(catalog('2027-01-10'));
    const r = await loadCatalog({ fetch, store, bundledPath: bundledFile('2026-12-28'), now: 123 });
    expect(r).toMatchObject({ source: 'remote', updated: '2027-01-10' });
    expect(fetch.mock.calls[0][0]).toBe(CATALOG_URL);
    expect(store.data.catalogCache.catalog.updated).toBe('2027-01-10');
  });
  it('remoto HTML → cache', async () => {
    const store = memStore({ catalogCache: { catalog: catalog('2027-01-05'), fetchedAt: 1 } });
    const r = await loadCatalog({ fetch: reply('<html>errore</html>'), store, bundledPath: bundledFile('2026-12-28') });
    expect(r).toMatchObject({ source: 'cache', updated: '2027-01-05' });
  });
  it('remoto non valido e cache rovinata → inclusa', async () => {
    const store = memStore({ catalogCache: { catalog: { schema: 9 }, fetchedAt: 1 } });
    const r = await loadCatalog({ fetch: reply({ schema: 1 }), store, bundledPath: bundledFile('2026-12-28') });
    expect(r.source).toBe('bundled');
  });
  it('niente cache e rete giù → inclusa', async () => {
    const fetch = vi.fn(async () => { throw new Error('offline'); });
    const r = await loadCatalog({ fetch, store: memStore(), bundledPath: bundledFile('2026-12-28') });
    expect(r).toMatchObject({ source: 'bundled', updated: '2026-12-28' });
  });
  it('remoto più vecchio dell\'inclusa → inclusa, cache intatta', async () => {
    const store = memStore();
    const r = await loadCatalog({ fetch: reply(catalog('2026-01-01')), store, bundledPath: bundledFile('2026-12-28') });
    expect(r.source).toBe('bundled');
    expect(store.data.catalogCache).toBeUndefined();
  });
  it('risposta oltre 2 MB → scartata', async () => {
    const big = JSON.stringify({ ...catalog('2027-01-10'), pad: 'x'.repeat(2 * 1024 * 1024) });
    const r = await loadCatalog({ fetch: reply(big), store: memStore(), bundledPath: bundledFile('2026-12-28') });
    expect(r.source).toBe('bundled');
  });
  it('remoto più vecchio della cache (ma più nuovo dell\'inclusa) → cache, non sovrascritta', async () => {
    const store = memStore({ catalogCache: { catalog: catalog('2027-02-01'), fetchedAt: 1 } });
    const r = await loadCatalog({ fetch: reply(catalog('2027-01-10')), store, bundledPath: bundledFile('2026-12-28') });
    expect(r).toMatchObject({ source: 'cache', updated: '2027-02-01' });
    expect(store.data.catalogCache.catalog.updated).toBe('2027-02-01');
  });
});

// Regole del catalogo vero (data/catalogo.json), controllabili senza rete. La verifica dei file su Hugging Face
// è in `npm run catalogo:controlla`.
describe('catalogo incluso: regole', () => {
  const real = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/catalogo.json'), 'utf8'));
  const TEXT = ['agents', 'chat', 'vision'];
  const inCat = (id) => real.models.filter((m) => m.categories.includes(id));

  it('categorie nell\'ordine fisso, voce divisa in trascrizione e sintesi', () => {
    expect(real.categories.map((c) => c.id)).toEqual(['agents', 'chat', 'vision', 'image', 'video', 'stt', 'tts']);
    expect(real.categories.filter((c) => c.text).map((c) => c.id)).toEqual(TEXT);
  });
  it('ogni categoria ha modelli; ogni modello un id unico e una sola categoria', () => {
    for (const c of real.categories) expect(inCat(c.id).length).toBeGreaterThan(0);
    expect(new Set(real.models.map((m) => m.id)).size).toBe(real.models.length);
    for (const m of real.models) expect(m.categories).toHaveLength(1);
  });
  it('niente modelli «uncensored»/«abliterated», niente Strata, niente varianti con file accessori fuori da visione', () => {
    for (const m of real.models) {
      expect(`${m.name} ${m.hfRepo}`).not.toMatch(/uncensored|abliterated/i);
      expect(m.apps.join(' ')).not.toMatch(/strata/i);
      if (m.categories[0] !== 'vision') for (const v of m.variants) expect(v.extraFiles).toBeUndefined();
    }
  });
  it('una sola fonte (scala) per categoria; in agents la classifica (lbKey) e la fonte dei modelli piccoli', () => {
    for (const c of real.categories) {
      const sources = new Set(inCat(c.id).filter((m) => !m.variants.some((v) => v.lbKey)).map((m) => m.scoreSource.name.split(' dalla scheda')[0]));
      expect(sources.size, c.id).toBeLessThanOrEqual(1);
    }
  });
  it('ogni variante ha un punteggio; memoria: classifica (non stima) o stima dichiarata', () => {
    for (const m of real.models) {
      for (const v of m.variants) {
        expect(typeof v.score).toBe('number');
        expect(v.minVramGb).toBeGreaterThan(0);
        expect(v.minUnifiedGb).toBeGreaterThan(0);
        if (v.lbKey) expect(v.estimate).toBe(false);
        if (TEXT.includes(m.categories[0]) && !v.lbKey) {
          // testo senza classifica: file (+ mmproj) + 1,5 GB (contesto 8k), in agents + 3 GB (contesto 32k per
          // l'uso da agente); segnato come stima
          const extra = (v.extraFiles || []).reduce((s, x) => s + x.gb, 0);
          const headroom = m.categories[0] === 'agents' ? 3.0 : 1.5;
          expect(v.estimate).toBe(true);
          expect(Math.abs(v.minVramGb - (v.fileGb + extra + headroom))).toBeLessThanOrEqual(0.051); // arrotondato a 0,1
          expect(Math.abs(v.minUnifiedGb - (v.fileGb + extra + headroom))).toBeLessThanOrEqual(0.051);
        }
      }
    }
  });
  it('ogni modello ha baseModel; voce senza librerie tra le app (nessuna app per l\'utente verificata)', () => {
    for (const m of real.models) expect(typeof m.baseModel).toBe('string');
    for (const m of [...inCat('stt'), ...inCat('tts')]) expect(m.apps).toEqual([]);
    const libs = /transformers|nemo|vllm|python|llama\.cpp/i;
    for (const m of real.models) expect(m.apps.join(' ')).not.toMatch(libs);
  });
  it('commercial: vero solo con apache-2.0, mit o cc-by-4.0', () => {
    for (const m of real.models) if (m.commercial === true) expect(['apache-2.0', 'mit', 'cc-by-4.0']).toContain(m.license);
  });
});
