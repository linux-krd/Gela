const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getData: () => ipcRenderer.invoke('get-data'),
  saveData: (data) => ipcRenderer.invoke('save-data', data),
  selectPdfFiles: () => ipcRenderer.invoke('select-pdf-files'),
  readPdfBuffer: (filePath) => ipcRenderer.invoke('read-pdf-buffer', filePath),
  scan: d => ipcRenderer.invoke('scan', d),
  pickFolder: () => ipcRenderer.invoke('pick-folder'),
  pickImage: max => ipcRenderer.invoke('pick-image', max),
  download: u => ipcRenderer.invoke('download', u),
  size: p => ipcRenderer.invoke('size', p),
  show: p => ipcRenderer.send('show', p),
  reload: () => ipcRenderer.send('reload'),
  onClosing: (callback) => ipcRenderer.on('app-closing', async () => {
    try { await callback(); } finally { ipcRenderer.send('ready-to-close'); }
  })
});