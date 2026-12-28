const { fitVariant } = require('./budget');
const { TEXT_CATEGORY_IDS } = require('./catalog-schema');

const SEARCH = 'https://huggingface.co/models?search=';
const LB_SOURCE = { name: 'OpenEvals local-llm-leaderboard', url: 'https://huggingface.co/spaces/OpenEvals/local-llm-leaderboard', date: null };
const FIT_ORDER = { ok: 0, slow: 1, no: 2 };
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

// Candidati: varianti del catalogo (unite alle righe della classifica per lbKey) + righe della classifica
// senza abbinamento (nuovi, categoria agents). Modelli con repo sparito (hfStats.gone) esclusi.
// Candidate = {model, variant, categories: [id], score: number|null, scoreKind: 'leaderboard'|'catalog', lbIndex, lbRank, tokS}
function buildCandidates(catalog, lbRows, hfStats) {
  const rows = Array.isArray(lbRows) ? lbRows : [];
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const used = new Set();
  const out = [];
  for (const m of (catalog && catalog.models) || []) {
    const stat = hfStats && typeof hfStats.get === 'function' ? hfStats.get(m.hfRepo) : null;
    if (stat && stat.gone) continue;
    const { variants, ...model } = m;
    if (stat) model.hf = { downloads: stat.downloads, likes: stat.likes, lastModified: stat.lastModified };
    for (const v of variants) {
      const row = v.lbKey ? byKey.get(v.lbKey) : null;
      if (row) used.add(row.key);
      const variant = row
        ? { ...v, fileGb: row.fileGb, minVramGb: row.minVramGb, minUnifiedGb: row.minUnifiedGb }
        : { ...v };
      out.push({
        model, variant, categories: [...m.categories],
        score: row ? row.index : (isNum(v.score) ? v.score : null),
        scoreKind: row ? 'leaderboard' : 'catalog',
        lbIndex: row ? row.index : null, lbRank: row ? row.rank : null, tokS: row ? row.tokS : null,
      });
    }
  }
  for (const r of rows) {
    if (used.has(r.key)) continue;
    out.push({
      model: {
        id: `lb:${r.baseModel}`, name: r.baseModel, categories: ['agents'], hfRepo: null, isNew: true,
        searchUrl: SEARCH + encodeURIComponent(r.baseModel) + '&other=gguf',
        license: null, commercial: null, apps: [], note: null, scoreSource: LB_SOURCE,
      },
      variant: {
        quant: r.quant, file: null, fileGb: r.fileGb, minVramGb: r.minVramGb, minUnifiedGb: r.minUnifiedGb,
        score: r.index, estimate: false, lbKey: r.key,
      },
      categories: ['agents'], score: r.index, scoreKind: 'leaderboard', lbIndex: r.index, lbRank: r.rank, tokS: r.tokS,
    });
  }
  return out;
}

const byScore = (a, b) => (b.score - a.score) || (a.variant.fileGb - b.variant.fileGb);

// Per ogni modello la migliore variante che entra nel livello `fit` (punteggio più alto, a parità la più leggera).
function bestPerModel(picks, fit) {
  const best = new Map();
  for (const p of picks) {
    if (p.fit !== fit) continue;
    const cur = best.get(p.model.id);
    if (!cur || byScore(p, cur) < 0) best.set(p.model.id, p);
  }
  return [...best.values()].sort(byScore);
}

// Per ogni modello la variante da mostrare in `all`: la migliore per esito (ok > slow > no).
function representative(picks) {
  const best = new Map();
  for (const p of picks) {
    const cur = best.get(p.model.id);
    if (!cur || FIT_ORDER[p.fit] < FIT_ORDER[cur.fit] || (p.fit === cur.fit && byScore(p, cur) < 0)) best.set(p.model.id, p);
  }
  return [...best.values()].sort((a, b) => (FIT_ORDER[a.fit] - FIT_ORDER[b.fit]) || byScore(a, b));
}

// Sceglie il gruppo ordinato di un esito: in `agents` la scala della classifica vince se ha almeno un modello.
function pool(picks, fit, split) {
  if (!split) return bestPerModel(picks, fit);
  const lb = bestPerModel(picks.filter((p) => p.scoreKind === 'leaderboard'), fit);
  return lb.length ? lb : bestPerModel(picks.filter((p) => p.scoreKind !== 'leaderboard'), fit);
}

// -> {[categoryId]: {best, alternatives (max 2), all, reason: 'ok'|'slowOnly'|'none'}}
// Pick = {model, variant, fit, score, scoreKind, diskOk}. Varianti senza punteggio non entrano mai.
// opts.categories (elenco del catalogo, con `text`) dà anche le categorie senza candidati.
function recommend(candidates, budget, { diskFreeGb = null, categories = null } = {}) {
  const cats = categories || [...new Set(candidates.flatMap((c) => c.categories))].map((id) => ({ id, text: TEXT_CATEGORY_IDS.includes(id) }));
  const result = {};
  for (const cat of cats) {
    const picks = [];
    for (const c of candidates) {
      if (!c.categories.includes(cat.id) || !isNum(c.score)) continue;
      picks.push({
        model: c.model, variant: c.variant, fit: fitVariant(c.variant, budget, { text: !!cat.text }),
        score: c.score, scoreKind: c.scoreKind,
        diskOk: isNum(diskFreeGb) ? c.variant.fileGb <= diskFreeGb : null,
        lbRank: c.lbRank, tokS: c.tokS,
      });
    }
    const split = cat.id === 'agents';
    let chosen = pool(picks, 'ok', split);
    let reason = 'ok';
    if (!chosen.length) { chosen = pool(picks, 'slow', split); reason = 'slowOnly'; }
    if (!chosen.length) reason = 'none';
    result[cat.id] = {
      best: chosen[0] || null,
      alternatives: chosen.slice(1, 3),
      all: representative(picks),
      reason,
    };
  }
  return result;
}

module.exports = { buildCandidates, recommend };
