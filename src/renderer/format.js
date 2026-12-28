// Formati e piccole regole di presentazione. Valori mancanti → t('na'), mai valori inventati.
import { needOf } from '../shared/budget.js';

export { needOf };

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const locale = (lang) => (lang === 'en' ? 'en-US' : 'it-IT');

export function fmtNumber(v, lang, digits = 1) {
  return new Intl.NumberFormat(locale(lang), { maximumFractionDigits: digits }).format(v);
}

// GB con al massimo una cifra decimale: 12 GB · 7,2 GB. parts → {num, unit} per la cifra grande.
export function fmtGbParts(v, lang) {
  return isNum(v) ? { num: fmtNumber(v, lang, v >= 100 ? 0 : 1), unit: 'GB' } : null;
}
export function fmtGb(v, t, lang) {
  const p = fmtGbParts(v, lang);
  return p ? `${p.num} ${p.unit}` : t('na');
}

export function fmtScore(v, t, lang) {
  return isNum(v) ? fmtNumber(v, lang, 1) : t('na');
}

export function fmtCount(v, t, lang) {
  return isNum(v) ? fmtNumber(v, lang, 0) : t('na');
}

// Data «AAAA-MM-GG» (senza fuso: è un giorno) o millisecondi → 28 dicembre 2026.
export function fmtDate(v, t, lang) {
  let d = null;
  if (typeof v === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
    if (m) d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  } else if (isNum(v)) {
    d = new Date(v);
  }
  if (!d || Number.isNaN(d.getTime())) return t('na');
  return new Intl.DateTimeFormat(locale(lang), { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
}

// Riga di stato: catalogo dal sito → «Dati aggiornati al …» (data dello scaricamento della classifica se fresca);
// cache o catalogo incluso → «Offline: catalogo del …».
export function statusText(status, t, lang) {
  if (!status) return '';
  if (status.catalogSource === 'remote') {
    const when = isNum(status.lbFetchedAt) && !status.lbStale ? status.lbFetchedAt : status.catalogUpdated;
    return t('status.updated', { date: fmtDate(when, t, lang) });
  }
  return t('status.offline', { date: fmtDate(status.catalogUpdated, t, lang) });
}

export function categoryName(cat, t, lang) {
  const n = cat && cat.name && cat.name[lang];
  return typeof n === 'string' && n ? n : t(`cat.${cat && cat.id}`);
}

export function modelNote(model, lang) {
  const n = model && model.note;
  return n && typeof n[lang] === 'string' ? n[lang] : null;
}

// Link al modello: la pagina del repository se c'è, altrimenti la ricerca (modelli nuovi della classifica).
export function hfLink(model) {
  if (model && typeof model.hfRepo === 'string' && model.hfRepo) return { url: `https://huggingface.co/${model.hfRepo}`, kind: 'open' };
  if (model && typeof model.searchUrl === 'string' && model.searchUrl.startsWith('https://huggingface.co/')) return { url: model.searchUrl, kind: 'search' };
  return null;
}

// Scheda video da mostrare in breve: la dedicata con più VRAM, altrimenti la prima.
export function mainGpu(profile) {
  const gpus = (profile && Array.isArray(profile.gpus) ? profile.gpus : []).filter(Boolean);
  const dedicated = gpus.filter((g) => g.dedicated).sort((a, b) => (b.vramGb || 0) - (a.vramGb || 0));
  return dedicated[0] || gpus[0] || null;
}

// Fonte del punteggio mostrato: con l'indice della classifica è la classifica, non la fonte del catalogo.
const LB_SOURCE = { name: 'OpenEvals local-llm-leaderboard', date: null };
export function scoreSourceOf(pick) {
  if (pick && pick.scoreKind === 'leaderboard') return LB_SOURCE;
  const s = pick && pick.model && pick.model.scoreSource;
  return s && s.name ? s : null;
}

// «7,2 GB (stima)» quando la variante è una stima.
export function withEstimate(text, estimate, t) {
  return estimate ? `${text} (${t('estimate')})` : text;
}
