// npm run catalogo:abbina: per ogni riga llama.cpp della classifica OpenEvals propone i repository GGUF di Hugging
// Face che contengono un file con quella quantizzazione, con il peso letto dall'API (?blobs=true).
// Ordine di preferenza: unsloth/, poi l'organizzazione della riga (chi ha fatto il file provato), poi bartowski/.
// Scrive strumenti/abbinamenti-proposti.json: è una proposta da rivedere a mano prima di copiarla nel catalogo.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GB, round2, getJson, repoInfo, sizeOf, leaderboardRows, mapLimit, HF_BASE } from './hf.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'strumenti', 'abbinamenti-proposti.json');
const PREFERRED = ['unsloth', null, 'bartowski']; // null = organizzazione della riga
const MAX_REPOS_PER_AUTHOR = 5;

const dashed = (s) => String(s || '').trim().replace(/\s+/g, '-');
const tokens = (s) => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
// Il nome del repository contiene tutte le parole del termine (evita i modelli derivati con un nome simile).
const mentions = (repo, term) => { const have = new Set(tokens(repo.split('/').pop())); return tokens(term).every((t) => have.has(t)); };

// Repository GGUF di un autore che parlano del modello (ricerca per family e base_model).
const searchCache = new Map();
async function searchRepos(author, terms) {
  const out = new Set();
  for (const term of terms) {
    const k = `${author}\u0000${term}`;
    if (!searchCache.has(k)) {
      const url = `${HF_BASE}/api/models?author=${encodeURIComponent(author)}&search=${encodeURIComponent(term)}&filter=gguf&sort=downloads&limit=20`;
      const { json } = await getJson(url);
      searchCache.set(k, Array.isArray(json) ? json.map((m) => m.id).filter((id) => typeof id === 'string') : []);
    }
    for (const id of searchCache.get(k)) out.add(id);
  }
  return [...out].slice(0, MAX_REPOS_PER_AUTHOR);
}

// File della quantizzazione nel repository: nome che contiene la quantizzazione come parola, .gguf, niente mmproj.
// Le parti di un file spezzato e le cartelle si raggruppano (si propone la cartella o la prima parte).
function filesForQuant(files, quant) {
  const q = quant.toLowerCase().split(/\s+/).pop(); // «GSQ-RCO IQ3_S» → «iq3_s»
  const re = new RegExp(`(^|[^a-z0-9])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i');
  const picks = new Set();
  for (const p of files.keys()) {
    if (!p.toLowerCase().endsWith('.gguf') || /mmproj/i.test(p)) continue;
    const dir = p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '';
    const name = p.slice(dir.length);
    if (dir && re.test(dir.slice(0, -1).split('/').pop())) { picks.add(dir); continue; }
    if (!re.test(name)) continue;
    const shard = /^(.*)-(\d{5})-of-(\d{5})\.gguf$/.exec(p);
    picks.add(shard ? `${shard[1]}-00001-of-${shard[3]}.gguf` : p);
  }
  return [...picks];
}

const repoCache = new Map();
const repoOnce = (repo) => {
  if (!repoCache.has(repo)) repoCache.set(repo, repoInfo(repo));
  return repoCache.get(repo);
};

async function candidatesFor(row) {
  // Un modello derivato (family diversa da base_model, es. ThinkingCap su Qwen4) si cerca solo per family:
  // i file del modello di base hanno spesso gli stessi byte ma non sono lo stesso modello.
  const derived = row.family && tokens(row.family).join('-') !== tokens(row.baseModel).join('-');
  const terms = derived ? [dashed(row.family)] : [...new Set([dashed(row.family), dashed(row.baseModel)].filter(Boolean))];
  const out = [];
  for (const [rankIdx, pref] of PREFERRED.entries()) {
    const author = pref || row.org;
    if (!author || (pref === null && PREFERRED.includes(author))) continue;
    const repos = await searchRepos(author, terms);
    for (const repo of repos) {
      if (!terms.some((t) => mentions(repo, t))) continue;
      const info = await repoOnce(repo);
      if (!info.files) continue;
      for (const file of filesForQuant(info.files, row.quant)) {
        const s = sizeOf(info.files, file);
        if (s.error) continue;
        const fileGb = round2(s.bytes / GB);
        out.push({
          preference: rankIdx + 1, author, repo, file, fileGb, tested: author.toLowerCase() === String(row.org).toLowerCase(),
          diffPct: round2(((fileGb - row.fileGb) / row.fileGb) * 100),
          sameSize: Math.abs(fileGb - row.fileGb) <= 0.02,
          license: info.license, gated: info.gated || false,
        });
      }
    }
  }
  // Prima gli stessi byte della classifica; a parità il repository di chi ha fatto il file provato (`tested`),
  // poi l'ordine di preferenza.
  return out.sort((a, b) => (Number(b.sameSize) - Number(a.sameSize)) || (Number(b.sameSize && b.tested) - Number(a.sameSize && a.tested))
    || (a.preference - b.preference) || (Math.abs(a.diffPct) - Math.abs(b.diffPct)));
}

const rows = await leaderboardRows();
console.log(`${rows.length} righe llama.cpp in classifica.`);
const result = await mapLimit(rows, 4, async (row) => {
  const candidates = await candidatesFor(row);
  const best = candidates[0];
  console.log(`${row.key.padEnd(22)} ${best ? `${best.sameSize ? '=' : '~'} ${best.repo} ${best.file} ${best.fileGb} GB` : '— nessun candidato'}`);
  return { ...row, candidates };
});
fs.writeFileSync(OUT, `${JSON.stringify({ generated: new Date().toISOString(), rows: result }, null, 2)}\n`);
const exact = result.filter((r) => r.candidates.some((c) => c.sameSize)).length;
console.log(`Scritto ${path.relative(ROOT, OUT)}: ${exact}/${result.length} righe con un file degli stessi byte.`);
