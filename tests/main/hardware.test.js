import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, it, expect } from 'vitest';

const require = createRequire(import.meta.url);
const { parseNvidiaSmi, parseRegistryVram, classifyGpu } = require('../../src/main/hardware-parse');
const { detectHardware, run } = require('../../src/main/hardware');

const fx = (name) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');
const gfx = (name) => JSON.parse(fx(name));

describe('parser', () => {
  it('nvidia-smi: MiB -> GB a 0,5', () => {
    expect(parseNvidiaSmi(fx('nvidia-smi.csv'))).toEqual([{ model: 'NVIDIA GeForce RTX 4070', vramGb: 12 }]);
    expect(parseNvidiaSmi(fx('nvidia-smi-multi.csv'))).toEqual([
      { model: 'NVIDIA GeForce RTX 3090', vramGb: 24 }, { model: 'NVIDIA GeForce GTX 1060 6GB', vramGb: 6 },
    ]);
    expect(parseNvidiaSmi('')).toEqual([]);
    expect(parseNvidiaSmi('NVIDIA-SMI has failed')).toEqual([]);
  });

  it('registro: abbina per sottochiave, salta quelle senza memoria e il rumore', () => {
    const text = `${fx('reg-video-amd.txt')}\n${fx('reg-driverdesc-amd.txt')}`;
    expect(parseRegistryVram(text)).toEqual([{ model: 'AMD Radeon RX 7800 XT', vramGb: 16 }]);
    expect(parseRegistryVram(fx('reg-video-amd.txt'))).toEqual([{ model: '', vramGb: 16 }]);
    expect(parseRegistryVram('')).toEqual([]);
  });

  it('classifyGpu', () => {
    const c = (model, vendor = '') => classifyGpu({ model, vendor });
    expect(c('Intel(R) UHD Graphics', 'Intel Corporation')).toEqual({ vendor: 'intel', dedicated: false });
    expect(c('AMD Radeon(TM) Graphics', 'AMD').dedicated).toBe(false);
    expect(c('Apple M2', 'Apple')).toEqual({ vendor: 'apple', dedicated: false });
    expect(c('AMD Radeon RX 7800 XT', 'AMD')).toEqual({ vendor: 'amd', dedicated: true });
    expect(c('NVIDIA GeForce RTX 4070', 'NVIDIA')).toEqual({ vendor: 'nvidia', dedicated: true });
    expect(c('Intel(R) Arc(TM) A770', 'Intel Corporation')).toEqual({ vendor: 'intel', dedicated: true });
    expect(c('Intel(R) Arc(TM) A770 Graphics', 'Intel Corporation').dedicated).toBe(true);
    expect(c('Intel(R) Arc(TM) B580 Graphics', 'Intel Corporation').dedicated).toBe(true);
    expect(c('Intel(R) Arc(TM) A370M Graphics', 'Intel Corporation').dedicated).toBe(true);
    expect(c('Intel(R) Arc(TM) A730M Graphics', 'Intel Corporation').dedicated).toBe(true);
    expect(c('Intel(R) Arc(TM) Graphics', 'Intel Corporation').dedicated).toBe(false);
    expect(c('Intel(R) Arc(TM) 140V GPU', 'Intel Corporation').dedicated).toBe(false);
  });
});

const GB = 1024 ** 3;
const makeSi = ({ graphics, ramGb = 32, fail = false, cpu = { manufacturer: 'Intel', brand: 'Core i7', physicalCores: 8, cores: 16 } } = {}) => {
  const ok = (v) => async () => { if (fail) throw new Error('boom'); return v; };
  return {
    osInfo: ok({ distro: 'Test OS', release: '1.0' }),
    cpu: ok(cpu),
    mem: ok({ total: ramGb * GB }),
    graphics: ok(graphics),
    fsSize: ok([{ mount: 'C:', available: 100 * GB }]),
  };
};
const makeRun = (map = {}) => async (cmd, args) => {
  const key = args.includes('DriverDesc') ? 'reg-desc' : args.includes('HardwareInformation.qwMemorySize') ? 'reg-mem' : 'smi';
  const v = map[key];
  return v === undefined ? null : { stdout: v };
};

describe('detectHardware', () => {
  it('Windows NVIDIA: la VRAM viene da nvidia-smi anche se si dice 4', async () => {
    const p = await detectHardware({
      si: makeSi({ graphics: gfx('si-graphics-nvidia.json') }), run: makeRun({ smi: fx('nvidia-smi.csv') }),
      platform: 'win32', arch: 'x64', homedir: 'C:\\Users\\x',
    });
    expect(p.gpus).toEqual([{ vendor: 'nvidia', model: 'NVIDIA GeForce RTX 4070', vramGb: 12, dedicated: true, source: 'nvidia-smi' }]);
    expect(p.ramGb).toBe(32);
    expect(p.diskFreeGb).toBe(100);
    expect(p.apple).toEqual({ silicon: false, unifiedGb: null });
    expect(p.notes).toEqual([]);
  });

  it('Windows AMD senza nvidia-smi: la VRAM viene dal registro', async () => {
    const p = await detectHardware({
      si: makeSi({ graphics: gfx('si-graphics-amd.json') }),
      run: makeRun({ 'reg-mem': fx('reg-video-amd.txt'), 'reg-desc': fx('reg-driverdesc-amd.txt') }),
      platform: 'win32', arch: 'x64',
    });
    expect(p.gpus[0]).toMatchObject({ vendor: 'amd', vramGb: 16, dedicated: true, source: 'registry' });
    expect(p.notes).toEqual([]);
  });

  it('laptop Intel integrata + RTX: due gpu, la RTX è dedicata', async () => {
    const p = await detectHardware({
      si: makeSi({ graphics: gfx('si-graphics-hybrid.json') }), run: makeRun({ smi: 'NVIDIA GeForce RTX 4060 Laptop GPU, 8188\n' }),
      platform: 'win32', arch: 'x64',
    });
    expect(p.gpus).toHaveLength(2);
    expect(p.gpus[0]).toMatchObject({ vendor: 'intel', dedicated: false });
    expect(p.gpus[1]).toMatchObject({ vendor: 'nvidia', dedicated: true, vramGb: 8, source: 'nvidia-smi' });
  });

  it('Mac M3 16 GB: Apple Silicon con memoria unificata', async () => {
    const calls = [];
    const p = await detectHardware({
      si: makeSi({ graphics: gfx('si-graphics-mac.json'), ramGb: 16, cpu: { manufacturer: 'Apple', brand: 'M3', physicalCores: 8, cores: 8 } }),
      run: async (...a) => { calls.push(a); return null; }, platform: 'darwin', arch: 'arm64', homedir: '/Users/x',
    });
    expect(p.apple).toEqual({ silicon: true, unifiedGb: 16 });
    expect(p.gpus[0]).toMatchObject({ vendor: 'apple', dedicated: false, vramGb: null });
    expect(p.notes).toEqual([]);
    expect(calls).toEqual([]);
  });

  it('tutto fallisce: vramGb null e nota hw.vramUnknown, senza lanciare', async () => {
    const p = await detectHardware({
      si: makeSi({ fail: true }), run: async () => { throw new Error('x'); }, platform: 'win32', arch: 'x64',
    });
    expect(p.ramGb).toBeNull();
    expect(p.diskFreeGb).toBeNull();
    expect(p.notes).toContain('hw.vramUnknown');
  });

  it('scheda dedicata senza nessuna fonte per la VRAM: vramGb null e nota', async () => {
    const g = { controllers: [{ vendor: 'NVIDIA', model: 'NVIDIA GeForce RTX 4070', vram: null }] };
    const p = await detectHardware({ si: makeSi({ graphics: g }), run: makeRun(), platform: 'win32', arch: 'x64' });
    expect(p.gpus[0]).toMatchObject({ vramGb: null, source: null });
    expect(p.notes).toContain('hw.vramUnknown');
  });
});

describe('detectHardware, casi limite', () => {
  it('due NVIDIA: abbinamento esatto prima del parziale (RTX 4060 non prende RTX 4060 Ti)', async () => {
    const g = { controllers: [
      { vendor: 'NVIDIA', model: 'NVIDIA GeForce RTX 4060 Ti', vram: 4095 },
      { vendor: 'NVIDIA', model: 'NVIDIA GeForce RTX 4060', vram: 4095 },
    ] };
    const smi = 'NVIDIA GeForce RTX 4060, 8188\nNVIDIA GeForce RTX 4060 Ti, 16380\n';
    const p = await detectHardware({ si: makeSi({ graphics: g }), run: makeRun({ smi }), platform: 'win32', arch: 'x64' });
    expect(p.gpus.map((x) => [x.model, x.vramGb])).toEqual([['NVIDIA GeForce RTX 4060 Ti', 16], ['NVIDIA GeForce RTX 4060', 8]]);
    const q = await detectHardware({
      si: makeSi({ graphics: { controllers: [{ vendor: 'NVIDIA', model: 'NVIDIA GeForce RTX 3090' }, { vendor: 'NVIDIA', model: 'NVIDIA GeForce GTX 1060 6GB' }] } }),
      run: makeRun({ smi: fx('nvidia-smi-multi.csv') }), platform: 'win32', arch: 'x64',
    });
    expect(q.gpus.map((x) => x.vramGb)).toEqual([24, 6]);
  });

  it('registro senza DriverDesc: non abbina e si cade su si', async () => {
    const g = { controllers: [{ vendor: 'NVIDIA', model: 'NVIDIA GeForce RTX 4070', vram: 8192 }] };
    const p = await detectHardware({ si: makeSi({ graphics: g }), run: makeRun({ 'reg-mem': fx('reg-video-amd.txt') }), platform: 'win32', arch: 'x64' });
    expect(p.gpus[0]).toMatchObject({ vramGb: 8, source: 'si' });
  });

  it('dedicata con solo si a 4 GB (limite WMI): vramGb null e nota', async () => {
    const p = await detectHardware({ si: makeSi({ graphics: gfx('si-graphics-nvidia.json') }), run: makeRun(), platform: 'win32', arch: 'x64' });
    expect(p.gpus[0]).toMatchObject({ vramGb: null, source: null });
    expect(p.notes).toContain('hw.vramUnknown');
  });

  it('fuori da Windows una dedicata a 4 GB da si è un dato vero', async () => {
    const g = { controllers: [{ vendor: 'AMD', model: 'AMD Radeon Pro 560X', vram: 4096 }] };
    const p = await detectHardware({ si: makeSi({ graphics: g }), run: makeRun(), platform: 'darwin', arch: 'x64' });
    expect(p.gpus[0]).toMatchObject({ dedicated: true, vramGb: 4, source: 'si' });
    expect(p.notes).not.toContain('hw.vramUnknown');
  });
});

describe('run', () => {
  const fake = (err, stdout) => (_f, _a, _o, cb) => cb(err, stdout, '');
  it('uscita non zero con output: lo restituisce', async () => {
    expect(await run('reg', [], { execFile: fake(Object.assign(new Error('x'), { code: 1 }), 'dati\n') })).toEqual({ stdout: 'dati\n' });
  });
  it('successo', async () => {
    expect(await run('x', [], { execFile: fake(null, 'ok') })).toEqual({ stdout: 'ok' });
  });
  it('binario mancante, timeout, output vuoto: null', async () => {
    expect(await run('x', [], { execFile: fake(Object.assign(new Error('nf'), { code: 'ENOENT' }), '') })).toBeNull();
    expect(await run('x', [], { execFile: fake(Object.assign(new Error('t'), { killed: true, signal: 'SIGTERM' }), 'parziale') })).toBeNull();
    expect(await run('x', [], { execFile: fake(new Error('e'), '') })).toBeNull();
  });
  it('non lancia mai', async () => {
    expect(await run('x', [], { execFile: () => { throw new Error('boom'); } })).toBeNull();
  });
});
