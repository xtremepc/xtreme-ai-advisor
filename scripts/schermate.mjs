// Schermate delle viste in modalità schermate (XA_SCREENSHOT=1: PC d'esempio, catalogo vero incluso, nessuna rete),
// a 1100×720 e 1440×900, in docs/schermate/.
// Uso: npm run build && node scripts/schermate.mjs [it|en]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from '@playwright/test';

const require = createRequire(import.meta.url);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs', 'schermate');
const lang = process.argv[2] === 'en' ? 'en' : 'it';
const SIZES = [[1100, 720], [1440, 900]];

fs.mkdirSync(OUT, { recursive: true });
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'xa-shots-'));
fs.writeFileSync(path.join(userData, 'prefs-fake.json'), JSON.stringify({ language: lang }));
const env = { ...process.env, XA_SCREENSHOT: '1', XA_USER_DATA: userData };
delete env.XA_FAKE_DATA;
delete env.ELECTRON_RUN_AS_NODE;

const app = await electron.launch({ executablePath: require('electron'), args: [ROOT], env });
try {
  const page = await app.firstWindow();
  await page.waitForFunction(() => document.documentElement.dataset.ready === 'true', null, { polling: 250, timeout: 15_000 });
  const suffix = lang === 'it' ? '' : `-${lang}`;
  for (const [w, hgt] of SIZES) {
    await app.evaluate(({ BrowserWindow }, [width, height]) => {
      const win = BrowserWindow.getAllWindows()[0];
      win.setMinimumSize(800, 600);
      win.setContentSize(width, height);
    }, [w, hgt]);
    await page.waitForTimeout(300);
    const shot = async (name) => {
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(OUT, `${name}-${w}x${hgt}${suffix}.png`) });
    };
    for (const view of ['advice', 'all', 'pc', 'settings']) {
      await page.click(`[data-nav="${view}"]`);
      await shot(view);
    }
    await page.click('[data-nav="advice"]');
    await page.click('.cat[data-cat="vision"] .winner .btn-dark'); // visione: mostra anche il file mmproj
    await shot('model');
  }
} finally {
  await app.close();
  fs.rmSync(userData, { recursive: true, force: true });
}
