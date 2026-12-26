document.addEventListener('DOMContentLoaded', async () => {
  const pathInput = document.getElementById('install-path-input');
  const btnBrowse = document.getElementById('btn-browse');
  const chkDesktop = document.getElementById('chk-desktop');
  const chkStartmenu = document.getElementById('chk-startmenu');
  const chkDefault = document.getElementById('chk-default');
  const chkLaunch = document.getElementById('chk-launch');
  const buttonsRow = document.getElementById('buttons-row');
  const btnInstall = document.getElementById('btn-install');
  const btnInstallLabel = document.getElementById('btn-install-label');
  const btnUninstall = document.getElementById('btn-uninstall');
  const settingsCard = document.getElementById('settings-card');
  const installedBanner = document.getElementById('installed-banner');
  const installedText = document.getElementById('installed-text');
  const heroTitle = document.getElementById('hero-title');
  const heroSubtitle = document.getElementById('hero-subtitle');
  const progressContainer = document.getElementById('progress-container');
  const progressFill = document.getElementById('progress-fill');
  const statusText = document.getElementById('status-text');
  const percentText = document.getElementById('percent-text');
  const finishContainer = document.getElementById('finish-container');
  const btnLaunch = document.getElementById('btn-launch');
  const btnCloseApp = document.getElementById('btn-close-app');
  const winMin = document.getElementById('win-min');
  const winClose = document.getElementById('win-close');
  const errorBox = document.getElementById('error-box');

  let installedTargetPath = '';
  let isInstalled = false;
  let currentInstallerVersion = '1.14.0';
  let autoUpdateStarted = false;

  // Defer background video playback slightly so initial window & controls paint first
  const bgVideo = document.getElementById('bg-video');
  if (bgVideo) {
    requestAnimationFrame(() => {
      setTimeout(() => {
        try {
          bgVideo.play().catch(() => {});
        } catch (e) {}
      }, 40);
    });
  }

  // 0 & 1. Fetch version, default install path & launch config in parallel
  const [verRes, defPathRes, launchCfg] = await Promise.all([
    (window.installerAPI && typeof window.installerAPI.getInstallerVersion === 'function')
      ? window.installerAPI.getInstallerVersion().catch(() => '')
      : Promise.resolve(''),
    (window.installerAPI && typeof window.installerAPI.getDefaultInstallPath === 'function')
      ? window.installerAPI.getDefaultInstallPath().catch(() => '')
      : Promise.resolve(''),
    (window.installerAPI && typeof window.installerAPI.getLaunchConfig === 'function')
      ? window.installerAPI.getLaunchConfig().catch(() => null)
      : Promise.resolve(null)
  ]);

  if (verRes) {
    currentInstallerVersion = verRes;
    const vTag = document.querySelector('.version-tag');
    if (vTag) vTag.textContent = 'v' + verRes;
  }
  pathInput.value = (launchCfg && launchCfg.targetDir) || defPathRes || 'C:\\Program Files\\Black hole Browser';

  // Detect installed status (autoDiscover=true on startup finds existing install anywhere on PC)
  async function refreshInstalledStatus(autoDiscover = false) {
    try {
      if (window.installerAPI && typeof window.installerAPI.checkInstalledStatus === 'function') {
        const currentInput = autoDiscover ? '' : pathInput.value;
        const info = await window.installerAPI.checkInstalledStatus(currentInput, { autoDiscover });
        if (info && info.isInstalled) {
          isInstalled = true;
          installedTargetPath = info.installPath;
          if (info.installPath && (autoDiscover || !pathInput.value.trim())) {
            pathInput.value = info.installPath;
          }
          installedBanner.style.display = 'flex';
          installedText.textContent = `Обнаружена установленная версия (v${info.version || currentInstallerVersion}) — обновление`;
          btnInstallLabel.textContent = '⚡ ОБНОВИТЬ / ПЕРЕУСТАНОВИТЬ';
          btnUninstall.style.display = 'flex';
        } else {
          isInstalled = false;
          if (autoDiscover && !pathInput.value.trim()) {
            pathInput.value = (info && info.installPath) || defPathRes || 'C:\\Program Files\\Black hole Browser';
          }
          installedBanner.style.display = 'none';
          btnInstallLabel.textContent = '⚡ УСТАНОВИТЬ';
          btnUninstall.style.display = 'none';
        }
      }
    } catch (e) {
      console.warn('Check installed error:', e);
    }
  }

  function beginInstall(isAutoUpdate = false) {
    const targetPath = (pathInput.value || installedTargetPath || '').trim();
    if (!targetPath) {
      showError('Пожалуйста, укажите папку для установки.');
      return;
    }

    hideError();
    if (isAutoUpdate) {
      heroTitle.textContent = 'Обновление Black hole Browser';
      heroSubtitle.textContent = `Автоматическая установка версии v${currentInstallerVersion}...`;
      statusText.textContent = 'Подготовка к автоматическому обновлению...';
    }
    buttonsRow.style.display = 'none';
    installedBanner.style.display = 'none';
    settingsCard.style.opacity = '0.5';
    settingsCard.style.pointerEvents = 'none';
    progressFill.classList.remove('red');
    progressContainer.style.display = 'flex';

    const options = {
      targetPath,
      createDesktopShortcut: chkDesktop.checked,
      createStartMenuShortcut: chkStartmenu.checked,
      makeDefault: chkDefault.checked,
      launchAfter: chkLaunch.checked
    };

    if (window.installerAPI) {
      window.installerAPI.startInstall(options);
    }
  }

  function triggerAutoUpdate(overrideTargetDir = '') {
    if (autoUpdateStarted) return;
    autoUpdateStarted = true;
    if (overrideTargetDir && overrideTargetDir.trim()) {
      pathInput.value = overrideTargetDir.trim();
    }
    beginInstall(true);
  }

  // If launched with --auto-update from browser updater, verify target path and start immediately
  const hasPresetTarget = Boolean(launchCfg && launchCfg.targetDir && launchCfg.targetDir.trim());
  if (hasPresetTarget) {
    await refreshInstalledStatus(false);
    if (!isInstalled) {
      await refreshInstalledStatus(true);
    }
  } else {
    await refreshInstalledStatus(true);
  }

  if (launchCfg && launchCfg.autoUpdate) {
    triggerAutoUpdate(launchCfg.targetDir || installedTargetPath || '');
  }

  pathInput.addEventListener('input', () => {
    refreshInstalledStatus(false);
  });

  // 2. Window minimize and close
  if (winMin) {
    winMin.addEventListener('click', () => {
      if (window.installerAPI) window.installerAPI.minimizeWindow();
    });
  }

  if (winClose) {
    winClose.addEventListener('click', () => {
      if (window.installerAPI) window.installerAPI.closeWindow();
    });
  }

  // 3. Browse install folder
  if (btnBrowse) {
    btnBrowse.addEventListener('click', async () => {
      if (window.installerAPI) {
        const chosen = await window.installerAPI.browseInstallPath(pathInput.value);
        if (chosen) {
          pathInput.value = chosen;
          refreshInstalledStatus();
        }
      }
    });
  }

  // 4. Start installation
  if (btnInstall) {
    btnInstall.addEventListener('click', () => beginInstall(false));
  }

  // 5. Start uninstallation
  if (btnUninstall) {
    btnUninstall.addEventListener('click', () => {
      const targetPath = (pathInput.value || installedTargetPath || '').trim();
      hideError();
      heroTitle.textContent = 'Удаление Black hole Browser';
      heroSubtitle.textContent = 'Очистка компонентов, ярлыков и настроек...';
      buttonsRow.style.display = 'none';
      installedBanner.style.display = 'none';
      settingsCard.style.display = 'none';
      progressFill.classList.add('red');
      progressContainer.style.display = 'flex';

      if (window.installerAPI) {
        window.installerAPI.startUninstall(targetPath);
      }
    });
  }

  // 6. Progress & Complete events
  if (window.installerAPI) {
    // Install progress
    window.installerAPI.onInstallProgress(({ percent, status }) => {
      const p = Math.min(100, Math.max(0, percent || 0));
      progressFill.style.width = p + '%';
      percentText.textContent = p + '%';
      if (status) statusText.textContent = status;
    });

    // Install complete
    window.installerAPI.onInstallComplete(({ targetPath, launchAfter }) => {
      installedTargetPath = targetPath;
      progressFill.style.width = '100%';
      percentText.textContent = '100%';
      statusText.textContent = 'Установка успешно завершена! 🚀';

      setTimeout(() => {
        progressContainer.style.display = 'none';
        finishContainer.style.display = 'flex';
        btnLaunch.style.display = 'flex';
        btnCloseApp.style.display = 'none';

        if (launchAfter) {
          btnLaunch.textContent = '🚀 ЗАПУСК БРАУЗЕРА... (ЧЕРЕЗ 2 СЕК)';
          let countdown = 2;
          const timer = setInterval(() => {
            countdown--;
            if (countdown <= 0) {
              clearInterval(timer);
              window.installerAPI.launchBrowser(installedTargetPath);
            } else {
              btnLaunch.textContent = `🚀 ЗАПУСК БРАУЗЕРА... (ЧЕРЕЗ ${countdown} СЕК)`;
            }
          }, 1000);
        }
      }, 800);
    });

    // Install error
    window.installerAPI.onInstallError(({ error }) => {
      progressContainer.style.display = 'none';
      buttonsRow.style.display = 'flex';
      settingsCard.style.opacity = '1';
      settingsCard.style.pointerEvents = 'auto';
      showError(error || 'Произошла ошибка при установке.');
    });

    // Uninstall progress
    window.installerAPI.onUninstallProgress(({ percent, status }) => {
      const p = Math.min(100, Math.max(0, percent || 0));
      progressFill.style.width = p + '%';
      percentText.textContent = p + '%';
      if (status) statusText.textContent = status;
    });

    // Uninstall complete
    window.installerAPI.onUninstallComplete(({ message }) => {
      progressFill.style.width = '100%';
      percentText.textContent = '100%';
      statusText.textContent = message || 'Браузер успешно удален! 🗑️';

      setTimeout(() => {
        progressContainer.style.display = 'none';
        finishContainer.style.display = 'flex';
        btnLaunch.style.display = 'none';
        btnCloseApp.style.display = 'flex';
        heroTitle.textContent = 'Удаление завершено';
        heroSubtitle.textContent = 'Black hole Browser полностью удален с компьютера.';
      }, 800);
    });

    // Uninstall error
    window.installerAPI.onUninstallError(({ error }) => {
      progressContainer.style.display = 'none';
      buttonsRow.style.display = 'flex';
      settingsCard.style.display = 'flex';
      settingsCard.style.opacity = '1';
      settingsCard.style.pointerEvents = 'auto';
      showError(error || 'Произошла ошибка при удалении.');
    });

    // Direct uninstall mode triggered from CLI (--uninstall)
    window.installerAPI.onTriggerUninstallMode(() => {
      if (btnUninstall) {
        btnUninstall.click();
      }
    });

    // Direct auto-update mode triggered from CLI (--auto-update)
    if (typeof window.installerAPI.onTriggerAutoUpdate === 'function') {
      window.installerAPI.onTriggerAutoUpdate((payload) => {
        triggerAutoUpdate((payload && payload.targetDir) || '');
      });
    }
  }

  // 7. Launch button & Close App button
  if (btnLaunch) {
    btnLaunch.addEventListener('click', () => {
      if (window.installerAPI) {
        window.installerAPI.launchBrowser(installedTargetPath);
      }
    });
  }

  if (btnCloseApp) {
    btnCloseApp.addEventListener('click', () => {
      if (window.installerAPI) {
        window.installerAPI.closeWindow();
      }
    });
  }

  function showError(msg) {
    if (errorBox) {
      errorBox.textContent = msg;
      errorBox.style.display = 'block';
    }
  }

  function hideError() {
    if (errorBox) {
      errorBox.style.display = 'none';
    }
  }
});
