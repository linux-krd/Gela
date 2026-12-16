const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

app.setPath('userData', path.join(app.getPath('appData'), 'PDF Study Reader'));
const dataFilePath = path.join(app.getPath('userData'), 'library-data.json');

const defaultData = () => ({ settings: { theme: 'light', defaultRtl: true }, books: [] });

function readData() {
  if (!fs.existsSync(dataFilePath)) return defaultData();
  try {
    const data = JSON.parse(fs.readFileSync(dataFilePath, 'utf-8'));
    return {
      ...data,
      settings: { ...defaultData().settings, ...data.settings },
      books: Array.isArray(data.books) ? data.books : []
    };
  } catch (err) {
    console.error('Error reading data:', err);
    // فایل خراب را نگه می‌داریم تا بازنویسی نشود
    fs.copyFileSync(dataFilePath, `${dataFilePath}.corrupt-${Date.now()}`);
    return defaultData();
  }
}

// نوشتن امن: ابتدا فایل موقت، سپس جایگزینی
function writeData(data) {
  fs.mkdirSync(path.dirname(dataFilePath), { recursive: true });
  const tmp = `${dataFilePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmp, dataFilePath);
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  win.setMenuBarVisibility(false);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());

  // پیش از بسته‌شدن، به رابط کاربری فرصت ذخیرهٔ جلسهٔ مطالعه داده می‌شود
  let canClose = false;
  win.on('close', (event) => {
    if (canClose) return;
    event.preventDefault();
    const finish = () => {
      clearTimeout(timer);
      ipcMain.removeListener('ready-to-close', onReady);
      canClose = true;
      if (!win.isDestroyed()) win.close();
    };
    const onReady = (e) => { if (e.sender === win.webContents) finish(); };
    const timer = setTimeout(finish, 2000);
    ipcMain.on('ready-to-close', onReady);
    win.webContents.send('app-closing');
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

app.on('second-instance', () => {
  const [win] = BrowserWindow.getAllWindows();
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

const scan = dir => {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter(f => f.isFile() && /\.pdf$/i.test(f.name)).map(f => path.join(dir, f.name));
  } catch { return []; }
};
ipcMain.handle('scan', (e, dir) => scan(dir));
ipcMain.handle('pick-folder', async () => {
  const r = await dialog.showOpenDialog({ properties: ['openDirectory'] });
  return r.canceled ? null : { dir: r.filePaths[0], files: scan(r.filePaths[0]) };
});
ipcMain.handle('pick-image', async (e, max = 1920) => {
  const r = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] }] });
  if (r.canceled) return null;
  const { nativeImage } = require('electron');
  const img = nativeImage.createFromPath(r.filePaths[0]);
  if (img.isEmpty()) return null;
  return 'data:image/jpeg;base64,' + (img.getSize().width > max ? img.resize({ width: max }) : img).toJPEG(80).toString('base64');
});
ipcMain.handle('download', async (e, url) => {
  if (!/^https?:\/\//i.test(url)) return null;
  const res = await require('electron').net.fetch(url);
  if (!res.ok) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.subarray(0, 5).toString() !== '%PDF-') return null;
  const dir = path.join(app.getPath('userData'), 'downloads');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, Date.now() + '.pdf');
  fs.writeFileSync(file, buf);
  return file;
});
ipcMain.handle('size', (e, p) => { try { return fs.statSync(p).size; } catch { return 0; } });
ipcMain.on('show', (e, p) => require('electron').shell.showItemInFolder(p));

ipcMain.on('reload', e => e.sender.reload());

app.whenReady().then(() => {
  if (!app.hasSingleInstanceLock()) return;
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// IPC Handlers
ipcMain.handle('get-data', () => readData());

ipcMain.handle('save-data', (event, newData) => {
  writeData(newData);
  return true;
});

ipcMain.handle('select-pdf-files', async () => {
  const result = await dialog.showOpenDialog({
    title: 'انتخاب فایل‌های PDF',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'PDF Files', extensions: ['pdf'] }]
  });
  if (result.canceled) return [];
  return result.filePaths;
});

ipcMain.handle('read-pdf-buffer', (event, filePath) => {
  if (typeof filePath !== 'string' || !/\.pdf$/i.test(filePath)) return null;
  try {
    return new Uint8Array(fs.readFileSync(filePath));
  } catch (err) {
    console.error('Error reading PDF:', err);
    return null;
  }
});