// Scheda di un modello: memoria richiesta contro la tua, file da scaricare, licenza, punteggio e link.
import { h, button, viewHead, fitBadge, copyText } from '../dom.js';
import { fmtGb, fmtScore, fmtDate, fmtCount, fmtNumber, categoryName, modelNote, hfLink, withEstimate, needOf, scoreSourceOf } from '../format.js';

function section(title, cls = '') {
  const s = h('section', `card ${cls}`.trim());
  s.append(h('h2', 'card-title', title));
  return s;
}

function kv(rows) {
  const dl = h('dl', 'kv');
  for (const [k, v, cls] of rows) {
    const row = h('div', `kv-row ${cls || ''}`.trim());
    const dd = h('dd');
    if (v instanceof Node) dd.append(v); else dd.textContent = v;
    row.append(h('dt', null, k), dd);
    dl.append(row);
  }
  return dl;
}

// App disponibili solo sul Mac: fuori dal Mac la scheda lo dice accanto al nome.
const MAC_ONLY_APPS = ['Draw Things'];
// «…-00001-of-0000N.ext»: prima parte di un file diviso in N parti.
const SPLIT_RE = /-(\d{5})-of-(\d{5})\.[a-z0-9]+$/i;

function copyButton(ctx, label, value, okKey) {
  const { t } = ctx;
  return button('btn btn-ghost', label, async () => {
    const ok = await copyText(value);
    ctx.toast(t(ok ? okKey : 'model.copyFailed'));
  });
}

function fileRow(ctx, name, extraCls = '') {
  const row = h('div', `file-row ${extraCls}`.trim());
  row.append(h('code', 'file-name', name), copyButton(ctx, ctx.t('model.copy'), name, 'model.copied'));
  return row;
}

// Come scaricare il file principale: checkpoint per librerie (safetensors, pth: serve tutto il repository, con
// configurazione e tokenizer), file diviso in parti, cartella, o un file solo (null).
function fileHint(t, file) {
  if (/\.(safetensors|pth|bin)$/i.test(file)) return t('model.wholeRepo');
  const split = SPLIT_RE.exec(file);
  if (split && Number(split[2]) > 1) return t('model.split', { n: Number(split[2]) });
  if (file.endsWith('/')) return t('model.folder');
  return null;
}

const extraName = (x) => (typeof x === 'string' ? x : (x && x.file) || null);

export function renderModel(ctx, { pick, catId }) {
  const { t, lang, data } = ctx;
  const { model, variant } = pick;
  const { budget, profile } = data;
  const na = t('na');
  const root = h('section', 'view view-model');
  root.append(button('link-btn back', t('model.back'), () => ctx.back()));
  const cat = (data.categories || []).find((c) => c.id === catId);
  root.append(viewHead(model.name, cat ? categoryName(cat, t, lang) : null));

  const badges = h('div', 'model-badges');
  badges.append(fitBadge(t, pick.fit));
  if (model.isNew) badges.append(h('span', 'tag-new', t('model.new')));
  root.append(badges);
  const note = modelNote(model, lang);
  if (note) root.append(h('p', 'model-note', note));

  const grid = h('div', 'model-grid');

  // Memoria
  const mem = section(t('model.fitTitle'), 'card-fit');
  const need = needOf(variant, budget);
  mem.append(kv([
    [t('model.need'), withEstimate(fmtGb(need, t, lang), variant.estimate, t), 'kv-need'],
    [t('model.have', { kind: t(`budget.${budget.kind}`) }), fmtGb(budget.gb, t, lang), 'kv-have'],
  ]));
  mem.append(h('p', 'card-hint', t(`model.fit.${pick.fit}`)));
  grid.append(mem);

  // File
  const file = section(t('model.file'), 'card-file');
  if (variant.file) {
    file.append(fileRow(ctx, variant.file, 'file-main'));
    const hint = fileHint(t, variant.file);
    if (hint) file.append(h('p', 'card-hint file-hint', hint));
    // File accessori (per esempio il proiettore mmproj dei modelli di visione): servono anche questi.
    const extras = (Array.isArray(variant.extraFiles) ? variant.extraFiles : []).filter((x) => extraName(x));
    if (extras.length) {
      file.append(h('p', 'card-hint file-extra-title', t('model.extraFiles')));
      for (const x of extras) {
        const row = fileRow(ctx, extraName(x), 'file-extra');
        if (x && typeof x.gb === 'number') row.append(h('span', 'file-extra-size', fmtGb(x.gb, t, lang)));
        file.append(row);
      }
    }
  } else {
    file.append(h('p', 'card-hint', t('model.noFile')));
  }
  const disk = pick.diskOk === false ? h('span', 'disk-low', t('model.diskLow')) : null;
  file.append(kv([
    [t('model.quant'), variant.quant || na],
    [t('model.size'), withEstimate(fmtGb(variant.fileGb, t, lang), variant.estimate, t), 'kv-size'],
    [t('model.disk'), fmtGb(profile.diskFreeGb, t, lang), 'kv-disk'],
  ]));
  if (disk) file.append(disk);
  grid.append(file);

  // Punteggio
  const score = section(t('model.score'), 'card-score');
  const s = scoreSourceOf(pick);
  const rows = [
    [t(pick.scoreKind === 'leaderboard' ? 'model.scoreLb' : 'model.scoreCatalog'), fmtScore(pick.score, t, lang), 'kv-score'],
    [t('model.source'), s && s.name ? (s.date ? `${s.name}, ${fmtDate(s.date, t, lang)}` : s.name) : na, 'kv-source'],
  ];
  if (typeof pick.lbRank === 'number') rows.push([t('model.rank'), fmtNumber(pick.lbRank, lang, 0)]);
  if (typeof pick.tokS === 'number') rows.push([t('model.speed'), t('model.speedValue', { n: fmtNumber(pick.tokS, lang, 0) })]);
  score.append(kv(rows));
  grid.append(score);

  // Licenza
  const lic = section(t('model.license'), 'card-license');
  const commercial = model.commercial === true ? t('yes') : model.commercial === false ? t('no') : na;
  const licRows = [[t('model.license'), model.license || na, 'kv-license'], [t('model.commercial'), commercial, 'kv-commercial']];
  if (Array.isArray(model.apps) && model.apps.length) {
    const mac = profile && profile.os && profile.os.platform === 'darwin';
    const apps = model.apps.map((a) => (!mac && MAC_ONLY_APPS.includes(a) ? t('model.appMacOnly', { app: a }) : a));
    licRows.push([t('model.apps'), apps.join(', '), 'kv-apps']);
  }
  lic.append(kv(licRows));
  grid.append(lic);

  // Hugging Face (solo informazione)
  if (model.hf) {
    const hf = section(t('model.hf'), 'card-hf');
    hf.append(kv([
      [t('model.downloads'), fmtCount(model.hf.downloads, t, lang), 'kv-downloads'],
      [t('model.likes'), fmtCount(model.hf.likes, t, lang), 'kv-likes'],
    ]));
    hf.append(h('p', 'card-hint', t('model.hfNote')));
    grid.append(hf);
  }
  root.append(grid);

  const link = hfLink(model);
  if (link) {
    const bar = h('div', 'model-actions');
    bar.append(
      button('btn btn-primary btn-lg', t(link.kind === 'search' ? 'model.searchHf' : 'model.openHf'), () => ctx.xa.openExternal(link.url).catch(() => {})),
      copyButton(ctx, t('model.copyLink'), link.url, 'model.linkCopied'),
    );
    root.append(bar);
  }
  return root;
}
