// Controllo prima dei pacchetti: fallisce (exit 1) se manca qualcosa che il pacchetto deve contenere.
// Uso: node scripts/check-dist.mjs mac|win
//   - data/catalogo.json presente e valido (validateCatalog);
//   - LICENZA.txt e THIRD-PARTY-NOTICES.txt.
// Meglio una build ferma che un pacchetto che parte senza catalogo.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { validateCatalog } = require('../src/shared/catalog-schema.js');

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const target = process.argv[2];
if (target !== 'mac' && target !== 'win') {
  console.error('uso: node scripts/check-dist.mjs mac|win');
  process.exit(2);
}

const problems = [];
const rel = (...p) => path.join(root, ...p);
const nonEmpty = (file) => fs.existsSync(file) && fs.statSync(file).size > 0;

if (!nonEmpty(rel('data', 'catalogo.json'))) {
  problems.push('manca data/catalogo.json');
} else {
  try {
    const result = validateCatalog(JSON.parse(fs.readFileSync(rel('data', 'catalogo.json'), 'utf8')));
    if (!result.ok) problems.push(`data/catalogo.json non è valido:\n      ${result.errors.slice(0, 10).join('\n      ')}`);
  } catch (e) {
    problems.push(`data/catalogo.json non si legge (${e.message})`);
  }
}

for (const f of ['LICENZA.txt', 'THIRD-PARTY-NOTICES.txt']) {
  if (!nonEmpty(rel(f))) problems.push(`manca ${f}`);
}

if (problems.length) {
  console.error(`Pacchetto ${target} fermato:\n  - ${problems.join('\n  - ')}`);
  process.exit(1);
}
console.log(`controllo ${target}: catalogo valido, licenza e note di terze parti presenti`);
