const path = require('node:path');
const { app, BrowserWindow, Menu, session, shell } = require('electron');
const { resolveDataDir, resolveBundledData, licenseCandidates, readLicenseText } = require('./paths');
const { registerAppIpc } = require('./ipc');
const { isAllowedExternal } = require('./links');
const { createStore } = require('./store');
const { createFake, createScreenshotSources } = require('./fake');
const { detectHardware } = require('./hardware');
const { createUpdater } = require('./updates');
const { createAdvisor } = require('./advisor');
const { loadCatalog } = require('./catalog');
const { loadLeaderboard } = require('./leaderboard');
const { loadHfStats } = require('./hfstats');

app.setPath('userData', resolveDataDir({
  platform: process.platform,
  isPackaged: app.isPackaged,
  env: process.env,
  execPath: process.execPath,
  defaultUserData: app.getPath('userData'),
}));

const INDEX_HTML = path.join(__dirname, '..', '..', 'dist', 'renderer', 'index.html');

// Menu dell'app: su Windows nessuno (niente File/Modifica/Visualizza né link a electronjs.org);
// su Mac il minimo: app, Modifica (per la ricerca) e Finestra. Niente ricarica né strumenti di sviluppo.
function setupMenu() {
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null);
    return;
  }
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {
      role: 'appMenu',
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      role: 'editMenu',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    { role: 'windowMenu' },
  ]));
}

// Nell'app distribuita: niente ricarica (Ctrl/Cmd+R, F5) né strumenti di sviluppo.
function isBlockedShortcut(input) {
  if (input.type !== 'keyDown') return false;
  const key = String(input.key || '').toLowerCase();
  const mod = input.control || input.meta;
  if (key === 'f5' || key === 'f12') return true;
  if (mod && key === 'r') return true;
  if (mod && (input.shift || input.alt) && ['i', 'j', 'c'].includes(key)) return true;
  return false;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 900,
    minHeight: 620,
    backgroundColor: '#D7DADD',
    title: 'Xtreme AI Advisor',
    webPreferences: {
      preload: path.join(__dirname, '..', '..', 'dist', 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  const { webContents } = win;
  // Nessuna nuova finestra (window.open, clic centrale, Maiusc+clic): i link ammessi (links.js) vanno al browser.
  webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternal(url)) shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });
  // La pagina resta sempre l'app: un link o un file trascinato non la sostituisce.
  webContents.on('will-navigate', (e) => e.preventDefault());
  webContents.on('will-redirect', (e) => e.preventDefault());
  if (app.isPackaged) {
    webContents.on('before-input-event', (e, input) => { if (isBlockedShortcut(input)) e.preventDefault(); });
  }
  win.loadFile(INDEX_HTML);
  win.on('page-title-updated', (e) => e.preventDefault());
  return win;
}

// Una sola copia dell'app per cartella dati: la seconda riporta in primo piano la prima.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });

  app.whenReady().then(() => {
    setupMenu();
    // Dati finti solo in sviluppo: l'app impacchettata li ignora. Preferenze a parte, per non toccare le vere.
    const fakeMode = !app.isPackaged && process.env.XA_FAKE_DATA === '1';
    // Schermate (solo in sviluppo): PC d'esempio con il catalogo vero, senza rete.
    const shotMode = !app.isPackaged && !fakeMode && process.env.XA_SCREENSHOT === '1';
    const store = createStore(path.join(app.getPath('userData'), fakeMode || shotMode ? 'prefs-fake.json' : 'prefs.json'));
    // Dati veri: hardware (una volta per sessione), catalogo, classifica e statistiche Hugging Face.
    const fetchOpts = { fetch: globalThis.fetch, store };
    const bundledPath = path.join(resolveBundledData({
      isPackaged: app.isPackaged, resourcesPath: process.resourcesPath, appRoot: path.join(__dirname, '..', '..'),
    }), 'catalogo.json');
    const realSources = createAdvisor({
      detect: () => detectHardware(),
      loaders: {
        catalog: () => loadCatalog({ ...fetchOpts, bundledPath }), // prova sempre il sito
        leaderboard: ({ force }) => loadLeaderboard({ ...fetchOpts, force }),
        hfStats: (repos, { force }) => loadHfStats(repos, { ...fetchOpts, force }),
      },
    });
    // Avviso di nuova versione: https://xtremepc.it/ai-advisor/version.json, al massimo una volta al giorno.
    // Con i dati finti niente rete.
    const updater = createUpdater({
      fetch: globalThis.fetch,
      currentVersion: app.getVersion(),
      getLastCheck: () => store.get('lastUpdateCheck') ?? 0,
      setLastCheck: (v) => store.set('lastUpdateCheck', v),
      getSaved: () => store.get('lastUpdate') ?? null,
      setSaved: (v) => store.set('lastUpdate', v),
      offline: fakeMode || shotMode,
      headers: { 'User-Agent': `XtremeAIAdvisor/${app.getVersion()}` },
    });
    const licenseFiles = licenseCandidates({
      isPackaged: app.isPackaged, platform: process.platform, resourcesPath: process.resourcesPath,
      execPath: process.execPath, appRoot: path.join(__dirname, '..', '..'),
    });
    registerAppIpc({
      store,
      sources: fakeMode ? createFake() : (shotMode ? createScreenshotSources({ bundledPath }) : realSources),
      updater,
      readLicense: () => readLicenseText(licenseFiles),
    });
    // Nessun permesso alla pagina (microfono, posizione, notifiche...): non ne serve nessuno.
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
