const fs = require('fs');
const path = require('path');
const { spawn, exec } = require('child_process');

class InstallEngine {
  constructor(mainWindow) {
    this.mainWindow = mainWindow;
  }

  notifyProgress(percent, statusText) {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('install-progress', {
        percent: Math.min(100, Math.max(0, Math.round(percent))),
        status: statusText
      });
    }
  }

  notifyComplete(targetPath, launchAfter) {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('install-complete', {
        targetPath,
        launchAfter
      });
    }
  }

  notifyError(errorMsg) {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('install-error', {
        error: errorMsg || 'Произошла неизвестная ошибка при установке.'
      });
    }
  }

  notifyUninstallProgress(percent, statusText) {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('uninstall-progress', {
        percent: Math.min(100, Math.max(0, Math.round(percent))),
        status: statusText
      });
    }
  }

  notifyUninstallComplete() {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('uninstall-complete', {
        message: 'Black hole Browser успешно удален с вашего компьютера.'
      });
    }
  }

  notifyUninstallError(errorMsg) {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('uninstall-error', {
        error: errorMsg || 'Произошла ошибка при удалении программы.'
      });
    }
  }

  getInstallerVersion() {
    if (this._cachedVersion) return this._cachedVersion;
    const cacheAndReturn = (v) => {
      this._cachedVersion = v;
      return v;
    };

    try {
      const localPkg = path.join(__dirname, 'package.json');
      if (fs.existsSync(localPkg)) {
        const v = JSON.parse(fs.readFileSync(localPkg, 'utf8')).version;
        if (v) return cacheAndReturn(v);
      }
    } catch (e) {}

    try {
      const payloadDir = this.getSourcePayloadDir();
      if (payloadDir) {
        const vJson = path.join(payloadDir, 'resources', 'app', 'version.json');
        if (fs.existsSync(vJson)) {
          const v = JSON.parse(fs.readFileSync(vJson, 'utf8')).version;
          if (v) return cacheAndReturn(v);
        }
        const pJson = path.join(payloadDir, 'resources', 'app', 'package.json');
        if (fs.existsSync(pJson)) {
          const v = JSON.parse(fs.readFileSync(pJson, 'utf8')).version;
          if (v) return cacheAndReturn(v);
        }
      }
    } catch (e) {}

    try {
      const rootVJson = path.resolve(__dirname, '../../version.json');
      if (fs.existsSync(rootVJson)) {
        const v = JSON.parse(fs.readFileSync(rootVJson, 'utf8')).version;
        if (v) return cacheAndReturn(v);
      }
      const rootPkg = path.resolve(__dirname, '../../package.json');
      if (fs.existsSync(rootPkg)) {
        const v = JSON.parse(fs.readFileSync(rootPkg, 'utf8')).version;
        if (v) return cacheAndReturn(v);
      }
    } catch (e) {}

    return '1.16.3';
  }

  getDefaultInstallPath() {
    const localAppData = process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || 'C:\\', 'AppData', 'Local');
    return path.join(localAppData, 'Programs', 'Black hole Browser');
  }

  normalizeCandidateDir(rawPath) {
    if (!rawPath || typeof rawPath !== 'string') return '';
    let p = rawPath.trim().replace(/^"+|"+$/g, '');
    if (!p) return '';
    // Collapse accidental double backslashes inside Windows paths (except leading UNC \\)
    p = p.replace(/^([a-zA-Z]:)\\+/, '$1\\').replace(/(?!^)\\\\+/g, '\\');
    p = p.replace(/,\s*-?\d+$/, '').trim().replace(/^"+|"+$/g, '');
    if (!p) return '';
    const lower = p.toLowerCase();
    if (lower.endsWith('.exe') || lower.endsWith('.bat') || lower.endsWith('.ico')) {
      p = path.dirname(p);
    }
    p = p.replace(/[\\/]+$/, '');
    return p;
  }

  extractPathFromCommand(cmd) {
    if (!cmd || typeof cmd !== 'string') return '';
    const trimmed = cmd.trim();
    const quoted = trimmed.match(/^"([^"]+\.exe)"/i);
    if (quoted && quoted[1]) return this.normalizeCandidateDir(quoted[1]);
    const unquoted = trimmed.match(/^([a-zA-Z]:\\[^\r\n"]+?\.exe)\b/i);
    if (unquoted && unquoted[1]) return this.normalizeCandidateDir(unquoted[1]);
    return this.normalizeCandidateDir(trimmed);
  }

  async discoverWindowsInstallLocations() {
    const candidates = [];
    const seen = new Set();
    const addCandidate = (raw, isCommand = false) => {
      const dir = isCommand ? this.extractPathFromCommand(raw) : this.normalizeCandidateDir(raw);
      if (!dir) return;
      const key = dir.toLowerCase();
      // Never treat local dev/packaging folders as user installations to overwrite
      if (
        key.includes('\\dist\\') ||
        key.includes('\\dist_clean\\') ||
        key.includes('\\dist_installer\\') ||
        key.includes('\\app_payload') ||
        key.endsWith('\\dist') ||
        key.endsWith('\\dist_clean')
      ) {
        return;
      }
      if (seen.has(key)) return;
      seen.add(key);
      candidates.push(dir);
    };

    if (process.platform === 'win32') {
      const psProbe = `
        $OutputEncoding = [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
        $items = New-Object System.Collections.Generic.List[string]

        try {
          Get-Process -Name 'Black hole Browser' -ErrorAction SilentlyContinue | ForEach-Object {
            if ($_.Path) { [void]$items.Add("PROC|" + $_.Path) }
          }
        } catch {}

        $regProps = @(
          @('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\BlackHoleBrowser', 'InstallLocation'),
          @('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\BlackHoleBrowser', 'UninstallString'),
          @('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\BlackHoleBrowser', 'DisplayIcon'),
          @('HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\BlackHoleBrowser', 'InstallLocation'),
          @('HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\BlackHoleBrowser', 'UninstallString'),
          @('HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\BlackHoleBrowser', 'InstallLocation'),
          @('HKCU:\\Software\\Clients\\StartMenuInternet\\Black hole Browser\\shell\\open\\command', '(default)'),
          @('HKCU:\\Software\\Clients\\StartMenuInternet\\Black hole Browser\\Capabilities', 'ApplicationIcon'),
          @('HKCU:\\Software\\Clients\\StartMenuInternet\\BlackHoleBrowser\\shell\\open\\command', '(default)'),
          @('HKCU:\\Software\\Clients\\StartMenuInternet\\BlackHoleBrowser\\Capabilities', 'ApplicationIcon'),
          @('HKCU:\\Software\\Classes\\BlackHoleHTML\\shell\\open\\command', '(default)'),
          @('HKCU:\\Software\\Classes\\BlackHoleHTML\\DefaultIcon', '(default)')
        )
        foreach ($rp in $regProps) {
          try {
            $k = $rp[0]; $v = $rp[1]
            if (Test-Path $k) {
              $obj = Get-ItemProperty -Path $k -ErrorAction SilentlyContinue
              $val = $obj.$v
              if ($val -and ($val -is [string])) { [void]$items.Add("CMD|" + $val) }
            }
          } catch {}
        }

        try {
          $sh = New-Object -ComObject WScript.Shell
          $topDirs = @(
            [Environment]::GetFolderPath('Desktop'),
            [Environment]::GetFolderPath('CommonDesktopDirectory')
          ) | Where-Object { $_ -and (Test-Path $_) }
          foreach ($d in $topDirs) {
            Get-ChildItem -Path $d -Filter '*Black*hole*Browser*.lnk' -ErrorAction SilentlyContinue | ForEach-Object {
              try {
                $t = $sh.CreateShortcut($_.FullName).TargetPath
                if ($t) { [void]$items.Add("PATH|" + $t) }
              } catch {}
            }
          }
          $progDirs = @(
            [Environment]::GetFolderPath('Programs'),
            [Environment]::GetFolderPath('CommonPrograms')
          ) | Where-Object { $_ -and (Test-Path $_) }
          foreach ($d in $progDirs) {
            Get-ChildItem -Path $d -Filter '*Black*hole*Browser*.lnk' -Recurse -Depth 1 -ErrorAction SilentlyContinue | ForEach-Object {
              try {
                $t = $sh.CreateShortcut($_.FullName).TargetPath
                if ($t) { [void]$items.Add("PATH|" + $t) }
              } catch {}
            }
          }
        } catch {}

        try {
          [System.IO.DriveInfo]::GetDrives() | Where-Object { $_.IsReady -and $_.DriveType -eq 'Fixed' } | ForEach-Object {
            $r = $_.RootDirectory.FullName
            [void]$items.Add("PATH|" + (Join-Path $r 'Black hole Browser'))
            [void]$items.Add("PATH|" + (Join-Path $r 'Programs\\Black hole Browser'))
            [void]$items.Add("PATH|" + (Join-Path $r 'Program Files\\Black hole Browser'))
            [void]$items.Add("PATH|" + (Join-Path $r 'Apps\\Black hole Browser'))
          }
        } catch {}

        $items -join "\`n"
      `;

      const out = await this.runPowerShellOutput(psProbe, 4000);
      if (out) {
        for (const line of out.split(/\r?\n/)) {
          if (!line) continue;
          const sep = line.indexOf('|');
          if (sep === -1) continue;
          const kind = line.slice(0, sep);
          const payload = line.slice(sep + 1);
          addCandidate(payload, kind === 'CMD');
        }
      }
    }

    const envPaths = [
      this.getDefaultInstallPath(),
      process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Black hole Browser') : '',
      path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Black hole Browser'),
      process.env['PROGRAMFILES(X86)'] ? path.join(process.env['PROGRAMFILES(X86)'], 'Black hole Browser') : '',
      process.env.USERPROFILE ? path.join(process.env.USERPROFILE, 'Black hole Browser') : '',
      process.env.USERPROFILE ? path.join(process.env.USERPROFILE, 'Desktop', 'Black hole Browser') : '',
      process.env.USERPROFILE ? path.join(process.env.USERPROFILE, 'Downloads', 'Black hole Browser') : '',
      'C:\\Black hole Browser'
    ];
    for (const ep of envPaths) {
      addCandidate(ep, false);
    }

    return candidates;
  }

  readInstalledVersionAt(installDir) {
    let detectedVersion = '';
    try {
      const vJsonPath = path.join(installDir, 'resources', 'app', 'version.json');
      if (fs.existsSync(vJsonPath)) {
        const vObj = JSON.parse(fs.readFileSync(vJsonPath, 'utf8'));
        if (vObj && vObj.version) detectedVersion = vObj.version;
      }
    } catch (e) {}
    if (!detectedVersion) {
      try {
        const pkgPath = path.join(installDir, 'resources', 'app', 'package.json');
        if (fs.existsSync(pkgPath)) {
          const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
          if (pkg && pkg.version) detectedVersion = pkg.version;
        }
      } catch (e) {}
    }
    return detectedVersion || this.getInstallerVersion();
  }

  async checkInstalledStatus(targetPath, options = {}) {
    const defaultPath = this.getDefaultInstallPath();
    const autoDiscover = !(options && options.autoDiscover === false);
    const normalizedTarget = this.normalizeCandidateDir(targetPath);

    const checkOneDir = (dir) => {
      if (!dir) return null;
      try {
        const exePath = path.join(dir, 'Black hole Browser.exe');
        if (fs.existsSync(exePath)) {
          return {
            isInstalled: true,
            installPath: dir,
            version: this.readInstalledVersionAt(dir)
          };
        }
      } catch (e) {}
      return null;
    };

    if (normalizedTarget) {
      const directHit = checkOneDir(normalizedTarget);
      if (directHit) {
        return { ...directHit, autoDetected: false };
      }
    }

    if (!autoDiscover) {
      return {
        isInstalled: false,
        installPath: normalizedTarget || defaultPath,
        version: '',
        autoDetected: false
      };
    }

    const discoveredDirs = await this.discoverWindowsInstallLocations();
    for (const dir of discoveredDirs) {
      const hit = checkOneDir(dir);
      if (hit) {
        return { ...hit, autoDetected: true };
      }
    }

    return {
      isInstalled: false,
      installPath: normalizedTarget || defaultPath,
      version: '',
      autoDetected: false
    };
  }

  getSourcePayloadDir() {
    // 0. Explicit staged payload directory passed by Inno Setup bootstrapper
    const arg = process.argv.find((a) => a.startsWith('--payload-dir='));
    if (arg) {
      const customDir = arg.slice('--payload-dir='.length).replace(/^"|"$/g, '');
      if (customDir && fs.existsSync(customDir)) return customDir;
    }

    // 1. Sibling BlackHolePayload folder in temp dir
    const exeDir = process.execPath ? path.dirname(process.execPath) : '';
    if (exeDir) {
      const siblingPayload = path.resolve(exeDir, '../BlackHolePayload');
      if (fs.existsSync(siblingPayload)) return siblingPayload;
    }

    // 2. Packaged resources location
    const packagedDir = path.join(process.resourcesPath || '', 'app_payload');
    if (fs.existsSync(packagedDir)) return packagedDir;

    // 3. Relative dist_clean directory
    const distClean = path.resolve(__dirname, '../../dist_clean/Black hole Browser-win32-x64');
    if (fs.existsSync(distClean)) return distClean;

    // 4. Fallback to dist directory
    const dist = path.resolve(__dirname, '../../dist/Black hole Browser-win32-x64');
    if (fs.existsSync(dist)) return dist;

    return null;
  }

  async waitForPayloadReady(srcDir) {
    if (!srcDir) return;
    const pendingFlag = path.join(srcDir, '.pending');
    const readyFlag = path.join(srcDir, '.ready');
    if (!fs.existsSync(pendingFlag) || fs.existsSync(readyFlag)) {
      return;
    }
    this.notifyProgress(5, 'Распаковка файлов браузера...');
    const started = Date.now();
    while (fs.existsSync(pendingFlag) && !fs.existsSync(readyFlag)) {
      if (Date.now() - started > 90000) {
        throw new Error('Истекло время ожидания распаковки компонентов.');
      }
      await new Promise((r) => setTimeout(r, 120));
    }
  }

  async getAllFiles(dirPath, arrayOfFiles = []) {
    const files = await fs.promises.readdir(dirPath, { withFileTypes: true });
    for (const file of files) {
      const fullPath = path.join(dirPath, file.name);
      if (file.isDirectory()) {
        arrayOfFiles = await this.getAllFiles(fullPath, arrayOfFiles);
      } else {
        arrayOfFiles.push(fullPath);
      }
    }
    return arrayOfFiles;
  }

  async copyFolderWithProgress(srcDir, destDir, startPct = 10, endPct = 80) {
    if (!fs.existsSync(destDir)) {
      await fs.promises.mkdir(destDir, { recursive: true });
    }

    const allFiles = await this.getAllFiles(srcDir);
    const filteredFiles = allFiles.filter((f) => {
      const base = path.basename(f);
      return base !== '.pending' && base !== '.ready';
    });
    const totalFiles = filteredFiles.length;
    let copiedCount = 0;

    // Copy in small concurrent batches for significantly faster disk throughput
    const batchSize = 8;
    for (let i = 0; i < totalFiles; i += batchSize) {
      const batch = filteredFiles.slice(i, i + batchSize);
      await Promise.all(batch.map(async (srcFilePath) => {
        const relativePath = path.relative(srcDir, srcFilePath);
        const destFilePath = path.join(destDir, relativePath);
        const destFileDir = path.dirname(destFilePath);

        if (!fs.existsSync(destFileDir)) {
          await fs.promises.mkdir(destFileDir, { recursive: true });
        }

        await fs.promises.copyFile(srcFilePath, destFilePath);
      }));

      copiedCount += batch.length;
      const currentProgress = startPct + ((copiedCount / Math.max(1, totalFiles)) * (endPct - startPct));
      const filename = path.basename(batch[batch.length - 1]);
      this.notifyProgress(currentProgress, `Извлечение компонентов: ${filename}`);
    }
  }

  async createShortcuts(targetDir, options) {
    const exePath = path.join(targetDir, 'Black hole Browser.exe');
    const iconPath = path.join(targetDir, 'icon.ico');
    const icoExists = fs.existsSync(iconPath);
    const finalIcon = icoExists ? iconPath : exePath;

    let scriptLines = [];

    if (options.createDesktopShortcut) {
      scriptLines.push(`
        $desktop = [Environment]::GetFolderPath('Desktop')
        $shortcutPath = Join-Path $desktop 'Black hole Browser.lnk'
        $WshShell = New-Object -ComObject WScript.Shell
        $Shortcut = $WshShell.CreateShortcut($shortcutPath)
        $Shortcut.TargetPath = '${exePath.replace(/'/g, "''")}'
        $Shortcut.WorkingDirectory = '${targetDir.replace(/'/g, "''")}'
        $Shortcut.Description = 'Black hole Browser - Ultra-fast Dark Chromium Browser'
        $Shortcut.IconLocation = '${finalIcon.replace(/'/g, "''")}, 0'
        $Shortcut.Save()
      `);
    }

    if (options.createStartMenuShortcut) {
      scriptLines.push(`
        $startMenu = [Environment]::GetFolderPath('Programs')
        $shortcutPath = Join-Path $startMenu 'Black hole Browser.lnk'
        $WshShell = New-Object -ComObject WScript.Shell
        $Shortcut = $WshShell.CreateShortcut($shortcutPath)
        $Shortcut.TargetPath = '${exePath.replace(/'/g, "''")}'
        $Shortcut.WorkingDirectory = '${targetDir.replace(/'/g, "''")}'
        $Shortcut.Description = 'Black hole Browser - Ultra-fast Dark Chromium Browser'
        $Shortcut.IconLocation = '${finalIcon.replace(/'/g, "''")}, 0'
        $Shortcut.Save()
      `);
    }

    if (scriptLines.length > 0) {
      const psScript = scriptLines.join('\n');
      await this.runPowerShell(psScript);
    }
  }

  async registerProtocolsAndUninstaller(targetDir, makeDefault) {
    const exePath = path.join(targetDir, 'Black hole Browser.exe');
    const iconPath = path.join(targetDir, 'icon.ico');
    const uninstScriptPath = path.join(targetDir, 'uninstall.bat');

    // 1. Create clean uninstall script
    const uninstallBatContent = `@echo off
title Black hole Browser - Удаление
taskkill /F /IM "Black hole Browser.exe" >nul 2>&1
timeout /t 1 /nobreak >nul
reg delete "HKCU\\Software\\Classes\\BlackHoleHTML" /f >nul 2>&1
reg delete "HKCU\\Software\\Classes\\http\\OpenWithProgids" /v "BlackHoleHTML" /f >nul 2>&1
reg delete "HKCU\\Software\\Classes\\https\\OpenWithProgids" /v "BlackHoleHTML" /f >nul 2>&1
reg delete "HKCU\\Software\\Clients\\StartMenuInternet\\BlackHoleBrowser" /f >nul 2>&1
reg delete "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\BlackHoleBrowser" /f >nul 2>&1
reg delete "HKCU\\Software\\RegisteredApplications" /v "Black hole Browser" /f >nul 2>&1
del /q "%USERPROFILE%\\Desktop\\Black hole Browser.lnk" >nul 2>&1
del /q "%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Black hole Browser.lnk" >nul 2>&1
cd /d "%TEMP%"
rd /s /q "${targetDir}" >nul 2>&1
echo Black hole Browser успешно удален.
timeout /t 2 >nul
exit
`;
    try {
      fs.writeFileSync(uninstScriptPath, uninstallBatContent, 'utf8');
    } catch (e) {}

    // 2. PowerShell script to register classes, uninstaller in Control Panel & default browser
    const psQ = (s) => `'${String(s || '').replace(/'/g, "''")}'`;
    const psCommands = `
      $exePath = ${psQ(exePath)}
      $iconPath = ${psQ(iconPath)}
      $uninstPath = ${psQ(uninstScriptPath)}
      $installDir = ${psQ(targetDir)}
      $ver = ${psQ(this.getInstallerVersion())}

      # Registry uninstaller
      $uninstKey = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\BlackHoleBrowser"
      New-Item -Path $uninstKey -Force | Out-Null
      Set-ItemProperty -Path $uninstKey -Name "DisplayName" -Value "Black hole Browser"
      Set-ItemProperty -Path $uninstKey -Name "DisplayVersion" -Value $ver
      Set-ItemProperty -Path $uninstKey -Name "Publisher" -Value "Karasu x Gemini"
      Set-ItemProperty -Path $uninstKey -Name "DisplayIcon" -Value "$iconPath,0"
      Set-ItemProperty -Path $uninstKey -Name "UninstallString" -Value ('"' + $uninstPath + '"')
      Set-ItemProperty -Path $uninstKey -Name "InstallLocation" -Value $installDir
      Set-ItemProperty -Path $uninstKey -Name "NoModify" -Value 1 -Type DWord
      Set-ItemProperty -Path $uninstKey -Name "NoRepair" -Value 1 -Type DWord

      # HTML Document Handler
      $htmlKey = "HKCU:\\Software\\Classes\\BlackHoleHTML"
      New-Item -Path $htmlKey -Force | Out-Null
      Set-ItemProperty -Path $htmlKey -Name "(default)" -Value "Black hole HTML Document"
      New-Item -Path "$htmlKey\\DefaultIcon" -Force | Out-Null
      Set-ItemProperty -Path "$htmlKey\\DefaultIcon" -Name "(default)" -Value "$iconPath,0"
      New-Item -Path "$htmlKey\\shell\\open\\command" -Force | Out-Null
      Set-ItemProperty -Path "$htmlKey\\shell\\open\\command" -Name "(default)" -Value ('"' + $exePath + '" "%1"')

      # URL Protocols
      New-Item -Path "HKCU:\\Software\\Classes\\http\\OpenWithProgids" -Force | Out-Null
      Set-ItemProperty -Path "HKCU:\\Software\\Classes\\http\\OpenWithProgids" -Name "BlackHoleHTML" -Value ""
      New-Item -Path "HKCU:\\Software\\Classes\\https\\OpenWithProgids" -Force | Out-Null
      Set-ItemProperty -Path "HKCU:\\Software\\Classes\\https\\OpenWithProgids" -Name "BlackHoleHTML" -Value ""

      # Client Capabilities
      $clientKey = "HKCU:\\Software\\Clients\\StartMenuInternet\\BlackHoleBrowser"
      New-Item -Path $clientKey -Force | Out-Null
      Set-ItemProperty -Path $clientKey -Name "(default)" -Value "Black hole Browser"
      New-Item -Path "$clientKey\\Capabilities" -Force | Out-Null
      Set-ItemProperty -Path "$clientKey\\Capabilities" -Name "ApplicationName" -Value "Black hole Browser"
      Set-ItemProperty -Path "$clientKey\\Capabilities" -Name "ApplicationDescription" -Value "Ultra-fast Dark Chromium Browser"
      Set-ItemProperty -Path "$clientKey\\Capabilities" -Name "ApplicationIcon" -Value "$iconPath,0"
      New-Item -Path "$clientKey\\Capabilities\\FileAssociations" -Force | Out-Null
      Set-ItemProperty -Path "$clientKey\\Capabilities\\FileAssociations" -Name ".htm" -Value "BlackHoleHTML"
      Set-ItemProperty -Path "$clientKey\\Capabilities\\FileAssociations" -Name ".html" -Value "BlackHoleHTML"
      New-Item -Path "$clientKey\\Capabilities\\URLAssociations" -Force | Out-Null
      Set-ItemProperty -Path "$clientKey\\Capabilities\\URLAssociations" -Name "http" -Value "BlackHoleHTML"
      Set-ItemProperty -Path "$clientKey\\Capabilities\\URLAssociations" -Name "https" -Value "BlackHoleHTML"

      New-Item -Path "HKCU:\\Software\\RegisteredApplications" -Force | Out-Null
      Set-ItemProperty -Path "HKCU:\\Software\\RegisteredApplications" -Name "Black hole Browser" -Value "Software\\Clients\\StartMenuInternet\\BlackHoleBrowser\\Capabilities"
    `;

    await this.runPowerShell(psCommands);
  }

  runPowerShell(script) {
    return new Promise((resolve) => {
      const encoded = Buffer.from(String(script || ''), 'utf16le').toString('base64');
      const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], {
        windowsHide: true
      });
      child.on('close', () => resolve());
      child.on('error', () => resolve());
    });
  }

  runPowerShellOutput(script, timeoutMs = 4000) {
    return new Promise((resolve) => {
      const encoded = Buffer.from(String(script || ''), 'utf16le').toString('base64');
      let stdout = '';
      let settled = false;
      const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], {
        windowsHide: true
      });
      const finish = (val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(val);
      };
      const timer = setTimeout(() => {
        try { child.kill(); } catch (e) {}
        finish(stdout);
      }, timeoutMs);
      child.stdout.on('data', (chunk) => {
        stdout += chunk.toString('utf8');
      });
      child.on('close', () => finish(stdout));
      child.on('error', () => finish(''));
    });
  }

  async stopRunningBrowserForUpdate(targetDir) {
    if (process.platform !== 'win32') return;
    const normalizedDir = this.normalizeCandidateDir(targetDir);
    const dirPrefix = normalizedDir ? `${normalizedDir.toLowerCase()}\\` : '';
    const escapedPrefix = dirPrefix.replace(/'/g, "''");
    const stopScript = `
      Get-Process -Name 'Black hole Browser' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
      if ('${escapedPrefix}') {
        @('winws', 'winws2', 'ciadpi') | ForEach-Object {
          Get-Process -Name $_ -ErrorAction SilentlyContinue | Where-Object {
            $_.Path -and $_.Path.ToLower().StartsWith('${escapedPrefix}')
          } | Stop-Process -Force -ErrorAction SilentlyContinue
        }
      }
    `;
    await this.runPowerShellOutput(stopScript, 4000);
    await new Promise(r => setTimeout(r, 400));
  }

  async install(options) {
    const targetDir = this.normalizeCandidateDir(options.targetPath) || this.getDefaultInstallPath();

    try {
      const isUpdatingExisting = fs.existsSync(path.join(targetDir, 'Black hole Browser.exe'));
      if (isUpdatingExisting) {
        this.notifyProgress(3, 'Закрытие запущенного браузера перед обновлением...');
        await this.stopRunningBrowserForUpdate(targetDir);
      }

      this.notifyProgress(5, 'Подготовка директории установки...');

      const srcDir = this.getSourcePayloadDir();
      if (!srcDir || !fs.existsSync(srcDir)) {
        throw new Error('Не найден исходный пакет файлов браузера (dist_clean).');
      }

      this.notifyProgress(8, isUpdatingExisting ? 'Подготовка и распаковка пакета обновления...' : 'Подготовка и распаковка файлов...');
      await this.waitForPayloadReady(srcDir);

      this.notifyProgress(10, isUpdatingExisting ? 'Обновление ядра и ресурсов Chromium...' : 'Распаковка ядра и ресурсов Chromium...');
      await this.copyFolderWithProgress(srcDir, targetDir, 10, 80);

      this.notifyProgress(85, 'Создание ярлыков...');
      await this.createShortcuts(targetDir, options);

      this.notifyProgress(92, 'Настройка реестра и ассоциаций...');
      await this.registerProtocolsAndUninstaller(targetDir, options.makeDefault);

      this.notifyProgress(100, isUpdatingExisting ? 'Обновление успешно завершено! 🚀' : 'Установка успешно завершена! 🚀');
      await new Promise(r => setTimeout(r, 600));

      this.notifyComplete(targetDir, options.launchAfter);
    } catch (err) {
      console.error('[Installer Error]:', err);
      this.notifyError(err.message || 'Ошибка установки');
    }
  }

  async uninstall(targetDir) {
    const finalDir = targetDir || this.getDefaultInstallPath();

    try {
      this.notifyUninstallProgress(15, 'Завершение процессов Black hole Browser...');
      await this.runPowerShell('taskkill /F /IM "Black hole Browser.exe" > $null 2>&1');
      await new Promise(r => setTimeout(r, 300));

      this.notifyUninstallProgress(40, 'Удаление ярлыков с Рабочего стола и меню Пуск...');
      const psRemoveShortcuts = `
        $desktop = [Environment]::GetFolderPath('Desktop')
        $desktopLnk = Join-Path $desktop 'Black hole Browser.lnk'
        if (Test-Path $desktopLnk) { Remove-Item -Path $desktopLnk -Force -ErrorAction SilentlyContinue }

        $startMenu = [Environment]::GetFolderPath('Programs')
        $startLnk = Join-Path $startMenu 'Black hole Browser.lnk'
        if (Test-Path $startLnk) { Remove-Item -Path $startLnk -Force -ErrorAction SilentlyContinue }
      `;
      await this.runPowerShell(psRemoveShortcuts);
      await new Promise(r => setTimeout(r, 300));

      this.notifyUninstallProgress(65, 'Очистка реестра Windows и ассоциаций...');
      const psCleanRegistry = `
        Remove-Item -Path "HKCU:\\Software\\Classes\\BlackHoleHTML" -Recurse -Force -ErrorAction SilentlyContinue
        Remove-ItemProperty -Path "HKCU:\\Software\\Classes\\http\\OpenWithProgids" -Name "BlackHoleHTML" -ErrorAction SilentlyContinue
        Remove-ItemProperty -Path "HKCU:\\Software\\Classes\\https\\OpenWithProgids" -Name "BlackHoleHTML" -ErrorAction SilentlyContinue
        Remove-Item -Path "HKCU:\\Software\\Clients\\StartMenuInternet\\BlackHoleBrowser" -Recurse -Force -ErrorAction SilentlyContinue
        Remove-Item -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\BlackHoleBrowser" -Recurse -Force -ErrorAction SilentlyContinue
        Remove-ItemProperty -Path "HKCU:\\Software\\RegisteredApplications" -Name "Black hole Browser" -ErrorAction SilentlyContinue
      `;
      await this.runPowerShell(psCleanRegistry);
      await new Promise(r => setTimeout(r, 300));

      this.notifyUninstallProgress(85, 'Удаление файлов программы...');
      if (fs.existsSync(finalDir)) {
        try {
          await fs.promises.rm(finalDir, { recursive: true, force: true });
        } catch (rmErr) {
          // If locked, use powershell fallback
          await this.runPowerShell(`Remove-Item -Path '${finalDir.replace(/'/g, "''")}' -Recurse -Force -ErrorAction SilentlyContinue`);
        }
      }

      this.notifyUninstallProgress(100, 'Браузер успешно удален! 🗑️');
      await new Promise(r => setTimeout(r, 600));

      this.notifyUninstallComplete();
    } catch (err) {
      console.error('[Uninstall Error]:', err);
      this.notifyUninstallError(err.message || 'Ошибка удаления');
    }
  }

  launchBrowser(targetDir) {
    const finalDir = targetDir || this.getDefaultInstallPath();
    const exePath = path.join(finalDir, 'Black hole Browser.exe');
    if (fs.existsSync(exePath)) {
      const child = spawn(exePath, [], {
        detached: true,
        stdio: 'ignore'
      });
      child.unref();
    }
  }
}

module.exports = InstallEngine;
