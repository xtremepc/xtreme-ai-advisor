// Impostazioni: lingua, dati (aggiorna), licenza, versione e avviso di nuova versione.
import { h, button, viewHead, openDialog } from '../dom.js';
import { statusText } from '../format.js';

function section(title) {
  const s = h('section', 'card set-sec');
  s.append(h('h2', 'card-title', title));
  return s;
}

export async function showLicense(ctx) {
  const { t } = ctx;
  let text = null;
  try { text = await ctx.xa.readLicense(); } catch { text = null; }
  const body = typeof text === 'string' && text.trim()
    ? [h('pre', 'license-text', text)]
    : [h('p', null, t('settings.licenseMissing'))];
  return openDialog({ title: t('settings.license'), body, closeLabel: t('dialog.close'), cls: 'dlg-license' });
}

export function renderSettings(ctx) {
  const { t, lang } = ctx;
  const root = h('section', 'view view-settings');
  root.append(viewHead(t('settings.title')));
  const grid = h('div', 'set-grid');

  // Lingua
  const langSec = section(t('settings.language'));
  const seg = h('div', 'seg');
  seg.setAttribute('role', 'radiogroup');
  seg.setAttribute('aria-label', t('settings.language'));
  const pref = ctx.state.languagePref || 'auto';
  for (const [value, label] of [['auto', t('settings.lang.system')], ['it', 'Italiano'], ['en', 'English']]) {
    const l = h('label', 'seg-opt');
    const input = h('input');
    input.type = 'radio';
    input.name = 'xa-lang';
    input.className = `lang-${value}`;
    input.dataset.focusKey = `lang-${value}`;
    input.value = value;
    input.checked = pref === value;
    input.addEventListener('change', () => { if (input.checked) ctx.setLanguage(value === 'auto' ? null : value); });
    l.append(input, h('span', null, label));
    seg.append(l);
  }
  langSec.append(seg);
  grid.append(langSec);

  // Dati
  const dataSec = section(t('settings.data'));
  const status = ctx.data && ctx.data.status ? statusText(ctx.data.status, t, lang) : '';
  if (status) dataSec.append(h('p', 'set-p set-status', status));
  dataSec.append(h('p', 'set-p muted', t('settings.data.hint')));
  const refresh = button('btn btn-dark', t(ctx.state.refreshing ? 'settings.refreshing' : 'settings.refresh'), () => ctx.refresh());
  refresh.disabled = !!ctx.state.refreshing;
  refresh.classList.add('btn-refresh');
  refresh.dataset.focusKey = 'refresh';
  dataSec.append(refresh);
  grid.append(dataSec);

  // Informazioni
  const about = section(t('settings.about'));
  const id = h('p', 'set-p set-id');
  id.append(h('b', null, 'Xtreme AI Advisor'), h('span', 'set-version', t('settings.version', { version: ctx.state.version || t('na') })));
  about.append(id);
  const u = ctx.state.update;
  if (u && u.available) {
    const up = h('p', 'set-p set-update');
    up.append(h('span', null, t('update.available', { version: u.version })), ' ',
      button('link-btn', t('update.open'), () => ctx.xa.openExternal(u.url).catch(() => {})));
    about.append(up);
  }
  about.append(button('btn btn-ghost', t('settings.readLicense'), () => showLicense(ctx)));
  about.append(h('p', 'set-p muted', t('settings.copyright')));
  grid.append(about);

  root.append(grid);
  return root;
}
