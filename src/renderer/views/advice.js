// Consigli: la fascia «Il tuo PC in breve» e una griglia di riquadri, uno per categoria, col migliore in grande.
import { h, button, viewHead, fitBadge } from '../dom.js';
import { fmtGb, fmtGbParts, fmtScore, fmtDate, categoryName, hfLink, mainGpu, withEstimate, needOf, scoreSourceOf } from '../format.js';

// Cifra grande della memoria per i modelli con il suo tipo (usata anche in «Il tuo PC»).
export function memoryFigure(ctx, cls = 'mem') {
  const { t, lang, data } = ctx;
  const { budget } = data;
  const box = h('div', cls);
  box.append(h('span', 'mem-label', t('brief.memory')));
  const big = h('span', 'mem-big');
  const p = fmtGbParts(budget && budget.gb, lang);
  if (p) big.append(h('span', 'mem-num', p.num), h('span', 'mem-unit', p.unit));
  else big.append(h('span', 'mem-num mem-na', t('na')));
  box.append(big, h('span', 'mem-kind', t(`budget.${budget ? budget.kind : 'ram'}`)));
  return box;
}

export function hwNotes(ctx) {
  const notes = (ctx.data.profile && Array.isArray(ctx.data.profile.notes)) ? ctx.data.profile.notes : [];
  if (!notes.length) return null;
  const box = h('div', 'notes');
  for (const key of notes) box.append(h('p', 'note', ctx.t(key)));
  return box;
}

function briefBand(ctx) {
  const { t, lang, data } = ctx;
  const { profile } = data;
  const band = h('section', 'brief');
  band.setAttribute('aria-labelledby', 'brief-title');
  band.append(memoryFigure(ctx, 'mem brief-mem'));
  const body = h('div', 'brief-body');
  const title = h('h2', 'brief-title', t('brief.title'));
  title.id = 'brief-title';
  const facts = h('dl', 'facts');
  const gpu = mainGpu(profile);
  const gpuText = gpu
    ? (gpu.dedicated && typeof gpu.vramGb === 'number' ? `${gpu.model || t('na')} · ${fmtGb(gpu.vramGb, t, lang)}` : (gpu.model || t('na')))
    : t('na');
  const rows = [
    [t('pc.cpu'), (profile.cpu && profile.cpu.brand) || t('na')],
    [t('pc.ram'), fmtGb(profile.ramGb, t, lang)],
    [t('pc.gpu'), gpuText],
  ];
  for (const [k, val] of rows) {
    const row = h('div', 'fact');
    row.append(h('dt', null, k), h('dd', null, val));
    facts.append(row);
  }
  body.append(title, facts);
  const more = button('link-btn brief-more', t('brief.details'), () => ctx.nav('pc'));
  body.append(more);
  band.append(body);
  const notes = hwNotes(ctx);
  if (notes) band.append(notes);
  return band;
}

function sourceText(pick, t, lang) {
  const s = scoreSourceOf(pick);
  if (!s) return null;
  return s.date ? t('score.sourceDate', { name: s.name, date: fmtDate(s.date, t, lang) }) : t('score.source', { name: s.name });
}

function linkButton(ctx, model, cls = 'link-btn') {
  const link = hfLink(model);
  if (!link) return null;
  return button(cls, ctx.t(link.kind === 'search' ? 'model.searchHf' : 'model.openHf'), () => ctx.xa.openExternal(link.url).catch(() => {}));
}

function winner(ctx, cat, pick) {
  const { t, lang } = ctx;
  const box = h('div', 'winner');
  const top = h('div', 'winner-top');
  top.append(h('span', 'winner-label', t('advice.best')));
  const name = h('p', 'winner-name', pick.model.name);
  const meta = h('div', 'winner-meta');
  meta.append(fitBadge(t, pick.fit), h('span', 'winner-score', t('score.value', { score: fmtScore(pick.score, t, lang) })));
  const need = needOf(pick.variant, ctx.data.budget);
  const spec = h('p', 'winner-spec', [pick.variant.quant, withEstimate(t('advice.needs', { gb: fmtGb(need, t, lang) }), pick.variant.estimate, t)].filter(Boolean).join(' · '));
  box.append(top, name, meta, spec);
  const src = sourceText(pick, t, lang);
  if (src) box.append(h('p', 'winner-src', src));
  const actions = h('div', 'winner-actions');
  actions.append(button('btn btn-dark', t('advice.details'), () => ctx.openModel(pick, cat.id)));
  const link = linkButton(ctx, pick.model);
  if (link) actions.append(link);
  box.append(actions);
  return box;
}

function alternatives(ctx, cat, picks) {
  const { t, lang } = ctx;
  const box = h('div', 'alts');
  box.append(h('h3', 'alts-title', t('advice.also')));
  const list = h('ul', 'alts-list');
  for (const p of picks) {
    const li = h('li');
    const b = button('alt', null, () => ctx.openModel(p, cat.id));
    b.append(h('span', 'alt-name', p.model.name), h('span', 'alt-score', fmtScore(p.score, t, lang)));
    b.setAttribute('aria-label', `${p.model.name}, ${t(`fit.${p.fit}`)}, ${t('score.value', { score: fmtScore(p.score, t, lang) })}`);
    li.append(b);
    list.append(li);
  }
  box.append(list);
  return box;
}

function noneBox(ctx, rec) {
  const { t, lang, data } = ctx;
  const box = h('div', 'none');
  box.append(h('p', 'none-title', t('advice.none')));
  let why;
  if (rec && rec.reason === 'noGpu') why = t('advice.none.noGpu');
  else if (rec && rec.all && rec.all.length) why = t('advice.none.why', { have: fmtGb(data.budget.gb, t, lang) });
  else why = t('advice.none.empty');
  box.append(h('p', 'none-why', why));
  return box;
}

// Modelli nuovi della classifica che ci stanno: mai consigliati (nessun file verificato), una riga discreta
// porta a «Tutti i modelli» dove compaiono con la loro etichetta.
function newLine(ctx, cat, rec, tile) {
  const n = rec && Array.isArray(rec.all) ? rec.all.filter((p) => p.model.isNew && p.fit === 'ok').length : 0;
  if (!n) return;
  tile.append(button('link-btn cat-new', ctx.t(n === 1 ? 'advice.newInLeaderboard.one' : 'advice.newInLeaderboard', { n }), () => ctx.showAll(cat.id)));
}

function categoryTile(ctx, cat, rec) {
  const { t, lang } = ctx;
  const tile = h('article', 'cat');
  tile.dataset.cat = cat.id;
  const head = h('header', 'cat-head');
  head.append(h('h2', 'cat-name', categoryName(cat, t, lang)), h('p', 'cat-desc', t(`cat.${cat.id}.desc`)));
  tile.append(head);
  if (!rec || !rec.best) {
    tile.classList.add('is-none');
    tile.append(noneBox(ctx, rec));
    newLine(ctx, cat, rec, tile);
    return tile;
  }
  tile.append(winner(ctx, cat, rec.best));
  if (rec.reason === 'slowOnly') tile.append(h('p', 'cat-why', t('advice.slow.why')));
  if (rec.alternatives && rec.alternatives.length) tile.append(alternatives(ctx, cat, rec.alternatives));
  newLine(ctx, cat, rec, tile);
  return tile;
}

export function renderAdvice(ctx) {
  const { t, data } = ctx;
  const root = h('section', 'view view-advice');
  root.append(viewHead(t('advice.title'), t('advice.sub')), briefBand(ctx));
  const grid = h('div', 'cats');
  for (const cat of data.categories || []) grid.append(categoryTile(ctx, cat, data.recommendations && data.recommendations[cat.id]));
  root.append(grid);
  return root;
}
