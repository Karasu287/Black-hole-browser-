const { ipcRenderer, webFrame } = require('electron');

(function setupExtensionPopupPreload() {
  const watchedInputs = new WeakSet();
  let dialogActive = false;

  const notifyDialogOpenSync = () => {
    dialogActive = true;
    try {
      ipcRenderer.sendSync('extension-popup-file-dialog-sync', { open: true });
    } catch (_) {}
  };

  const notifyDialogClosed = () => {
    if (!dialogActive) return;
    dialogActive = false;
    try {
      ipcRenderer.send('extension-popup-file-dialog-state', { open: false });
    } catch (_) {}
  };

  const watchFileInput = (input) => {
    if (!input || watchedInputs.has(input)) return;
    watchedInputs.add(input);
    const onDone = () => notifyDialogClosed();
    input.addEventListener('change', onDone);
    input.addEventListener('cancel', onDone);
  };

  window.addEventListener('__bh_ext_file_dialog_sync__', (ev) => {
    const detail = ev && ev.detail ? ev.detail : {};
    if (detail.open) {
      notifyDialogOpenSync();
    } else {
      notifyDialogClosed();
    }
  });

  document.addEventListener('click', (event) => {
    const target = event.target;
    if (target && target.tagName === 'INPUT' && String(target.type || '').toLowerCase() === 'file') {
      watchFileInput(target);
      notifyDialogOpenSync();
    }
  }, true);

  // Also fallback when focus returns to popup window if browser skips cancel event
  window.addEventListener('focus', () => {
    if (dialogActive) {
      setTimeout(() => {
        if (dialogActive && document.hasFocus()) {
          notifyDialogClosed();
        }
      }, 180);
    }
  });

  // Main-world hooks for showPicker / File System Access APIs
  try {
    webFrame.executeJavaScript(`
      (function () {
        if (window.__bhExtPopupDialogHooks) return;
        window.__bhExtPopupDialogHooks = true;

        const signal = (open) => {
          try {
            window.dispatchEvent(new CustomEvent('__bh_ext_file_dialog_sync__', { detail: { open: !!open } }));
          } catch (_) {}
        };

        if (typeof HTMLInputElement !== 'undefined' && HTMLInputElement.prototype.showPicker) {
          const origShowPicker = HTMLInputElement.prototype.showPicker;
          HTMLInputElement.prototype.showPicker = function () {
            if (String(this.type || '').toLowerCase() === 'file') {
              signal(true);
            }
            return origShowPicker.apply(this, arguments);
          };
        }

        ['showOpenFilePicker', 'showSaveFilePicker', 'showDirectoryPicker'].forEach((apiName) => {
          const orig = window[apiName];
          if (typeof orig === 'function') {
            window[apiName] = function () {
              signal(true);
              try {
                const res = orig.apply(this, arguments);
                if (res && typeof res.finally === 'function') {
                  return res.finally(() => signal(false));
                }
                return res;
              } catch (err) {
                signal(false);
                throw err;
              }
            };
          }
        });
      })();
    `, true).catch(() => {});
  } catch (_) {}
})();
