# Consigliere di modelli IA locali: progetto (design)

Data: 28/12/2026. Cartella del progetto: `~/Documents/PROGETTI-VibeCoding/tools/AIAdvisor`. Nome dell'app:
**Xtreme AI Advisor** (approvato dall'autore).

## Intento

Un programma desktop che **controlla l'hardware del computer** e dice **quale modello di
intelligenza artificiale locale è il migliore per quel computer**, diviso per tipo di uso
(agenti e codice, chat, creazione immagini, creazione video, ecc.). Per ogni modello dà il
**link alla pagina Hugging Face** da cui scaricarlo. Non installa niente: la scelta del
programma con cui usarlo (LM Studio, Unsloth Studio, Strata, ComfyUI…) resta all'utente.

Il valore è la risposta secca: «con il tuo PC, per scrivere codice il migliore è X; per creare
immagini è Y». Lo usano l'autore (tecnico di Xtreme PC) con i suoi clienti, e chiunque lo
scarichi dal sito xtremepc.it. Molti utenti non sono tecnici: l'app parla semplice, e i
numeri (memoria, punteggi, quantizzazione) stanno un clic più in là.

## Obiettivi

- Gira su **Windows 10/11 x64** (portable .exe + ZIP) e **Mac** (macOS 12+, .dmg universale),
  con l'interfaccia Electron curata come Xtreme Radio e Xtreme Monitor.
- **Il tuo PC**: legge e mostra processore, RAM, scheda/e video con la loro memoria, memoria
  unificata sui Mac Apple Silicon, spazio libero su disco, sistema operativo.
- **Il migliore per te**, per ogni categoria: un modello consigliato in evidenza + due
  alternative, ciascuno con: perché è il migliore (punteggio, velocità se nota), memoria che
  chiede contro memoria che hai, dimensione del file contro spazio libero, licenza, link
  «Apri su Hugging Face» e «Copia link».
- **Tutti i modelli** di una categoria, filtrabili su «solo quelli che ci stanno».
- **Fonte dei dati mista (scelta dall'autore: approccio C)**: catalogo curato pubblicato su
  xtremepc.it come base, più dati in tempo reale dalla Local LLM Leaderboard e da Hugging Face.
- Italiano e inglese (lingua del sistema, cambiabile), avviso di nuova versione con link al
  sito, licenza come le altre app, pubblicazione su GitHub e sul sito xtremepc.it/download.

## Fuori dallo scopo (prima versione)

- **Installare o scaricare modelli**, o configurare LM Studio, Unsloth Studio, Strata, ComfyUI
  (deciso dall'autore: basta il link). L'app può solo nominare con quali programmi si usa un
  modello, come informazione.
- Provare davvero il modello sul PC (benchmark locali).
- Elenco «di tendenza su Hugging Face» con modelli non presenti nel catalogo (vedi Rimandi).
- Linux, firma del codice, aggiornamento automatico, installer Windows.
- Invio di dati dell'utente fuori dal computer.

## Anti-obiettivi

- **Consigliare un modello che non ci sta** o che non parte: peggio che non consigliare
  niente. Nel dubbio, la stima di memoria è prudente.
- **Link sbagliati o morti**: ogni link del catalogo punta a un repository Hugging Face
  verificato; i link costruiti al volo sono solo ricerche, e lo dicono.
- **Valori inventati**: se la memoria della scheda video non si legge, si scrive «non
  rilevata» e si consiglia in base alla sola RAM, mai un numero finto. Un punteggio che non c'è
  resta vuoto, non stimato.
- **App rotta perché la classifica è cambiata**: la classifica è un'anteprima (v0.1) e il suo
  formato può cambiare. Se i dati in tempo reale mancano o non si leggono, l'app usa il catalogo
  e lo segnala con discrezione.
- Mandare l'hardware dell'utente a qualcuno: le richieste sono solo letture pubbliche (GET) a
  xtremepc.it e huggingface.co, senza dati del PC.

## Vincoli

- Stack e distribuzione come Xtreme Monitor: Electron, electron-builder, build su GitHub
  Actions (Windows e Mac), **non firmato** (SmartScreen su Windows, sblocco da Privacy e
  sicurezza su Mac, firma ad hoc), `systeminformation` per l'hardware.
- Sito: endpoint dell'app in una cartella del repo xtremepc.it (come `monitor/` e `radio/`,
  con `.htaccess` che sblocca i `.json`): `version.json` e `catalogo.json`. Si pubblica con
  «Pubblica codice»; la riga Download si inserisce con il seed in codice, **mai «Pubblica DB»**.
- Repository GitHub nell'organizzazione xtremepc; dato che gli altri quattro sono pubblici,
  nessun dato privato (email, percorsi /Users/, host interni) nei file e nei commit.
- Grafica: logo XTREMELAB, accento rosso #C1272D (l'autore non vuole l'arancio), nella stessa
  famiglia visiva di Xtreme Monitor (alluminio chiaro, pannelli, carattere Archivo). L'autore ha chiesto di
  procedere fino alla pubblicazione senza fermarsi: niente giro di proposte grafiche.
- Licenza: adattata da quella di Xtreme Monitor, titolare «Xtreme Pc s.a.s. di Ferrero Carlo
  & C.». In più dice che i modelli sono di terzi, con le loro licenze, e che i consigli sono
  stime.

## Approcci considerati (fonte dei dati)

- **A) Solo catalogo curato su xtremepc.it.** Affidabile, copre tutto, ma invecchia.
- **B) Tutto in tempo reale** da classifica e Hugging Face. Sempre aggiornato, ma per immagini,
  video, chat e PC piccoli si basa sui soli download, e un cambio di formato della classifica
  rompe l'app.
- **C) Misto — scelto dall'autore.** Il catalogo fa da base (categorie, link verificati, PC
  piccoli, punteggi curati); la classifica in tempo reale aggiorna voti e posizioni di agenti e
  codice; Hugging Face aggiunge download, «mi piace», data di aggiornamento. Ogni fonte in tempo
  reale è facoltativa.

## Le fonti dei dati

### 1. Catalogo curato (`https://xtremepc.it/<cartella>/catalogo.json`)

Preparato con uno script nel repo dell'app (`strumenti/`) che legge classifica e Hugging Face,
poi rivisto a mano. Una copia è dentro l'app (funziona anche offline al primo avvio); l'ultima
versione scaricata resta in cache nella cartella dati dell'app. Contenuto (forma indicativa,
lo schema esatto è del costruttore):

- `versione_schema`, `aggiornato` (data), elenco `categorie` (id, nome it/en, descrizione).
- `modelli`: id, nome, categoria/e, `hf_repo` (es. `unsloth/…-GGUF`), licenza e uso
  commerciale sì/no, programmi con cui si usa (solo testo), nota it/en, e `varianti`: per ogni
  quantizzazione nome, file o schema dei file, `file_gb`, memoria minima per scheda video,
  per memoria unificata e per sola RAM, punteggio con la sua fonte, chiave della classifica
  (se c'è) per l'abbinamento ai dati in tempo reale.

### 2. Local LLM Leaderboard (OpenEvals, Space statico su Hugging Face)

File pubblici letti direttamente: `results.json` (per variante: `file_gb`, `min_vram_gb`,
`min_unified_gb`, `pass_rate`, motore), `index.json` (classifica: `rank`, `index` =
media di DeepSWE e Terminal-Bench 2.1, `status`), `speed.json` (`tok_s`). Copre **solo agenti e
codice**, solo modelli da circa 9 GB di memoria in su, e **non dà i link** ai file: l'abbinamento
riga → repository Hugging Face sta nel catalogo (`chiave della classifica`). Le righe del motore
«API» non sono modelli locali e si scartano.

Righe nuove in classifica senza abbinamento nel catalogo: si mostrano in «Agenti e codice» come
«Nuovo in classifica», con punteggio e memoria della classifica e un link a una **ricerca**
Hugging Face del modello base (non a un file), dichiarato come tale.

### 3. API di Hugging Face

`/api/models/<repo>` per download, «mi piace», ultimo aggiornamento, e per controllare che il
repository esista ancora (se sparisce, il modello si nasconde). Nessun token, nessun accesso.

## Come si sceglie «il migliore»

1. **Memoria disponibile per i modelli** (calcolata dall'hardware):
   - scheda video dedicata NVIDIA/AMD/Intel Arc: la sua memoria video (la più grande se ce
     ne sono più; più schede sommate non si contano nella prima versione);
   - Mac Apple Silicon: memoria unificata × circa 0,75 (macOS ne riserva una parte al sistema);
   - nessuna scheda adatta (grafica integrata Intel/AMD, Mac Intel): la RAM, meno una parte per
     il sistema.
2. **Tre esiti per variante**: «Ci sta» (entra nella memoria della scheda/unificata con
   margine), «Funziona, ma più lento» (solo testo: entra sommando memoria video e RAM, con parte
   del modello sul processore), «Non adatto». Più il controllo dello spazio su disco: se il file
   non ci sta, si avvisa, ma il modello resta consigliabile.
3. **Classifica** in ogni categoria: tra le varianti che «ci stanno», vince il punteggio più
   alto (classifica in tempo reale per agenti e codice, altrimenti il punteggio del catalogo).
   A parità, la variante più leggera. «Funziona, ma più lento» entra solo se nessuna variante
   «ci sta». Per ogni modello si consiglia una sola variante: la migliore che ci sta.

Le soglie esatte del margine e della riserva di sistema sono del costruttore, prudenti, e
coperte da test.

## Categorie (prima versione)

Accettate dall'autore:

1. **Agenti e codice**: classifica in tempo reale + catalogo per i PC piccoli.
2. **Chat e scrittura**: assistente generico, testi, traduzioni.
3. **Visione**: modelli che leggono immagini e documenti.
4. **Creazione immagini**.
5. **Creazione video**.
6. **Voce**: trascrizione (da voce a testo) e sintesi vocale.

Per le categorie 2–6 il catalogo è l'unica fonte di punteggi; i download di Hugging Face si
mostrano come informazione, non decidono la classifica.

## Interfaccia (da definire con le proposte grafiche)

- **Il tuo PC**: riassunto dell'hardware, con la «memoria per i modelli» in evidenza.
- **Consigli**: per ogni categoria il modello migliore in grande + due alternative.
- **Dettaglio modello**: perché lo consigliamo, memoria richiesta contro la tua, file e spazio,
  licenza, fonte del punteggio e data dei dati, «Apri su Hugging Face», «Copia link».
- **Tutti i modelli** per categoria, con filtro.
- Una riga discreta sullo stato dei dati: «Dati aggiornati al …» oppure «Offline: catalogo
  del …».

## Decisioni prese dopo la verifica del costruttore (scelte mie, correggibili)

1. **Punteggi delle categorie 2–6.** Vengono da classifiche pubbliche, scritte nel catalogo
   con fonte e data, mai da download o «mi piace»: chat e visione dalle classifiche di
   preferenza umana (arene) e dai benchmark pubblicati; immagini e video dalle arene
   text-to-image / text-to-video; voce dalla Open ASR Leaderboard (trascrizione) e dalle arene
   TTS. Il catalogo lo prepara lo script e lo rivedo io a ogni aggiornamento. Memoria richiesta
   dei modelli di immagini e video: il valore pubblicato dall'autore del modello o dal programma
   di riferimento; se manca, peso dei file × 1,2 più una quota fissa, segnato come «stima».
   Un modello senza punteggio pubblico non entra in classifica.
2. **Abbinamento con la classifica.** Per riga della classifica vale `key` (in `index.json` e
   `speed.json`); `results.json` si abbina tramite il campo `model` uguale a quello di
   `index.json`. Si tengono solo le righe con motore `llama.cpp` (file GGUF, quelli che si usano
   con LM Studio, Unsloth Studio e Strata); si scartano API, vLLM, TabbyAPI, fermion, oMLX e le
   righe senza `file_gb` o memoria minima. Se uno stesso file compare con più impostazioni
   (sforzo di ragionamento, harness), conta la riga in classifica con `index` più alto. La
   memoria minima della classifica si usa così com'è: include un contesto lungo da agente, quindi
   è già prudente. Schema controllato: se mancano i campi attesi, i dati in tempo reale si
   ignorano.
3. **Indirizzi.** `https://huggingface.co/spaces/OpenEvals/local-llm-leaderboard/resolve/main/`
   + `index.json`, `results.json`, `speed.json`. Aggiornamento all'avvio e al massimo ogni 6 ore,
   con cache.
4. **Link.** «Apri su Hugging Face» porta alla pagina del repository; accanto c'è il nome esatto
   del file (o della cartella, per i file divisi in parti) da scaricare, con «Copia nome file».
   Lo script di controllo verifica che repository e file esistano.
5. **Hardware.** Laptop con grafica integrata e scheda dedicata: conta la dedicata. Memoria
   video: si legge con più metodi in cascata (nvidia-smi per NVIDIA; su Windows il valore a 64 bit
   del registro della scheda video, `HardwareInformation.qwMemorySize`, per AMD e Intel, perché
   WMI si ferma a 4 GB; poi systeminformation). Se nessuno riesce, si consiglia per la sola RAM
   (prudente) con un avviso. **Nessun inserimento a mano** (deciso dall'autore: l'app deve
   funzionare da sola). Mac Apple Silicon: memoria utilizzabile = 2/3 della memoria unificata fino a
   36 GB, 3/4 oltre (i limiti predefiniti di macOS), meno 2 GB per il sistema.
6. **Due scale di punteggio in «Agenti e codice».** I modelli della classifica si ordinano per
   `index`; i modelli piccoli del catalogo (senza voto in classifica) compaiono solo se nessun
   modello della classifica ci sta, ordinati per il punteggio del catalogo. Le due scale non si
   mescolano mai in una sola lista.
7. **Mac.** Un solo .dmg universale, come Xtreme Monitor.

## Lasciato al costruttore

Schema esatto del catalogo; come leggere la memoria video quando systeminformation non la dà
(per esempio nvidia-smi su NVIDIA, e il valore di sistema per AMD su Windows); soglie e
margini; durata della cache e intervalli di aggiornamento; struttura del codice e test.

## Rimandi (dopo la prima versione)

- Sezione «Di tendenza su Hugging Face» con stima di memoria dal peso dei file.
- Più schede video sommate; Linux.

## Decisioni dell'autore (28/12/2026)

- Nome **Xtreme AI Advisor**; categorie accettate.
- Niente «Simula un altro PC» e niente inserimento manuale di scheda video o RAM.
- A lavoro finito: pubblicare su GitHub (organizzazione xtremepc) e sul sito xtremepc.it/download
  come le altre app.
