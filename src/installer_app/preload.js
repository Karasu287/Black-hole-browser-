const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('installerAPI', {
  getDefaultInstallPath: () => ipcRenderer.invoke('get-default-install-path'),
  getInstallerVersion: () => ipcRenderer.invoke('get-installer-version'),
  getLaunchConfig: () => ipcRenderer.invoke('get-launch-config'),
  checkInstalledStatus: (customPath, options) => ipcRenderer.invoke('check-installed-status', customPath, options),
  browseInstallPath: (currentPath) => ipcRenderer.invoke('browse-install-path', currentPath),
  startInstall: (options) => ipcRenderer.send('start-install', options),
  startUninstall: (targetPath) => ipcRenderer.send('start-uninstall', targetPath),
  onInstallProgress: (callback) => {
    ipcRenderer.on('install-progress', (event, data) => callback(data));
  },
  onInstallComplete: (callback) => {
    ipcRenderer.on('install-complete', (event, data) => callback(data));
  },
  onInstallError: (callback) => {
    ipcRenderer.on('install-error', (event, data) => callback(data));
  },
  onUninstallProgress: (callback) => {
    ipcRenderer.on('uninstall-progress', (event, data) => callback(data));
  },
  onUninstallComplete: (callback) => {
    ipcRenderer.on('uninstall-complete', (event, data) => callback(data));
  },
  onUninstallError: (callback) => {
    ipcRenderer.on('uninstall-error', (event, data) => callback(data));
  },
  onTriggerUninstallMode: (callback) => {
    ipcRenderer.on('trigger-uninstall-mode', () => callback());
  },
  onTriggerAutoUpdate: (callback) => {
    ipcRenderer.on('trigger-auto-update', (event, data) => callback(data));
  },
  launchBrowser: (targetPath) => ipcRenderer.send('launch-browser', targetPath),
  minimizeWindow: () => ipcRenderer.send('window-minimize'),
  closeWindow: () => ipcRenderer.send('window-close')
});
