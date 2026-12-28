// Avvio della pagina: lingua e testi. Le viste arrivano con i task successivi; i dati dai canali di window.xa.
import { createI18n, pickLanguage, translateDom } from './i18n.js';
import it from './locales/it.json';
import en from './locales/en.json';

const { xa } = window;

async function start() {
  if (!xa) return; // pagina aperta fuori dall'app
  const prefs = await xa.getPrefs().catch(() => null);
  const i18n = createI18n({ it, en }, pickLanguage(prefs && prefs.language, navigator.language));
  document.documentElement.lang = i18n.lang;
  translateDom(document, i18n.t);
  document.documentElement.dataset.ready = 'true';
}

start();
