import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, it, expect, vi } from 'vitest';

const require = createRequire(import.meta.url);
const { createAdvisor } = require('../../src/main/advisor');
const { createFake, PROFILE } = require('../../src/main/fake');
const { validateCatalog } = require('../../src/shared/catalog-schema');
const fs = require('node:fs');

const bundledPath = path.join(__dirname, '../../data/catalogo.json');
const catalog = validateCatalog(JSON.parse(fs.readFileSync(bundledPath, 'utf8'))).catalog;
const loaders = (over = {}) => ({
  catalog: async () => ({ catalog, source: 'bundled', updated: catalog.updated }),
  leaderboard: async () => null,
  hfStats: async () => new Map(),
  ...over,
});

describe('createAdvisor', () => {
  it('getData completo con status e budget', async () => {
    const adv = createAdvisor({ detect: async () => structuredClone(PROFILE), loaders: loaders({
      leaderboard: async () => ({ rows: [], fetchedAt: 5, stale: true }),
    }) });
    const d = await adv.getData();
    expect(d.budget).toMatchObject({ kind: 'gpu', gb: 12 });
    expect(d.status).toEqual({ catalogSource: 'bundled', catalogUpdated: catalog.updated, lbFetchedAt: 5, lbStale: true });
    expect(Object.keys(d.recommendations)).toEqual(catalog.categories.map((c) => c.id));
  });
  it('catalogo che lancia → {error: catalog} con profilo; mai eccezione', async () => {
    const adv = createAdvisor({ detect: async () => structuredClone(PROFILE), loaders: loaders({ catalog: async () => { throw new Error('x'); } }) });
    const d = await adv.getData();
    expect(d).toMatchObject({ error: 'catalog', profile: { ramGb: 32 }, budget: { kind: 'gpu' } });
  });
  it('classifica e statistiche che lanciano: si va avanti col catalogo', async () => {
    const adv = createAdvisor({ detect: async () => structuredClone(PROFILE), loaders: loaders({
      leaderboard: async () => { throw new Error('rete'); }, hfStats: async () => { throw new Error('rete'); },
    }) });
    const d = await adv.getData();
    expect(d.error).toBeUndefined();
    expect(d.status).toMatchObject({ lbFetchedAt: null, lbStale: false });
  });
  it('profilo: una promessa rifiutata non resta in cache', async () => {
    const detect = vi.fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue(structuredClone(PROFILE));
    const adv = createAdvisor({ detect, loaders: loaders() });
    await expect(adv.getProfile()).rejects.toThrow('boom');
    expect(await adv.getData()).toMatchObject({ budget: { kind: 'gpu' } });
    expect(detect).toHaveBeenCalledTimes(2);
    await adv.getProfile();
    expect(detect).toHaveBeenCalledTimes(2); // riuscita: in cache
  });
  it('profilo che fallisce: getData non lancia', async () => {
    const adv = createAdvisor({ detect: async () => { throw new Error('boom'); }, loaders: loaders() });
    expect(await adv.getData()).toEqual({ error: 'profile' });
  });
});

describe('refresh', () => {
  it('solo refresh forza; getData no, e ignora gli argomenti della pagina', async () => {
    const seen = [];
    const spy = (n) => async (...a) => { seen.push([n, a[a.length - 1].force]); return n === 'catalog' ? { catalog, source: 'remote', updated: catalog.updated } : (n === 'hfStats' ? new Map() : null); };
    const adv = createAdvisor({ detect: async () => structuredClone(PROFILE), loaders: { catalog: spy('catalog'), leaderboard: spy('leaderboard'), hfStats: spy('hfStats') } });
    await adv.getData({ force: true });
    expect(seen.every(([, f]) => f === false)).toBe(true);
    seen.length = 0;
    await adv.refresh();
    expect(seen).toEqual([['catalog', true], ['leaderboard', true], ['hfStats', true]]);
  });
});

describe('dati finti', () => {
  it('risultato completo e realistico dalla pipeline vera', async () => {
    const fake = createFake({ bundledPath });
    const d = await fake.getData();
    expect(d.fake).toBe(true);
    expect(d.status).toMatchObject({ catalogSource: 'bundled', lbStale: false });
    expect(d.status.lbFetchedAt).toBeGreaterThan(0);
    // classifica finta: il piccolo (7,2 GB) ci sta nei 12 GB, gli altri sono «più lento»
    expect(d.recommendations.agents.best).toMatchObject({ scoreKind: 'leaderboard', fit: 'ok', model: { isNew: true } });
    expect(d.recommendations.chat.best).not.toBeNull();
    expect(d.recommendations.image).toMatchObject({ best: null, reason: 'none' }); // 14 GB > 12: «nessun adatto», non lista muta
    expect(d.recommendations.image.all.length).toBeGreaterThan(0);
    expect(await fake.refresh()).toMatchObject({ fake: true });
  });
});
