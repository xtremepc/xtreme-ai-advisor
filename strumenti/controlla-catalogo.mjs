// npm run catalogo:controlla [percorso]: controlla data/catalogo.json contro l'API pubblica di Hugging Face.
// Per ogni variante: repository esistente, file (o cartella, o tutte le parti) esistente, fileGb entro il 10% del
// peso reale; file accessori (extraFiles) idem; schema valido; niente modelli «uncensored»/«abliterated».
// Le varianti con lbKey si confrontano con la classifica in tempo reale (solo avvisi: la classifica cambia).
// Esce con codice 1 se qualcosa non torna.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { GB, round2, repoInfo, sizeOf, leaderboardRows, mapLimit } from './hf.mjs';

const require = createRequire(import.meta.url);
const { validateCatalog, TEXT_CATEGORY_IDS } = require('../src/shared/catalog-schema.js');

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, 'data', 'catalogo.json');
const TOLERANCE = 0.10;
const UNFILTERED = /uncensored|abliterated/i;

const errors = [];
const warnings = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => warnings.push(`${where}: ${msg}`);

const catalog = JSON.parse(fs.readFileSync(file, 'utf8'));
const v = validateCatalog(catalog);
if (!v.ok) for (const e of v.errors) err('schema', e);

const models = Array.isArray(catalog.models) ? catalog.models : [];
const catIds = new Set((catalog.categories || []).map((c) => c.id));
const seen = new Set();
for (const m of models) {
  if (seen.has(m.id)) err(m.id, 'id ripetuto');
  seen.add(m.id);
  if (UNFILTERED.test(`${m.name} ${m.hfRepo}`)) err(m.id, 'modello «uncensored»/«abliterated»');
  for (const c of m.categories || []) if (!catIds.has(c)) err(m.id, `categoria «${c}» assente dall'elenco del catalogo`);
}

// Repository: una richiesta ciascuno.
const repos = [...new Set(models.map((m) => m.hfRepo).filter(Boolean))];
const info = new Map();
await mapLimit(repos, 6, async (repo) => { info.set(repo, await repoInfo(repo)); });

const within = (declared, bytes) => Math.abs(declared - bytes / GB) <= (bytes / GB) * TOLERANCE;

let checked = 0;
for (const m of models) {
  const r = info.get(m.hfRepo);
  if (!r || !r.files) {
    err(m.id, `repository ${m.hfRepo} non leggibile (HTTP ${r ? r.status : '?'})`);
    continue;
  }
  if (r.id && r.id !== m.hfRepo) warn(m.id, `il repository ora si chiama ${r.id}`);
  if (r.gated) warn(m.id, `${m.hfRepo}: accesso su richiesta (gated: ${r.gated})`);
  for (const [i, variant] of (m.variants || []).entries()) {
    const where = `${m.id} [${i}] ${variant.quant}`;
    checked++;
    const s = sizeOf(r.files, variant.file);
    if (s.error) { err(where, `${variant.file}: ${s.error}`); continue; }
    if (!within(variant.fileGb, s.bytes)) err(where, `fileGb ${variant.fileGb} ma il peso reale è ${round2(s.bytes / GB)} GB`);
    for (const x of variant.extraFiles || []) {
      const xs = sizeOf(r.files, x.file);
      if (xs.error) err(where, `file accessorio ${x.file}: ${xs.error}`);
      else if (!within(x.gb, xs.bytes)) err(where, `file accessorio ${x.file}: ${x.gb} GB ma il peso reale è ${round2(xs.bytes / GB)} GB`);
    }
  }
}

// Classifica (avvisi): la riga c'è ancora, punteggio e memoria uguali a quelli copiati.
const lbVariants = models.flatMap((m) => (m.variants || []).filter((x) => x.lbKey).map((x) => ({ m, x })));
if (lbVariants.length) {
  let rows = null;
  try { rows = new Map((await leaderboardRows()).map((r) => [r.key, r])); } catch (e) { warn('classifica', e.message); }
  if (rows) {
    for (const { m, x } of lbVariants) {
      const row = rows.get(x.lbKey);
      const where = `${m.id} ${x.quant} (${x.lbKey})`;
      if (!row) { warn(where, 'riga non più nella classifica'); continue; }
      if (row.index !== x.score) warn(where, `indice in classifica ${row.index}, nel catalogo ${x.score}`);
      if (row.minVramGb !== x.minVramGb || row.minUnifiedGb !== x.minUnifiedGb) warn(where, 'memoria diversa dalla classifica');
      if (!within(row.fileGb, x.fileGb * GB)) err(where, `file della classifica ${row.fileGb} GB, nel catalogo ${x.fileGb} GB: non è lo stesso file`);
    }
  }
}

// Riepilogo per categoria: modelli e memoria richiesta (min–max) delle varianti.
console.log(`Catalogo ${path.relative(ROOT, file)} — aggiornato ${catalog.updated}`);
for (const c of catalog.categories || []) {
  const ms = models.filter((m) => (m.categories || []).includes(c.id));
  const needs = ms.flatMap((m) => m.variants.flatMap((x) => [x.minVramGb, x.minUnifiedGb])).filter((n) => typeof n === 'number');
  const range = needs.length ? `${Math.min(...needs)}–${Math.max(...needs)} GB` : '—';
  console.log(`  ${c.id.padEnd(7)} ${String(ms.length).padStart(3)} modelli, memoria ${range}${TEXT_CATEGORY_IDS.includes(c.id) ? '' : ' (non testo)'}`);
}
console.log(`${repos.length} repository, ${checked} varianti controllate.`);
for (const w of warnings) console.log(`avviso  ${w}`);
for (const e of errors) console.log(`ERRORE  ${e}`);
if (errors.length) {
  console.log(`${errors.length} errori.`);
  process.exit(1);
}
console.log('Tutto a posto.');
