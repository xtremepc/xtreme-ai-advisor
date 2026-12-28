const childProcess = require('node:child_process');
const nodeOs = require('node:os');
const path = require('node:path');
const { parseNvidiaSmi, parseRegistryVram, classifyGpu, mibToGb } = require('./hardware-parse');

const TIMEOUT_MS = 5000;
const VIDEO_CLASS = 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}';
const NVIDIA_SMI_ARGS = ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits'];

const sysRoot = () => process.env.SystemRoot || process.env.windir || 'C:\\Windows';

// Esegue un comando con execFile (mai una shell). Non rifiuta mai: errore o timeout -> null.
// Con uscita diversa da 0 ma output presente (reg query /s con sottochiavi negate) l'output resta valido.
// execFile e platform si passano solo nelle prove.
function run(cmd, args = [], { timeoutMs = TIMEOUT_MS, execFile = childProcess.execFile, platform = process.platform } = {}) {
  return new Promise((resolve) => {
    try {
      const win = platform === 'win32';
      const file = win && cmd === 'reg' ? path.win32.join(sysRoot(), 'System32', 'reg.exe') : cmd;
      const opts = { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024, windowsHide: true, encoding: 'utf8' };
      if (win) opts.cwd = path.win32.join(sysRoot(), 'System32');
      execFile(file, args, opts, (err, stdout) => {
        const out = typeof stdout === 'string' ? stdout : '';
        if (!err) resolve({ stdout: out });
        else if (!err.killed && out.trim()) resolve({ stdout: out });
        else resolve(null);
      });
    } catch {
      resolve(null);
    }
  });
}

const safe = async (fn, fallback) => {
  try { return await fn(); } catch { return fallback; }
};

const norm = (s) => String(s || '').toLowerCase().replace(/\(r\)|\(tm\)|[^a-z0-9]+/g, ' ').trim();
const sameModel = (a, b) => {
  const x = norm(a); const y = norm(b);
  return Boolean(x && y) && (x === y || x.includes(y) || y.includes(x));
};
// Prima la corrispondenza esatta (normalizzata), poi quella parziale: «RTX 4060» non prende «RTX 4060 Ti».
function findModel(list, model, skip = () => false) {
  const ok = (x, k) => !skip(k) && x;
  const exact = list.findIndex((x, k) => ok(x, k) && norm(x.model) === norm(model) && norm(model));
  return exact >= 0 ? exact : list.findIndex((x, k) => ok(x, k) && sameModel(x.model, model));
}
const roundHalf = (n) => Math.round(n * 2) / 2;
const bytesToGbHalf = (b) => (Number.isFinite(b) && b > 0 ? roundHalf(b / 1024 ** 3) : null);

// Volume della cartella home: il punto di montaggio più lungo che la contiene (altrimenti il primo).
function diskFreeGb(drives, homedir) {
  if (!Array.isArray(drives) || !drives.length) return null;
  const norm2 = (p) => String(p || '').replace(/\\/g, '/').toLowerCase();
  const home = norm2(homedir);
  let best = null;
  for (const d of drives) {
    const m = norm2(d.mount);
    if (m && home.startsWith(m) && (!best || m.length > norm2(best.mount).length)) best = d;
  }
  const d = best || drives.find((x) => norm2(x.mount) === '/') || drives[0];
  const free = Number(d.available);
  return Number.isFinite(free) && free >= 0 ? Math.round((free / 1024 ** 3) * 10) / 10 : null;
}

async function readNvidia(run, platform) {
  if (platform === 'darwin') return [];
  const candidates = ['nvidia-smi'];
  if (platform === 'win32') candidates.push(path.win32.join(sysRoot(), 'System32', 'nvidia-smi.exe'));
  for (const cmd of candidates) {
    const r = await safe(() => run(cmd, NVIDIA_SMI_ARGS, { timeoutMs: TIMEOUT_MS }), null);
    const list = r && r.stdout ? parseNvidiaSmi(r.stdout) : [];
    if (list.length) return list;
  }
  return [];
}

async function readRegistry(run, platform) {
  if (platform !== 'win32') return [];
  const q = (v) => safe(() => run('reg', ['query', VIDEO_CLASS, '/s', '/v', v], { timeoutMs: TIMEOUT_MS }), null);
  const [mem, desc] = [await q('HardwareInformation.qwMemorySize'), await q('DriverDesc')];
  return parseRegistryVram(`${(mem && mem.stdout) || ''}\n${(desc && desc.stdout) || ''}`);
}

// Legge l'hardware. si, run, platform e arch si passano solo nelle prove; non lancia mai.
async function detectHardware({
  si = require('systeminformation'), run: runCmd = run,
  platform = process.platform, arch = process.arch, homedir = nodeOs.homedir(),
} = {}) {
  const notes = [];
  const [osInfo, cpu, mem, graphics, drives, smi, reg] = await Promise.all([
    safe(() => si.osInfo(), {}), safe(() => si.cpu(), {}), safe(() => si.mem(), {}),
    safe(() => si.graphics(), {}), safe(() => si.fsSize(), []),
    readNvidia(runCmd, platform), readRegistry(runCmd, platform),
  ]);

  const ramGb = bytesToGbHalf(Number(mem && mem.total));
  const appleSilicon = platform === 'darwin' && arch === 'arm64';

  const gpus = [];
  let nvidiaIdx = 0;
  const usedSmi = new Set();
  const controllers = Array.isArray(graphics && graphics.controllers) ? graphics.controllers : [];
  for (const c of controllers) {
    const { vendor, dedicated } = classifyGpu(c);
    const model = String(c.model || c.name || '').trim() || null;
    let vramGb = null;
    let source = null;
    if (vendor === 'nvidia' && smi.length) {
      let i = findModel(smi, model, (k) => usedSmi.has(k));
      if (i < 0 && nvidiaIdx < smi.length && !usedSmi.has(nvidiaIdx)) i = nvidiaIdx;
      nvidiaIdx += 1;
      if (i >= 0) { usedSmi.add(i); vramGb = smi[i].vramGb; source = 'nvidia-smi'; }
    }
    if (vramGb === null && reg.length) {
      const ri = findModel(reg, model);
      const r = ri >= 0 ? reg[ri] : null;
      if (r) { vramGb = r.vramGb; source = 'registry'; }
    }
    if (vramGb === null && vendor !== 'apple') {
      const v = mibToGb(c.vram);
      // Su Windows le schede dedicate con 4 GB o meno da si sono quasi sempre il limite a 32 bit di WMI:
      // non è un dato vero. Sugli altri sistemi systeminformation legge il valore giusto.
      const wmiCap = platform === 'win32' && dedicated && v !== null && v <= 4.1;
      if (v !== null && !wmiCap) { vramGb = v; source = 'si'; }
    }
    gpus.push({ vendor, model: model || '', vramGb, dedicated, source });
  }
  // nvidia-smi vede schede che systeminformation non ha elencato.
  smi.forEach((s, k) => {
    if (!usedSmi.has(k) && !gpus.some((g) => g.vendor === 'nvidia' && sameModel(g.model, s.model))) {
      gpus.push({ vendor: 'nvidia', model: s.model, vramGb: s.vramGb, dedicated: true, source: 'nvidia-smi' });
    }
  });

  if (!appleSilicon && (!gpus.length || gpus.some((g) => g.dedicated && g.vramGb === null))) {
    notes.push('hw.vramUnknown');
  }

  return {
    os: { platform, name: (osInfo && (osInfo.distro || osInfo.platform)) || null, release: (osInfo && osInfo.release) || null },
    cpu: {
      brand: [cpu && cpu.manufacturer, cpu && cpu.brand].filter(Boolean).join(' ').trim() || null,
      cores: Number.isFinite(cpu && cpu.physicalCores) ? cpu.physicalCores : (Number.isFinite(cpu && cpu.cores) ? cpu.cores : null),
      threads: Number.isFinite(cpu && cpu.cores) ? cpu.cores : null,
    },
    ramGb,
    gpus,
    apple: { silicon: appleSilicon, unifiedGb: appleSilicon ? ramGb : null },
    diskFreeGb: diskFreeGb(drives, homedir),
    notes,
  };
}

module.exports = { detectHardware, run };
