import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, it, expect, vi } from 'vitest';

const require = createRequire(import.meta.url);
const { createAdvisor } = require('../../src/main/advisor');
const { createFake, PROFILE, CATALOG, LB_ROWS } = require('../../src/main/fake');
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
  it('risultato completo e realistico dalla pipeline vera, in tutte le categorie', async () => {
    const fake = createFake();
    const d = await fake.getData();
    expect(d.fake).toBe(true);
    expect(d.status).toMatchObject({ catalogSource: 'bundled', lbStale: false });
    expect(d.status.lbFetchedAt).toBeGreaterThan(0);
    expect(d.categories.map((c) => c.id)).toEqual(['agents', 'chat', 'vision', 'image', 'video', 'stt', 'tts']);
    // classifica finta: A (abbinato, 38,4) vince; L4 ci sta ma è nuovo → solo in all, mai consigliato
    expect(d.recommendations.agents.best).toMatchObject({ scoreKind: 'leaderboard', fit: 'ok', model: { id: 'modello-prova-a' } });
    expect(d.recommendations.agents.alternatives.map((p) => p.model.id)).toEqual(['modello-prova-n', 'modello-prova-c']);
    expect(d.recommendations.agents.all.some((p) => p.model.isNew && p.fit === 'ok')).toBe(true);
    for (const id of ['chat', 'vision', 'image', 'stt', 'tts']) {
      expect(d.recommendations[id]).toMatchObject({ reason: 'ok', best: { fit: 'ok' } });
    }
    expect(d.recommendations.chat.best.model.hf.downloads).toBeGreaterThan(0);
    expect(d.recommendations.video).toMatchObject({ best: null, reason: 'none' }); // 16 GB > 12: «nessun adatto», non lista muta
    expect(d.recommendations.video.all.length).toBeGreaterThan(0);
    expect(await fake.refresh()).toMatchObject({ fake: true });
  });

  it('i nomi dei modelli finti sono generici', () => {
    for (const m of CATALOG.models) expect(m.name).toMatch(/^Modello di prova/);
    for (const r of LB_ROWS) expect(r.baseModel).toMatch(/^Modello di prova/);
  });
});
