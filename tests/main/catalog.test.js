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
  it('catalogo incluso (provvisorio) valido', () => {
    const json = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/catalogo.json'), 'utf8'));
    expect(validateCatalog(json).ok).toBe(true);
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
