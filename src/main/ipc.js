const { app, ipcMain, shell } = require('electron');
const { isAllowedExternal } = require('./links');

// Lega ogni funzione al canale `xa:<nome>`.
function registerIpc(handlers) {
  for (const [name, fn] of Object.entries(handlers)) {
    ipcMain.handle(`xa:${name}`, (_event, ...args) => fn(...args));
  }
}

const LANGS = ['it', 'en'];

// Preferenze valide: per ora solo la lingua (null = quella del sistema).
function sanitizePrefs(p) {
  const raw = p && typeof p === 'object' ? p : {};
  return { language: LANGS.includes(raw.language) ? raw.language : null };
}

// Canali dell'app. sources = { getProfile, getData, refresh } sostituisce gli stub (dati veri o finti).
// readLicense() → testo di LICENZA.txt oppure null (la pagina mostra un messaggio).
function registerAppIpc({ store, sources = {}, updater = null, readLicense = null }) {
  const stub = async () => null;
  registerIpc({
    getProfile: sources.getProfile || stub,
    getData: sources.getData || stub,
    refresh: sources.refresh || stub,
    checkUpdate: async () => {
      if (!updater) return null;
      try { return await updater.check(); } catch { return null; }
    },
    readLicense: async () => {
      if (!readLicense) return null;
      try { return await readLicense(); } catch { return null; }
    },
    version: () => app.getVersion(),
    getPrefs: () => sanitizePrefs({ language: store.get('language') }),
    setPrefs: (p) => {
      const prefs = sanitizePrefs(p);
      store.set('language', prefs.language);
      return prefs;
    },
    openExternal: async (url) => {
      // Solo https verso i siti ammessi (links.js).
      if (!isAllowedExternal(url)) return false;
      await shell.openExternal(url);
      return true;
    },
  });
}

module.exports = { registerIpc, registerAppIpc, sanitizePrefs };
