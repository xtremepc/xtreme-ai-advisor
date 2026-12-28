const { fitVariant } = require('./budget');
const { TEXT_CATEGORY_IDS } = require('./catalog-schema');

const SEARCH = 'https://huggingface.co/models?search=';
const LB_SOURCE = { name: 'OpenEvals local-llm-leaderboard', url: 'https://huggingface.co/spaces/OpenEvals/local-llm-leaderboard', date: null };
const FIT_ORDER = { ok: 0, slow: 1, no: 2 };
// Modelli «senza filtri» (uncensored, abliterated): mai proposti, nemmeno come nuovi della classifica.
const UNFILTERED = /uncensored|abliterated/i;
// NVFP4 è un formato delle schede NVIDIA: la variante vale solo con una scheda NVIDIA scelta per il budget.
const NVFP4 = /nvfp4/i;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

// Candidati: varianti del catalogo (unite alle righe della classifica per lbKey) + righe della classifica
// senza abbinamento (nuovi, categoria agents) il cui base_model non è già nel catalogo (baseModel).
// Modelli con repo sparito (hfStats.gone) esclusi.
// Candidate = {model, variant, categories: [id], catalogScore: number|null, lbIndex, lbRank, tokS}.
// L'indice della classifica vale come punteggio solo in `agents`; altrove conta il punteggio del catalogo.
function buildCandidates(catalog, lbRows, hfStats) {
  const rows = Array.isArray(lbRows) ? lbRows : [];
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const used = new Set();
  const bases = new Set();
  const out = [];
  for (const m of (catalog && catalog.models) || []) {
    if (typeof m.baseModel === 'string' && m.baseModel) bases.add(m.baseModel);
    const stat = hfStats && typeof hfStats.get === 'function' ? hfStats.get(m.hfRepo) : null;
    // Le righe della classifica del modello si segnano prima: un modello sparito non riaffiora come «nuovo».
    for (const v of m.variants) if (v.lbKey && byKey.has(v.lbKey)) used.add(v.lbKey);
    if (stat && stat.gone) continue;
    const { variants, ...model } = m;
    if (stat) model.hf = { downloads: stat.downloads, likes: stat.likes, lastModified: stat.lastModified };
    for (const v of variants) {
      const row = v.lbKey ? byKey.get(v.lbKey) : null;
      const variant = row
        ? { ...v, fileGb: row.fileGb, minVramGb: row.minVramGb, minUnifiedGb: row.minUnifiedGb }
        : { ...v };
      out.push({
        model, variant, categories: [...m.categories],
        catalogScore: isNum(v.score) ? v.score : null,
        lbIndex: row ? row.index : null, lbRank: row ? row.rank : null, tokS: row ? row.tokS : null,
      });
    }
  }
  for (const r of rows) {
    if (used.has(r.key) || bases.has(r.baseModel) || UNFILTERED.test(`${r.baseModel} ${r.model}`)) continue;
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
      categories: ['agents'], catalogScore: null, lbIndex: r.index, lbRank: r.rank, tokS: r.tokS,
    });
  }
  return out;
}

const weight = (p) => (isNum(p.variant.fileGb) ? p.variant.fileGb : Infinity);
const cmpWeight = (a, b) => (weight(a) === weight(b) ? 0 : (weight(a) < weight(b) ? -1 : 1));
// Tra modelli diversi: punteggio più alto, a parità il più leggero.
const byScore = (a, b) => (b.score - a.score) || cmpWeight(a, b);
// Dentro lo stesso modello di base (un punteggio per modello: le varianti pareggiano): punteggio più alto,
// a parità la più pesante tra quelle del livello, cioè la quantizzazione migliore che ci sta.
const withinModel = (a, b) => (b.score - a.score) || cmpWeight(b, a);
// Un modello di base compare una volta sola, anche se è in più repository (quantizzazioni di autori diversi).
const groupOf = (p) => (typeof p.model.baseModel === 'string' && p.model.baseModel ? `b:${p.model.baseModel}` : `i:${p.model.id}`);

// Per ogni modello di base la migliore variante che entra nel livello `fit`.
function bestPerModel(picks, fit) {
  const best = new Map();
  for (const p of picks) {
    if (p.fit !== fit) continue;
    const cur = best.get(groupOf(p));
    if (!cur || withinModel(p, cur) < 0) best.set(groupOf(p), p);
  }
  return [...best.values()].sort(byScore);
}

// Per ogni modello di base la variante da mostrare in `all`: la migliore per esito (ok > slow > no);
// in `agents` a parità di esito prima la scala della classifica (le scale non si confrontano).
function representative(picks, split) {
  const kind = (p) => (split && p.scoreKind !== 'leaderboard' ? 1 : 0);
  const better = (p, cur) => (FIT_ORDER[p.fit] - FIT_ORDER[cur.fit]) || (kind(p) - kind(cur)) || withinModel(p, cur);
  const best = new Map();
  for (const p of picks) {
    const cur = best.get(groupOf(p));
    if (!cur || better(p, cur) < 0) best.set(groupOf(p), p);
  }
  // In `agents` le due scale restano in gruppi: prima la classifica, poi il catalogo.
  const group = (p) => (split && p.scoreKind !== 'leaderboard' ? 1 : 0);
  return [...best.values()].sort((a, b) => (group(a) - group(b)) || (FIT_ORDER[a.fit] - FIT_ORDER[b.fit]) || byScore(a, b));
}

// Sceglie il gruppo ordinato di un esito: in `agents` la scala della classifica vince se ha almeno un modello.
// I modelli solo della classifica (isNew: nessun file verificato, solo una ricerca) non sono mai best né
// alternative: restano in `all` con la loro etichetta.
function pool(allPicks, fit, split) {
  const picks = allPicks.filter((p) => !p.model.isNew);
  if (!split) return bestPerModel(picks, fit);
  const lb = bestPerModel(picks.filter((p) => p.scoreKind === 'leaderboard'), fit);
  return lb.length ? lb : bestPerModel(picks.filter((p) => p.scoreKind !== 'leaderboard'), fit);
}

// Indice della classifica di un candidato: quello in tempo reale o, senza la riga (classifica non raggiungibile o
// riga sparita), quello copiato nel catalogo per la stessa lbKey. Stessa scala: non si mescola con gli altri punteggi.
const lbScore = (c) => (isNum(c.lbIndex) ? c.lbIndex : (c.variant.lbKey && isNum(c.catalogScore) ? c.catalogScore : null));

// -> {[categoryId]: {best, alternatives (max 2), all, reason: 'ok'|'slowOnly'|'none'|'noGpu'}}
// Categorie con `needsGpu` (immagini, video) e budget di sola RAM (nessuna scheda dedicata né Apple Silicon):
// ogni variante è «Non adatto» e il motivo è 'noGpu'.
// Pick = {model, variant, fit, score, scoreKind, diskOk}. Varianti senza punteggio non entrano mai.
// opts.categories (elenco del catalogo, con `text`) dà anche le categorie senza candidati.
function recommend(candidates, budget, { diskFreeGb = null, categories = null } = {}) {
  const cats = categories || [...new Set(candidates.flatMap((c) => c.categories))].map((id) => ({ id, text: TEXT_CATEGORY_IDS.includes(id) }));
  const nvidia = !!(budget && budget.kind === 'gpu' && budget.vendor === 'nvidia');
  const result = {};
  for (const cat of cats) {
    const split = cat.id === 'agents';
    const noGpu = !!(cat.needsGpu && budget && budget.kind === 'ram');
    // In `agents` un modello con almeno una variante abbinata alla classifica si rappresenta solo con quelle:
    // le sue varianti solo-catalogo si ignorano (un modello, una variante, una scala in tutte e tre le liste).
    const matched = new Set(split
      ? candidates.filter((c) => c.categories.includes(cat.id) && isNum(lbScore(c))).map((c) => c.model.id)
      : []);
    const picks = [];
    for (const c of candidates) {
      if (!c.categories.includes(cat.id)) continue;
      if (NVFP4.test(c.variant.quant || '') && !nvidia) continue;
      if (split && matched.has(c.model.id) && !isNum(lbScore(c))) continue;
      const useLb = split && isNum(lbScore(c));
      const score = useLb ? lbScore(c) : c.catalogScore;
      if (!isNum(score)) continue;
      picks.push({
        model: c.model, variant: c.variant, fit: noGpu ? 'no' : fitVariant(c.variant, budget, { text: !!cat.text }),
        score, scoreKind: useLb ? 'leaderboard' : 'catalog',
        diskOk: isNum(diskFreeGb) && isNum(c.variant.fileGb) ? c.variant.fileGb <= diskFreeGb : null,
        lbRank: c.lbRank, tokS: c.tokS,
      });
    }
    let chosen = pool(picks, 'ok', split);
    let reason = 'ok';
    if (!chosen.length) { chosen = pool(picks, 'slow', split); reason = 'slowOnly'; }
    if (!chosen.length) reason = noGpu ? 'noGpu' : 'none';
    result[cat.id] = {
      best: chosen[0] || null,
      alternatives: chosen.slice(1, 3),
      all: representative(picks, split),
      reason,
    };
  }
  return result;
}

module.exports = { buildCandidates, recommend };
