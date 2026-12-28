# Fonti del catalogo (`data/catalogo.json`)

Catalogo del 28/12/2026. Ogni numero del catalogo viene da una fonte pubblica qui sotto o dall'API di
Hugging Face. Nessun punteggio da download o «mi piace».

## Come si aggiorna

1. `npm run catalogo:abbina`: legge la classifica OpenEvals (`index.json` + `results.json`) e, per ogni riga
   llama.cpp, propone i repository GGUF con un file di quella quantizzazione e il suo peso letto dall'API
   (`https://huggingface.co/api/models/<repo>?blobs=true`). Ordine: stessi byte della classifica; a parità il
   repository di chi ha fatto il file provato; poi `unsloth/`, l'organizzazione della riga, `bartowski/`.
   Scrive `strumenti/abbinamenti-proposti.json` (non nel repository): è una proposta da rivedere a mano.
2. Aggiorna `data/catalogo.json` a mano, con le regole qui sotto.
3. `npm run catalogo:controlla`: per ogni variante controlla repository, file (o cartella, o tutte le parti di un
   file spezzato), peso entro il 10% di quello reale, file accessori, schema, nomi «uncensored»/«abliterated»;
   confronta le varianti con `lbKey` con la classifica in tempo reale. Deve uscire con codice 0.

Unità: GB = 10⁹ byte per i pesi dei file (come la classifica).

## Punteggi: una fonte (una scala) per categoria

| Categoria | Fonte | Dove | Data dei dati | Verifica |
|---|---|---|---|---|
| agents | OpenEvals Local LLM Leaderboard, `index` = media di DeepSWE-113 e Terminal-Bench 2.1 (harness Pi) | https://huggingface.co/spaces/OpenEvals/local-llm-leaderboard (`resolve/main/index.json`, `results.json`) | file letti il 28/12/2026 | punteggi e memoria copiati dai file in tempo reale; `catalogo:controlla` li riconfronta |
| agents, modelli piccoli | BFCL-V4 dalla scheda ufficiale Qwen: Qwen3.5-9B 66.1, Qwen3.5-4B 50.3, Qwen3.5-2B 43.6 | https://huggingface.co/Qwen/Qwen3.5-9B , …/Qwen3.5-4B , …/Qwen3.5-2B | schede lette il 28/12/2026 | riletti dalle schede il 28/12/2026 |
| chat | LMArena Text Arena, categoria overall, Elo arrotondato all'intero | dataset `lmarena-ai/leaderboard-dataset`, config `text`, split `latest` (https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset) | pubblicazione 24/12/2026 | tutti i valori riletti dal parquet ufficiale il 28/12/2026 |
| vision | LMArena Vision Arena, overall, Elo arrotondato | stesso dataset, config `vision` | pubblicazione 23/12/2026 | tutti i valori riletti dal parquet il 28/12/2026 |
| image | Artificial Analysis Image Arena, text to image (Elo) | https://artificialanalysis.ai/image/leaderboard/text-to-image | letto il 28/12/2026 (la pagina non indica una data) | tutti i valori riletti dalla tabella nell'HTML della pagina il 28/12/2026 |
| video | Artificial Analysis Video Arena, text to video (Elo) | https://artificialanalysis.ai/video/leaderboard/text-to-video | letto il 28/12/2026 | tutti i valori riletti dall'HTML della pagina il 28/12/2026 |
| stt | Open ASR Leaderboard (hf-audio), WER medio inglese short-form, versione 23-12-2026; punteggio = 100 − WER (più alto = meglio) | https://huggingface.co/spaces/hf-audio/open_asr_leaderboard | versione 23/12/2026 | letto dall'endpoint pubblico della Space il 28/12/2026 (non riletto) |
| tts | Artificial Analysis Speech Arena, text to speech (Elo) | https://artificialanalysis.ai/text-to-speech/leaderboard | letto il 28/12/2026 | tutti i valori riletti dall'HTML della pagina il 28/12/2026 |

Le scale non si confrontano tra categorie. `baseModel` raggruppa i repository dello stesso modello di base (per
agents è il `base_model` della classifica: anche le derivate come ThinkingCap o Swift stanno sotto Qwen4-35B-A3B):
l'app mostra ogni modello di base una volta, con la sua variante migliore. Le varianti NVFP4 valgono solo con una
scheda NVIDIA. In agents l'app tiene separati i modelli con `lbKey` (indice della
classifica, anche quando la classifica non risponde: vale l'indice copiato nel catalogo) e i modelli piccoli BFCL.

### Valori per modello

- **chat (Elo)**: Gemma 4 31B 1443 (1443.13), Qwen3.8-27B 1438 (1437.91), Gemma 4 26B A4B 1435 (1434.71),
  Qwen3.5-122B-A10B 1418 (1417.72), gpt-oss-120b 1366 (1365.65), Inkling 2 Mini 1346 (1346.11), Gemma 3 12B IT 1334
  (1334.21), Granite 4.2 8B 1320 (1319.70), Gemma 3n E4B IT 1306 (1305.62), Granite 4.2 3B 1294 (1293.83),
  Gemma 3 4B IT 1291 (1290.80), gpt-oss-20b 1288 (1287.70).
- **vision (Elo)**: Gemma 4 31B 1279, Qwen3.8-27B 1276, Gemma 4 26B A4B 1259, Qwen3.5-122B-A10B 1244,
  Qwen3.5-27B 1239, Inkling 2 Mini 1181, Gemma 3 27B IT 1164, Qwen2-VL-7B-Instruct 990, Phi-3.5 Vision Instruct 851.
- **image (Elo)**: H3-Image 1064, Qwen-Image-2.1 1046, FLUX 3 Image Klein 1037, FLUX.2 [klein] 9B 929,
  FLUX.2 [klein] 4B 835.
- **video (Elo)**: LTX-2.5 Pro 931, LTX-2.3 Pro 878.
- **stt (100 − WER)**: Cohere Transcribe 2.0 95.03 (WER 4.97), Cohere Transcribe 2.0 Nano 94.23 (5.77),
  Nemotron 3.5 Transcribe 30B A4B FP8 93.88 (6.12; la bozza diceva 93.87 per un errore di arrotondamento),
  Qwen3-ASR-1.7B-hf 93.85 (6.15), Parakeet TDT 0.6B v3 92.96 (7.04), Whisper large-v3-turbo 91.25 (8.75).
- **tts (Elo)**: Ming-3.0-tts 1175, Phonon 31M (English) 1107, Voxtral TTS 1096, Kokoro 82M v1.0 1062.

### Avvertenze

- Un punteggio d'arena vale per il modello, non per la quantizzazione: tutte le varianti di un modello hanno lo
  stesso punteggio (fuori da agents, dove ogni file ha il suo indice).
- Qwen3.8-27B compare due volte nella Text Arena (1442.78 con 559 voti, 1437.91 con 40955): si usa la riga con più voti.
- LTX: Artificial Analysis elenca «Pro» e «Fast» per LTX-2.5 (931 e 933) e LTX-2.3 (878 e 828), tutte collegate al
  repository Lightricks. I file del catalogo sono i checkpoint «dev» completi: si usa la riga «Pro» (ipotesi:
  Pro = modello completo, Fast = distillato).
- STT: il punteggio è del checkpoint ufficiale; il catalogo elenca solo quel formato (safetensors).
- MiniMax H3 Image: il punteggio (riga «H3-Image» di Artificial Analysis) è del modello completo; il catalogo
  collega le GGUF «pruned» di unsloth, quantizzate e potate (la scheda misura la differenza con LPIPS).
- Nemotron 3.5 Transcribe: `fileGb` (32,29) è la somma delle 4 parti `model-0000N-of-00004.safetensors`; il
  checkpoint completo ne ha altre tre (`perception`, `model-mtp-fp8`, `model-ctc-bf16`, in tutto 34,67 GB, la
  «Checkpoint Size» della Open ASR Leaderboard) e la memoria stimata usa quella: 34,67 × 1,2 + 1 = 42,6 GB.
- Qwen3.5-2B ha il valore BFCL-V4 in una tabella diversa da quella di 9B e 4B (confronti diversi nella scheda).

## Memoria richiesta

- **agents con `lbKey`**: `min_vram_gb` e `min_unified_gb` della classifica, come pubblicati (`estimate: false`),
  anche quando sembrano strani (Nanbeige4.3-3B: 51–53 GB con file da 2,8–4,4 GB).
- **testo senza classifica** (chat, vision): `fileGb + 1,5` (contesto 8k), arrotondato a 0,1; per vision si
  aggiunge il file `mmproj` (proiettore delle immagini) dello stesso repository; `estimate: true`.
- **modelli piccoli di agents senza classifica** (Qwen3.5 9B, 4B, 2B): `fileGb + 3,0` (contesto 32k, quello che
  serve a un agente con strumenti e file lunghi), arrotondato a 0,1; `estimate: true`.
- **image, video, stt, tts**: valore pubblicato se c'è, altrimenti `fileGb × 1,2 + 1` con `estimate: true`. Valori
  pubblicati: MiniMax-H3-Image GGUF, picco di VRAM a 1024×1024 dalla scheda `unsloth/MiniMax-H3-Image-GGUF`
  (Q2_K 9,4 GiB, UD-Q4_K_XL 14,8 GiB, Q8_0 23,0 GiB; sono GiB, come la VRAM letta dall'app); Voxtral-4B-TTS-2603
  «una GPU con almeno 16 GB» dalla scheda ufficiale.
- Per immagini e video la stima conta solo il file del modello: text encoder e VAE si scaricano a parte (la nota
  del modello lo dice). Per MiniMax-H3-Image la scheda dice che il text encoder gira prima e può stare in RAM
  (`--offload-to-cpu`).

- Le categorie image e video hanno `needsGpu: true`: senza scheda dedicata e senza Apple Silicon (memoria di sola
  RAM) l'app non le consiglia e spiega che serve una scheda grafica. stt e tts restano possibili sulla RAM.

## App indicate (`apps`)

- GGUF di testo e visione: LM Studio, Unsloth Studio. Strata non si elenca.
- Immagini e video, solo dove documentato: ComfyUI dove la scheda del GGUF lo spiega (FLUX.2 klein 4B e 9B,
  LTX-2.5, LTX-2.3); Unsloth Studio dove la scheda lo cita (MiniMax-H3-Image, LTX-2.5); Draw Things dove esiste il
  repository ufficiale `drawthingsai/<modello>` (flux-3-image-klein, Qwen-Image-2.1, MiniMax-H3-Image; verificato
  con l'API il 28/12/2026).
- Draw Things esiste solo per Mac (e iPhone/iPad): fuori dal Mac la scheda del modello lo scrive accanto al nome,
  «Draw Things (solo Mac)». Per flux-3-image-klein e Qwen-Image-2.1 le schede GGUF di unsloth non citano ComfyUI
  (controllato il 29/12/2026): ComfyUI non si aggiunge finché la scheda non lo documenta.
- Voce (stt, tts): `apps` vuoto, perché nessuna app per l'utente finale è documentata per questi modelli (l'app
  allora non mostra la riga). Le schede ufficiali indicano solo librerie per sviluppatori: Cohere Transcribe 2.0 e
  Nano (Transformers, vLLM), Qwen3-ASR (Transformers), Parakeet (NVIDIA NeMo, Transformers), Whisper large-v3-turbo
  (Transformers), Nemotron 3.5 Transcribe (NeMo, Transformers, vLLM), Ming 3.0 TTS (Transformers), Phonon (`ptts`),
  Voxtral TTS (vLLM / vllm-omni), Kokoro (`kokoro`).

## Licenze

`license` = `cardData.license` dell'API (se `other`, `license_name`). `commercial`: `true` solo per apache-2.0, mit,
cc-by-4.0; `false` per licenze dichiaratamente non commerciali (cc-by-nc-4.0, flux-non-commercial-license);
`null` per tutte le altre (gemma, qwen-research, qwen-community, community di MiniMax e LTX, openmdw,
mistral-5-ecosystem, flux-kommunity): l'app invita a leggere la licenza.

## Esclusi

| Modello o variante | Perché |
|---|---|
| AtomicChat/Muse-Glimmer-1.5-30B-Uncensored-GGUF | nome «Uncensored» |
| SC117/Qwen4-35B-A3B-abliterated-UD-GGUF | nome «abliterated» |
| nokeepai/Qwen4-35B-A3B-Unbound-GGUF | la scheda lo dichiara «uncensored» (la riga della classifica non ha la parola nel nome e può comparire tra i «nuovi», mai consigliata) |
| ISTA-DASLab/DeepSeek-V4.1-Flash-1214-GSQ-RCO-GGUF, ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF | ogni variante richiede un file accessorio (Engram / ngram BF16) contato nel `file_gb` della classifica |
| unsloth/Qwen4-35B-A3B-GGUF UD-Q4_K_XL e UD-IQ1_S | il file attuale pesa più di quello provato in classifica (36,62 contro 36,24 GB; 21,89 contro 21,27 GB): non è lo stesso file |
| LiquidAI/LFM3-1.7B-GGUF | indice agentico 2,35–5,7 su 100: sarebbe risultato «il migliore» su ogni scheda da 10–13 GB, sopra modelli piccoli molto più capaci (BFCL). La riga resta tra i «nuovi» della classifica, mai consigliata |
| openbmb/MiniCPM-V-2_6-gguf | nessuna licenza dichiarata su Hugging Face |
| Pika-Labs/Pika-H3-Flex | nessun requisito di VRAM pubblicato trovato |
| unsloth/MiniMax-H3-GGUF (video) | ogni variante richiede un file accessorio (text encoder Qwen3-VL 32B) |
| fishaudio/s2-pro, fishaudio/drama-3 | richiedono un file accessorio (`codec.pth`) |
| MiniMaxAI/MiniMax-H3-Image BF16 | altro repository, con text encoder da 66,7 GB |
| varianti GGUF di Parakeet e Phonon | nessuna app documentata per quel formato; il punteggio è del checkpoint ufficiale |

## Lacune note

- vision: la variante più leggera chiede 5,9 GB (Qwen2-VL-7B Q2_K + mmproj): un PC con budget di 4 GB non riceve un
  consiglio in visione. Le VLM piccole recenti non sono nella Vision Arena.
- video: 2 modelli (10,9–51,4 GB). Nella Video Arena di Artificial Analysis gli altri modelli aperti sono MiniMax H3
  (file accessorio), Pika H3 Flex (memoria non pubblicata) e Hyperflow H3 (solo un LoRA).
- image fino a 23 GB, tts fino a 16 GB: non ci sono varianti ammesse più grandi.
