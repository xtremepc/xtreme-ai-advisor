// Avvio della pagina: lingua, dati da window.xa e navigazione tra le viste.
import { createI18n, pickLanguage, translateDom } from './i18n.js';
import { h, button, viewHead } from './dom.js';
import { statusText } from './format.js';
import { renderAdvice } from './views/advice.js';
import { renderAll, defaultAllState } from './views/all.js';
import { renderPc } from './views/pc.js';
import { renderModel } from './views/model.js';
import { renderSettings } from './views/settings.js';
import it from './locales/it.json';
import en from './locales/en.json';

const { xa } = window;
const UPDATE_EVERY_MS = 6 * 60 * 60 * 1000;

const state = {
  view: 'advice', detail: null, data: null, loading: true, refreshing: false,
  languagePref: null, version: null, update: null, all: null,
};
let i18n = createI18n({ it, en }, 'it');

const viewEl = document.getElementById('view');
const statusEl = document.getElementById('status');
const updateBtn = document.getElementById('update');
const toastEl = document.getElementById('toast');

let toastTimer = null;
function toast(text) {
  toastEl.querySelector('.toast-text').textContent = text;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2600);
}

function messageView(title, text, retry) {
  const root = h('section', 'view view-msg');
  root.append(viewHead(title));
  if (text) root.append(h('p', 'msg-text', text));
  if (retry) root.append(button('btn btn-dark', i18n.t('error.retry'), retry));
  return root;
}

function ctx() {
  return {
    t: i18n.t, lang: i18n.lang, data: state.data, xa, state, toast,
    nav: (view) => show(view),
    showAll: (catId) => { state.all = { ...(state.all || defaultAllState(state.data)), cat: catId }; show('all'); },
    openModel: (pick, catId) => { state.detail = { pick, catId, from: state.view }; state.view = 'model'; render(true); },
    back: () => { state.view = (state.detail && state.detail.from) || 'advice'; state.detail = null; render(true); },
    rerender: () => render(false),
    refresh: () => load(true),
    setLanguage,
  };
}

function body() {
  const { t } = i18n;
  const d = state.data;
  if (state.view === 'settings') return renderSettings(ctx());
  if (state.loading && !d) return messageView(t('loading.title'), t('loading.text'));
  if (!d || d.error === 'profile') return messageView(t('error.title'), t('error.profile'), () => load(true));
  if (state.view === 'pc') return renderPc(ctx());
  if (d.error) return messageView(t('error.title'), t('error.catalog'), () => load(true));
  if (state.view === 'model' && state.detail) return renderModel(ctx(), state.detail);
  if (state.view === 'all') return renderAll(ctx());
  return renderAdvice(ctx());
}

// focus: dopo una navigazione il fuoco va al titolo della vista (lettori di schermo e tastiera).
function render(focus = false) {
  const scroll = viewEl.scrollTop;
  const active = document.activeElement;
  const keep = !focus && active && viewEl.contains(active) ? (active.dataset.focusKey || null) : null;
  viewEl.replaceChildren(body());
  const current = state.view === 'model' ? (state.detail && state.detail.from) : state.view;
  document.querySelectorAll('[data-nav]').forEach((b) => {
    if (b.dataset.nav === current) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  if (focus) {
    viewEl.scrollTop = 0;
    const title = viewEl.querySelector('.view-title');
    if (title) title.focus({ preventScroll: true });
  } else {
    viewEl.scrollTop = scroll;
    if (keep) focusKey(keep);
  }
  paintSide();
}

// Fuoco a un controllo della vista per la sua chiave stabile (data-focus-key), dopo un ridisegno.
function focusKey(key) {
  const el = [...viewEl.querySelectorAll('[data-focus-key]')].find((e) => e.dataset.focusKey === key);
  if (el) el.focus({ preventScroll: true });
}

function show(view) {
  state.view = view;
  state.detail = null;
  render(true);
}

function paintSide() {
  const { t, lang } = i18n;
  const d = state.data;
  const parts = [];
  if (d && d.status) parts.push(statusText(d.status, t, lang));
  if (d && d.fake) parts.push(t('status.fake'));
  const status = parts.join(' · ');
  if (statusEl.textContent !== status) statusEl.textContent = status; // role=status: si annuncia solo se cambia
  const u = state.update;
  updateBtn.hidden = !(u && u.available);
  if (!updateBtn.hidden) {
    updateBtn.textContent = t('update.notice', { version: u.version });
    updateBtn.setAttribute('aria-label', t('update.label', { version: u.version }));
  }
}

async function load(force) {
  // «Aggiorna i dati» si disattiva durante l'aggiornamento e perde il fuoco: alla fine glielo si ridà.
  const fromRefresh = !!(force && document.activeElement && document.activeElement.dataset.focusKey === 'refresh');
  if (force) { state.refreshing = true; render(false); }
  let d = null;
  try { d = await (force ? xa.refresh() : xa.getData()); } catch { d = null; }
  state.loading = false;
  state.refreshing = false;
  if (d && typeof d === 'object') {
    state.data = d;
    if (!state.all || !(d.categories || []).some((c) => c.id === state.all.cat)) state.all = defaultAllState(d);
    // La scheda aperta non esiste più con i dati nuovi: si torna all'elenco.
    if (state.view === 'model') { state.view = (state.detail && state.detail.from) || 'advice'; state.detail = null; }
  } else if (!state.data) {
    state.data = { error: 'profile' };
  }
  render(false);
  if (fromRefresh) focusKey('refresh');
  if (force) toast(i18n.t(d && !d.error ? 'settings.refreshed' : 'settings.refreshFailed'));
}

function applyLanguage(pref) {
  i18n = createI18n({ it, en }, pickLanguage(pref, navigator.language));
  document.documentElement.lang = i18n.lang;
  translateDom(document, i18n.t);
}

async function setLanguage(pref) {
  state.languagePref = pref;
  try { await xa.setPrefs({ language: pref }); } catch { /* resta per questa sessione */ }
  applyLanguage(pref);
  render(false);
}

async function checkUpdate() {
  try {
    const r = await xa.checkUpdate();
    if (r && typeof r === 'object') { state.update = r; render(false); }
  } catch { /* niente avviso */ }
}

async function start() {
  if (!xa) return; // pagina aperta fuori dall'app
  const prefs = await xa.getPrefs().catch(() => null);
  state.languagePref = prefs && prefs.language ? prefs.language : null;
  applyLanguage(state.languagePref);
  state.version = await xa.version().catch(() => null);
  document.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => show(b.dataset.nav)));
  updateBtn.addEventListener('click', () => {
    const u = state.update;
    if (u && typeof u.url === 'string' && u.url.startsWith('https://')) xa.openExternal(u.url).catch(() => {});
  });
  render(false);
  await load(false);
  document.documentElement.dataset.ready = 'true';
  checkUpdate();
  setInterval(checkUpdate, UPDATE_EVERY_MS);
}

start().catch(() => { document.documentElement.dataset.ready = 'true'; });
