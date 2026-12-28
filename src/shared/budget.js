// Memoria disponibile per i modelli, in GB (formule fisse: vedi Global Constraints).
const EPS = 1e-9;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// -> {kind: 'gpu'|'unified'|'ram', gb, vramGb, ramGb, slowGb, vendor}
// slowGb = vram + ram/2 solo per `gpu`. Scheda dedicata senza VRAM letta: si usa la sola RAM.
// vendor = marca della scheda scelta (quella con più VRAM), solo per `gpu`; altrimenti null.
function memoryBudget(profile) {
  const ramGb = num(profile && profile.ramGb) ?? 0;
  const gpus = Array.isArray(profile && profile.gpus) ? profile.gpus : [];
  const dedicated = gpus.filter((g) => g && g.dedicated && num(g.vramGb) !== null && g.vramGb > 0);
  if (dedicated.length) {
    const main = dedicated.reduce((a, b) => (b.vramGb > a.vramGb ? b : a));
    const vramGb = main.vramGb;
    const vendor = typeof main.vendor === 'string' && main.vendor ? main.vendor : null;
    return { kind: 'gpu', gb: vramGb, vramGb, ramGb, slowGb: vramGb + ramGb * 0.5, vendor };
  }
  const apple = profile && profile.apple;
  const unified = apple && apple.silicon ? num(apple.unifiedGb) : null;
  if (unified !== null) {
    const gb = unified * (unified <= 36 ? 2 / 3 : 3 / 4) - 2;
    return { kind: 'unified', gb: Math.max(gb, 0), vramGb: null, ramGb, slowGb: null, vendor: null };
  }
  return { kind: 'ram', gb: ramGb * 0.5, vramGb: null, ramGb, slowGb: null, vendor: null };
}

// Memoria che serve alla variante secondo il tipo di budget (null = sconosciuta).
function needOf(variant, budget) {
  return num(budget.kind === 'unified' ? variant.minUnifiedGb : variant.minVramGb);
}

// 'ok' (ci sta) | 'slow' (solo testo e scheda dedicata: lo spill in RAM) | 'no'.
function fitVariant(variant, budget, { text = false } = {}) {
  const need = needOf(variant, budget);
  if (need === null) return 'no';
  if (need <= budget.gb + EPS) return 'ok';
  if (text && budget.kind === 'gpu' && budget.slowGb !== null && need <= budget.slowGb + EPS) return 'slow';
  return 'no';
}

module.exports = { memoryBudget, fitVariant, needOf };
