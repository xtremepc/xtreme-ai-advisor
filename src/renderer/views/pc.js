// Il tuo PC: la memoria per i modelli (con come si calcola) e quello che abbiamo letto dell'hardware.
import { h, viewHead } from '../dom.js';
import { fmtGb, fmtNumber } from '../format.js';
import { memoryFigure, hwNotes } from './advice.js';

function card(title, rows, cls = '') {
  const c = h('section', `card ${cls}`.trim());
  c.append(h('h2', 'card-title', title));
  const dl = h('dl', 'kv');
  for (const [k, v] of rows) {
    const row = h('div', 'kv-row');
    row.append(h('dt', null, k), h('dd', null, v));
    dl.append(row);
  }
  c.append(dl);
  return c;
}

export function renderPc(ctx) {
  const { t, lang, data } = ctx;
  const { profile, budget } = data;
  const na = t('na');
  const root = h('section', 'view view-pc');
  root.append(viewHead(t('pc.title'), t('pc.sub')));

  const top = h('section', 'pc-mem');
  top.append(memoryFigure(ctx, 'mem pc-mem-fig'));
  const how = h('div', 'pc-mem-how');
  how.append(h('h2', 'card-title', t('pc.memory')), h('p', 'pc-how', t(`pc.how.${budget ? budget.kind : 'ram'}`)));
  top.append(how);
  root.append(top);
  const notes = hwNotes(ctx);
  if (notes) root.append(notes);

  const grid = h('div', 'pc-grid');
  const cpu = profile.cpu || {};
  const cores = typeof cpu.cores === 'number' && typeof cpu.threads === 'number'
    ? t('pc.cpuCores', { cores: fmtNumber(cpu.cores, lang, 0), threads: fmtNumber(cpu.threads, lang, 0) }) : na;
  grid.append(card(t('pc.cpu'), [[t('pc.model'), cpu.brand || na], [t('pc.cores'), cores]]));

  const memRows = [[t('pc.ram'), fmtGb(profile.ramGb, t, lang)]];
  if (profile.apple && profile.apple.silicon) memRows.push([t('pc.unified'), fmtGb(profile.apple.unifiedGb, t, lang)]);
  memRows.push([t('pc.disk'), fmtGb(profile.diskFreeGb, t, lang)]);
  grid.append(card(t('pc.memoryDisk'), memRows));

  const gpus = Array.isArray(profile.gpus) ? profile.gpus.filter(Boolean) : [];
  if (!gpus.length) grid.append(card(t('pc.gpu'), [[t('pc.model'), na]]));
  for (const g of gpus) {
    grid.append(card(t('pc.gpu'), [
      [t('pc.model'), g.model || na],
      [t('pc.type'), t(g.dedicated ? 'pc.dedicated' : 'pc.integrated')],
      [t('pc.vram'), g.dedicated ? fmtGb(g.vramGb, t, lang) : t('pc.shared')],
    ], 'card-gpu'));
  }
  const os = profile.os || {};
  grid.append(card(t('pc.os'), [[t('pc.system'), [os.name, os.release].filter(Boolean).join(' ') || na]]));
  root.append(grid);
  return root;
}
