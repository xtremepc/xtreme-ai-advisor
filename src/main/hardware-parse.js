// Funzioni pure per leggere l'output dei comandi di sistema e riconoscere le schede video.

// MiB (o MB) -> GB, arrotondato a 0,5. Valori non validi -> null.
function mibToGb(mib) {
  const n = Number(mib);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round((n / 1024) * 2) / 2;
}

function bytesToGb(bytes) {
  const n = typeof bytes === 'bigint' ? Number(bytes) : Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round((n / 1024 ** 3) * 2) / 2;
}

// `nvidia-smi --query-gpu=name,memory.total --format=csv,noheader,nounits` -> [{model, vramGb}]
function parseNvidiaSmi(csv) {
  const out = [];
  for (const line of String(csv || '').split(/\r?\n/)) {
    const i = line.lastIndexOf(',');
    if (i < 0) continue;
    const model = line.slice(0, i).trim();
    const vramGb = mibToGb(line.slice(i + 1).trim());
    if (model && vramGb !== null) out.push({ model, vramGb });
  }
  return out;
}

// Output di `reg query ... /s /v <valore>` (anche le due chiamate unite): abbina per sottochiave
// DriverDesc e HardwareInformation.qwMemorySize. Le sottochiavi senza qwMemorySize si saltano.
function parseRegistryVram(text) {
  const keys = new Map();
  let current = null;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (/^HKEY_/i.test(line.trim())) {
      current = line.trim().toLowerCase();
      if (!keys.has(current)) keys.set(current, {});
      continue;
    }
    if (!current) continue;
    const m = line.match(/^\s+(\S+)\s+(REG_\w+)\s+(.*)$/);
    if (!m) continue;
    const [, name, type, value] = m;
    const entry = keys.get(current);
    if (name === 'DriverDesc') entry.model = value.trim();
    else if (name === 'HardwareInformation.qwMemorySize') entry.bytes = regBytes(type, value.trim());
  }
  const out = [];
  for (const e of keys.values()) {
    const vramGb = e.bytes === undefined ? null : bytesToGb(e.bytes);
    if (vramGb !== null) out.push({ model: e.model || '', vramGb });
  }
  return out;
}

// REG_QWORD: 0x400000000. REG_BINARY: byte esadecimali little-endian. Altro: non leggibile.
function regBytes(type, value) {
  try {
    if (type === 'REG_QWORD' || type === 'REG_DWORD') return BigInt(value);
    if (type === 'REG_BINARY' && /^[0-9a-f]+$/i.test(value) && value.length % 2 === 0) {
      let n = 0n;
      for (let i = value.length - 2; i >= 0; i -= 2) n = (n << 8n) | BigInt(parseInt(value.slice(i, i + 2), 16));
      return n;
    }
  } catch { /* valore illeggibile */ }
  return undefined;
}

// Controller di systeminformation -> produttore e se la scheda è dedicata.
function classifyGpu(controller) {
  const c = controller || {};
  const text = `${c.vendor || ''} ${c.model || ''}`;
  const model = String(c.model || '');
  let vendor = 'other';
  if (/nvidia|geforce|quadro|\brtx\b|\bgtx\b/i.test(text)) vendor = 'nvidia';
  else if (/apple/i.test(text)) vendor = 'apple';
  else if (/\bamd\b|advanced micro|radeon|\bati\b/i.test(text)) vendor = 'amd';
  else if (/intel/i.test(text)) vendor = 'intel';

  let dedicated = false;
  if (vendor === 'nvidia') dedicated = true;
  else if (vendor === 'amd') {
    // «Radeon(TM) Graphics» e «Radeon 780M» sono integrate; «Radeon RX 7800 XT», «Radeon Pro W», «Radeon VII» no.
    dedicated = /\brx\s*\d|radeon\s+pro|\bvega\s*(56|64)\b|radeon\s+vii/i.test(model);
  } else if (vendor === 'intel') dedicated = /\barc(\(tm\))?\s+(pro\b|[ab]\d{3}m?\b)/i.test(model);
  return { vendor, dedicated };
}

module.exports = { parseNvidiaSmi, parseRegistryVram, classifyGpu, mibToGb, bytesToGb };
