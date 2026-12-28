// Test di fumo: l'app vera da node_modules (non impacchettata), con i dati finti (XA_FAKE_DATA=1: nessun
// comando di sistema, nessuna rete) e una cartella dati temporanea.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { test, expect, _electron as electron } from '@playwright/test';

const require = createRequire(import.meta.url);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// In Node, require('electron') restituisce il percorso dell'eseguibile di Electron.
const ELECTRON = require('electron');

test.describe.serial('test di fumo', () => {
  let app;
  let page;
  let userData;

  test.beforeAll(async () => {
    userData = fs.mkdtempSync(path.join(os.tmpdir(), 'xa-smoke-'));
    fs.writeFileSync(path.join(userData, 'prefs-fake.json'), JSON.stringify({ language: 'it' }));
    const env = { ...process.env, XA_FAKE_DATA: '1', XA_USER_DATA: userData };
    delete env.ELECTRON_RUN_AS_NODE;
    app = await electron.launch({ executablePath: ELECTRON, args: [ROOT], env });
    page = await app.firstWindow();
    // Attesa a intervalli fissi: quelle predefinite usano requestAnimationFrame, che si ferma se la
    // finestra è coperta da un'altra.
    await page.waitForFunction(() => document.documentElement.dataset.ready === 'true', null, { polling: 250, timeout: 15_000 });
  });

  test.afterAll(async () => {
    await app?.close();
    fs.rmSync(userData, { recursive: true, force: true });
  });

  test('titolo, logo e versione', async () => {
    expect(await page.title()).toBe('Xtreme AI Advisor');
    expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle())).toBe('Xtreme AI Advisor');
    const logo = page.locator('img.brand-logo');
    expect(await logo.count()).toBe(1);
    expect(await logo.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
    expect(await page.locator('.brand-word').textContent()).toBe('AI Advisor');
    expect(await page.evaluate(() => window.xa.version())).toBe('0.1.0');
  });

  test('la pagina è isolata', async () => {
    expect(await page.evaluate(() => typeof window.require)).toBe('undefined');
    expect(await page.evaluate(() => typeof window.process)).toBe('undefined');
    expect(await page.evaluate(() => Object.keys(window.xa).sort())).toEqual([
      'checkUpdate', 'getData', 'getPrefs', 'getProfile', 'openExternal', 'readLicense', 'refresh', 'setPrefs', 'version',
    ]);
  });

  test('dati finti e link bloccati', async () => {
    const profile = await page.evaluate(() => window.xa.getProfile());
    expect(profile.ramGb).toBe(32);
    expect(await page.evaluate(() => window.xa.getData())).toMatchObject({ fake: true });
    expect(await page.evaluate(() => window.xa.checkUpdate())).toBeNull();
    expect(await page.evaluate(() => window.xa.openExternal('https://example.com/'))).toBe(false);
    expect(await page.evaluate(() => window.xa.openExternal('http://huggingface.co/'))).toBe(false);
  });
});
