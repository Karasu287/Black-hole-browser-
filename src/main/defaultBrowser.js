const { app, shell } = require('electron');
const { exec, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

function execAsync(command, timeoutMs = 5000) {
  return new Promise((resolve) => {
    exec(command, { windowsHide: true, timeout: timeoutMs }, (err, stdout) => {
      resolve(err ? '' : String(stdout || ''));
    });
  });
}

function getExecutablePath() {
  if (app && app.isPackaged) {
    return process.execPath;
  }
  const distExe = path.join(__dirname, '../../dist/Eclipse-win32-x64/Eclipse.exe');
  if (fs.existsSync(distExe)) {
    return distExe;
  }
  const rootExe = path.join(__dirname, '../../Eclipse.exe');
  if (fs.existsSync(rootExe)) {
    return rootExe;
  }
  return process.execPath;
}

async function registerWindowsCapabilities() {
  if (process.platform !== 'win32') return;

  try {
    const exePath = getExecutablePath();
    const appName = 'Black hole Browser';
    const progId = 'BlackHoleHTML';
    const appDesc = 'Black hole Browser';
    const aumi = 'com.blackhole.browser';

    // Fast skip: if already registered for the exact current exePath, avoid spawning 28 reg.exe calls
    const [existingCmd, existingApp] = await Promise.all([
      execAsync(`reg query "HKCU\\Software\\Clients\\StartMenuInternet\\${appName}\\shell\\open\\command" /ve`),
      execAsync(`reg query "HKCU\\Software\\RegisteredApplications" /v "${appName}"`)
    ]);
    if (
      existingCmd.toLowerCase().includes(exePath.toLowerCase()) &&
      existingApp.includes(appName)
    ) {
      return;
    }

    const regCommands = [
      // 1. App registration in StartMenuInternet
      `reg add "HKCU\\Software\\Clients\\StartMenuInternet\\${appName}" /ve /d "${appName}" /f`,
      `reg add "HKCU\\Software\\Clients\\StartMenuInternet\\${appName}\\DefaultIcon" /ve /d "${exePath},0" /f`,
      `reg add "HKCU\\Software\\Clients\\StartMenuInternet\\${appName}\\shell\\open\\command" /ve /d "\\"${exePath}\\"" /f`,
      `reg add "HKCU\\Software\\Clients\\StartMenuInternet\\${appName}\\InstallInfo" /v "IconsVisible" /t REG_DWORD /d 1 /f`,
      `reg add "HKCU\\Software\\Clients\\StartMenuInternet\\${appName}\\InstallInfo" /v "ReinstallCommand" /d "\\"${exePath}\\" --make-default-browser" /f`,
      `reg add "HKCU\\Software\\Clients\\StartMenuInternet\\${appName}\\Capabilities" /v "ApplicationName" /d "${appName}" /f`,
      `reg add "HKCU\\Software\\Clients\\StartMenuInternet\\${appName}\\Capabilities" /v "ApplicationIcon" /d "${exePath},0" /f`,
      `reg add "HKCU\\Software\\Clients\\StartMenuInternet\\${appName}\\Capabilities" /v "ApplicationDescription" /d "${appDesc}" /f`,
      
      // 2. File Associations
      `reg add "HKCU\\Software\\Clients\\StartMenuInternet\\${appName}\\Capabilities\\FileAssociations" /v ".htm" /d "${progId}" /f`,
      `reg add "HKCU\\Software\\Clients\\StartMenuInternet\\${appName}\\Capabilities\\FileAssociations" /v ".html" /d "${progId}" /f`,
      `reg add "HKCU\\Software\\Clients\\StartMenuInternet\\${appName}\\Capabilities\\FileAssociations" /v ".shtml" /d "${progId}" /f`,
      `reg add "HKCU\\Software\\Clients\\StartMenuInternet\\${appName}\\Capabilities\\FileAssociations" /v ".xht" /d "${progId}" /f`,
      `reg add "HKCU\\Software\\Clients\\StartMenuInternet\\${appName}\\Capabilities\\FileAssociations" /v ".xhtml" /d "${progId}" /f`,
      `reg add "HKCU\\Software\\Clients\\StartMenuInternet\\${appName}\\Capabilities\\FileAssociations" /v ".svg" /d "${progId}" /f`,
      `reg add "HKCU\\Software\\Clients\\StartMenuInternet\\${appName}\\Capabilities\\FileAssociations" /v ".webp" /d "${progId}" /f`,
      `reg add "HKCU\\Software\\Clients\\StartMenuInternet\\${appName}\\Capabilities\\FileAssociations" /v ".pdf" /d "${progId}" /f`,

      // 3. URL Protocol Associations
      `reg add "HKCU\\Software\\Clients\\StartMenuInternet\\${appName}\\Capabilities\\URLAssociations" /v "http" /d "${progId}" /f`,
      `reg add "HKCU\\Software\\Clients\\StartMenuInternet\\${appName}\\Capabilities\\URLAssociations" /v "https" /d "${progId}" /f`,
      `reg add "HKCU\\Software\\Clients\\StartMenuInternet\\${appName}\\Capabilities\\URLAssociations" /v "ftp" /d "${progId}" /f`,

      // 4. Registered Applications list for Windows Default Apps
      `reg add "HKCU\\Software\\RegisteredApplications" /v "${appName}" /d "Software\\Clients\\StartMenuInternet\\${appName}\\Capabilities" /f`,

      // 5. ProgId definition (BlackHoleHTML)
      `reg add "HKCU\\Software\\Classes\\${progId}" /ve /d "Black hole HTML Document" /f`,
      `reg add "HKCU\\Software\\Classes\\${progId}" /v "AppUserModelId" /d "${aumi}" /f`,
      `reg add "HKCU\\Software\\Classes\\${progId}\\Application" /v "ApplicationName" /d "${appName}" /f`,
      `reg add "HKCU\\Software\\Classes\\${progId}\\Application" /v "ApplicationIcon" /d "${exePath},0" /f`,
      `reg add "HKCU\\Software\\Classes\\${progId}\\Application" /v "ApplicationDescription" /d "${appDesc}" /f`,
      `reg add "HKCU\\Software\\Classes\\${progId}\\Application" /v "AppUserModelID" /d "${aumi}" /f`,
      `reg add "HKCU\\Software\\Classes\\${progId}\\DefaultIcon" /ve /d "${exePath},0" /f`,
      `reg add "HKCU\\Software\\Classes\\${progId}\\shell\\open\\command" /ve /d "\\"${exePath}\\" \\"%1\\"" /f`,

      // 6. Direct Protocol Handlers
      `reg add "HKCU\\Software\\Classes\\http\\shell\\open\\command" /ve /d "\\"${exePath}\\" \\"%1\\"" /f`,
      `reg add "HKCU\\Software\\Classes\\https\\shell\\open\\command" /ve /d "\\"${exePath}\\" \\"%1\\"" /f`
    ];

    // Execute registry writes in chunks asynchronously without blocking the event loop
    const chunkSize = 8;
    for (let i = 0; i < regCommands.length; i += chunkSize) {
      await Promise.all(regCommands.slice(i, i + chunkSize).map((cmd) => execAsync(cmd, 4000)));
    }
  } catch (e) {
    console.error('Failed to register Windows capabilities:', e);
  }
}

function checkIsDefaultBrowser() {
  if (process.platform === 'win32') {
    try {
      const outHttp = execSync('reg query "HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\http\\UserChoice" /v ProgId', { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
      if (outHttp && (
        outHttp.includes('BlackHoleHTML') || 
        outHttp.includes('com.blackhole.browser') || 
        outHttp.includes('Black hole') ||
        outHttp.includes('EclipseHTML') || 
        outHttp.includes('com.eclipse.browser') || 
        outHttp.includes('Eclipse')
      )) {
        return true;
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  try {
    const isHttp = app ? app.isDefaultProtocolClient('http') : false;
    const isHttps = app ? app.isDefaultProtocolClient('https') : false;
    return Boolean(isHttp && isHttps);
  } catch (e) {
    return false;
  }
}

async function setAsDefaultBrowser() {
  try {
    if (process.platform === 'win32') {
      registerWindowsCapabilities();
      
      const exePath = getExecutablePath();
      try {
        if (app && app.setAsDefaultProtocolClient) {
          app.setAsDefaultProtocolClient('http', exePath);
          app.setAsDefaultProtocolClient('https', exePath);
        }
      } catch (e) {}

      // Open Windows Default Apps settings so user can set/confirm Eclipse as default browser
      try {
        await shell.openExternal('ms-settings:defaultapps');
      } catch {
        try {
          execSync('control /name Microsoft.DefaultPrograms /page pageDefaultProgram');
        } catch {}
      }
    } else {
      if (app && app.setAsDefaultProtocolClient) {
        app.setAsDefaultProtocolClient('http');
        app.setAsDefaultProtocolClient('https');
      }
    }

    return {
      success: true,
      isDefault: checkIsDefaultBrowser()
    };
  } catch (err) {
    console.error('Failed to set as default browser:', err);
    return {
      success: false,
      error: err.message,
      isDefault: checkIsDefaultBrowser()
    };
  }
}

function getUrlFromArgs(argv) {
  if (!argv || !Array.isArray(argv)) return null;
  for (let i = 1; i < argv.length; i++) {
    const arg = (argv[i] || '').trim();
    if (!arg || arg.startsWith('--') || arg.startsWith('-')) continue;
    if (arg.endsWith('.js') || arg.endsWith('.exe')) continue;
    if (/^(https?|ftp|file|eclipse):\/\//i.test(arg)) {
      return arg;
    }
    if (/^[a-zA-Z0-9-]+\.[a-zA-Z]{2,}(\/.*)?$/i.test(arg)) {
      return 'https://' + arg;
    }
  }
  return null;
}

module.exports = {
  getExecutablePath,
  registerWindowsCapabilities,
  checkIsDefaultBrowser,
  setAsDefaultBrowser,
  getUrlFromArgs
};
