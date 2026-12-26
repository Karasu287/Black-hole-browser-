const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const InstallEngine = require('./installEngine');

let mainWindow = null;
let installEngine = null;

const isUninstallMode = process.argv.includes('--uninstall');
const isAutoUpdateMode = process.argv.includes('--auto-update') || process.argv.includes('--update');

function parseTargetDirArg(argv) {
  for (const arg of argv) {
    if (typeof arg !== 'string') continue;
    const match = arg.match(/^--target-dir=(.+)$/i);
    if (match && match[1]) {
      return match[1].trim().replace(/^"+|"+$/g, '');
    }
  }
  return '';
}

const targetDirArg = parseTargetDirArg(process.argv);

// Single instance lock
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  function createWindow() {
    mainWindow = new BrowserWindow({
      title: 'Black hole Browser • Установка',
      width: 760,
      height: 500,
      center: true,
      resizable: false,
      maximizable: false,
      frame: false,
      backgroundColor: '#07070a',
      icon: path.join(__dirname, 'assets/icon.ico'),
      show: false,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
        webSecurity: false // allow local video/gif loading smoothly
      }
    });

    installEngine = new InstallEngine(mainWindow);

    mainWindow.loadFile(path.join(__dirname, 'index.html'));

    mainWindow.once('ready-to-show', () => {
      mainWindow.show();
      if (isUninstallMode) {
        mainWindow.webContents.send('trigger-uninstall-mode');
      } else if (isAutoUpdateMode) {
        mainWindow.webContents.send('trigger-auto-update', {
          targetDir: targetDirArg
        });
      }
    });

    // Window controls
    ipcMain.on('window-minimize', () => {
      if (mainWindow) mainWindow.minimize();
    });

    ipcMain.on('window-close', () => {
      app.quit();
    });

    // Launch configuration flags (e.g. --auto-update from browser updater)
    ipcMain.handle('get-launch-config', () => {
      return {
        isUninstallMode,
        autoUpdate: isAutoUpdateMode,
        targetDir: targetDirArg
      };
    });

    // Get installer payload version
    ipcMain.handle('get-installer-version', () => {
      if (installEngine) {
        return installEngine.getInstallerVersion();
      }
      return '1.14.0';
    });

    // Default install path handler
    ipcMain.handle('get-default-install-path', () => {
      return installEngine.getDefaultInstallPath();
    });

    // Check if browser is already installed
    ipcMain.handle('check-installed-status', async (event, customPath, options) => {
      if (installEngine) {
        return await installEngine.checkInstalledStatus(customPath, options);
      }
      return { isInstalled: false, installPath: '', version: '' };
    });

    // Browse install folder dialog
    ipcMain.handle('browse-install-path', async (event, currentPath) => {
      if (!mainWindow) return currentPath;
      const res = await dialog.showOpenDialog(mainWindow, {
        title: 'Выберите папку для установки Black hole Browser',
        defaultPath: currentPath || process.env.LOCALAPPDATA,
        properties: ['openDirectory', 'createDirectory']
      });
      if (!res.canceled && res.filePaths.length > 0) {
        let chosen = res.filePaths[0];
        if (!chosen.toLowerCase().endsWith('black hole browser')) {
          chosen = path.join(chosen, 'Black hole Browser');
        }
        return chosen;
      }
      return currentPath;
    });

    // Start installation
    ipcMain.on('start-install', (event, options) => {
      if (installEngine) {
        installEngine.install(options);
      }
    });

    // Start uninstallation
    ipcMain.on('start-uninstall', (event, targetPath) => {
      if (installEngine) {
        installEngine.uninstall(targetPath);
      }
    });

    // Launch browser and close installer
    ipcMain.on('launch-browser', (event, targetPath) => {
      if (installEngine) {
        installEngine.launchBrowser(targetPath);
      }
      setTimeout(() => {
        app.quit();
      }, 500);
    });
  }

  app.whenReady().then(createWindow);

  app.on('window-all-closed', () => {
    app.quit();
  });
}
