import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { loadLeaderboard, cachedLeaderboard } from '../../src/main/leaderboard.js';

const fx = (name) => JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/lb', `${name}.json`), 'utf8'));
const memStore = () => {
  const data = {};
  return { get: (k) => (k in data ? structuredClone(data[k]) : undefined), set: (k, v) => { data[k] = structuredClone(v); }, data };
};
const HOUR = 3600_000;
// fetch finto: serve i tre file (o le versioni modificate in `over`) in base al nome nell'indirizzo.
const server = (over = {}) => vi.fn(async (url) => {
  const name = /\/(index|results|speed)\.json$/.exec(url)[1];
  const body = over[name] ?? fx(name);
  return { ok: true, status: 200, url, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) };
});

describe('loadLeaderboard', () => {
  it('scarta la riga API e quella senza file_gb; per lo stesso file (repo + base_model + quant) tiene la più alta', async () => {
    const out = await loadLeaderboard({ fetch: server(), store: memStore(), now: 1000 });
    expect(out.fetchedAt).toBe(1000);
    const models = out.rows.map((r) => r.model);
    expect(models).not.toContain('Qwen4 FP8 (API, xhigh)');
    expect(models).not.toContain('Qwen4 NVFP4 (vLLM, high)');
    // Qwen4-35B-A3B UD-Q4_K_XL: due repository (unsloth e SC117) restano distinti; il file di unsloth ha due
    // righe (harness diversi, 59.2 e 59.25) → resta la 59.25.
    const q4 = out.rows.filter((r) => r.baseModel === 'Qwen4-35B-A3B' && r.quant === 'UD-Q4_K_XL');
    expect(q4.map((r) => [r.key, r.index])).toEqual([['ablit-q4', 59.3], ['qwen4-q4-pi', 59.25]]);
    expect(models).not.toContain('Qwen4 UD-Q4_K_XL (llama.cpp, high)');
    expect(out.rows).toHaveLength(4);
    expect(models).not.toContain('Qwen4 NoFile Q4_K_M (llama.cpp, high)'); // file_gb null
  });
  it('senza org/family si distingue per model', async () => {
    const results = fx('results');
    for (const r of results.rows) { delete r.org; delete r.family; }
    const out = await loadLeaderboard({ fetch: server({ results }), store: memStore(), now: 1 });
    const keys = out.rows.filter((r) => r.quant === 'UD-Q4_K_XL' && r.baseModel === 'Qwen4-35B-A3B').map((r) => r.key).sort();
    expect(keys).toEqual(['ablit-q4', 'qwen4-q4', 'qwen4-q4-pi']);
  });
  it('forma delle righe e tokS da speed.json per key', async () => {
    const out = await loadLeaderboard({ fetch: server(), store: memStore(), now: 1 });
    const ink = out.rows.find((r) => r.key === 'inkling-q4');
    expect(ink).toEqual({
      key: 'inkling-q4', model: 'Inkling 2 Mini UD-Q4_K_XL (llama.cpp, high)', baseModel: 'Inkling 2 Mini', quant: 'UD-Q4_K_XL',
      fileGb: 17.63, minVramGb: 23, minUnifiedGb: 23.5, index: 45.6, rank: 75, tokS: 37.1,
    });
    expect(out.rows.find((r) => r.key === 'qwen4-q2').tokS).toBe(85.1);
  });
  it('index.json con deepswe_model: results si abbina per quel nome, non per model', async () => {
    const index = fx('index');
    const results = fx('results');
    const ink = results.rows.find((r) => r.model === 'Inkling 2 Mini UD-Q4_K_XL (llama.cpp, high)');
    ink.model = 'Inkling 2 Mini UD-Q4_K_XL (llama.cpp, high, Pi)';
    index.rows.find((r) => r.key === 'inkling-q4').deepswe_model = ink.model;
    const out = await loadLeaderboard({ fetch: server({ index, results }), store: memStore(), now: 1 });
    expect(out.rows.find((r) => r.key === 'inkling-q4')).toMatchObject({ model: ink.model, index: 45.6 });
  });
  it('senza riga in speed.json → tokS null', async () => {
    const speed = fx('speed'); speed.rows = speed.rows.filter((r) => r.key !== 'inkling-q4');
    const out = await loadLeaderboard({ fetch: server({ speed }), store: memStore(), now: 1 });
    expect(out.rows.find((r) => r.key === 'inkling-q4').tokS).toBeNull();
  });
  it('riga di results senza riga in index → scartata', async () => {
    const index = fx('index'); index.rows = index.rows.filter((r) => r.key !== 'qwen4-q2');
    const out = await loadLeaderboard({ fetch: server({ index }), store: memStore(), now: 1 });
    expect(out.rows.map((r) => r.key)).not.toContain('qwen4-q2');
  });
  it('results.json senza il campo min_vram_gb → cache buona (stale) e intatta', async () => {
    const store = memStore();
    await loadLeaderboard({ fetch: server(), store, now: 0 });
    const results = fx('results');
    for (const r of results.rows) delete r.min_vram_gb;
    const out = await loadLeaderboard({ fetch: server({ results }), store, now: 7 * HOUR });
    expect(out).toMatchObject({ stale: true, fetchedAt: 0 });
    expect(out.rows).toHaveLength(4);
    expect(store.data.leaderboardCache.fetchedAt).toBe(0);
    expect(cachedLeaderboard(store).rows).toHaveLength(4);
  });
  it('HTML, JSON troncato o righe mancanti → null', async () => {
    expect(await loadLeaderboard({ fetch: server({ index: '<html>no</html>' }), store: memStore(), now: 1 })).toBeNull();
    expect(await loadLeaderboard({ fetch: server({ speed: '{"rows":[' }), store: memStore(), now: 1 })).toBeNull();
    expect(await loadLeaderboard({ fetch: server({ results: { data: [] } }), store: memStore(), now: 1 })).toBeNull();
  });
  it('rete giù → null', async () => {
    const fetch = vi.fn(async () => { throw new Error('offline'); });
    expect(await loadLeaderboard({ fetch, store: memStore(), now: 1 })).toBeNull();
  });
  it('seconda chiamata entro 6 ore → nessuna richiesta; dopo 6 ore sì', async () => {
    const store = memStore();
    const fetch = server();
    await loadLeaderboard({ fetch, store, now: 0 });
    expect(fetch).toHaveBeenCalledTimes(3);
    const again = await loadLeaderboard({ fetch, store, now: 6 * HOUR - 1 });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(again.rows).toHaveLength(4);
    await loadLeaderboard({ fetch, store, now: 6 * HOUR });
    expect(fetch).toHaveBeenCalledTimes(6);
  });
  it('richieste solo ai tre file della classifica', async () => {
    const fetch = server();
    await loadLeaderboard({ fetch, store: memStore(), now: 1 });
    expect(fetch.mock.calls.map((c) => c[0]).sort()).toEqual(['index', 'results', 'speed'].map(
      (n) => `https://huggingface.co/spaces/OpenEvals/local-llm-leaderboard/resolve/main/${n}.json`,
    ));
  });
  it('base_model rinominato → righe scartate, schema non valido → null senza cache', async () => {
    const results = fx('results');
    for (const r of results.rows) { r.baseModel = r.base_model; delete r.base_model; }
    expect(await loadLeaderboard({ fetch: server({ results }), store: memStore(), now: 1 })).toBeNull();
    const quantless = fx('results');
    for (const r of quantless.rows) delete r.quant;
    expect(await loadLeaderboard({ fetch: server({ results: quantless }), store: memStore(), now: 1 })).toBeNull();
  });
  it('errore con cache buona → righe in cache con stale: true; senza cache → null', async () => {
    const store = memStore();
    await loadLeaderboard({ fetch: server(), store, now: 0 });
    const down = vi.fn(async () => { throw new Error('offline'); });
    const out = await loadLeaderboard({ fetch: down, store, now: 7 * HOUR });
    expect(out).toMatchObject({ stale: true, fetchedAt: 0 });
    expect(out.rows).toHaveLength(4);
    expect(await loadLeaderboard({ fetch: down, store: memStore(), now: 7 * HOUR })).toBeNull();
  });
  it('dopo un errore niente nuove richieste per 30 minuti', async () => {
    const store = memStore();
    await loadLeaderboard({ fetch: server(), store, now: 0 });
    const down = vi.fn(async () => { throw new Error('offline'); });
    await loadLeaderboard({ fetch: down, store, now: 7 * HOUR });
    const n = down.mock.calls.length;
    const again = await loadLeaderboard({ fetch: down, store, now: 7 * HOUR + 29 * 60_000 });
    expect(down.mock.calls.length).toBe(n);
    expect(again.stale).toBe(true);
    await loadLeaderboard({ fetch: server(), store, now: 7 * HOUR + 30 * 60_000 });
    const ok = await loadLeaderboard({ fetch: server(), store, now: 7 * HOUR + 31 * 60_000 });
    expect(ok.stale).toBeUndefined();
    expect(ok.fetchedAt).toBe(7 * HOUR + 30 * 60_000);
  });

  it('force salta il limite di 6 ore ma non quello dei 30 minuti dopo un errore', async () => {
    const store = memStore();
    const f = server();
    await loadLeaderboard({ fetch: f, store, now: 1000 });
    expect(f).toHaveBeenCalledTimes(3);
    await loadLeaderboard({ fetch: f, store, now: 2000 });
    expect(f).toHaveBeenCalledTimes(3); // dentro le 6 ore: cache
    const out = await loadLeaderboard({ fetch: f, store, now: 3000, force: true });
    expect(f).toHaveBeenCalledTimes(6);
    expect(out.fetchedAt).toBe(3000);
    // errore: poi anche con force non si riprova per 30 minuti
    const bad = server({ results: '<html>' });
    const t = 3000 + 7 * HOUR;
    const stale = await loadLeaderboard({ fetch: bad, store, now: t });
    expect(stale.stale).toBe(true);
    const calls = bad.mock.calls.length;
    const again = await loadLeaderboard({ fetch: bad, store, now: t + 1000, force: true });
    expect(bad.mock.calls.length).toBe(calls);
    expect(again.stale).toBe(true);
  });
});
