// Local-only planner shell. The browser legacy command runs separately.
const { app, BrowserWindow, shell, Menu } = require('electron');
const path = require('path');
const dev = !app.isPackaged;
if (dev) app.setPath('userData', path.join(app.getPath('appData'), 'NetWorthTracker-Dev'));
function openPlanner() {
  const window = new BrowserWindow({
    width: 1420, height: 940, minWidth: 820, minHeight: 650,
    backgroundColor: '#f2f5f3', title: 'Financial Planner',
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false }
  });
  const page = window.webContents;
  page.setWindowOpenHandler(({url}) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  page.on('will-navigate', (event,url) => {
    if (url!==page.getURL()) event.preventDefault();
  });
  if(dev) window.loadURL(process.env.ELECTRON_START_URL || 'http://localhost:3000');
  else window.loadFile(path.join(__dirname,'..','build','index.html'));
}
app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'fileMenu' },{ role: 'editMenu' },
    { label: 'View', submenu: [
      { role: 'reload' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' },
      { role: 'togglefullscreen' }, ...(dev?[{ role: 'toggleDevTools' }]:[])
    ]},
    { role: 'windowMenu' }
  ]));
  openPlanner();
  app.on('activate',()=>{ if(!BrowserWindow.getAllWindows().length) openPlanner(); });
});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()});
