// Schema del catalogo (schema 1) e la sua validazione. Chiavi sconosciute: ignorate.
const CATEGORY_IDS = ['agents', 'chat', 'vision', 'image', 'video', 'stt', 'tts'];
const TEXT_CATEGORY_IDS = ['agents', 'chat', 'vision'];

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.length > 0;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isNumOrNull = (v) => v === null || isNum(v);
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isRepo = (v) => typeof v === 'string' && /^[\w.-]+\/[\w.-]+$/.test(v);
const isBilingual = (v) => isObj(v) && isStr(v.it) && isStr(v.en);

function checkVariant(v, p, errors) {
  if (!isObj(v)) { errors.push(`${p}: non è un oggetto`); return; }
  if (!isStr(v.quant)) errors.push(`${p}.quant: manca`);
  if (!isStr(v.file)) errors.push(`${p}.file: manca`);
  if (!isNum(v.fileGb)) errors.push(`${p}.fileGb: non è un numero`);
  if (!isNumOrNull(v.minVramGb)) errors.push(`${p}.minVramGb: non è un numero`);
  if (!isNumOrNull(v.minUnifiedGb)) errors.push(`${p}.minUnifiedGb: non è un numero`);
  if (!isNumOrNull(v.score)) errors.push(`${p}.score: non è un numero`);
  if (typeof v.estimate !== 'boolean') errors.push(`${p}.estimate: non è vero/falso`);
  if (!(v.lbKey === null || isStr(v.lbKey))) errors.push(`${p}.lbKey: non è testo`);
  // File accessori (facoltativi): nomi, oppure {file, gb} con gb numero o assente.
  if (v.extraFiles !== undefined) {
    const okExtra = (x) => isStr(x) || (isObj(x) && isStr(x.file) && (x.gb === undefined || isNumOrNull(x.gb)));
    if (!Array.isArray(v.extraFiles) || !v.extraFiles.every(okExtra)) errors.push(`${p}.extraFiles: non è un elenco di file`);
  }
}

function checkModel(m, p, errors) {
  if (!isObj(m)) { errors.push(`${p}: non è un oggetto`); return; }
  if (!isStr(m.id)) errors.push(`${p}.id: manca`);
  if (!isStr(m.name)) errors.push(`${p}.name: manca`);
  if (!Array.isArray(m.categories) || m.categories.length === 0) {
    errors.push(`${p}.categories: manca`);
  } else {
    m.categories.forEach((c, i) => {
      if (!CATEGORY_IDS.includes(c)) errors.push(`${p}.categories[${i}]: categoria sconosciuta «${c}»`);
    });
  }
  if (!isRepo(m.hfRepo)) errors.push(`${p}.hfRepo: manca o non valido`);
  if (m.baseModel !== undefined && !isStr(m.baseModel)) errors.push(`${p}.baseModel: non è testo`);
  if (!isStr(m.license)) errors.push(`${p}.license: manca`);
  if (!(m.commercial === null || typeof m.commercial === 'boolean')) errors.push(`${p}.commercial: non è vero/falso`);
  if (!Array.isArray(m.apps) || !m.apps.every(isStr)) errors.push(`${p}.apps: non è un elenco di testi`);
  if (!isBilingual(m.note)) errors.push(`${p}.note: mancano it/en`);
  const s = m.scoreSource;
  if (!isObj(s) || !isStr(s.name) || !isStr(s.url) || !isStr(s.date)) errors.push(`${p}.scoreSource: incompleto`);
  if (!Array.isArray(m.variants) || m.variants.length === 0) {
    errors.push(`${p}.variants: mancano`);
  } else {
    m.variants.forEach((v, i) => checkVariant(v, `${p}.variants[${i}]`, errors));
  }
}

// -> {ok: true, catalog} | {ok: false, errors: string[]}. Gli errori portano il percorso del campo.
function validateCatalog(json) {
  const errors = [];
  if (!isObj(json)) return { ok: false, errors: ['catalogo: non è un oggetto'] };
  if (json.schema !== 1) errors.push('schema: deve essere 1');
  if (!isDate(json.updated)) errors.push('updated: data non valida (AAAA-MM-GG)');
  if (!Array.isArray(json.categories)) {
    errors.push('categories: manca');
  } else {
    json.categories.forEach((c, i) => {
      const p = `categories[${i}]`;
      if (!isObj(c)) { errors.push(`${p}: non è un oggetto`); return; }
      if (!CATEGORY_IDS.includes(c.id)) errors.push(`${p}.id: categoria sconosciuta «${c.id}»`);
      if (!isBilingual(c.name)) errors.push(`${p}.name: mancano it/en`);
      if (typeof c.text !== 'boolean') errors.push(`${p}.text: non è vero/falso`);
      if (c.needsGpu !== undefined && typeof c.needsGpu !== 'boolean') errors.push(`${p}.needsGpu: non è vero/falso`);
    });
  }
  if (!Array.isArray(json.models)) {
    errors.push('models: manca');
  } else {
    json.models.forEach((m, i) => checkModel(m, `models[${i}]`, errors));
  }
  return errors.length ? { ok: false, errors } : { ok: true, catalog: json };
}

module.exports = { validateCatalog, CATEGORY_IDS, TEXT_CATEGORY_IDS };
