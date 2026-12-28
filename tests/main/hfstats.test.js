import { describe, it, expect, vi } from 'vitest';
import { loadHfStats } from '../../src/main/hfstats.js';

const memStore = () => {
  const data = {};
  return { get: (k) => (k in data ? structuredClone(data[k]) : undefined), set: (k, v) => { data[k] = structuredClone(v); }, data };
};
const ok = (body) => ({ ok: true, status: 200, url: 'https://huggingface.co/api/models/x', text: async () => JSON.stringify(body) });
const notFound = { ok: false, status: 404, url: 'https://huggingface.co/api/models/x', text: async () => '{"error":"Repo not found"}' };

describe('loadHfStats', () => {
  it('200 → valori', async () => {
    const fetch = vi.fn(async () => ok({ downloads: 1200, likes: 34, lastModified: '2026-12-01T10:00:00.000Z', extra: 1 }));
    const m = await loadHfStats(['org/a'], { fetch, store: memStore(), now: 1 });
    expect(m.get('org/a')).toEqual({ downloads: 1200, likes: 34, lastModified: '2026-12-01T10:00:00.000Z', gone: false });
    expect(fetch.mock.calls[0][0]).toBe('https://huggingface.co/api/models/org/a');
  });
  it('404 → gone', async () => {
    const m = await loadHfStats(['org/sparito'], { fetch: vi.fn(async () => notFound), store: memStore(), now: 1 });
    expect(m.get('org/sparito').gone).toBe(true);
  });
  it('timeout → voce assente (non gone)', async () => {
    const hang = vi.fn((_u, { signal }) => new Promise((_res, rej) => { signal.addEventListener('abort', () => rej(new Error('abort'))); }));
    const store = memStore();
    const m = await loadHfStats(['org/lento'], { fetch: hang, store, now: 1, timeoutMs: 20 });
    expect(m.has('org/lento')).toBe(false);
    expect(store.data.hfStatsCache?.['org/lento']).toBeUndefined();
  });
  it('tempo massimo complessivo: restituisce quello che è arrivato, gli altri restano assenti (non gone)', async () => {
    const fetch = vi.fn((url) => (url.endsWith('/org/veloce') ? Promise.resolve(ok({ downloads: 5, likes: 1 })) : new Promise(() => {})));
    const store = memStore();
    const t0 = Date.now();
    const m = await loadHfStats(['org/veloce', 'org/lento1', 'org/lento2'], { fetch, store, now: 1, deadlineMs: 50, timeoutMs: 60_000 });
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(m.get('org/veloce')).toMatchObject({ downloads: 5, gone: false });
    expect(m.has('org/lento1')).toBe(false);
    expect(m.has('org/lento2')).toBe(false);
    expect(Object.keys(store.data.hfStatsCache)).toEqual(['org/veloce']);
  });
  it('errore 500 o JSON rotto → voce assente', async () => {
    const f500 = vi.fn(async () => ({ ok: false, status: 500, url: 'https://huggingface.co/x', text: async () => '' }));
    expect((await loadHfStats(['org/a'], { fetch: f500, store: memStore(), now: 1 })).size).toBe(0);
    const bad = vi.fn(async () => ({ ok: true, status: 200, url: 'https://huggingface.co/x', text: async () => '<html>' }));
    expect((await loadHfStats(['org/a'], { fetch: bad, store: memStore(), now: 1 })).size).toBe(0);
  });
  it('cache 24 ore: nessuna nuova richiesta, poi sì', async () => {
    const store = memStore();
    const fetch = vi.fn(async () => ok({ downloads: 5, likes: 1, lastModified: 'x' }));
    await loadHfStats(['org/a'], { fetch, store, now: 0 });
    const m = await loadHfStats(['org/a'], { fetch, store, now: 24 * 3600_000 - 1 });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(m.get('org/a')).toEqual({ downloads: 5, likes: 1, lastModified: 'x', gone: false });
    await loadHfStats(['org/a'], { fetch, store, now: 24 * 3600_000 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('force salta la cache di 24 ore', async () => {
    const fetch = vi.fn(async () => ok({ downloads: 5, likes: 1, lastModified: 'x' }));
    const store = memStore();
    await loadHfStats(['org/a'], { fetch, store, now: 1 });
    await loadHfStats(['org/a'], { fetch, store, now: 2 });
    expect(fetch).toHaveBeenCalledTimes(1);
    await loadHfStats(['org/a'], { fetch, store, now: 3, force: true });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('al massimo 6 richieste in parallelo; doppioni e nomi strani ignorati', async () => {
    let active = 0; let peak = 0;
    const fetch = vi.fn(async () => {
      active += 1; peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active -= 1;
      return ok({ downloads: 1, likes: 1, lastModified: 'x' });
    });
    const repos = Array.from({ length: 20 }, (_, i) => `org/m${i}`);
    const m = await loadHfStats([...repos, 'org/m0', '../etc/passwd', 'senza-barra'], { fetch, store: memStore(), now: 1 });
    expect(m.size).toBe(20);
    expect(fetch).toHaveBeenCalledTimes(20);
    expect(peak).toBe(6);
  });
});

describe('fetchJson: origine', () => {
  it('risposta da un\'altra origine → null', async () => {
    const { fetchJson } = await import('../../src/main/fetchjson.js');
    const f = vi.fn(async () => ({ ok: true, status: 200, url: 'https://evil.example/x.json', text: async () => '{"a":1}' }));
    expect(await fetchJson('https://huggingface.co/x.json', { maxBytes: 100, fetch: f })).toBeNull();
  });
  it('redirect interno a huggingface.co (resolve-cache) → accettato', async () => {
    const { fetchJson } = await import('../../src/main/fetchjson.js');
    const f = vi.fn(async () => ({ ok: true, status: 200, url: 'https://huggingface.co/api/resolve-cache/spaces/x/y/index.json', text: async () => '{"a":1}' }));
    expect(await fetchJson('https://huggingface.co/spaces/OpenEvals/local-llm-leaderboard/resolve/main/index.json', { maxBytes: 100, fetch: f })).toEqual({ a: 1 });
  });
});
