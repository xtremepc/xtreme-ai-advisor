// Tutti i modelli di una categoria, con il filtro «solo quelli che ci stanno» attivo di default.
import { h, button, viewHead, fitBadge } from '../dom.js';
import { fmtGb, fmtScore, categoryName, withEstimate, needOf } from '../format.js';

// Stato della vista (categoria e filtro) conservato tra un ridisegno e l'altro.
export function defaultAllState(data) {
  const first = data && data.categories && data.categories[0];
  return { cat: first ? first.id : null, fitOnly: true };
}

export function renderAll(ctx) {
  const { t, lang, data } = ctx;
  const st = ctx.state.all;
  const root = h('section', 'view view-all');
  root.append(viewHead(t('all.title'), t('all.sub')));

  const bar = h('div', 'all-bar');
  const seg = h('div', 'seg');
  seg.setAttribute('role', 'group');
  seg.setAttribute('aria-label', t('all.category'));
  for (const cat of data.categories || []) {
    const b = button('seg-btn', categoryName(cat, t, lang), () => { st.cat = cat.id; ctx.rerender(); });
    b.dataset.cat = cat.id;
    b.dataset.focusKey = `cat-${cat.id}`;
    b.setAttribute('aria-pressed', String(st.cat === cat.id));
    seg.append(b);
  }
  const filter = h('label', 'check');
  const box = h('input');
  box.type = 'checkbox';
  box.checked = st.fitOnly;
  box.className = 'fit-only';
  box.dataset.focusKey = 'fit-only';
  box.addEventListener('change', () => { st.fitOnly = box.checked; ctx.rerender(); });
  filter.append(box, h('span', null, t('all.fitOnly')));
  bar.append(seg, filter);
  root.append(bar);

  const rec = data.recommendations && data.recommendations[st.cat];
  const all = (rec && rec.all) || [];
  const rows = st.fitOnly ? all.filter((p) => p.fit === 'ok') : all;
  if (!rows.length) {
    root.append(h('p', 'empty', t(all.length ? 'all.empty.fit' : 'all.empty')));
    return root;
  }
  const table = h('table', 'models');
  const thead = h('thead');
  const hr = h('tr');
  for (const [key, cls] of [['all.col.model', ''], ['all.col.fit', ''], ['all.col.need', 'num'], ['all.col.size', 'num'], ['all.col.score', 'num']]) {
    const th = h('th', cls || null, t(key));
    th.scope = 'col';
    hr.append(th);
  }
  thead.append(hr);
  const tbody = h('tbody');
  const best = rec.best;
  // In «Agenti e codice» i modelli valutati solo dal catalogo seguono quelli della classifica: altra scala.
  let prevKind = null;
  for (const p of rows) {
    if (prevKind === 'leaderboard' && p.scoreKind !== 'leaderboard') {
      const gr = h('tr', 'group-row');
      const td = h('td', null, t('all.catalogScale'));
      td.colSpan = 5;
      gr.append(td);
      tbody.append(gr);
    }
    prevKind = p.scoreKind;
    const tr = h('tr');
    const isBest = best && best.model.id === p.model.id && best.variant.quant === p.variant.quant;
    if (isBest) tr.classList.add('is-best');
    const nameCell = h('td', 'm-name');
    const inner = h('div', 'm-name-in');
    inner.append(button('row-link', p.model.name, () => ctx.openModel(p, st.cat)));
    if (isBest) inner.append(h('span', 'tag-best', t('advice.best')));
    if (p.model.isNew) inner.append(h('span', 'tag-new', t('model.new')));
    nameCell.append(inner);
    const fitCell = h('td');
    fitCell.append(fitBadge(t, p.fit));
    const need = withEstimate(fmtGb(needOf(p.variant, data.budget), t, lang), p.variant.estimate, t);
    tr.append(
      nameCell, fitCell,
      h('td', 'num', need),
      h('td', 'num', `${p.variant.quant ? `${p.variant.quant} · ` : ''}${fmtGb(p.variant.fileGb, t, lang)}`),
      h('td', 'num', fmtScore(p.score, t, lang)),
    );
    tbody.append(tr);
  }
  table.append(thead, tbody);
  root.append(table);
  return root;
}
