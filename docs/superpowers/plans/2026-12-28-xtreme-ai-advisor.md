# Xtreme AI Advisor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** App desktop Electron «Xtreme AI Advisor» (Windows portable + Mac .dmg universale) che legge l'hardware e indica, per categoria (agenti e codice, chat e scrittura, visione, creazione immagini, creazione video, voce), il miglior modello IA locale per quel PC, con il link alla pagina Hugging Face e il nome esatto del file da scaricare.

**Architecture:** Il processo principale legge l'hardware (`systeminformation` + `nvidia-smi` + registro di Windows), carica il catalogo curato (copia inclusa → cache → `https://xtremepc.it/ai-advisor/catalogo.json`), i dati in tempo reale della Local LLM Leaderboard e le statistiche di Hugging Face. Moduli puri in `src/shared/` calcolano la memoria disponibile, l'esito di ogni variante e la classifica per categoria. La pagina (JavaScript puro, esbuild) riceve tutto tramite il preload `window.xa`.

**Tech Stack:** come Xtreme Monitor: Electron 45.8.2, electron-builder 26.18.0, esbuild 0.28.2, Vitest 5.1.2 + jsdom, Playwright 1.66.1 `_electron`, Node 22, `systeminformation` 6.6.0.

**Spec:** `docs/superpowers/specs/2026-12-28-ai-advisor-design.md`. Progetto gemello da imitare per struttura, sicurezza, pacchetti e CI: `~/Documents/PROGETTI-VibeCoding/tools/Monitor` (in sola lettura: non si modifica).

## Global Constraints

- **Identità:** nome prodotto `Xtreme AI Advisor`, `appId` `it.xtremepc.aiadvisor`, package `name` `xtreme-ai-advisor`, `author` `Xtreme Pc s.a.s. di Ferrero Carlo & C.`, versione `0.1.0`, `license` `UNLICENSED`.
- **Lingue:** italiano e inglese; ogni testo visibile passa da `t(key)`; lingua di partenza quella del sistema, modificabile nelle impostazioni (come Monitor, `src/renderer/i18n.js`).
- **Grafica:** famiglia di Xtreme Monitor: alluminio `#D7DADD`, pannello `#E6E8EA`, bordo `#C3C7CB`, inchiostro `#1C1D1F`, grigio `#5F646A`, rosso del logo `#C1272D` per selezione, azioni e «il migliore»; esiti: «Ci sta» verde `#2E7D4F`, «Funziona, ma più lento» ocra `#E0A100`, «Non adatto» grigio `#8E959C`. Carattere Archivo e logo `logo-xtreme.png` presi da `../Monitor/src/renderer/`, logo seguito dalla parola «AI Advisor». Mai arancio.
- **Sicurezza Electron:** `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`; la pagina vede solo `window.xa`; canali IPC `xa:<nome>`; `openExternal` solo `https:` verso `huggingface.co` e `xtremepc.it`; tutte le protezioni di `../Monitor/src/main/main.js` (navigazione, nuove finestre, menu minimo, scorciatoie di sviluppo bloccate nel pacchetto, istanza unica, fusibili).
- **Comandi di sistema:** solo `execFile` con array di argomenti, mai `shell: true`, timeout 5 s; un errore non fa mai cadere l'app.
- **Rete:** solo GET a `https://xtremepc.it/ai-advisor/version.json`, `https://xtremepc.it/ai-advisor/catalogo.json`, `https://huggingface.co/spaces/OpenEvals/local-llm-leaderboard/resolve/main/{index,results,speed}.json`, `https://huggingface.co/api/models/<repo>`. Nessun dato del PC inviato, nessuna telemetria, nessun token. Timeout 8 s, limite di dimensione per risposta (version 4 KB, catalogo 2 MB, file classifica 2 MB, API modello 512 KB).
- **Valori mancanti:** `null` → la pagina mostra `t('na')`. Mai valori inventati. Memoria video non leggibile → si usa la sola RAM, con avviso. **Nessun inserimento manuale di hardware, nessun «Simula un altro PC».**
- **Memoria per i modelli (valori fissi):**
  - scheda dedicata (NVIDIA, AMD Radeon non integrata, Intel Arc) con VRAM letta: `budget = vram`, tipo `gpu`; con più schede, la VRAM più grande;
  - Apple Silicon: `budget = unified × (unified <= 36 ? 2/3 : 3/4) − 2`, tipo `unified`;
  - altrimenti: `budget = ram × 0.5`, tipo `ram`;
  - «Ci sta»: `need <= budget`; «Funziona, ma più lento» (solo categorie di testo: agenti, chat, visione, e solo tipo `gpu`): `need <= vram + ram × 0.5`; altrimenti «Non adatto»;
  - `need` = `min_vram_gb` (tipo gpu/ram) o `min_unified_gb` (tipo unified) della variante.
- **Classifica:** per categoria vince la variante con punteggio più alto tra quelle «Ci sta»; a parità la più leggera (`file_gb`); «più lento» solo se nessuna «Ci sta»; una sola variante per modello (la migliore che ci sta). In «Agenti e codice» i modelli con voto della classifica si ordinano per `index` e quelli del catalogo senza voto compaiono solo se nessun modello della classifica ci sta; le due scale non si mescolano. Risultato: `best` + 2 `alternatives` + `all`.
- **Classifica in tempo reale:** solo righe `engine === 'llama.cpp'` con `file_gb`, `min_vram_gb`, `min_unified_gb` numerici; `results.json` si abbina a `index.json` per `model`; per lo stesso file (stesso `base_model` + `quant`) conta la riga con `index` più alto; schema non valido → dati in tempo reale ignorati. Aggiornamento all'avvio e al massimo ogni 6 ore, con cache.
- **Indirizzi del sito:** sempre senza `www`. Pagina del prodotto `https://xtremepc.it/download#xtreme-ai-advisor`. Cartella degli endpoint sul sito: `ai-advisor/`.
- **Cartella dati:** su Windows `XtremeAIAdvisor-dati` accanto all'exe con riserva sulla cartella standard (`resolveDataDir` di Monitor); sul Mac la cartella standard.
- **Testi:** frasi brevi, verbi attivi, niente maiuscolo per le etichette; i consigli sono «stime» e lo dicono una volta, senza allarmismi.
- **Repository:** `xtremepc/xtreme-ai-advisor`, **pubblico** (gli altri quattro lo sono): mai email, percorsi `/Users/`, host interni (`*.local`), password nei file o nei commit. Push solo nell'ultimo task.
- **Lavoro su ramo:** `feat/xtreme-ai-advisor` da `main`, unito in `main` a fine piano.

## Review Focus

1. **PC piccolo senza scheda dedicata** (8 GB RAM, grafica Intel integrata): deve ricevere un consiglio in ogni categoria di testo e un messaggio chiaro «nessun modello adatto» dove non ce n'è (es. video), mai una lista vuota muta. Test in Task 4.
2. **NVIDIA su Windows senza `nvidia-smi` nel PATH** o AMD con VRAM > 4 GB: WMI dice 4 GB (limite a 32 bit); il valore giusto viene dal registro. Fixture in Task 2.
3. **Classifica irraggiungibile o con formato cambiato** (campo rinominato, JSON troncato, HTML al posto del JSON): l'app usa catalogo/cache e mostra «Dati del catalogo del …». Test in Task 3.
4. **Repository Hugging Face sparito** (API 404): il modello si nasconde, nessun link morto. Una risposta di rete fallita (timeout) invece non nasconde nulla. Test in Task 3.
5. **Mac con 8 GB**: budget = 8×2/3−2 ≈ 3,3 GB; i modelli oltre non devono risultare «Ci sta». Test in Task 4.

---

### Task 1: Scheletro dell'app

**Files:**
- Create: `package.json`, `electron-builder.yml`, `esbuild.config.mjs`, `vitest.config.mjs`, `playwright.config.mjs`, `src/main/main.js`, `src/main/paths.js`, `src/main/store.js`, `src/main/links.js`, `src/preload/preload.js`, `src/renderer/index.html`, `src/renderer/app.js`, `src/renderer/styles.css`, `src/renderer/i18n.js`, `src/renderer/locales/{it,en}.json`, `src/renderer/img/logo-xtreme.png`, `src/renderer/fonts/*`, `build/icon.png`, `scripts/make-icon.mjs`, `tests/e2e/smoke.spec.mjs`
- Test: `tests/e2e/smoke.spec.mjs`

**Interfaces:**
- Produces: `window.xa` (preload) con `getProfile()`, `getData()`, `refresh()`, `openExternal(url)`, `checkUpdate()`, `getPrefs()`, `setPrefs(p)`, `readLicense()`, `version()`; i canali `xa:*` sono stub che rispondono `null` finché i task 2–5 non li riempiono. `links.isAllowedExternal(url) -> boolean` (solo https verso `huggingface.co`, `xtremepc.it`). `store` con `get(key)`, `set(key, value)` su JSON nella cartella dati. Variabile `XA_FAKE_DATA=1` → hardware e dati finti fissi (per e2e e schermate).

- [ ] **Step 1:** copia e adatta da Monitor `paths.js`, `store.js`, `links.js`, `i18n.js`, la parte di sicurezza di `main.js`, `esbuild.config.mjs`, `make-icon.mjs` (icona con il logo e «AI»), `electron-builder.yml` (stessa struttura senza helper, mappe o liste; `extraResources` solo `data/catalogo.json` → `data/catalogo.json` più LICENZA e note di terze parti; nomi file `Xtreme-AI-Advisor-${version}-…`).
- [ ] **Step 2:** scrivi il test e2e `smoke.spec.mjs`: con `XA_FAKE_DATA=1` la finestra si apre, il titolo è «Xtreme AI Advisor», nella pagina c'è il logo e `window.xa.version()` restituisce `0.1.0`; `window.require` è `undefined`.
- [ ] **Step 3:** `npm install`, `npm run test:e2e` → PASS.
- [ ] **Step 4:** `git checkout -b feat/xtreme-ai-advisor` (se non già fatto), commit «feat: scheletro dell'app».

### Task 2: Lettura dell'hardware

**Files:**
- Create: `src/main/hardware.js`, `src/main/hardware-parse.js`, `tests/main/hardware.test.js`, `tests/fixtures/nvidia-smi.csv`, `tests/fixtures/reg-video-amd.txt`, `tests/fixtures/si-graphics-*.json`

**Interfaces:**
- Produces: `detectHardware({ si, run, platform, arch }) -> Promise<HardwareProfile>` con
  `HardwareProfile = { os: {platform, name, release}, cpu: {brand, cores, threads}, ramGb: number, gpus: [{vendor: 'nvidia'|'amd'|'intel'|'apple'|'other', model, vramGb: number|null, dedicated: boolean, source: 'nvidia-smi'|'registry'|'si'|null}], apple: {silicon: boolean, unifiedGb: number|null}, diskFreeGb: number|null, notes: string[] }` (`notes` = chiavi i18n, es. `hw.vramUnknown`). In `hardware-parse.js` funzioni pure: `parseNvidiaSmi(csv) -> [{model, vramGb}]`, `parseRegistryVram(text) -> [{model, vramGb}]`, `classifyGpu(siController) -> {vendor, dedicated}`.

- [ ] **Step 1: test** dei parser con le fixture: `nvidia-smi --query-gpu=name,memory.total --format=csv,noheader,nounits` con «NVIDIA GeForce RTX 4070, 12282» → `{model:'NVIDIA GeForce RTX 4070', vramGb: 12}` (MiB/1024 arrotondato a 0,5); registro con `HardwareInformation.qwMemorySize REG_QWORD 0x400000000` e `DriverDesc AMD Radeon RX 7800 XT` → 16 GB; `classifyGpu` dice integrata per «Intel(R) UHD Graphics», «AMD Radeon(TM) Graphics» (senza numero di modello RX), «Apple M2»; dedicata per «Radeon RX», «GeForce», «Intel(R) Arc(TM) A770».
- [ ] **Step 2: test** di `detectHardware` con `si` e `run` finti: Windows NVIDIA (vram da nvidia-smi anche se si dice 4); Windows AMD senza nvidia-smi (vram dal registro); laptop Intel integrata + RTX (due gpu, la RTX dedicata); Mac M3 16 GB (`apple.silicon`, `unifiedGb: 16`); tutto fallisce → `vramGb: null` e `notes` contiene `hw.vramUnknown`.
- [ ] **Step 3:** implementa. Registro su Windows: `reg query HKLM\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318} /s /v HardwareInformation.qwMemorySize` e `/v DriverDesc` (due chiamate, abbinate per sottochiave). nvidia-smi: prima nel PATH, poi `C:\Windows\System32\nvidia-smi.exe`. Mac: `si.cpu()` + `os.arch() === 'arm64'` per Apple Silicon, `unifiedGb` = RAM totale. Disco libero: volume della cartella home.
- [ ] **Step 4:** `npx vitest run tests/main/hardware.test.js` → PASS; collega `xa:getProfile`; commit.

### Task 3: Dati — catalogo, classifica, Hugging Face

**Files:**
- Create: `src/shared/catalog-schema.js`, `src/main/fetchjson.js`, `src/main/catalog.js`, `src/main/leaderboard.js`, `src/main/hfstats.js`, `src/main/updates.js` (da Monitor, URL `https://xtremepc.it/ai-advisor/version.json`, pagina `https://xtremepc.it/download#xtreme-ai-advisor`), `data/catalogo.json` (provvisorio: 3 modelli finti marcati `"_prova": true`, sostituito nel Task 5), `tests/main/{catalog,leaderboard,hfstats,updates}.test.js`, `tests/fixtures/lb/{index,results,speed}.json` (ritagli dei file veri: 6 righe ciascuno, comprese una riga API e una senza `file_gb`)

**Interfaces:**
- Produces:
  - Schema catalogo (validato da `validateCatalog(json) -> {ok: true, catalog} | {ok: false, errors: string[]}`):
    `{ schema: 1, updated: 'YYYY-MM-DD', categories: [{id, name:{it,en}, text: boolean}], models: [{ id, name, categories: [id], hfRepo, license, commercial: boolean|null, apps: [string], note:{it,en}, scoreSource:{name, url, date}, variants: [{ quant, file, fileGb, minVramGb, minUnifiedGb, score: number|null, estimate: boolean, lbKey: string|null }] }] }`.
    Id categorie fissi: `agents`, `chat`, `vision`, `image`, `video`, `voice` (`text: true` per i primi tre).
  - `fetchJson(url, {maxBytes, timeoutMs = 8000, fetch}) -> Promise<any|null>`: niente redirect fuori origine, testo oltre `maxBytes` scartato, errore → `null`.
  - `loadCatalog({fetch, store, bundledPath, now}) -> Promise<{catalog, source: 'remote'|'cache'|'bundled', updated}>`: remoto valido → salvato in cache; altrimenti cache valida; altrimenti copia inclusa. Un catalogo remoto con `updated` più vecchio della copia inclusa non la sostituisce.
  - `loadLeaderboard({fetch, store, now}) -> Promise<{rows: LbRow[], fetchedAt}|null>` con `LbRow = {key, model, baseModel, quant, fileGb, minVramGb, minUnifiedGb, index, rank, tokS: number|null}`; massimo una richiesta ogni 6 ore (cache in `store`), schema non valido → `null` senza toccare la cache buona.
  - `loadHfStats(repos, {fetch, store, now}) -> Promise<Map<repo, {downloads, likes, lastModified, gone: boolean}>>`: 404 → `gone: true`; timeout/errore → voce assente (non `gone`). Cache 24 ore. Al massimo 6 richieste in parallelo.

- [ ] **Step 1: test** di `validateCatalog`: catalogo minimo valido passa; mancano `hfRepo` o `variants` → errore con il percorso; categoria sconosciuta → errore; `fileGb` non numerico → errore.
- [ ] **Step 2: test** di `loadCatalog` (remoto valido; remoto HTML → cache; niente cache → inclusa; remoto più vecchio dell'inclusa → inclusa).
- [ ] **Step 3: test** di `loadLeaderboard` sulle fixture: scartate la riga API e quella senza `file_gb`; due righe stesso `base_model`+`quant` con `index` diversi → resta la più alta; `tokS` da `speed.json` per `key`; `results.json` senza il campo `min_vram_gb` → `null`; seconda chiamata entro 6 ore → nessuna richiesta.
- [ ] **Step 4: test** di `loadHfStats` (200 → valori; 404 → `gone`; timeout → assente) e di `updates.js` (copiare i test di Monitor adattando gli URL).
- [ ] **Step 5:** implementa, `npx vitest run tests/main` → PASS, commit.

### Task 4: Motore dei consigli

**Files:**
- Create: `src/shared/budget.js`, `src/shared/recommend.js`, `tests/shared/budget.test.js`, `tests/shared/recommend.test.js`

**Interfaces:**
- Consumes: `HardwareProfile` (Task 2), catalogo e `LbRow` (Task 3).
- Produces:
  - `memoryBudget(profile) -> {kind: 'gpu'|'unified'|'ram', gb: number, vramGb: number|null, ramGb: number, slowGb: number|null}` con le formule di Global Constraints (`slowGb = vram + ram×0.5` solo per `gpu`).
  - `fitVariant(variant, budget, {text: boolean}) -> 'ok'|'slow'|'no'`.
  - `buildCandidates(catalog, lbRows, hfStats) -> Candidate[]`: unisce varianti del catalogo e righe della classifica tramite `lbKey` (la classifica sovrascrive `fileGb`, `minVramGb`, `minUnifiedGb` e mette `lbIndex`, `lbRank`, `tokS`); righe della classifica senza abbinamento diventano candidati `agents` con `isNew: true`, `hfRepo: null`, `searchUrl: 'https://huggingface.co/models?search=' + encodeURIComponent(baseModel) + '&other=gguf'`; modelli con `hfStats.gone` esclusi.
  - `recommend(candidates, budget, {diskFreeGb}) -> {[categoryId]: {best: Pick|null, alternatives: Pick[], all: Pick[], reason: 'ok'|'slowOnly'|'none'}}` con `Pick = {model, variant, fit, score, scoreKind: 'leaderboard'|'catalog', diskOk: boolean|null}`.

- [ ] **Step 1: test** di `memoryBudget`: RTX 4070 12 GB + 32 GB RAM → `{kind:'gpu', gb:12, slowGb:28}`; Mac 8 GB → `unified`, `gb ≈ 3.33`; Mac 64 GB → `46`; Mac 36 GB → `22`; Intel integrata 8 GB → `{kind:'ram', gb:4}`; VRAM `null` su scheda dedicata → `ram`.
- [ ] **Step 2: test** di `fitVariant` (ok al limite esatto, slow solo con `text` e `gpu`, immagini mai slow).
- [ ] **Step 3: test** di `recommend`: la variante con punteggio più alto vince tra le «ok»; parità → più leggera; una sola variante per modello; nessuna ok ma una slow → `reason: 'slowOnly'`; nessuna → `best: null`, `reason: 'none'`; «Agenti e codice» con un modello della classifica che ci sta → i piccoli del catalogo non compaiono in `best`/`alternatives`; nessuno della classifica ci sta → i piccoli in ordine di `score` del catalogo; file più grande del disco libero → `diskOk: false` ma resta consigliato. Review Focus 1 e 5 con profili completi.
- [ ] **Step 4:** implementa, test PASS, collega `xa:getData` (in `main`: profilo + `loadCatalog` + `loadLeaderboard` + `loadHfStats` → `buildCandidates` → `recommend`, più `status: {catalogSource, catalogUpdated, lbFetchedAt}`), commit.

### Task 5: Catalogo vero e strumento per aggiornarlo

**Files:**
- Create: `strumenti/costruisci-catalogo.mjs`, `strumenti/controlla-catalogo.mjs`, `strumenti/fonti.md`, `data/catalogo.json` (sostituisce quello di prova)

**Interfaces:**
- Consumes: `validateCatalog` (Task 3), formato `LbRow` (Task 3).
- Produces: `npm run catalogo:abbina` → `strumenti/abbinamenti-proposti.json` (per ogni riga llama.cpp della classifica: repository GGUF candidati su Hugging Face che contengono un file con quella quantizzazione, preferendo `unsloth/`, poi l'organizzazione ufficiale, poi `bartowski/`; con dimensioni dei file lette dall'API `?blobs=true`); `npm run catalogo:controlla` → per ogni variante: repository esistente, file (o cartella) esistente, `fileGb` entro il 10% del peso reale, schema valido; esce con codice ≠ 0 se qualcosa non torna.

- [ ] **Step 1:** scrivi i due strumenti e prova `catalogo:abbina` sui dati veri.
- [ ] **Step 2:** compila `data/catalogo.json` reale con ricerche sul web e sull'API di Hugging Face. Per ogni categoria modelli che coprono budget da ~3 GB fino a 64+ GB (almeno 5 modelli per categoria di testo, 4 per immagini, video e voce). Regole: punteggi solo da classifiche pubbliche citate in `scoreSource` (agenti: Local LLM Leaderboard tramite `lbKey`, più modelli piccoli con fonte pubblica; chat e visione: arene di preferenza umana o benchmark pubblicati; immagini e video: arene text-to-image / text-to-video; voce: Open ASR Leaderboard, arene TTS), mai download o «mi piace»; un modello senza punteggio pubblico non entra; memoria per immagini/video/voce dal valore pubblicato, altrimenti `fileGb × 1.2 + 1` con `estimate: true`; per le categorie di testo `minVramGb`/`minUnifiedGb` = `fileGb + 1.5` (contesto 8k) se non c'è la classifica, `estimate: true`. Scrivi in `strumenti/fonti.md` la fonte di ogni punteggio con data.
- [ ] **Step 3:** `npm run catalogo:controlla` → codice 0; `npx vitest run` → PASS; commit.

### Task 6: Interfaccia

**Files:**
- Create: `src/renderer/views/pc.js`, `src/renderer/views/advice.js`, `src/renderer/views/model.js`, `src/renderer/views/all.js`, `src/renderer/views/settings.js`, `src/renderer/format.js`, `tests/renderer/*.test.js`
- Modify: `src/renderer/app.js`, `src/renderer/styles.css`, `src/renderer/locales/{it,en}.json`, `src/main/fake.js` (dati finti realistici per tutte le categorie)

**Interfaces:**
- Consumes: `window.xa.getProfile()`, `window.xa.getData()` (Task 4).

- [ ] **Step 1: test** (jsdom) delle viste con dati finti: «Il tuo PC» mostra processore, RAM, scheda video con VRAM, e la «memoria per i modelli» con il suo tipo (`t('budget.gpu'|'budget.unified'|'budget.ram')`); con `hw.vramUnknown` compare l'avviso; «Consigli» mostra per ogni categoria il migliore in grande con esito, punteggio e fonte, più due alternative; `reason: 'none'` → `t('advice.none')` con una frase che spiega perché (memoria insufficiente); `isNew` → etichetta «Nuovo in classifica» e pulsante «Cerca su Hugging Face»; dettaglio: memoria richiesta contro la tua, file da scaricare con «Copia nome file», dimensione contro spazio libero, licenza e uso commerciale, download e «mi piace» di Hugging Face solo come informazione, «Apri su Hugging Face»; «Tutti i modelli» con filtro «solo quelli che ci stanno» attivo di default; riga di stato «Dati aggiornati al …» / «Offline: catalogo del …»; stima → la parola «stima» accanto al valore.
- [ ] **Step 2:** implementa le viste. Layout: barra laterale con logo e voci (Consigli, Tutti i modelli, Il tuo PC, Impostazioni); in alto nei Consigli una fascia «Il tuo PC in breve»; le sei categorie in una griglia di riquadri, il migliore con bordo rosso `#C1272D`. Impostazioni: lingua, «Leggi la licenza», versione, avviso nuova versione (come Monitor), pulsante «Aggiorna i dati».
- [ ] **Step 3:** `npx vitest run` e `npm run test:e2e` → PASS; avvia con `XA_FAKE_DATA=1 npm start`, fai le schermate delle quattro viste con Playwright in `docs/schermate/` e guardale: niente testo tagliato, niente sovrapposizioni, a 1100×720 e 1440×900. Commit.

### Task 7: Pacchetti, licenza, documentazione

**Files:**
- Create: `LICENZA.txt`, `THIRD-PARTY-NOTICES.txt`, `.github/workflows/build.yml`, `scripts/check-dist.mjs`, `README.md`, `README.en.md`, `docs/SVILUPPO.md`

- [ ] **Step 1:** `LICENZA.txt` adattata da `../Monitor/LICENZA.txt` (titolare «Xtreme Pc s.a.s. di Ferrero Carlo & C.», gratuita, niente modifiche) con in più: i modelli consigliati sono di terzi con le loro licenze, l'app non li distribuisce né li installa; i consigli sono stime basate su dati pubblici; la rete usata (elenco della sezione Rete). Note di terze parti per Electron, systeminformation, Archivo (OFL).
- [ ] **Step 2:** workflow «Pacchetti» come quello di Monitor senza geo, liste e helper: Windows `npm ci`, `npm test`, `npm run test:e2e`, `npm run dist:win`; Mac `npm ci`, `npm run dist:mac`; artefatti `release/Xtreme-AI-Advisor-*-win-x64.zip`, `…-win-x64-portable.exe`, `release/*.dmg`. `check-dist.mjs` ferma la build se manca `data/catalogo.json` o se `validateCatalog` fallisce.
- [ ] **Step 3:** README italiano e inglese con lo stesso schema dei README di Monitor (selettore lingua, download da `https://xtremepc.it/download/xtreme-ai-advisor/windows|mac` e `#xtreme-ai-advisor`, funzioni, schermate, requisiti, primo avvio non firmato, licenza, sezione sviluppatori), `docs/SVILUPPO.md` con come aggiornare il catalogo.
- [ ] **Step 4:** `npm run dist:mac` in locale → `.dmg` universale creato, `codesign --verify` ok; commit.

### Task 8: Pubblicazione (GitHub e sito)

**Files:**
- Modify (repo xtremepc.it): `app/Models/DownloadTool.php` (nuovo `seedXtremeAiAdvisor()` sul modello di `seedXtremeMonitor()`, `sort_order` 4, slug `xtreme-ai-advisor`), `ai-advisor/version.json`, `ai-advisor/catalogo.json`, `ai-advisor/.htaccess`, `ai-advisor/index.html` (copie di quelli in `monitor/`), file in `storage/download/xtreme-ai-advisor/`, icona della card.

- [ ] **Step 1:** controllo dati privati su tutta la storia (`git log -p | grep -nE '/Users/|\.local|@|password'` e lettura dei risultati); unione di `feat/xtreme-ai-advisor` in `main`; `npm test` sul risultato.
- [ ] **Step 2:** `gh repo create xtremepc/xtreme-ai-advisor --public --source . --push`, tag `v0.1.0`, push del tag; se il workflow non parte, `gh workflow run Pacchetti --ref v0.1.0`; attendi la build verde e scarica gli artefatti in `release/ci/`.
- [ ] **Step 3:** sito: seed, endpoint `ai-advisor/` (catalogo = copia di `data/catalogo.json`), file `.dl` e card come Monitor; prova sul sito locale (card visibile, download funzionanti, `ai-advisor/catalogo.json` 200 JSON); commit nel repo del sito.
- [ ] **Step 4:** chiedi all'autore di premere «Pubblica codice» (mai «Pubblica DB»); poi verifica la produzione con User-Agent `Mozilla/5.0 (compatible; verifica-bot/1.0)`: `/download` 200 con `id="xtreme-ai-advisor"`, `ai-advisor/version.json` e `ai-advisor/catalogo.json` 200 JSON, sha256 dei file scaricati uguale agli artefatti CI.
