# Xtreme AI Advisor: note per sviluppatori

Note tecniche su costruzione e sul catalogo dei modelli. La presentazione del programma è nel [README](../README.md).

## Costruire l'app

Serve Node.js 22.

```sh
npm ci
npm run dist:mac   # .dmg in release/ (solo su Mac)
npm run dist:win   # zip e portable in release/ (solo su Windows)
```

Prima di costruire, `scripts/check-dist.mjs` (`predist:mac` e `predist:win`) ferma la build se manca
`data/catalogo.json` o se `validateCatalog` (`src/shared/catalog-schema.js`) lo rifiuta, o se mancano `LICENZA.txt` e
`THIRD-PARTY-NOTICES.txt`.

- **Mac** (`npm run dist:mac`): `Xtreme-AI-Advisor-<versione>-mac-universal.dmg`, più `-mac-arm64.dmg` e `-mac-x64.dmg`.
  Nella finestra del .dmg ci sono l'app, il collegamento ad Applicazioni e `LICENZA.txt`.
- **Windows** (`npm run dist:win`, solo su Windows): `Xtreme-AI-Advisor-<versione>-win-x64.zip` e
  `-win-x64-portable.exe`. Nello zip `LICENZA.txt` e `THIRD-PARTY-NOTICES.txt` sono accanto all'exe.
- **GitHub Actions** (`.github/workflows/build.yml`): con un tag `v*` o a mano costruisce i pacchetti Windows
  (con test e test di fumo) e il .dmg del Mac.

I pacchetti non sono firmati: su Windows SmartScreen chiede «Ulteriori informazioni → Esegui comunque»; sul Mac
l'app ha una firma ad hoc e al primo avvio va sbloccata da Impostazioni di Sistema → Privacy e sicurezza → «Apri comunque».

Altri comandi: `npm start` (avvio in sviluppo), `npm test` (test unitari), `npm run test:e2e` (test di fumo con dati
finti, `XA_FAKE_DATA=1`), `npm run icon` (rigenera `build/icon.png`), `npm run schermate` (rigenera le immagini in
`docs/schermate/`, italiano e inglese, 1100×720 e 1440×900; per l'inglese `node scripts/schermate.mjs en`). Le
schermate usano `XA_SCREENSHOT=1`: un PC d'esempio con il catalogo vero incluso e nessuna rete. `XA_FAKE_DATA` e
`XA_SCREENSHOT` valgono solo nell'app non impacchettata.

## Aggiornare il catalogo dei modelli

Il catalogo è `data/catalogo.json`, controllato da `validateCatalog`. Le fonti dei punteggi e le regole di
compilazione sono in `strumenti/fonti.md`. Procedura:

1. `npm run catalogo:abbina`: legge la classifica OpenEvals e propone i repository GGUF con il peso dei file
   (scrive `strumenti/abbinamenti-proposti.json`, non nel repository).
2. Modifica `data/catalogo.json` a mano, rivedendo la proposta, e aggiorna il campo `updated` (AAAA-MM-GG).
3. `npm run catalogo:controlla`: controlla repository, file, pesi e schema; deve uscire con codice 0.
4. `npm test`.
5. Copia `data/catalogo.json` nella cartella del sito, in `ai-advisor/catalogo.json`, e aggiorna lì anche
   `ai-advisor/version.json` se esce una nuova versione del programma. L'app legge il catalogo dal sito (massimo ogni
   6 ore) e, se non lo raggiunge, usa la copia inclusa nel pacchetto.

Il catalogo incluso nel pacchetto è `data/catalogo.json` (`extraResources`): un catalogo nuovo entra nei pacchetti
costruiti dopo, quello sul sito raggiunge subito le app già installate.

## Rete

Solo richieste GET, timeout 8 s, con un limite di dimensione per risposta. Nessun dato del computer viene inviato.

- `https://xtremepc.it/ai-advisor/version.json` (4 KB) e `https://xtremepc.it/ai-advisor/catalogo.json` (2 MB);
- `https://huggingface.co/spaces/OpenEvals/local-llm-leaderboard/resolve/main/{index,results,speed}.json` (2 MB);
- `https://huggingface.co/api/models/<repo>` (512 KB).

`openExternal` apre solo pagine `https:` di `huggingface.co` e `xtremepc.it`.

## Note di terze parti

`THIRD-PARTY-NOTICES.txt` elenca licenze e attribuzioni: Electron, systeminformation (MIT) e il carattere Archivo
(OFL). Le licenze di Chromium sono in `LICENSES.chromium.html`, incluso da Electron. I modelli consigliati non sono
inclusi né installati: ognuno ha la licenza indicata dal suo autore su Hugging Face.
