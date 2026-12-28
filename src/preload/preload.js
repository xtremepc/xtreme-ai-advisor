// Il preload è in sandbox: può richiedere solo 'electron'.
const { contextBridge, ipcRenderer } = require('electron');

const call = (name, ...args) => ipcRenderer.invoke(`xa:${name}`, ...args);

// La pagina vede solo window.xa.
contextBridge.exposeInMainWorld('xa', {
  getProfile: () => call('getProfile'),
  getData: () => call('getData'),
  refresh: () => call('refresh'),
  openExternal: (url) => call('openExternal', url),
  checkUpdate: () => call('checkUpdate'),
  getPrefs: () => call('getPrefs'),
  setPrefs: (p) => call('setPrefs', p),
  readLicense: () => call('readLicense'),
  version: () => call('version'),
});
