const fs = require('node:fs');
const path = require('node:path');

// Archivio chiave/valore su un file JSON nella cartella dati. Legge il file una volta, scrive in modo
// atomico (file temporaneo + rename). File mancante → vuoto; file rovinato → vuoto, con copia in .bak.
function load(filePath) {
  let text;
  try {
    text = fs.readFileSync(filePath, 'utf8');
  } catch {
    return {};
  }
  try {
    const data = JSON.parse(text);
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  } catch {
    try { fs.writeFileSync(`${filePath}.bak`, text); } catch { /* copia best effort */ }
    return {};
  }
}

function save(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, filePath);
}

function createStore(filePath) {
  let data = load(filePath);
  return {
    // Valore della chiave, o undefined se manca (copia: chi legge non modifica l'archivio).
    get: (key) => (Object.hasOwn(data, key) ? structuredClone(data[key]) : undefined),
    set(key, value) {
      data = { ...data, [key]: structuredClone(value) };
      save(filePath, data);
    },
  };
}

module.exports = { createStore };
