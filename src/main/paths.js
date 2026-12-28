const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR_NAME = 'XtremeAIAdvisor-dati';

// Prova davvero a scrivere: crea la cartella, scrive e cancella un file.
function isWritable(dir) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const probe = path.join(dir, `.scrittura-${process.pid}`);
    fs.writeFileSync(probe, '');
    fs.unlinkSync(probe);
    return true;
  } catch {
    return false;
  }
}

// XA_USER_DATA (solo per i test) vince su tutto, ma solo nell'app non impacchettata: nel pacchetto si ignora.
// Windows impacchettato: cartella dati accanto all'exe (portable singolo: accanto all'exe originale).
// Se non scrivibile, in sviluppo o su Mac: cartella dati standard dell'app.
function resolveDataDir({
  platform, isPackaged, env, execPath, defaultUserData, isWritable: canWrite = isWritable,
}) {
  if (env.XA_USER_DATA && !isPackaged) return env.XA_USER_DATA;
  if (platform !== 'win32' || !isPackaged) return defaultUserData;
  const p = path.win32;
  const base = env.PORTABLE_EXECUTABLE_DIR || p.dirname(execPath);
  const dir = p.join(base, DATA_DIR_NAME);
  return canWrite(dir) ? dir : defaultUserData;
}

// Catalogo incluso: nel pacchetto sta fuori da app.asar, in `resourcesPath/data` (extraResources di
// electron-builder.yml); in sviluppo in `data/` del progetto.
function resolveBundledData({ isPackaged, resourcesPath, appRoot }) {
  return isPackaged ? path.join(resourcesPath, 'data') : path.join(appRoot, 'data');
}

// LICENZA.txt: sul Mac in `resourcesPath` (extraResources), su Windows accanto all'exe (extraFiles; nel portable
// nella cartella temporanea in cui si estrae, che è quella dell'exe), in sviluppo nella cartella del progetto.
function licenseCandidates({ isPackaged, platform, resourcesPath, execPath, appRoot }) {
  if (!isPackaged) return [path.join(appRoot, 'LICENZA.txt')];
  const p = platform === 'win32' ? path.win32 : path.posix;
  const both = [p.join(resourcesPath, 'LICENZA.txt'), p.join(p.dirname(execPath), 'LICENZA.txt')];
  return platform === 'win32' ? both.reverse() : both;
}

// Testo della licenza (il primo file che si legge) oppure null. Non lancia mai.
function readLicenseText(candidates, readFile = (f) => fs.readFileSync(f, 'utf8')) {
  for (const file of candidates) {
    try {
      const text = readFile(file);
      if (typeof text === 'string' && text.trim()) return text;
    } catch { /* prossimo */ }
  }
  return null;
}

module.exports = { resolveDataDir, resolveBundledData, licenseCandidates, readLicenseText, isWritable, DATA_DIR_NAME };
