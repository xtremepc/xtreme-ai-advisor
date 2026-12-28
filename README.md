<p align="center">
  <img src="build/icon.png" alt="Icona di Xtreme AI Advisor" width="112" height="112">
</p>

<h1 align="center">Xtreme AI Advisor</h1>

<p align="center">
  <strong>Legge l'hardware del tuo PC e ti dice qual è il miglior modello di intelligenza artificiale locale da usare.</strong><br>
  Per Windows e Mac, uno per ogni uso: agenti e codice, chat, visione, immagini, video, trascrizione e sintesi vocale.
</p>

**Italiano** | [English](README.en.md)

## Download

Programma gratuito, si scarica direttamente dal sito di Xtreme Pc:

| Sistema | Download |
| --- | --- |
| **Windows** 10/11 (64 bit) | [Scarica per Windows](https://xtremepc.it/download/xtreme-ai-advisor/windows) |
| **Mac** (Apple Silicon e Intel) | [Scarica per Mac](https://xtremepc.it/download/xtreme-ai-advisor/mac) |

Scheda del programma, con descrizione e licenza: [xtremepc.it/download#xtreme-ai-advisor](https://xtremepc.it/download#xtreme-ai-advisor).

![Consigli di Xtreme AI Advisor: il modello migliore per ogni uso, con il tuo PC in breve](docs/schermate/advice-1440x900.png)

*Le immagini mostrano il catalogo vero dell'app su un PC d'esempio (Intel Core i7, 32 GB di RAM, NVIDIA GeForce RTX 4070 con 12 GB).*

## Funzionalità

### Consigli
- Legge processore, RAM, scheda video (con la sua memoria) e, sul Mac, la memoria unificata.
- Per ogni uso indica **il modello migliore** per il tuo computer e **due alternative**: agenti e codice, chat e scrittura, visione e documenti, creazione di immagini, creazione di video, trascrizione vocale, sintesi vocale.
- Ogni modello ha un esito chiaro: **Ci sta**, **Funziona, ma più lento** o **Non adatto**, con la memoria che chiede.
- Se per un uso non c'è nessun modello adatto, lo dice e spiega perché: niente elenchi vuoti.
- Collegamento diretto alla scheda del modello su Hugging Face (da aprire o da copiare), con il nome esatto di ogni file da scaricare (anche i file accessori, come il proiettore `mmproj` dei modelli di visione, e tutte le parti dei file divisi), la quantizzazione, la dimensione e lo spazio libero sul disco.
- Creazione di immagini e video solo con una scheda grafica dedicata o un Mac con Apple Silicon: senza, l'app lo dice.

### Tutti i modelli
- L'elenco completo, per uso, con l'esito di ognuno sul tuo computer.
- I modelli appena entrati nella classifica pubblica che ci stanno vengono segnalati come «nuovi».

### Il tuo PC
- Il riepilogo di ciò che l'app ha letto: processore, RAM, scheda video e memoria disponibile per i modelli.
- I valori che il sistema non fornisce risultano «non disponibili»: mai numeri inventati. Niente da inserire a mano.

### Impostazioni e informazioni
- **Lingua:** come il sistema, italiano o inglese.
- **Dati:** la data dei dati in uso (aggiornati dal sito o, senza rete, il catalogo incluso) e il pulsante **Aggiorna i dati**, che scarica di nuovo il catalogo e la classifica.
- **Informazioni:** nome e versione dell'app, il pulsante **Leggi la licenza** (con i componenti di terzi) e il copyright.
- Quando esce una nuova versione, nelle informazioni compare l'avviso con il link per scaricarla da xtremepc.it.

### Come sceglie
- Il catalogo dei modelli viene dalle schede pubbliche di Hugging Face; per gli agenti e il codice si usa anche la classifica [OpenEvals Local LLM Leaderboard](https://huggingface.co/spaces/OpenEvals/local-llm-leaderboard), letta in tempo reale.
- Il modello consigliato è quello con il punteggio più alto tra quelli che ci stanno nella memoria del tuo PC (scheda video, memoria unificata del Mac, oppure metà della RAM). Gli altri vengono dopo.
- Sono **stime**: dipendono da dati pubblici e da regole semplici. Xtreme AI Advisor non installa e non scarica nessun modello: ti dà il link e il nome del file.

## Schermate

![Tutti i modelli di una categoria con l'esito sul tuo PC](docs/schermate/all-1440x900.png)
*Tutti i modelli, con l'esito sul tuo computer.*

![Scheda di un modello: memoria richiesta, file da scaricare, fonte del punteggio](docs/schermate/model-1440x900.png)
*La scheda di un modello: memoria richiesta, file da scaricare (con il file `mmproj` dei modelli di visione) e fonte del punteggio.*

![Il tuo PC: processore, RAM, scheda video e memoria per i modelli](docs/schermate/pc-1440x900.png)
*Il tuo PC, come l'app lo ha letto.*

![Impostazioni e informazioni: lingua, dati, versione e licenza](docs/schermate/settings-1440x900.png)
*Lingua, aggiornamento dei dati, versione e licenza.*

## Requisiti

- **Windows** 10 o 11, 64 bit. Non serve installare nulla: ZIP oppure un unico `.exe` portatile.
- **Mac** con Apple Silicon o Intel (un solo `.dmg` per entrambi).
- Una connessione a internet per aggiornare catalogo e classifica; senza, l'app usa l'ultimo catalogo che ha.

## Prima apertura

I programmi non sono firmati da uno sviluppatore certificato, quindi alla prima apertura il sistema chiede una conferma.

- **Windows:** SmartScreen può mostrare un avviso. Fai clic su **Ulteriori informazioni**, poi su **Esegui comunque**.
- **Mac:** la prima volta fai clic destro sull'app, poi **Apri**. Se non basta, vai in Impostazioni di Sistema, **Privacy e sicurezza** e scegli **Apri comunque**.

## Privacy

Nessuna telemetria e nessun dato del computer lascia il computer: l'hardware si legge e si valuta solo in locale. L'app fa soltanto richieste in lettura (GET) a `https://xtremepc.it/ai-advisor/version.json` e `catalogo.json`, ai file della classifica OpenEvals su Hugging Face e all'API pubblica `https://huggingface.co/api/models/<modello>` per controllare che la scheda di un modello esista ancora. Nessun account, nessuna chiave.

## Licenza

Programma gratuito, vedi [LICENZA.txt](LICENZA.txt). Componenti di terzi: [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt).
I modelli consigliati appartengono ai rispettivi autori, con le loro licenze.

© 2026 Xtreme Pc s.a.s. di Ferrero Carlo & C.

## Per sviluppatori

Serve Node.js 22.

```sh
npm ci
npm start            # avvio in sviluppo
npm test             # test unitari
npm run test:e2e     # test di fumo con dati finti
npm run dist:mac     # .dmg in release/ (solo su Mac)
npm run dist:win     # zip e portable in release/ (solo su Windows)
```

Dettagli su costruzione e su come aggiornare il catalogo dei modelli: [docs/SVILUPPO.md](docs/SVILUPPO.md).
