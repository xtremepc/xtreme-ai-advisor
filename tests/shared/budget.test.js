import { createRequire } from 'node:module';
import { describe, it, expect } from 'vitest';

const require = createRequire(import.meta.url);
const { memoryBudget, fitVariant } = require('../../src/shared/budget');

const pc = (over = {}) => ({
  os: { platform: 'win32' }, ramGb: 32, gpus: [], apple: { silicon: false, unifiedGb: null }, diskFreeGb: 100, notes: [], ...over,
});
const mac = (gb) => pc({ os: { platform: 'darwin' }, ramGb: gb, apple: { silicon: true, unifiedGb: gb }, gpus: [{ vendor: 'apple', model: 'Apple M2', vramGb: null, dedicated: false, source: null }] });
const nv = (vramGb, ramGb = 32) => pc({ ramGb, gpus: [{ vendor: 'nvidia', model: 'RTX', vramGb, dedicated: true, source: 'nvidia-smi' }] });

describe('memoryBudget', () => {
  it('scheda dedicata: VRAM, slowGb = vram + ram/2', () => {
    expect(memoryBudget(nv(12))).toEqual({ kind: 'gpu', gb: 12, vramGb: 12, ramGb: 32, slowGb: 28, vendor: 'nvidia' });
  });
  it('più schede: la VRAM più grande', () => {
    const p = pc({ gpus: [
      { vendor: 'nvidia', model: 'a', vramGb: 6, dedicated: true, source: 'x' },
      { vendor: 'nvidia', model: 'b', vramGb: 24, dedicated: true, source: 'x' },
    ] });
    expect(memoryBudget(p)).toMatchObject({ kind: 'gpu', gb: 24 });
    const mixed = pc({ gpus: [
      { vendor: 'nvidia', model: 'a', vramGb: 8, dedicated: true, source: 'x' },
      { vendor: 'amd', model: 'b', vramGb: 16, dedicated: true, source: 'x' },
    ] });
    expect(memoryBudget(mixed)).toMatchObject({ gb: 16, vendor: 'amd' }); // marca della scheda scelta
  });
  it('Mac: 8 GB ≈ 3,33; 36 GB = 22; 64 GB = 46', () => {
    expect(memoryBudget(mac(8))).toMatchObject({ kind: 'unified', slowGb: null });
    expect(memoryBudget(mac(8)).gb).toBeCloseTo(3.333, 3);
    expect(memoryBudget(mac(36)).gb).toBeCloseTo(22, 9);
    expect(memoryBudget(mac(64)).gb).toBeCloseTo(46, 9);
  });
  it('Intel integrata 8 GB: ram, 4 GB', () => {
    const p = pc({ ramGb: 8, gpus: [{ vendor: 'intel', model: 'UHD', vramGb: null, dedicated: false, source: null }] });
    expect(memoryBudget(p)).toEqual({ kind: 'ram', gb: 4, vramGb: null, ramGb: 8, slowGb: null, vendor: null });
  });
  it('VRAM null su scheda dedicata: ram', () => {
    expect(memoryBudget(nv(null, 16))).toMatchObject({ kind: 'ram', gb: 8 });
  });
  it('RAM sconosciuta: budget 0, nessun valore inventato', () => {
    expect(memoryBudget(pc({ ramGb: null }))).toMatchObject({ kind: 'ram', gb: 0 });
  });
});

describe('fitVariant', () => {
  const v = (minVramGb, minUnifiedGb = minVramGb) => ({ minVramGb, minUnifiedGb });
  const gpu = memoryBudget(nv(12));
  it('ok al limite esatto', () => {
    expect(fitVariant(v(12), gpu, { text: true })).toBe('ok');
    expect(fitVariant(v(12.01), gpu, { text: false })).toBe('no');
  });
  it('slow solo testo e gpu; al limite esatto di slowGb', () => {
    expect(fitVariant(v(20), gpu, { text: true })).toBe('slow');
    expect(fitVariant(v(28), gpu, { text: true })).toBe('slow');
    expect(fitVariant(v(28.1), gpu, { text: true })).toBe('no');
  });
  it('immagini mai slow', () => {
    expect(fitVariant(v(20), gpu, { text: false })).toBe('no');
  });
  it('mai slow senza scheda (ram, unified)', () => {
    expect(fitVariant(v(10), memoryBudget(pc({ ramGb: 16 })), { text: true })).toBe('no');
    expect(fitVariant(v(10, 10), memoryBudget(mac(16)), { text: true })).toBe('no');
  });
  it('unified usa minUnifiedGb, gpu/ram usano minVramGb', () => {
    expect(fitVariant(v(30, 8), memoryBudget(mac(16)), { text: true })).toBe('ok'); // 16*2/3-2 = 8.67
    expect(fitVariant(v(8, 30), memoryBudget(mac(16)), { text: true })).toBe('no');
  });
  it('requisito sconosciuto: no', () => {
    expect(fitVariant(v(null), gpu, { text: true })).toBe('no');
  });
});
