<p align="center">
  <img src="build/icon.png" alt="Xtreme AI Advisor icon" width="112" height="112">
</p>

<h1 align="center">Xtreme AI Advisor</h1>

<p align="center">
  <strong>Reads your PC's hardware and tells you which local AI model is best to run on it.</strong><br>
  For Windows and Mac, one pick per use: agents and coding, chat, vision, images, video, speech-to-text and text-to-speech.
</p>

[Italiano](README.md) | **English**

## Download

Free program, downloaded directly from the Xtreme Pc website (pages in Italian):

| System | Download |
| --- | --- |
| **Windows** 10/11 (64-bit) | [Download for Windows](https://xtremepc.it/download/xtreme-ai-advisor/windows) |
| **Mac** (Apple Silicon and Intel) | [Download for Mac](https://xtremepc.it/download/xtreme-ai-advisor/mac) |

Program page, with description and licence: [xtremepc.it/download#xtreme-ai-advisor](https://xtremepc.it/download#xtreme-ai-advisor) (page in Italian).

![Xtreme AI Advisor recommendations: the best model for each use, with your PC at a glance](docs/schermate/advice-1440x900-en.png)

*The screenshots show the app's real catalogue on a sample PC (Intel Core i7, 32 GB of RAM, NVIDIA GeForce RTX 4070 with 12 GB).*

## Features

### Recommendations
- Reads the processor, RAM, graphics card (with its memory) and, on a Mac, the unified memory.
- For each use it names **the best model** for your computer and **two alternatives**: agents and coding, chat and writing, vision and documents, image creation, video creation, speech-to-text, text-to-speech.
- Every model gets a clear verdict: **Fits**, **Works, but slower** or **Not suitable**, with the memory it needs.
- If no model suits a use, it says so and explains why: no empty lists.
- A direct link to the model page on Hugging Face (to open or copy), with the exact name of every file to download (including accessory files, such as the `mmproj` projector of vision models, and all the parts of split files), the quantisation, the size and the free disk space.
- Image and video creation only with a dedicated graphics card or a Mac with Apple Silicon: without one, the app says so.

### All models
- The complete list, by use, with each model's verdict on your computer.
- Models that have just entered the public leaderboard and fit your PC are flagged as "new".

### Your PC
- A summary of what the app read: processor, RAM, graphics card and memory available for models.
- Values the system does not provide show as "not available": never invented numbers. Nothing to enter by hand.

### Settings and about
- **Language:** same as the system, Italian or English.
- **Data:** the date of the data in use (updated from the website or, offline, the bundled catalogue) and the **Update data** button, which downloads the catalogue and the leaderboard again.
- **About:** app name and version, the **Read the licence** button (including third-party components) and the copyright.
- When a new version is out, the about section shows a notice with a link to download it from xtremepc.it.

### How it chooses
- The model catalogue comes from public Hugging Face pages; for agents and coding it also uses the [OpenEvals Local LLM Leaderboard](https://huggingface.co/spaces/OpenEvals/local-llm-leaderboard), read live.
- The recommended model is the one with the highest score among those that fit in your PC's memory (graphics card, the Mac's unified memory, or half of the RAM). The others come after.
- These are **estimates**: they depend on public data and simple rules. Xtreme AI Advisor does not download or install any model: it gives you the link and the file name.

## Screenshots

![All models of a category with the verdict on your PC](docs/schermate/all-1440x900-en.png)
*All models, with the verdict on your computer.*

![A model page: memory needed, file to download, score source](docs/schermate/model-1440x900-en.png)
*A model page: memory needed, files to download (with the `mmproj` file of vision models) and score source.*

![Your PC: processor, RAM, graphics card and memory for models](docs/schermate/pc-1440x900-en.png)
*Your PC, as the app read it.*

![Settings and about: language, data, version and licence](docs/schermate/settings-1440x900-en.png)
*Language, data refresh, version and licence.*

## Requirements

- **Windows** 10 or 11, 64-bit. Nothing to install: a ZIP, or a single portable `.exe`.
- **Mac** with Apple Silicon or Intel (one `.dmg` for both).
- An internet connection to refresh the catalogue and the leaderboard; without it the app uses the latest catalogue it has.

## First launch

The programs are not signed by a certified developer, so the system asks for confirmation the first time.

- **Windows:** SmartScreen may show a warning. Click **More info**, then **Run anyway** (Italian: "Ulteriori informazioni", "Esegui comunque").
- **Mac:** the first time, right-click the app, then **Open**. If that is not enough, go to System Settings, **Privacy & Security**, and choose **Open Anyway**.

## Privacy

No telemetry, and no data about your computer leaves it: the hardware is read and evaluated locally only. The app only makes read-only (GET) requests to `https://xtremepc.it/ai-advisor/version.json` and `catalogo.json`, to the OpenEvals leaderboard files on Hugging Face, and to the public API `https://huggingface.co/api/models/<model>` to check that a model page still exists. No account, no key.

## Licence

Free program, see [LICENZA.txt](LICENZA.txt) (Italian). Third-party components: [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt).
The recommended models belong to their respective authors, under their own licences.

© 2026 Xtreme Pc s.a.s. di Ferrero Carlo & C.

## For developers

Node.js 22 is required.

```sh
npm ci
npm start            # run in development
npm test             # unit tests
npm run test:e2e     # smoke test with fake data
npm run dist:mac     # .dmg in release/ (Mac only)
npm run dist:win     # zip and portable in release/ (Windows only)
```

Details on building and on updating the model catalogue (in Italian): [docs/SVILUPPO.md](docs/SVILUPPO.md).
