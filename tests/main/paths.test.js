const path = require('node:path');
const { licenseCandidates, readLicenseText } = require('../../src/main/paths');

describe('licenza', () => {
  it('in sviluppo dalla cartella del progetto', () => {
    expect(licenseCandidates({ isPackaged: false, platform: 'darwin', appRoot: '/progetto' })).toEqual([path.join('/progetto', 'LICENZA.txt')]);
  });

  it('Mac impacchettato: prima resources', () => {
    const c = licenseCandidates({ isPackaged: true, platform: 'darwin', resourcesPath: '/App/Contents/Resources', execPath: '/App/Contents/MacOS/x' });
    expect(c[0]).toBe('/App/Contents/Resources/LICENZA.txt');
  });

  it('Windows impacchettato: prima accanto all\'exe', () => {
    const c = licenseCandidates({ isPackaged: true, platform: 'win32', resourcesPath: 'C:\\A\\resources', execPath: 'C:\\A\\app.exe' });
    expect(c).toEqual(['C:\\A\\LICENZA.txt', 'C:\\A\\resources\\LICENZA.txt']);
  });

  it('primo file leggibile, altrimenti null', () => {
    const files = { b: 'testo' };
    const read = (f) => { if (!(f in files)) throw new Error('ENOENT'); return files[f]; };
    expect(readLicenseText(['a', 'b'], read)).toBe('testo');
    expect(readLicenseText(['a'], read)).toBeNull();
    expect(readLicenseText(['b'], () => '  ')).toBeNull();
  });
});
