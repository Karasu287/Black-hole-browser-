# 📜 Changelog / История изменений — Black hole Browser

All notable changes, optimizations, and features across Black hole Browser releases.

## [v1.16.7.1] — 2026-12-31

### 🇬🇧 English: Small Fix — Status Pill Toggle & Per-Tab Wheel Volume Control
- **Status Pill Toggle (`settings.html`, `newtab.html`, `storage.js`)**: added a toggle in Settings → Appearance → New Tab to show/hide the `Chromium 64-bit Core · Менеджер паролей активен · Zero-Copy GPU` status bar.
- **Per-Tab Wheel Volume Control (`app.js`, `styles.css`, `viewManager.js`, `ipcHandlers.js`, `preload.js`)**: scroll the mouse wheel directly over any audio tab (`±5%`) with a translucent neon bottom volume indicator bar, relative volume scaling (no sudden spikes on YouTube), and persistent audio icon for tabs with intermittent SFX.

---

### 🇷🇺 Русский: Мелкий фикс — тумблер плашки статуса и управление громкостью вкладок
- **Тумблер плашки статуса**: в **Настройки → Внешний вид → Главная страница (New Tab)** добавлена возможность скрыть строку «Chromium 64-bit Core · Менеджер паролей активен · Zero-Copy GPU» на новой вкладке.
- **Управление громкостью вкладок колёсиком мыши**: прокрутка колёсиком прямо по вкладке со звуком плавно регулирует её громкость (`±5%`, `0%–100%` с авто-mute на `0%`) и отображает полупрозрачную неоновую полоску-индикатор снизу вкладки.
- **Плавный уровень звука**: реализовано относительное масштабирование громкости (без скачка до `100%` на YouTube) и сохранение иконки звука на вкладках с редкими звуковыми эффектами.

---

## [v1.16.7] — 2026-12-29

### 🇬🇧 English: UI Fonts, Starfield Controls, Stylized Tab Icons & Drag Polish
- **Custom UI Font (`settings.html`, `app.js`, internal pages)**: added `Segoe UI`, `Trebuchet MS`, `Consolas`, and `Verdana` selector in Settings → Appearance with live inheritance across all internal pages (`settings`, `history`, `downloads`, `newtab`, bubbles, error page). Fixed `* { font-family }` overrides that blocked live font switching.
- **Tab-Bar Starfield Customization (`settings.html`, `styles.css`, `app.js`, `storage.js`)**: added toggle, color picker, style (`twinkle` / `static` / `fast`), and opacity slider (`10%–100%`).
- **Stylized SVG Tab Icons (`app.js`, `styles.css`)**: replaced emoji badges with neon crescent moon (Sleep, variant A) and rounded neon micro-badge speaker (Audio/Mute, variant C) for both horizontal and vertical tabs.
- **Tab Alignment & Pinned Sleep Layout (`styles.css`)**: aligned titles and SVG badges on a single midline, kept pinned tab favicons centered and dimmed with the sleep crescent centered on top, and pushed the sleep crescent right on unpinned non-hovered tabs.
- **Tab Dragging & Density (`app.js`, `styles.css`, `viewManager.js`)**: fixed dragging an unpinned tab to the very start immediately after pinned tabs; fixed compact/spacious density sizing and active tab indicator styles; added cross-window floating drag preview.
- **Video Translation, Favicon Cache & History Cap**: removed Groq/VOT leftovers, kept local `whisper.cpp` + XTTS/Fish Speech + CUDA/CPU selector, added optimized 32×32 favicon disk cache and configurable `maxHistoryItems`.

---

### 🇷🇺 Русский: Шрифт интерфейса, звёзды, стилизованные иконки и полировка вкладок
- **Выбор шрифта интерфейса**: `Segoe UI`, `Trebuchet MS`, `Consolas` и `Verdana` в **Настройки → Внешний вид** с мгновенным применением во всех внутренних страницах и панелях (исправлено перекрытие `* { font-family }`).
- **Настройка звёздного неба**: отключение, выбор цвета, стиля (`twinkle` / `static` / `fast`) и яркости (`10%–100%`) на панели вкладок.
- **Новые неоновые SVG-иконки вкладок**: полумесяц сна (вариант A) и микро-бейдж звука/мута (вариант C) в верхней и вертикальной панелях.
- **Выравнивание вкладок**: ровная центральная линия текста и иконок; на закреплённых спящих вкладках иконка затемнена и остаётся по центру под полумесяцем, на обычных полумесяц прижат к правому краю.
- **Перетаскивание вкладок**: исправлено перетягивание обычной вкладки в самое начало сразу после закреплённых, поправлена плотность интерфейса (`compact`/`spacious`) и индикатор активной вкладки.
- **Прочее**: убраны остатки Groq/VOT, оставлены локальный `whisper.cpp` и XTTS/Fish Speech (CUDA/CPU), добавлены кэш фавиконок и лимит истории.

---

## [v1.16.6.2] — 2026-12-28

### 🇬🇧 English: Small Fix — Settings Keys Sync & Clock Style
- Fixed 16 mismatched setting keys in `settings.html` so changes immediately apply across the browser (`clockStyle`, `clockScale`, `clockPosition`, `newTabBackgroundType`/`newTabBackgroundImage`, `restoreSessionOnStartup`, `openNewTabOnStartup`, `bubbleDimmingOpacity` 0..1 scale, `websiteDarkTheme`, `youtubeDpiBypassEnabled`, `customDnsServers`, `adBlockYouTubeAutoSkip`, `pipAutoTabSwitch`, `pipFloatingButtonEnabled`, `pipSeekStepSeconds`, `tabSleepEnabled`, `tabSleepMinutes`).

---

### 🇷🇺 Русский: Мелкий фикс — стиль часов и синхронизация настроек
- Исправлены 16 несовпадающих ключей в новой вкладке **Настройки** ([settings.html](file:///c:/ai%20barmalei/src/renderer/settings.html)): теперь сразу применяются стиль, размер и положение часов, фон главной страницы, восстановление сессии, затемнение панелей, тёмная тема сайтов, DPI/DNS, YouTube AdBlock, PiP и сон вкладок.

---

## [v1.16.6.1] — 2026-12-28

### 🇬🇧 English: Small Fix — Optimization, YouTube Resume, Live Lock Icon & UI Polish
- **RAM & CPU Optimization (`main.js`, `viewManager.js`)**: disabled `component-update` and `domain-reliability`, skipped spare new-tab warmup while minimized, and triggered `global.gc()` after tab hibernation.
- **YouTube Timestamp Restore (`viewManager.js`)**: saves `video.currentTime` (`?t=<sec>s`) before hibernating YouTube tabs so waking them resumes playback.
- **Live Address Bar Lock Icon (`app.js`, `styles.css`)**: shows HTTPS (green), HTTP (amber), local (neutral), and search icon while typing/on internal pages; clicking copies the URL.
- **UI Consistency (`settings.html`, `history.html`, `downloads.html`)**: unified palette, typography, and `18px` brand title across internal pages and added the matching neon gear badge in Settings.

---

### 🇷🇺 Русский: Мелкий фикс — оптимизация, тайминги YouTube и живой замочек
- **Оптимизация памяти и CPU**: отключены лишние фоновые сервисы Chromium (`component-update`, `domain-reliability`), скрытая новая вкладка не греется при свёрнутом окне, добавлен вызов GC после выгрузки вкладки.
- **YouTube**: при выгрузке (гибернации) вкладки сохраняется тайминг видео (`?t=<sec>s`).
- **Замочек в адресной строке**: стал живым — зелёный для HTTPS, янтарный для HTTP, серый для локальных страниц, лупа при вводе; клик копирует ссылку.
- **Интерфейс**: выровнены цвета, шрифты и размер заголовка между Настройками, Историей и Загрузками; в шапку Настроек добавлена неоновая иконка-шестерёнка.

---

## [v1.16.6] — 2026-12-26

### 🇬🇧 English: Settings Tab, Themes, UI Icons & Smooth Tab Drag
- New dedicated `eclipse://settings` tab with sidebar mini-tabs, global search, live clock style preview, and minimalist thin neon-contour icons (also applied across History & Downloads).
- Added 1-click theme presets (`Void OLED`, `Obsidian Purple`, `Cyber Cyan`, `Crimson Dark`) with matching live backgrounds, UI density selector, active tab indicator styles, toolbar button customizer, and automatic WCAG accent text contrast.
- Fixed shortcuts listing/editing and vertical tabs live toggles in the new Settings tab.
- Replaced jittery HTML5 horizontal tab drag with smooth X-axis locked pointer dragging, plus seamless detach-to-new-window and cross-window drop transfer.
- Added automatic installer update launch (`--auto-update`) and session protection against blank/secondary windows overwriting saved tabs.

---

### 🇷🇺 Русский: Обновление — новая вкладка настроек, темы и плавные вкладки
- Новая вкладка **Настройки** с боковым меню, поиском, превью часов и новыми неоновыми иконками (также обновлены История и Загрузки).
- **Кастомизация**: 4 темы в 1 клик (*Void OLED, Obsidian Purple, Cyber Cyan, Crimson Dark*), плотность интерфейса, стиль активной вкладки, конструктор кнопок панели и автоконтраст текста на ярких цветах.
- Исправлены **Горячие клавиши** и переключение **Вертикальных вкладок** в настройках, синхронизированы фоны вкладок без перезагрузки.
- Плавное перетаскивание вкладок строго по оси X, отцепление в новое окно и перенос в другое открытое окно.
- Автозапуск обновления в установщике и защита сессии от перезаписи пустым окном.

---

## [v1.16.5.2] — 2026-12-26

### 🇬🇧 English: Hotfix — Verification Check Cleanup
- Fixed verification check issues by removing unnecessary environment/header overrides (`tabPreload.js`, `main.js`, `googleAuthHelper.js`), letting Chromium 130 send genuine native Client Hints, JS APIs, and valid `Accept-Language` headers.

---

### 🇷🇺 Русский: Мелкий фикс — проверка браузера
- Фикс проверки: убраны лишние подмены окружения и заголовков (`tabPreload.js`, `main.js`, `googleAuthHelper.js`), браузер теперь передаёт нативные данные Chromium 130 и корректный `Accept-Language`.

---

## [v1.16.5.1] — 2026-12-25

### 🇬🇧 English: Hotfix — Reload Loops, Google Sign-In & Dark-Mode White Flash
- **Eliminated Infinite Reload Loops (`viewManager.js`)**:
  - Removed all `webContents.setUserAgent()` calls during `will-navigate` / `will-redirect` (in Electron 33, `setUserAgent()` unconditionally reloads the last committed entry, causing ~330ms infinite loops on `mail.google.com`, wiping typed email on `WebLiteSignIn`, and breaking Passkey `challenge/pk/presend`).
  - Switched User-Agent transitions cleanly to `loadURL(url, { userAgent })` strictly for main-frame navigations into Google Auth (`isMainFrame === true`), tracking `_bhActiveUA` without restarting return redirects.
- **Fixed White Screen Flashes on Navigation (`viewManager.js`)**:
  - Replaced hardcoded `#ffffff` `WebContentsView` background on HTTP/HTTPS tabs with theme-aware `#0b0d14` (dark) / `#f8fafc` (light) in `createWebContentsView` and `did-start-navigation`.

---

### 🇷🇺 Русский: Мелкий фикс — циклы обновлений, вход Google и белые экраны
- Исправлены бесконечные обновления страниц (~0.3–0.5 с) и сброс ввода на `mail.google.com`, `accounts.google.com` и Passkey: полностью убран `webContents.setUserAgent()` из редиректов, переключение User-Agent идёт через `loadURL(url, { userAgent })` только для главного фрейма.
- Убраны белые экраны при открытии вкладок и переходе на сайты в тёмной теме (`#0b0d14` вместо жёсткого `#ffffff`).

---

## [v1.16.5] — 2026-12-24

### 🇬🇧 English: Consolidated v1.16.4.x Release + Stability, Favicon & Installer Fixes
- **All `v1.16.4.x` Sub-Releases Consolidated**: combines all updates and fixes from `v1.16.4.1`, `v1.16.4.2`, and `v1.16.4.3` into a single stable build (AdBlock v2 with AdGuard/Peter Lowe lists & uBO scriptlets, minimizable bottom-left update panel, instant spare new tabs & faster `newtab.html` favicons, navigation `ReferenceError` fix, Google Account / Twitch OAuth popup fix).
- **Installer Auto-Detection (`installEngine.js`, `main.js`, `preload.js`, `renderer.js`)**:
  - Automatically discovers existing installations (running process, Windows Registry, `.lnk` shortcuts, fixed drive roots, standard folders; excludes local dev build directories) and fills the install path for one-click updating.
  - Stops running `Black hole Browser.exe` (and bundled `winws`/`ciadpi` inside the target folder only) before overwriting files, reads version from `version.json`/`package.json`, and fixes double-backslash registry writes.
- **Tab Favicon Flicker & Fallback Fix (`app.js`, `ipcHandlers.js`)**:
  - Removed the `google.com/favicon.ico` `onerror` fallback on tabs, vertical tabs, and drag ghosts; broken icons now cache in `failedTabFavicons` and fall back to a neutral globe SVG.
  - Added `renderTabFavicon()` and `patchTabVisualsInPlace()` with `<img>` reuse so updating one tab no longer flashes every tab icon.
  - Prioritized direct `${origin}/favicon.ico` before third-party favicon services in `resolve-shortcut-favicon`.
- **Reload-Loop Protection (`viewManager.js`)**:
  - Restricted `syncViewUserAgent()` `loadURL` restarts strictly to transitions *into* Google Auth (preserving `POST` callbacks), added `_uaRestartHistory` loop guard, and adjusted `render-process-gone` retry backoff (`800ms` / `2000ms`) with a 10s stability reset.
- **Cleaner Page Environment (`tabPreload.js`)**:
  - Preserved native `navigator.webdriver === false`, scoped `chrome.webstorePrivate` / `chrome.webstore` / `chrome.management` stubs strictly to Chrome Web Store hosts, and skipped prototype patches on `google.*/sorry`.

---

### 🇷🇺 Русский: Единый релиз (все подверсии 1.16.4.x) и мелкие фиксы
- **Объединены все подверсии `1.16.4`**: все изменения и исправления из `v1.16.4.1`, `v1.16.4.2` и `v1.16.4.3` скомпилированы в эту версию (AdBlock v2 на базах AdGuard + Peter Lowe, мини-панель обновления снизу слева, мгновенное открытие новых вкладок и кэш иконок на главной, фикс `syncViewUserAgent`, фикс входа в Google-аккаунт и OAuth-попапов Twitch).
- **Автопоиск браузера в установщике (`installEngine.js`, `main.js`, `preload.js`, `renderer.js`)**: установщик сам находит уже установленную копию (по процессу, реестру, ярлыкам, корням дисков и стандартным папкам), сразу подставляет её путь для обновления, корректно закрывает запущенный браузер перед перезаписью файлов и пишет пути в реестр без двойных слешей.
- **Исправлены мелькание и подмена иконок вкладок (`app.js`, `ipcHandlers.js`)**: убрана подмена сломанных фавиконок на иконку Google (теперь ставится нейтральный SVG-глобус с кэшем `failedTabFavicons`), добавлено точечное обновление вкладок без пересоздания всех `<img>`, а загрузка иконок сначала идёт напрямую с самого сайта.
- **Защита от циклических перезагрузок страниц (`viewManager.js`)**: в `syncViewUserAgent` перезапуск `loadURL` оставлен только при переходе на страницы Google Auth и защищён лимитом повторов (`_uaRestartHistory`), увеличена задержка автовосстановления вкладки (`800 мс` / `2000 мс`) со сбросом счётчика после 10 секунд стабильной работы.
- **Аккуратная работа на сайтах и страницах Google (`tabPreload.js`)**: сохранено нативное `navigator.webdriver === false`, эмуляция `chrome.webstorePrivate` / `chrome.webstore` / `chrome.management` ограничена Chrome Web Store, пропущена инъекция патчей на `google.*/sorry`.

---

## [v1.16.4.3] — 2026-12-24

### 🇬🇧 English: Google Account Sign-In & OAuth Popup Fix
- **Fixed Google Account Login & Chooser Loop (`googleAuthHelper.js`, `main.js`, `viewManager.js`, `tabPreload.js`, `adBlocker.js`)**:
  - Resolved the redirect loop on Google account selection and Google OAuth sign-in on sites such as Twitch by disabling `FedCm`, preserving `window.opener` in OAuth popups, switching User-Agent cleanly on `will-navigate` (including regional `accounts.google.*` / `consent.google.*` domains), and skipping stealth/AdBlock hooks on authentication and anti-bot challenge hosts.

---

### 🇷🇺 Русский: Исправление входа в Google-аккаунт
- Исправлен баг со входом в Google-аккаунт (исчез цикл возврата на выбор аккаунта и починена авторизация через Google на сайтах, включая Twitch).
- Улучшена работа OAuth-окон и переключение профиля браузера на страницах входа Google без вмешательства блокировщика рекламы и сторонних скриптов.

---

## [v1.16.4.2] — 2026-12-23

### 🇬🇧 English: Navigation Bugfix & Faster Tab Opening from New Tab
- **Fixed Navigation `ReferenceError` (`viewManager.js`)**: moved `isGoogleAuthUrl` and `syncViewUserAgent` onto `ViewManager` prototype methods so `will-navigate`, `will-redirect`, and `did-start-navigation` no longer throw `ReferenceError: syncViewUserAgent is not defined`.
- **Reliable Spare New-Tab Pre-Warming (`viewManager.js`)**: always schedule `scheduleSpareNewTabWarmup` after active tab creation when no spare view exists yet (and `.unref()` the hibernation watchdog interval), keeping `+` / `Ctrl+T` instant.
- **Faster `newtab.html` & Favicon Resolution (`newtab.html`, `ipcHandlers.js`)**:
  - Lazy-inflated older changelog blocks (`v1.16.2`..`v1.4.0`) via `<template id="older-versions-tpl">`, deduplicated `settings-get` IPC into a single shared promise (`getInitialSettingsOnce()`), deferred background uncached favicon lookups, tightened `fetchFaviconDataUrl` timeouts (`1200–1800ms`) with a 10-minute negative cache (`failedFavicons`), and added `Ctrl+Click` / middle-click (`auxclick`) support for opening shortcuts in new tabs.

---

### 🇷🇺 Русский: Микропатч навигации и ускорение открытия вкладок с главной страницы
- **Исправлена ошибка навигации (`viewManager.js`)**: `isGoogleAuthUrl` и `syncViewUserAgent` перенесены в методы класса `ViewManager`, что полностью устранило `ReferenceError: syncViewUserAgent is not defined` при переходах и редиректах.
- **Стабильный прогрев запасной вкладки (`viewManager.js`)**: предзагрузка `_spareNewTab` теперь планируется при создании любой активной вкладки, если резерв ещё не готов.
- **Ускорение главной страницы и иконок (`newtab.html`, `ipcHandlers.js`)**:
  - Ранние версии истории изменений (`v1.16.2`–`v1.4.0`) вынесены в ленивый `<template id="older-versions-tpl">`, убраны дублирующиеся вызовы `settings-get`, фоновая докачка некэшированных иконок отложена после первой отрисовки, таймауты в `fetchFaviconDataUrl` снижены до `1200–1800мс` с 10-минутным негативным кэшем (`failedFavicons`), а ярлыки теперь открываются в новой вкладке по `Ctrl+Click` и средней кнопке мыши.

---

## [v1.16.4.1] — 2026-12-22

### 🇬🇧 English: AdBlock Engine Upgrade (uBO/AdGuard), Google/Gmail Login Fix, Cached New Tab Favicons & Minimizable Update Panel
- **AdBlocker v2 (`adBlocker.js`, `adblockParser.js`, `adblock_filters.json.gz`, `ipcHandlers.js`, `tabPreload.js`)**:
  - Integrated compiled AdGuard (Russian, Base, Tracking) + Peter Lowe filter lists (`23,409` blocked domains, `796` `$third-party` domains, `13` allowlist exceptions, and `19,613` domain-scoped cosmetic CSS rule sets) with 7-day non-blocking background auto-updates and `userData` caching.
  - Added uBO/AdGuard-style scriptlets: `navigator.sendBeacon` tracker suppression, safe ad-tech stubs (`window.googletag`, `window.pbjs`, `window._taboola`, `window.OBR`, `window.Criteo`, WordPress `advadsCfpQueue` / `advadsProCfp` / `advadsCfpAd`), sticky outstream video ad blocking (`vak345.com`, `#movie_video`, `.wotpa-parallax-container`, safe `:has(> ...:only-child)` wrapper collapsing), while keeping YouTube captions, Steam failover, Captchas, and `chrome.downloads` bridge protected.
- **Google & Gmail Sign-In Fix (`main.js`, `viewManager.js`, `tabPreload.js`)**:
  - Resolved Google's *"This browser or app may not be secure"* (`/v3/signin/rejected?rrk=46`) rejection on `accounts.google.com` / `accounts.youtube.com` by routing Google Auth requests and view navigations through an Android Chrome 130 profile without desktop `sec-ch-ua*` headers and skipping JS stealth/AdBlock hooks on sign-in pages, then automatically restoring desktop Chrome 130 on `mail.google.com`, `youtube.com`, and all other sites.
- **New Tab Shortcut Favicons (`newtab.html`, `ipcHandlers.js`, `tabPreload.js`)**:
  - Added persistent disk (`favicon_cache.json`) and `localStorage` (`bh_favicon_cache_v1`) icon caching, multi-source resolution (bookmarks/history, Yandex, DuckDuckGo, origin `/favicon.ico`, Google) with `1x1`/blank placeholder filtering, and default letter fallbacks so tiles never appear as empty black circles.
- **Minimizable Bottom-Left Update Panel (`update_mini_panel.html`, `popupManager.js`, `updateManager.js`, `ipcHandlers.js`, `preload.js`, `index.html`, `styles.css`, `app.js`)**:
  - Added a minimize button (`─` / «Свернуть вниз») to `#modal-update-prompt` during active download or ready-to-install state, docking into a compact rectangular bottom-left overlay (`BrowserWindow` child tracking `move`/`resize`) with progress bar, percentage, live state sync, click-to-restore, and full `square-buttons` + theme/neon support.

---

### 🇷🇺 Русский: Усиленный AdBlock, исправление входа в Google/Gmail, кэш иконок и мини-панель обновления
- **Усиленный встроенный AdBlock (`adBlocker.js`, `adblockParser.js`, `adblock_filters.json.gz`, `ipcHandlers.js`, `tabPreload.js`)**:
  - Подключены скомпилированные фильтры AdGuard (Russian, Base, Tracking) и Peter Lowe (`23 409` доменов, `796` `$third-party` правил, `13` исключений `@@` и `19 613` наборов доменной косметики) с фоновым автообновлением раз в 7 дней.
  - Добавлены скриптлеты по образцу uBlock Origin / AdGuard (`navigator.sendBeacon`, заглушки `googletag`, `pbjs`, `_taboola`, `OBR`, `Criteo`, `advadsCfpQueue` / `advadsCfpAd`), скрытие всплывающих/sticky видео-баннеров (`vak345.com`, `#movie_video`, `.wotpa-parallax-container`, безопасное схлопывание пустых обёрток `:has(> ...:only-child)`) с сохранением субтитров YouTube, Steam-зеркал и капч.
- **Исправлен вход в Google и Gmail (`main.js`, `viewManager.js`, `tabPreload.js`)**:
  - Устранена блокировка входа `/v3/signin/rejected` на `accounts.google.com` и `accounts.youtube.com`: на доменах авторизации Google используется профиль Android Chrome 130 без десктопных заголовков `sec-ch-ua*` и без переопределения нативных JS-геттеров, а после входа автоматически возвращается десктопный `Chrome/130.0.0.0`.
- **Надёжные иконки на новой вкладке (`newtab.html`, `ipcHandlers.js`, `tabPreload.js`)**:
  - Добавлены кэш иконок на диске (`favicon_cache.json`) и в `localStorage` (`bh_favicon_cache_v1`), каскад источников (история/закладки, Яндекс, DuckDuckGo, сайт, Google) с отсевом пустых `1x1` заглушек и показом буквенного фолбэка по умолчанию без пустых чёрных кружков.
- **Сворачиваемая мини-панель обновления снизу слева (`update_mini_panel.html`, `popupManager.js`, `updateManager.js`, `ipcHandlers.js`, `preload.js`, `index.html`, `styles.css`, `app.js`)**:
  - Добавлено сворачивание окна автообновления во время скачивания и готовности установщика в компактный прямоугольник в нижнем левом углу окна с полосой прогресса и процентами, кликом для разворачивания, авто-позиционированием и полной поддержкой квадратных углов (`square-buttons`).

---

## [v1.16.4] — 2026-12-21

### 🇬🇧 English: Instant Startup & Seamless New Tabs, Game/Media Optimization, Translator & Extension Fixes
- **Ultra-Fast Cold Startup (`main.js`, `defaultBrowser.js`, `extensionManager.js`, `storage.js`, `app.js`)**:
  - Deferred `defaultBrowser.registerWindowsCapabilities()` off the startup path (`execAsync` batched check, skipping registry writes when the current `.exe` path is already registered).
  - Unblocked initial tab creation (`createWindow` creates the active tab immediately in parallel with `index.html`), moved `extensionManager.init()` to concurrent background execution (`Promise.allSettled` + `.bh_polyfill_v2` marker caching), guarded `migrateLegacyData()`, cached the window icon, and parallelized initial renderer IPC requests.
- **Two-Stage Fast Installer (`installer.iss`, `src/installer_app/*`)**:
  - Excluded `app_payload`, `LICENSES.chromium.html`, and unused Chromium `.pak` locales from Stage 1 extraction so the custom Setup UI launches immediately while `app_payload` unpacks in the background, shrinking setup size to ~209 MB and batching file copies (8 concurrent files).
  - Deferred `black_hole_cinematic_loop.mp4` decoding until after the first paint and parallelized initial installer IPC calls.
- **Seamless Instant New Tabs (`viewManager.js`, `tabPreload.js`, `newtab.html`, `app.js`)**:
  - Added a pre-warmed spare `WebContentsView` (`_spareNewTab`) rendered behind the active view at z-index 0 for instant, zero-flash `+` / `Ctrl+T` transitions without spinners or `file:///.../newtab.html` omnibox flickers.
  - Normalized internal URLs (`normalizeDisplayUrl`) and skipped 5,400+ lines of guest-web hooks on internal pages (`tabPreload.js`).
- **Game & Background Media Optimization (`dpiBypass.js`, `adBlocker.js`, `main.js`, `viewManager.js`, `tabPreload.js`, `styles.css`)**:
  - Replaced the fixed 4-second `dpiBypass` polling loop (`tasklist`/`sc`/`reg`/`route`) with adaptive `20s`/`45s` scheduling and skipped redundant external-DPI scans while `winws2.exe` is healthy.
  - Added O(1) suffix domain lookup cache (`_hostBlockCache`), early `.googlevideo.com/videoplayback` bypass, and `_patternGateRegex` pre-filtering in `adBlocker.js`.
  - Added per-tab OS PID priority control (`applyProcessPriority`) keeping active and audible tabs at `PRIORITY_NORMAL` while lowering idle background tabs to `PRIORITY_BELOW_NORMAL`, added background auto-hibernation (90s after 15s unfocused, protecting active/pinned/audible tabs), paused hidden tab intervals, and paused shell CSS animations on `window-unfocused`.
- **Built-in Translator & Extension Popup Fixes (`translator.js`, `viewManager.js`, `ipcHandlers.js`, `extensionManager.js`, `extensionPopupPreload.js`, `downloadManager.js`)**:
  - Fixed the omnibox Page Translate button (`ViewManager.getActiveTab()`), bypassed strict `style-src` CSP in `tabPreload.js` via `webFrame.insertCSS`, and added multi-endpoint fallback (`dict-chrome-ex`, `clients5`, `gtx`, MyMemory, `net.fetch`) to recover from Google Translate `HTTP 429` limits.
  - Implemented content-aware auto-sizing for extension popups (e.g., `Ears Audio Toolkit`) within display `workArea`, `setWindowOpenHandler` tab routing, synchronous blur-close protection during native `<input type="file">` / Save dialogs, and a `chrome.downloads.download` polyfill bridge (`bg.js` / `popup.js`) supporting `data:`, `blob:`, and `https:` exports.

---

### 🇷🇺 Русский: Мгновенный запуск и бесшовные вкладки, оптимизация для игр/медиа, фиксы переводчика и расширений
- **Ускорение холодного запуска браузера (`main.js`, `defaultBrowser.js`, `extensionManager.js`, `storage.js`, `app.js`)**:
  - Вынесена из критического пути и переведена на асинхронную пакетную проверку регистрация ассоциаций Windows (при совпадении `exePath` 28 вызовов `reg add` полностью пропускаются).
  - Начальная вкладка создаётся сразу параллельно с `index.html`, инициализация расширений переведена в неблокирующий фоновый режим (`Promise.allSettled` и кэш-маркер `.bh_polyfill_v2`), пропущен повторный скан миграции старого профиля и распараллелены стартовые IPC-запросы в `app.js`.
- **Быстрый двухэтапный запуск установщика (`installer.iss`, `src/installer_app/*`)**:
  - В первую очередь распаковывается только лёгкая оболочка установщика (без `app_payload`, `LICENSES.chromium.html` и лишних локалей), а `app_payload` извлекается в фоне, пока окно Setup уже открыто; размер установщика снижен, декодирование фонового видео отложено после первого кадра, копирование файлов идёт пакетами по 8 штук.
- **Бесшовные новые вкладки (`viewManager.js`, `tabPreload.js`, `newtab.html`, `app.js`)**:
  - Добавлен фоновый прогрев запасной вкладки (`_spareNewTab`) позади активной: при открытии новой вкладки (`+` / `Ctrl+T`) она появляется мгновенно без экрана загрузки, спиннера и мигания `file:///.../newtab.html` в адресной строке.
  - Внутренние страницы (`newtab.html`, `incognito.html`, `history.html`, `downloads.html`) пропускают загрузку ~5400 строк гостевых веб-скриптов в `tabPreload.js`.
- **Оптимизация под игры и стабильное видео/аудио (`dpiBypass.js`, `adBlocker.js`, `main.js`, `viewManager.js`, `tabPreload.js`, `styles.css`)**:
  - Снижен фоновый опрос `dpiBypass` с 4 секунд до адаптивных `20s`/`45s` без лишних проверок `tasklist`/`sc` при работающем `winws2.exe`.
  - Ускорен `adBlocker.js`: ранний пропуск видео-сегментов `googlevideo.com/videoplayback`, O(1) кэш хостов и предфильтр регулярных выражений.
  - Реализован по-вкладочный приоритет процессов (вкладки со звуком и активная вкладка сохраняют `PRIORITY_NORMAL`, фоновые без звука опускаются в `PRIORITY_BELOW_NORMAL`), мягкое усыпление неактивных беззвучных вкладок через 15с в фоне (старше 90с), пропуск фоновых таймеров при `document.hidden` и пауза CSS-анимаций оболочки при потере фокуса.
- **Исправления переводчика и всплывающих окон расширений (`translator.js`, `viewManager.js`, `ipcHandlers.js`, `extensionManager.js`, `extensionPopupPreload.js`, `downloadManager.js`)**:
  - Починена кнопка перевода в адресной строке (`ViewManager.getActiveTab()`), добавлен каскад резервных эндпоинтов перевода (`dict-chrome-ex`, `clients5`, `gtx`, MyMemory, `net.fetch`) против ошибок `HTTP 429` и обход строгого CSP через `webFrame.insertCSS`.
  - Для всплывающих окон расширений (включая `Ears Audio Toolkit`) добавлены автоподбор размера под контент без обрезания, защита от закрытия по `blur` во время диалогов выбора/сохранения файла (`Импорт`), обработка ссылок в новых вкладках и мост `chrome.downloads.download` для работы кнопки экспорта пресетов (`Экспорт`).

---

## [v1.16.3] — 2026-12-20

### 🇬🇧 English: Steam OpenID Login & CDN Failover Hotfix
- **Automatic Steam CDN Failover (`adBlocker.js`)**:
  - Added startup and on-timeout (`> 3s` / error) probing via `net.fetch` (`probeSteamCdn`) to detect stalled or ISP-throttled `*.fastly.steamstatic.com` and `*.cloudflare.steamstatic.com` assets (such as blocking `login.js` scripts that caused permanent 45–53s white screens on `steamcommunity.com/openid/login`).
  - Automatically redirects classic scripts, stylesheets, fonts, and media from stalled Fastly/Cloudflare Steam CDNs to the official `*.akamai.steamstatic.com` mirror across both default and incognito sessions (even when AdBlocker is disabled).
- **Steam CSP Compatibility & React Context Fix**:
  - Preserved Vite/SSR ES module paths (`/public/javascript/applications/`, `/steamcommunity/public/ssr/*.js`) on their original origin so relative `import('./chunk~...')` never instantiates duplicate React Context instances (`ServiceTransportProvider` / `ConfigContext` errors in the Steam header).
  - Extended `Content-Security-Policy` headers on `steamcommunity.com` and `steampowered.com` responses (`onHeadersReceived`) to allow `*.akamai.steamstatic.com`, and added Steam core/CDN domains to the Shield whitelist.

---

### 🇷🇺 Русский: Исправление белого экрана при входе через Steam (OpenID) и фоллбек Steam CDN
- **Автопереключение CDN Steam (`adBlocker.js`)**:
  - Добавлена фоновая проверка (`probeSteamCdn` через `net.fetch`) и отслеживание зависаний (> 3с) или ошибок для `*.fastly.steamstatic.com` и `*.cloudflare.steamstatic.com`. При троттлинге классические скрипты (включая `login.js`), стили, шрифты и картинки автоматически перенаправляются на официальное зеркало `*.akamai.steamstatic.com` в обычной и инкогнито сессиях (даже при выключенном Shield).
- **Совместимость с CSP и устранение ошибки React в шапке Steam**:
  - ES-модули Vite и SSR (`/public/javascript/applications/`, `/steamcommunity/public/ssr/*.js`) исключены из 307-редиректа, благодаря чему не создаются две копии React-контекстов и не возникает ошибка `called useActiveServiceTransportContext outside of ServiceTransportProvider`.
  - В `onHeadersReceived` для `steamcommunity.com` и `steampowered.com` заголовок `Content-Security-Policy` автоматически дополняется зеркалом `*.akamai.steamstatic.com`, а домены Steam добавлены в белый список Shield.

---

## [v1.16.2] — 2026-12-18

### 🇬🇧 English: Built-in Secure DNS (Custom DoH), Network Error Page & Natural Video Voiceover
- **Built-in Secure DNS (DNS-over-HTTPS) & Custom DNS Support (`dnsManager.js`)**:
  - Configured Chromium's built-in host resolver (`app.configureHostResolver`) at startup and dynamically on settings change without restarting the browser.
  - Added presets (`auto` with Google + Cloudflare DoH, `google`, `cloudflare`, `quad9`, `adguard`, `off`) plus a **Custom DNS** mode accepting `https://.../dns-query` DoH templates and automatic DoH mapping for well-known public DNS IPs (`1.1.1.1`, `8.8.8.8`, `9.9.9.9`, `94.140.14.14`, `208.67.222.222`).
  - Added a **Strict Secure DNS** toggle (`secure` mode without fallback to ISP DNS) to resolve `ERR_NAME_NOT_RESOLVED` on blocked or poisoned DNS servers.
- **Themed Network Error Page (`error.html`) Instead of Blank White Screen**:
  - Replaced silent `#ffffff` white screens on `did-fail-load` and failed `loadURL` navigations (except `-3 ERR_ABORTED`) with a dedicated `error.html` diagnostic page showing the target URL, Chromium error code (`ERR_NAME_NOT_RESOLVED`, `ERR_CONNECTION_REFUSED`, `ERR_CONNECTION_RESET`, proxy/offline codes), troubleshooting tips, **Retry**, **DNS & Bypass Settings**, and **Home** actions.
  - Preserved the attempted URL in the omnibox and reload behavior (`reloadTab`) while preventing failed loads from polluting history; fixed `createTab` order (`switchTab` before `loadURL`) so Electron 33 always emits `did-fail-load` reliably.
- **Natural Video Voiceover Cleanup**:
  - Removed the artificial low-pitched `male_baritone` («Dmitry», `pitchScale: 0.87`) profile and migrated saved settings to `male` (`Microsoft Pavel`), leaving 4 clean voices (`Адаптивный`, `Мужской (Pavel)`, `Женский (Elena)`, `Женский (Irina)`).
  - Changed default speed mode to `fixed` (`1.0x`), capped adaptive rates (`gentle` `<= 1.14x`, `fast` `<= 1.25x`), and locked `preservesPitch = true` and `pitchScale = 1.0` across all playback paths to eliminate distorted cartoon voices.
- **Crash Logging & GPU Acceleration Toggle Fix**:
  - Added missing `require('fs')` in `main.js` so `browser_crash.log` writes properly again, and wired `hardwareAcceleration === false` to `app.disableHardwareAcceleration()` before `whenReady()`.

---

### 🇷🇺 Русский: Встроенный Безопасный DNS (DoH), страница ошибки сети и естественная озвучка видео
- **Встроенный Безопасный DNS (DNS-over-HTTPS) и свои DNS-серверы (`dnsManager.js`)**:
  - Подключён встроенный резолвер Chromium (`app.configureHostResolver`) с применением при запуске и мгновенно при смене настроек без перезапуска браузера.
  - Добавлены режимы `Авто (Google + Cloudflare DoH)`, `Google DNS`, `Cloudflare DNS`, `Quad9`, `AdGuard DNS`, `Отключён` и **«Свои DNS-серверы»** с поддержкой DoH-адресов (`https://.../dns-query`) и автоматической конвертацией популярных IP (`1.1.1.1`, `8.8.8.8`, `9.9.9.9`, `94.140.14.14`, `208.67.222.222`).
  - Добавлен переключатель **«Только защищённый DNS»** (`secure` без отката на DNS провайдера) для обхода `ERR_NAME_NOT_RESOLVED`.
- **Страница сетевой ошибки (`error.html`) вместо белого экрана**:
  - При `did-fail-load` и ошибках `loadURL` (кроме отмены `-3 ERR_ABORTED`) вместо пустого белого экрана `#ffffff` теперь открывается информативная страница ошибки с адресом, кодом (`ERR_NAME_NOT_RESOLVED`, `ERR_CONNECTION_RESET`, `ERR_CONNECTION_REFUSED`, ошибки прокси/сети), подсказками и кнопками **«Повторить»**, **«Настройки DNS и обхода»** и **«На главную»**.
  - Адрес в омнибоксе и кнопка обновления (`F5`) сохраняют целевой URL, ошибочные страницы не попадают в историю, а в `createTab` перенесён порядок `switchTab` до `loadURL` для стабильного срабатывания `did-fail-load` в Electron 33.
- **Естественное звучание озвучки видео**:
  - Удалён искажённый заниженный профиль `male_baritone` («Dmitry» с `pitchScale: 0.87`) с миграцией на `Мужской (Pavel)`; в плеере и настройках оставлены 4 чистых голоса (`Адаптивный`, `Pavel`, `Elena`, `Irina`).
  - Режимом по умолчанию сделана фиксированная скорость `1.0x`, снижены пределы ускорения (`Плавная` до `1.14x`, `Быстрая` до `1.25x`), везде зафиксированы `preservesPitch = true` и `pitchScale = 1.0`.
- **Диагностика и настройка GPU**:
  - Исправлен пропуск `require('fs')` в `main.js` (восстановлена запись `browser_crash.log`) и подключён реальный вызов `app.disableHardwareAcceleration()` при выключении аппаратного ускорения в настройках.

---

## [v1.16.1] — 2026-12-16

### 🇬🇧 English: Built-in Selection/Page Translator, Seamless Video Voiceover & Voice Profiles
- **Built-in Selection & Full-Page Translator**:
  - Right-click context menu **«Перевести «...»»** opens a clean dark popup with instant translation, reverse translation, audio TTS playback, and one-click copy.
  - Added an omnibox page translator toggle button (`#btn-translate-page`) and context menu item **«Перевести всю страницу»** with live progress bar and instant original text restore.
- **Seamless Video Voiceover Translator (YouTube & Universal HTML5 Players)**:
  - Added a split capsule `[ 文/A | ▾ ]` to the right of the PiP pill (strictly revealed on top-area hover, with non-overlapping notification placement).
  - Fixed YouTube `Unexpected end of JSON input` on `exp=xpe` caption tracks via Main Process InnerTube extraction (`ANDROID` / `MWEB`) with passive `/api/timedtext` XHR capture and live DOM caption fallbacks.
  - Replaced pitch-warping Web Audio resampling with WSOLA `HTMLAudioElement` (`preservesPitch = true`), damped speed adaptation (`fixed` `1.0x`, `gentle` up to `1.22x`, `fast` up to `1.38x`), automatic WinRT/MP3 silence trimming, audio-activity continuity monitoring, and seamless cue chaining without jagged pauses.
- **Voice Profiles & Quick Player Selector**:
  - Added **5 voice profiles** in **Settings → Переводчик и озвучка видео** and directly inside the player's `[ 文/A | ▾ ]` menu: `Адаптивный (диалоги)`, `Мужской (Pavel)`, `Мужской (Dmitry)`, `Женский (Elena)`, and `Женский (Irina)`, backed by persistent Windows WinRT (`Pavel` / `Irina`) and Google TTS.

---

### 🇷🇺 Русский: Встроенный переводчик текста и страниц, плавная озвучка видео и выбор голосов
- **Встроенный переводчик выделенного текста и целых страниц**:
  - Пункт ПКМ **«Перевести «...»»** открывает аккуратное всплывающее окно с переводом, прослушиванием озвучки, сменой направления и копированием результата.
  - Кнопка перевода в омнибоксе и пункт ПКМ **«Перевести всю страницу»** переводят DOM страницы пакетно и возвращают оригинал в один клик.
- **Перевод видео с озвучкой (YouTube и универсальные HTML5-плееры)**:
  - Справа от кнопки «Картинка в картинке» добавлена компактная капсула `[ 文/A | ▾ ]` с появлением только при наведении на верхнюю зону плеера и сдвинутыми ниже тостами без перекрытия кнопок.
  - Исправлена ошибка `Unexpected end of JSON input` на YouTube (`exp=xpe` / `pot=`): субтитры забираются через `ANDROID` / `MWEB` InnerTube в основном процессе с резервным перехватом `/api/timedtext` и потоковым режимом DOM.
  - Устранён «бурундучий» эффект и рваные паузы: переход на `HTMLAudioElement` с `preservesPitch = true`, мягкая адаптация темпа (`1.0x` / `Плавный` до `1.22x` / `Быстрый` до `1.38x`), автоматическая обрезка тишины на краях фраз (`trimWavSilence` и `measureTtsSpeechBounds`), учёт аудиопотока ролика и бесшовная склейка непрерывной речи.
- **Варианты голосов и быстрое меню в плеере**:
  - В Настройках и прямо в выпадающем меню кнопки перевода доступны голоса: `Адаптивный (диалоги)`, `Мужской (Pavel)`, `Мужской (Dmitry)`, `Женский (Elena)` и `Женский (Irina)`, а также выбор темпа речи без смайликов.

---

## [v1.16.0] — 2026-12-15

### 🇬🇧 English: Flowseal Zapret v2.0.0, VPN & System Zapret Compatibility, GitHub Auto-Updater & Deep UI Customization
- **🛡️ Flowseal Zapret v2.0.0 Engine Upgrade (`winws2.exe` + Lua)**:
  - Upgraded the built-in DPI bypass from legacy `winws.exe` (YouTube-only hostlist) to official **Flowseal Zapret v2.0.0** (`winws2.exe`, `lua/` antidpi scripts, `GooglevideoWS`, `Domain Quic/TLS`, `Discord Voice/Media`, and `IP Quic/TLS`).
  - Dynamic ByeDPI (`ciadpi.exe`) fallback now builds PAC routing directly from Flowseal's `list-google.txt` and `list-general.txt` (respecting `list-exclude.txt`).
- **🔌 VPN & System Zapret Conflict Resolution**:
  - Replaced forced `mode: 'direct'` proxy overrides with `mode: 'system'`, ensuring Windows System Proxy VPNs (v2rayN, Nekobox, Hiddify, Clash, etc.) always work seamlessly.
  - Added fast, non-blocking detection of active Proxy VPNs, TUN/WireGuard/OpenVPN/WARP default routes (without false positives on LAN adapters like Radmin VPN), and running system Zapret / GoodbyeDPI / WinDivert instances. When detected, built-in Zapret pauses automatically (`vpn-passthrough` / `system-zapret`) and resumes within 4 seconds once disconnected.
- **🔄 Built-in Flowseal Zapret GitHub Auto-Updater**:
  - Added version detection (`Flowseal/zapret-discord-youtube` Releases API + `.service/version.txt` fallback), manual check/update controls, live progress bar, and background auto-update toggle inside **Settings → Updates**.
  - Downloads and extracts official release ZIPs into `%APPDATA%\Black hole Browser\zapret\` (preserving custom `lists/*-user.txt` files) and hot-reloads the bypass without restarting the browser.
- **🕒 New Tab Clock Styles, Sizing & Positioning**:
  - Added 7 clock modes: Default gradient, Digital LED (translucent glass), Analog round dial, Flip cards, Cosmic Orbit ring, Compact minimal pill, and Hidden (`none`).
  - Added clock scaling (`50%`–`180%`), 7 position presets (`default`, corners, top-center, `custom`), and mouse drag-to-move anywhere on the New Tab screen.
- **✨ Neon Disable Mode & Square UI Corners**:
  - Added a global toggle to disable neon glow, shadows, and colored highlights across tabs, omnibox, modals, PiP buttons, and New Tab (`body.no-neon`).
  - Added independent toggles to make tabs and UI buttons/inputs/cards strictly rectangular without rounded corners.
- **🎬 YouTube, AdBlocker & Web Compatibility Fixes**:
  - Fixed YouTube subtitle blocking in AdBlocker, removed residual ad blocks and fixed button grid layout on Myinstants, fixed YouTube scroll-wheel volume hijack and locked Left/Right arrows to seek and Up/Down arrows to volume, and resolved blank white pages on OAuth/web apps (Spotify, Expo Go).

---

### 🇷🇺 Русский: Flowseal Zapret v2.0.0, совместимость с VPN и системным Zapret, автообновление с GitHub и глубокая кастомизация
- **🛡️ Переход на Flowseal Zapret v2.0.0 (`winws2.exe` + Lua)**:
  - Встроенный обход блокировок обновлён с устаревшего `winws.exe` до официального **Flowseal Zapret v2.0.0** (`winws2.exe`, Lua-скрипты анти-DPI, профили `GooglevideoWS`, `Youtube`, `Domain Quic/TLS`, `Discord Voice/Media`, `IP Quic/TLS`).
  - Запасной режим `ByeDPI` (`ciadpi.exe`) без прав администратора теперь автоматически формирует список доменов из актуальных `list-google.txt` и `list-general.txt` (с учётом исключений `list-exclude.txt`).
- **🔌 Полная совместимость с VPN и установленным на ПК Zapret**:
  - Убран принудительный режим `{ mode: 'direct' }`, ломавший прокси-VPN — вместо него используется `{ mode: 'system' }`.
  - Добавлено фоновое определение активного VPN (системный прокси, TUN/WireGuard/WARP/OpenVPN маршруты `0.0.0.0`, без ложных срабатываний на Radmin VPN) и запущенного в системе Zapret / GoodbyeDPI / WinDivert. При их работе встроенный Zapret автоматически уступает управление без двойного искажения трафика и возобновляется сам после отключения VPN.
- **🔄 Проверка версии и автообновление Flowseal Zapret с GitHub**:
  - Во вкладку **Настройки → Обновления** добавлена карточка **«Встроенный Zapret (Flowseal / GitHub)»** с отображением текущей версии, активного режима, ручной проверкой, прогрессом загрузки и тумблером автообновления.
  - Релизы скачиваются с `Flowseal/zapret-discord-youtube` в `%APPDATA%\Black hole Browser\zapret\` (с сохранением пользовательских списков `*-user.txt`) и применяются мгновенно без перезапуска браузера.
- **🕒 Кастомизация часов: стили, размер и положение**:
  - Добавлено 7 вариантов часов на новой вкладке: стандартные, электронные LED (с полупрозрачным фоном), круглый циферблат, перекидные карточки (Flip), кольцевая орбита, компактная строка и отключение часов.
  - Добавлены регулировка размера (`50%`–`180%`), выбор позиции (над поиском, по углам, сверху по центру) и свободное перемещение (координаты X/Y и перетаскивание мышью прямо по экрану).
- **✨ Отключение неоновой подсветки и прямые углы интерфейса**:
  - Добавлен глобальный переключатель полного отключения неонового свечения, теней и цветных акцентов во всём браузере (вкладки, омнибокс, кнопки, PiP-плеер, новая вкладка).
  - Добавлены раздельные переключатели прямых углов (без скруглений) для вкладок и всех кнопок/полей/карточек интерфейса.
- **🎬 YouTube, AdBlocker и исправление белых экранов**:
  - Исправлено скрытие субтитров на YouTube при включённом AdBlocker, удалены рекламные блоки и выровнена сетка на Myinstants, устранён баг изменения громкости при скролле страницы YouTube, закреплены стрелки (Влево/Вправо — перемотка, Вверх/Вниз — громкость) и исправлены белые экраны на сайтах авторизации (Spotify, Expo Go и др.).

---

## [v1.15.1] — 2026-11-20

### 🇬🇧 English: Critical AdBlocker & Video Playback Silent Crash Fix, Alt-Tab & Background Stability Hotfix
- **🚫 Silent Video Playback Crash Elimination (AdBlocker & NetworkService)**:
  - Fixed an issue where playing videos on YouTube, VK, and streaming sites caused the browser to suddenly terminate after 2–3 seconds without any error.
  - Root cause resolved: `adBlocker.js` was redirecting blocked ad/tracking requests to unescaped `data:` URIs (`data:text/plain...`, `data:application/javascript...`). In Chromium 130 (Electron 33), redirecting CORS and background requests to `data:` violates the Fetch/CORS specification and causes Chromium's NetworkService (`utility.mojom.NetworkService`) to crash, closing the browser immediately.
  - Replaced all `data:` redirects with clean native `cancel: true` (`ERR_BLOCKED_BY_CLIENT`).
  - Removed dangerous broad regex patterns (`/instream/`, `/video_ad/`, `/player_ad/`, `/get_ad/`, `/watch?.*&adformat=`) that were mistakenly blocking legitimate streaming chunks. Added safety guards ensuring media chunks are never blocked by regex.
  - Throttled IPC notifications (`adblock-tab-stats-updated`) to max 4 updates/sec to prevent IPC buffer saturation.
- **⚡ tabPreload Media Pipeline Stabilization**:
  - Removed dangerous video ad fast-forwarding (`playbackRate = 16.0` and seeking to `duration - 0.05`). Seeking past buffer ends on live/MSE streams caused hardware video decoder panics (especially on AMD Radeon RX 6400 GPUs).
  - Ads are now cleanly muted and native player skip buttons (`Skip Ad`) are pressed without manipulating decoders.
  - Removed global `JSON.parse` monkeypatching and synthetic `XMLHttpRequest.prototype.send` event spoofing that corrupted streaming player state machines.
  - Synced AdBlocker toggle state directly into frame preloads (`get-adblock-enabled-sync`).
- **🛡️ Alt-Tab & Background Crash Elimination**:
  - Fixed an issue where lowering the Main and GPU processes to `PRIORITY_BELOW_NORMAL` caused the Chromium GPU Watchdog to starve and terminate the browser when Alt-Tabbed into a game or other application.
  - The Main process and GPU/Audio/Utility child processes now strictly maintain `PRIORITY_NORMAL`, ensuring Chromium IPC heartbeats and graphics pipelines never deadlock.
  - Game Booster now cleanly and safely manages non-audible tab renderers without touching core system coordination threads.
- **⚡ Chromium Flags & Background Performance Tuning**:
  - Removed unstable experimental `CanvasOopRasterization` that was triggering DWM GPU device resets on Windows.
  - Enabled native background timer throttling to drop background CPU/RAM usage to near zero when the browser is unfocused or minimized.
  - Replaced hardcoded 4GB V8 heap allocations with adaptive garbage collection to prevent memory bloat during multi-tasking.
- **🎬 Universal PiP & MediaSession Optimization**:
  - Throttled `syncMediaSessionState` from 60 calls/sec during `timeupdate` to max 1 update/sec, eliminating IPC buffer thrashing.
  - Debounced DOM video discovery MutationObservers from micro-task floods down to a stable 600ms interval.
- **💾 Disk I/O & Logger Enhancements**:
  - Batched AdBlocker tracker statistics disk-write intervals (from 80ms disk thrashing to a smooth 5000ms debounce).
  - Added native file logging to `userData/logs/browser_crash.log` for automatic diagnostics of any future exceptions.

---

### 🇷🇺 Русский: Хотфикс вылетов при просмотре видео (AdBlocker), Alt-Tab и стабилизация Game Booster
- **🚫 Устранение внезапного закрытия браузера при просмотре видео (YouTube, VK, стриминг)**:
  - Исправлена критическая уязвимость, из-за которой браузер внезапно закрывался без ошибок через 2–3 секунды после начала воспроизведения видео.
  - Точная причина: встроенный `adBlocker.js` выполнял редирект блокируемых запросов на неэкранированные `data:` URI (`data:text/plain...`, `data:application/javascript...`). В Chromium 130 редирект CORS и фоновых запросов плееров на `data:` приводит к критическому крашу службы `utility.mojom.NetworkService`, что мгновенно закрывало весь процесс браузера.
  - Все редиректы заменены на стандартный нативный `cancel: true` (`ERR_BLOCKED_BY_CLIENT`) — согласно стандартам Chromium и без сбоев сетевого стека.
  - Удалены чрезмерно широкие регулярные выражения (`/instream/`, `/video_ad/`, `/player_ad/`, `/get_ad/`), ошибочно перехватывавшие нормальные фрагменты видеопотоков. Добавлена защита медиа-потоков от блокировки по URL-паттернам.
  - Троттлинг IPC-сообщений счетчика рекламы ограничил частоту до 4 раз в секунду.
- **⚡ Стабилизация медиа-конвейера в tabPreload**:
  - Устранена агрессивная перемотка рекламы на `duration - 0.05` и скорость `16.0x`. Попытка прыжка за пределы буфера в MSE/HLS вызывала панику аппаратного видеодекодера (особенно на видеокартах AMD Radeon RX 6400).
  - Теперь реклама безопасно глушится (`muted = true`) и нажимаются нативные кнопки «Пропустить» (`Skip Ad`) без искажения состояния декодеров.
  - Полностью удален глобальный перехват `JSON.parse` и синтетическая подмена событий `XMLHttpRequest.prototype.send`, нарушавшая работу плееров.
  - Добавлена синхронная передача статуса AdBlocker во фреймы (`get-adblock-enabled-sync`).
- **🛡️ Устранение вылетов при переключении окон (Alt+Tab)**:
  - Исправлена проблема: понижение приоритета главного процесса и GPU до `BELOW_NORMAL` приводило к тому, что Chromium GPU Watchdog считал процесс зависшим и закрывал браузер при переключении на игры.
  - Главный процесс и дочерние сервисы (GPU, Audio, Utility) гарантированно сохраняют нормальный приоритет.
- **⚡ Оптимизация флагов движка и потребления в фоне**:
  - Удален флаг `CanvasOopRasterization`, вызывавший сбои GPU-процесса на Windows при кадрировании фона и видео.
  - Восстановлено нативное троттлирование фоновых таймеров в Chromium.
- **🎬 Оптимизация PiP и MediaSession**:
  - Троттлинг обновлений состояния видео в PiP (таймлайн больше не шлет запросы до 60 раз в секунду на событии `timeupdate`).
  - Добавлен 600 мс дебаунс на поиск видеоэлементов в MutationObserver.
- **💾 Оптимизация дискового ввода-вывода и логирование**:
  - Запись счетчика заблокированной рекламы на диск переведена на 5-секундный пакетный батчинг.
  - Добавлено автоматическое сохранение аварийных событий в `userData/logs/browser_crash.log`.

---

## [v1.15.0] — 2026-11-17

### 🇬🇧 English: Wallpaper Engine Background Customization, Global Neon Accents & Universal PiP
- **🖼️ Wallpaper Engine Style Background System**:
  - Full support for custom wallpapers on the New Tab page (PNG, JPG, WEBP, GIF, BMP).
  - Exact Wallpaper Engine alignment & scaling controls:
    - ↔ Horizontal positioning slider (0%–100%)
    - ↕ Vertical positioning slider (0%–100%)
    - ⛶ Zoom & scaling slider (50%–250%) with focal-point origin
    - ⇄ Horizontal flip/mirror checkbox
    - 🖼️ 5 alignment modes: Free (Свободный), Cover (Заполнить), Contain (Вместить), Stretch (Растянуть), Tile (Замостить)
  - Smooth background dimming overlay (0%–90%) and cinematic background blur (0–20px).
- **⚡ Global Cyberpunk Neon Theme Engine**:
  - 8 one-click presets: Black Hole Purple (#a855f7), Neon Cyan (#00f0ff), Matrix Green (#00ff66), Blood Red (#ff003c), Sakura Pink (#ff007f), Solar Amber (#ff8800), Electric Blue (#00a8ff), Cyber Gold (#ffe600).
  - Custom Color Picker with instant live-preview across the entire browser (tabs, URL bar, PiP player, buttons, dialogs).
- **🎬 Universal Picture-in-Picture (PiP)**:
  - Extended floating top-center PiP button from YouTube to Twitch, Rutube, VK Video, Kinopoisk, and Dzen.
  - PiP buttons inherit global neon accent colors and glow.
- **🛠️ UI & Settings Polish**:
  - Expanded settings modal to 820px with proportional tab distribution (`flex: 1 1 auto; min-width: max-content`).
  - Fixed tab text clipping ("Горячие клавиши", "Очистка данных") and perfected Shield tab alignment.

---

### 🇷🇺 Русский: Кастомизация фона в стиле Wallpaper Engine, глобальная смена неона и универсальный PiP
- **🖼️ Система кастомизации фона в духе Wallpaper Engine**:
  - Установка любого собственного изображения на главную страницу (PNG, JPG, WEBP, GIF, BMP).
  - Управление позиционированием и масштабированием точь-в-точь как в Wallpaper Engine:
    - ↔ Ползунок смещения по горизонтали (0–100%)
    - ↕ Ползунок смещения по вертикали (0–100%)
    - ⛶ Ползунок масштабирования / зума (50–250%) с точкой фокуса
    - ⇄ Чекбокс зеркального отражения фона по горизонтали
    - 🖼️ 5 режимов выравнивания: Свободный, Заполнить, Вместить, Растянуть, Замостить (плитка)
  - Плавное затенение фона (димминг 0–90%) и кинематографичное размытие (Blur 0–20px) для идеальной читаемости текста и закладок.
- **⚡ Глобальная неоновая палитра браузера**:
  - 8 готовых киберпанк/OLED пресетов в один клик: Фиолетовый, Неоновый циан, Матрица, Рубин, Сакура, Янтарь, Электрик блю, Кибер золото.
  - Встроенный Color Picker для выбора любого произвольного HEX-оттенка.
  - Мгновенное применение во всём интерфейсе: вкладки, кнопки, подсветка активного таба, обводки, фокус адресной строки и плавающий мини-плеер.
- **🎬 Универсальная кнопка Picture-in-Picture (PiP)**:
  - Аккуратная плавающая неоновая кнопка выноса в мини-плеер теперь доступна не только на YouTube, но и на Twitch, Rutube, VK Видео, Кинопоиске и Дзене.
  - Кнопка выноса адаптируется под выбранный цвет неона браузера.
- **🛠️ Полировка интерфейса и окно настроек**:
  - Окно настроек расширено до 820px, внедрено пропорциональное распределение табов — надписи «Горячие клавиши» и «Очистка данных» больше не обрезаются.
  - Значок и надпись Shield идеально отцентрированы по горизонтали и вертикали.

---

## [v1.14.0] — 2026-11-08

### 🇬🇧 English: One-Click Auto-Updates, Cross-Window Tab Dragging, GitHub Integration & Compact Settings
- **🔄 One-Click Auto-Update System (Auto-Update Engine)**:
  - Built-in update engine (`updateManager.js`) with background version checking on startup and every 4 hours.
  - Supports the online version manifest (`version.json`) with an HTTP redirect-following network layer (up to 5 redirect levels for GitHub release assets).
  - Floating cyberpunk notification prompt with formatted release changelog, pulsing neon indicator, and 1-click update action.
  - Real-time streaming download of the installer to `%TEMP%` displaying download percentage, size (MB), and live transfer speed.
  - Automatic detached execution of the new installer and clean shutdown of the running browser.
  - "Remind later" option to dismiss update prompts cleanly without nagging.
  - Dedicated **Updates** tab in Settings with manual "Check now" button, update card, and customizable feed URL.
- **🪟 Seamless Cross-Window Tab Dragging**:
  - Overhauled external tab dragging physics across windows.
  - Tabs can now be smoothly dragged from one window (e.g. YouTube, VK) and dropped into the tab strip of another browser window.
  - Eliminates unwanted duplicate window creation when moving tabs between existing windows.
  - Full and fluid preservation of page state, URL, and browser navigation history.
- **🐙 Official GitHub Repository Integration**:
  - Browser officially migrated to GitHub: `https://github.com/Karasu287/Black-hole-browser-`.
  - Added a glass-morphic floating badge with the GitHub Octocat logo in the bottom-right corner of the New Tab page ("we are now on GitHub!").
  - Added a direct repository shortcut button to the Settings modal footer.
- **⚙️ Compact Responsive Settings Navigation**:
  - Optimized Settings tabs: shortened labels, streamlined padding (`7px 10px`), and font sizing (`12px`).
  - All 5 tabs ("General", "Shortcuts", "Shield", "Privacy & Cache", "Updates") fit seamlessly into one row on any monitor resolution and Windows DPI scale (100%–150%).
  - Fixed full-card purple overlay bug caused by unconstrained toggle switch sliders.

---

### 🇷🇺 Русский: Автообновления в 1 клик, перенос вкладок между окнами, интеграция с GitHub и адаптивные настройки
- **🔄 Автоматическое отслеживание обновлений и установка в 1 клик (Auto-Update System)**:
  - Разработан полнофункциональный менеджер обновлений (`updateManager.js`) с регулярной фоновой проверкой версий (при старте и каждые 4 часа).
  - Поддержка онлайн-манифеста версий (`version.json`) с надежным сетевым протоколом и автоматическим следованием до 5 уровней HTTP/HTTPS редиректов (для прямых ссылок GitHub Releases).
  - Всплывающее киберпанк-уведомление с оформленным списком изменений (Changelog), анимированным неоновым индикатором и кнопкой «Скачать и обновить».
  - Потоковое скачивание установщика во временную директорию с расчетом процента, объема (МБ) и скорости загрузки в реальном времени.
  - Автоматический запуск нового инсталлятора в изолированном фоновом процессе и корректное завершение предыдущей версии браузера.
  - Возможность отложить обновление («Напомнить позже») без навязчивых повторных окон.
  - Полноценная вкладка **«Обновления»** в настройках браузера с ручной проверкой, карточкой доступной версии и возможностью настроить свой URL источника обновлений.
- **🪟 Бесшовный перенос вкладок между разными окнами браузера (Cross-Window Tab Dragging)**:
  - Полностью переработана механика перетаскивания вкладок за пределы текущего окна.
  - Теперь вкладку можно свободно брать из одного окна (например с YouTube или соцсетями) и бросать в панель вкладок любого другого открытого окна браузера.
  - Устранено нежелательное создание окон-дубликатов при переносе между существующими окнами.
  - Полное и плавное сохранение состояния страницы, URL и истории навигации вкладки.
- **🐙 Официальный репозиторий на GitHub и быстрый переход**:
  - Браузер официально переехал на GitHub: `https://github.com/Karasu287/Black-hole-browser-`.
  - В правом нижнем углу новой вкладки добавлена аккуратная полупрозрачная кнопка с логотипом GitHub: «мы теперь на GitHub!».
  - В подвал модального окна настроек добавлена кнопка быстрого перехода в репозиторий.
- **⚙️ Компактная адаптивная навигация в настройках браузера**:
  - Оптимизированы вкладки в окне настроек: сокращены подписи, оптимизированы отступы и размеры шрифтов.
  - Все 5 вкладок («Основные», «Горячие клавиши», «Shield», «Очистка данных», «Обновления») теперь комфортно и аккуратно помещаются в один ряд без переносов и срезания на любых мониторах и DPI-масштабах Windows (100%–150%).
  - Устранён баг наложения полноэкранного фона переключателя автопроверки версий.

---

## [v1.13.3] — 2026-11-02

### 🎮 Игровой режим и приоритет CPU (Game Booster), 0-CPU фоновая музыка, фикс зависаний заставок Rutube и зона перетягивания окна
- **🎮 Игровой режим и приоритет CPU (Game Booster)**:
  - Внедрена автоматическая система балансировки ресурсов Windows: при потере фокуса или сворачивании браузера (когда вы играете в Dota 2, CS2 и другие игры) приоритет процессов браузера автоматически понижается до `PRIORITY_BELOW_NORMAL`. 100% мощности CPU отдаются игре.
  - Частота отрисовки кадров скрытых вкладок и свернутого окна принудительно ограничивается до 1 FPS (`setFrameRate(1)`), полностью разгружая видеокарту.
  - Включена нативная окклюзия окон Windows (`CalculateNativeWinOcclusion`): когда полноэкранная игра закрывает окно браузера, движок Chromium автоматически останавливает GPU-композитинг до 0 FPS (при этом звук продолжает играть без задержек).
  - В раздел настроек «Оптимизация и память» добавлен тумблер управления игровым режимом.
- **⚡ Ликвидация просадок FPS при воспроизведении музыки**:
  - Полностью устранён агрессивный 50 мс таймер с циклическими запросами ко всему DOM-дереву и принудительными пересчётами геометрии (Reflow).
  - Проверка видеорекламы переведена в пассивный режим: при воспроизведении аудиопотоков (VK Музыка и др.) скрипты потребляют 0% CPU.
  - Добавлена автоматическая заморозка фоновых Canvas/CSS эквалайзеров и анимаций при скрытии вкладки.
- **🎬 Исправление зависания заставок в видеоплеерах (Rutube Skip Intro Fix)**:
  - Исправлен баг, из-за которого кнопка «Пропустить заставку» в сериалах на Rutube ошибочно принималась за рекламу и вызывала циклы перемотки и зависание плеера.
  - Из алгоритма автопропуска строго исключены кнопки заставок (`заставка`, `intro`, `recap`, `титры`).
  - Добавлена защита от повторных кликов (`anti-spam debounce`), исключающая сбои буфера HLS/DASH видео.
  - Устранена опасная проверка путей `/ad/`, исключающая ложные срабатывания на CDN-сегментах видео.
- **🖱️ Удобная зона перетягивания окна в правом верхнем углу (Top-Right Drag Spacer)**:
  - Перед кнопками управления окном («Свернуть», «Развернуть», «Закрыть») выделена фиксированная зона перетаскивания шириной 44px (`.tab-strip-drag-spacer`).
  - Теперь браузер легко перемещать по рабочему столу и разворачивать двойным кликом даже при десятках открытых вкладок.
- **⚙️ Новая опция запуска «При открытии браузера открывать новую вкладку»**:
  - Добавлен параметр в настройки («Основные»).
  - Если среди сохранённых вкладок уже есть «Новая вкладка», браузер стартует сразу с неё. Если нет — открывает свежую вкладку поверх восстановленной сессии.
- **🛠️ Исправление установщика (v1.13.3)**:
  - Устранена проблема открытия двух окон установщика одновременно, скрыты фоновые окна Inno Setup из панели задач, версия обновлена до v1.13.3.

---

## [v1.13.0] — 2026-10-08

### ⚡ Полноэкранная история и загрузки (Ctrl+H / Ctrl+J), 0-Lag виртуализация, Smart VirusTotal и универсальный Drag-and-Drop
- **Полноценные страницы истории и загрузок в отдельных вкладках**:
  - Нажатия `Ctrl+H` и `Ctrl+J` теперь открывают отдельные полноэкранные вкладки `eclipse://history` и `eclipse://downloads` в фирменном киберпанк-стиле.
  - Полнофункциональный менеджер с поиском, быстрым удалением отдельных записей, открытием папок и очисткой журналов.
- **Ультра-оптимизация рендеринга и полное устранение лагов (0-Lag Virtualization)**:
  - Внедрена виртуальная подгрузка записей чанками (по 50 элементов за раз), делегирование событий и CSS-изоляция `contain: layout style paint`.
  - Мгновенная прокрутка, плавный ввод в поисковую строку с дебаунсом без просадок FPS даже при десятках тысяч записей.
- **Универсальный нативный Drag & Drop в любые сторонние программы**:
  - Обеспечена 100% совместимость перетаскивания скачанных файлов из загрузок в любые сторонние видеоредакторы и софт (CapCut, Premiere Pro, After Effects, Photoshop, Telegram, Discord, Windows Explorer).
- **Умный VirusTotal сканер (Smart Toast Prompt)**:
  - Удалена лишняя кнопка с карточек файлов в баббле загрузок.
  - Добавлен компактный анимированный всплывающий тост после завершения загрузки: «Проверить файл в VirusTotal?» с таймером автозакрытия и проверкой в 1 клик.
- **Безупречная интеграция с интернет-магазином Chrome Web Store**:
  - Полностью удалены красные предупреждающие полосы и плашка «Открыть руководство» на страницах расширений Google без нарушения верстки, рейтинга или кнопки быстрой установки.

---

## [v1.12.1] — 2026-10-08

### 🎛️ Интерактивный ползунок регулировки силы затемнения страниц (Range Slider UI)
- **Плавный слайдер силы затемнения от 0% до 100%**:
  - В «Настройки» -> «Интерфейс и оформление» фиксированный список вариантов заменён на неоновый интерактивный ползунок с непрерывной регулировкой от 0% (без затемнения) до 100% (максимальный контраст).
- **Живой бейдж с отображением точного процента**:
  - Добавлен анимированный числовой бейдж, моментально обновляющийся при движении ползунка и сохраняющий значение в конфигурации.
- **Интеллектуальная адаптивность интерфейса**:
  - При отключении тумблера «Затемнять страницу» блок с ползунком плавно переходит в неактивное состояние (`opacity: 0.45`), визуально подсказывая статус функции.
- **Кастомный киберпанк-дизайн элемента**:
  - Разработан градиентный трек слайдера с неоновым светящимся кнобом в фирменном стиле Black Hole.

---

## [v1.12.0] — 2026-10-08

### 🌟 Плавающие панели загрузок и истории, видимость страниц и гибкие настройки затемнения
- **Устранение чёрного экрана при открытии панелей (Top-Level Floating Popup Windows)**:
  - Полностью ликвидирована проблема, при которой открытие панели загрузок закрашивало веб-страницу в чёрный цвет из-за коллапса нативного `WebContentsView`.
  - Всплывающие панели загрузок и истории сайтов переведены на современную архитектуру независимых аппаратных окон-оверлеев Chromium (Child `BrowserWindow`), парящих над браузером.
  - Веб-страницы остаются на 100% активными, видимыми и интерактивными при открытии любых бабблов.
- **Индивидуальная настройка затемнения экрана в параметрах браузера (Page Dimming Preferences)**:
  - В «Настройки» -> «Интерфейс и оформление» добавлены новые параметры:
    - Переключатель «Затемнять страницу при открытии всплывающих панелей (Загрузки / История)».
    - Селектор силы затемнения с мгновенным применением: **Без затемнения (0%)**, **Легкое (15%)**, **Стандартное (35%)**, **Умеренное (55%)**, **Глубокое (75%)**.
  - Плавное аппаратное появление и исчезновение затемнения за 0.2с без мерцания.
- **Миниатюрная всплывающая панель истории сайтов (Chrome-Style History Bubble)**:
  - Создана компактная панель истории сайтов в правом верхнем углу, выполненная в едином визуальном стиле с панелью загрузок.
  - Мгновенный живой поиск по посещённым сайтам прямо в окне баббла.
  - Отображение иконок сайтов (фавиконов), заголовков страниц, доменов и форматированного времени посещения.
  - Быстрое удаление отдельных записей из истории нажатием на кнопку `✕`.
  - Быстрые действия: «Показать всю историю (Ctrl+H)» и «Очистить историю».
- **Интерактивность, горячие клавиши и Drag-and-Drop**:
  - Полная поддержка `Ctrl+J` (Загрузки), `Ctrl+H` (История) и `Escape` (закрытие всплывающих панелей).
  - Нативное перетаскивание (Drag & Drop) файлов из баббла загрузок на Рабочий стол, в папки или мессенджеры с отображением реальных системных иконок файлов Windows.

---

## [v1.11.1] — 2026-10-08

### 🛡️ Исправление отображения панели загрузок поверх страниц (WebContentsView Layering Fix)
- **Устранение перекрытия всплывающей панели загрузок веб-страницами**:
  - Исправлен архитектурный конфликт нативного слоя `WebContentsView` Chromium в Electron. До этого элементы DOM `index.html` (включая всплывающий баббл загрузок) визуально рендерились под нативной областью веб-страницы.
  - Всплывающее окно загрузок теперь интегрировано в модальный оверлей с автоматической синхронизацией `setModalState(true / false)`. При открытии панели активная вкладка корректно освобождает слой, обеспечивая 100% видимость компактной панели загрузок, живых прогресс-баров и drag-and-drop жестов.
  - Добавлено мгновенное закрытие по клику в любую область вне панели, по клавише `Escape` и при повторном нажатии на кнопку в тулбаре с моментальным восстановлением страницы.

---

## [v1.11.0] — 2026-10-08

### 📥 Миниатюрная панель загрузок в стиле Google Chrome & Нативный Drag-and-Drop
- **Нативное перетаскивание файлов (Drag & Drop out of Browser)**:
  - Добавлена возможность перетаскивать скачанные файлы прямо из панели загрузок (и из истории загрузок) на Рабочий стол, в папки Проводника Windows, чаты Telegram, Discord, графические редакторы или другие вкладки браузера.
  - Поддержка нативного OLE/Shell Drag API Chromium с отображением реальной иконки файла под курсором при переносе.
- **Миниатюрная всплывающая панель загрузок (Chrome Download Bubble)**:
  - Разработана компактная всплывающая панель загрузок в правом верхнем углу прямо под кнопкой загрузок в тулбаре.
  - Автоматическое плавное открытие при старте скачивания нового файла с отображением живого прогресс-бара, скорости и статуса.
  - Анимированный пульсирующий индикатор на иконке загрузок во время активного скачивания.
  - Быстрые действия: «Показать в папке», «Открыть», «Очистить», «Папка загрузок» и «Показать все загрузки (Ctrl+J)».
- **Отображение подлинных системных иконок файлов (Native File Icons)**:
  - Внедрено извлечение реальных системных иконок Windows для установленных типов файлов (`.exe`, `.zip`, `.pdf`, `.docx`, `.mp4`, `.png` и др.) через API `app.getFileIcon` с мгновенным кэшированием и чётким отображением.

## [v1.10.2] — 2026-10-06

### 🛒 Полная совместимость с Интернет-магазином Chrome (Chrome Web Store Fix)
- **Устранение ошибки «Продукты недоступны» / «Item is unavailable» в Chrome Web Store**:
  - Внедрена полная поддержка асинхронных Promises и обратных вызовов (Callbacks) для всех методов `chrome.webstorePrivate` (`getExtensionStatus`, `beginInstallWithManifest3`, `install`, `completeInstall`, `isExtensionInstalled`, `getWebGLStatus`, `getBrowserLogin`, `getStoreLogin`).
  - Устранена проблема возврата `undefined`, из-за которой современные Lit Web Components магазина расширений Google считали продукты неподдерживаемыми.
- **Подлинная эмуляция Client Hints (`navigator.userAgentData`)**:
  - Реализован аутентичный объект `navigator.userAgentData` со списком брендов Google Chrome 130 Windows 64-bit, методами `getHighEntropyValues` и `toJSON`, полностью устраняющий определение неподдерживаемого браузера.
- **Интеллектуальный MutationObserver и кнопка быстрой установки**:
  - Автоматическое и непрерывное подавление ошибочных баннеров («Продукт недоступен», «Этот продукт недоступен», «Item is unavailable»).
  - Внедрена стильная кнопка **«⚡ Установить в Black Hole»** на страницах расширений с мгновенной загрузкой, распаковкой, автоматическим применением полифиллов и регистрацией в браузере в один клик.

## [v1.10.1] — 2026-10-02

### ⚡ Исправление падений и крашей на сайтах со сложной графикой и AI-редакторами (Gamma.app, Canvas, WebGL, Clerk)
- **Устранение критической ошибки XHR/Fetch в stealth-интерцепторе**:
  - Устранена фатальная ошибка области видимости (`ReferenceError: lower is not defined`) в перехватчике `XMLHttpRequest.prototype.send`, вызывавшая краш клиентских фреймворков и библиотек авторизации (Clerk, Next.js, Sentry, WebAssembly).
  - Весь стекинг сетевых интерцепторов в предзагрузочном скрипте `tabPreload.js` защищен строгой изоляцией `try...catch` с прозрачным сквозным делегированием нативных методов.
- **Стабилизация GPU-конвейера и Chromium-движка для Canvas и WebGL**:
  - Отключены нестабильные на Windows флаги `CanvasOopRasterization`, `enable-zero-copy` и `enable-native-gpu-memory-buffers`, вызывавшие сбои графического процессора при инициализации D3D11/ANGLE контекстов и шейдеров на тяжелых страницах (таких как Gamma.app).
  - Лимит V8 heap для тяжелых веб-приложений и презентаций увеличен до 4096 МБ (`--max-old-space-size=4096`).
- **Авто-восстановление вкладок при сбоях (Crash Resilience)**:
  - Внедрен обработчик `render-process-gone` в `ViewManager`: при непредвиденном сбое процесса отрисовки вкладка автоматически и мягко перезагружается без падения всего браузера.
  - Добавлены глобальные перехватчики `child-process-gone`, `uncaughtException` и `unhandledRejection`.
- **Белый список авторизации и облачных сервисов**:
  - Домены `gamma.app`, `clerk.gamma.app`, `clerk.com` внесены в доверенный белый список сетевого экрана Shield.

## [v1.10.0] — 2026-10-02

### 🪟 Открытие вкладок в отдельных окнах и многооконная архитектура (Multi-Window & Tab Detachment)
- **Полноценная поддержка отдельных окон для любых вкладок**:
  - В контекстное меню вкладок добавлены пункты:
    - **«🪟 Открыть вкладку в отдельном окне»** — мгновенно переносит вкладку в новое независимое окно браузера.
    - **«🪟 Открыть копию в новом окне»** — дублирует текущую страницу в отдельном окне.
  - Каждое окно браузера обладает собственным изолированным `ViewManager`, независимой навигацией, управлением вкладками, поиском и историей.
- **Жест отрыва вкладки перетаскиванием (Tab Tear-Off Drag & Drop)**:
  - Реализован нативный отрыв вкладки: потяните вкладку мышью вниз за пределы панели вкладок или за границы окна и отпустите — вкладка моментально отделится в новое самостоятельное окно прямо под курсором мыши.
- **Открытие ссылок на веб-страницах в новом окне**:
  - В контекстное меню страниц (при клике ПКМ по любой ссылке) добавлен пункт **«🪟 Открыть ссылку в новом окне»**.
- **Кнопка и горячая клавиша быстрого создания нового окна**:
  - В верхнюю панель инструментов добавлена кнопка **«🪟 Новое окно»**.
  - Настроено глобальное сочетание клавиш **`Ctrl+N`** и горячая клавиша **`Ctrl+Alt+N`** для выноса вкладки в отдельное окно, доступные для переназначения в менеджере горячих клавиш.
- **Корректная обработка жизненного цикла окон**:
  - При закрытии главного окна фокус и сервисы плавно переназначаются на оставшиеся активные окна без сбоев.

## [v1.9.2] — 2026-10-02

### 📥 Исправление отображения названий и иконок файлов в Менеджере загрузок (Downloads Fix)
- **Автоматическое распознавание и восстановление имен файлов**:
  - Устранена проблема, из-за которой скачанные файлы помечались как «Без названия».
  - Внедрен трехуровневый резолвер имени: чтение `filename` из метаданных, авто-восстановление из пути сохранения `savePath` (`C:\...\Downloads\filename.ext`) и извлечение из исходного URL-адреса.
  - Все ранее загруженные файлы в журнале истории автоматически отображают свои настоящие имена и расширения.
- **Корректные тематические иконки по типам файлов**:
  - 📦 Архивы (`.zip`, `.rar`, `.7z`, `.tar`, `.gz`)
  - ⚡ Программы и инсталляторы (`.exe`, `.msi`, `.bat`, `.cmd`)
  - 🖼️ Изображения (`.png`, `.jpg`, `.webp`, `.svg`, `.gif`, `.ico`)
  - 🎬 Видео (`.mp4`, `.mkv`, `.webm`, `.avi`, `.mov`)
  - 🎵 Аудио (`.mp3`, `.wav`, `.ogg`, `.flac`, `.m4a`)
  - 📄 Документы и таблицы (`.pdf`, `.docx`, `.txt`, `.xlsx`)
  - 🧩 Расширения (`.crx`, `.xpi`)
  - 📜 Скрипты и исходный код (`.js`, `.json`, `.py`, `.html`, `.css`)
  - Иконка папки `📁` исключена из отображения файлов и заменена на нейтральный документ `📄`.

### 🎛️ Исправление геометрии и верстки переключателей (Toggle Switch Layout Fix)
- **Устранение смещения кноба и защита от сдавливания**:
  - Зафиксированы строгие габариты для переключателей (`flex-shrink: 0`).
  - Текстовому контейнеру настройки задан адаптивный `flex: 1 1 auto; min-width: 0;` с отступом `gap: 16px` — длинные описания аккуратно переносятся на новую строку и больше не сжимают тумблер.
  - Включен `box-sizing: border-box`, кружок отцентрован с симметричными полями по 3px, исключая вылезание за край подложки.

## [v1.9.1] — 2026-10-01

### 🌓 Раздельное отключение адаптивной тёмной темы для сайтов (100% совместимость с Dark Reader)
- **Устранение конфликтов стилей и двойного затемнения с расширением Dark Reader**:
  - В Настройки браузера (*Основные -> Интерфейс и оформление*) добавлен тумблер: **«Адаптивная тёмная тема для сайтов»**.
  - **Чистый светлый базовый слой для страниц**: при отключении тумблера Chromium принудительно эмулирует для всех веб-вкладок директиву `prefers-color-scheme: light` (через `webContents.emulateMedia({ colorScheme: 'light' })`).
  - **Безупречная работа Dark Reader**: популярное расширение Dark Reader теперь инвертирует чистую светлую верстку без наложения поверх нативных тёмных стилей сайта, устраняя размытый контраст, серые шлейфы и артефакты двойного затемнения.
  - **Тёмный интерфейс браузера сохраняется**: верхняя панель вкладок, навигация, Omnibox и служебные окна остаются в любимой тёмной космической теме Black hole Browser, в то время как содержимое вкладок работает в выбранном режиме.

### 🎨 Переключение темы интерфейса (Dark / Light / System Theme)
- **Полноценный выбор темы оформления**:
  - В Настройки браузера (*Основные -> Интерфейс и оформление*) добавлен селектор темы: **🌙 Тёмная (по умолчанию)**, **☀️ Светлая** и **💻 Системная (как в Windows)**.
  - **Мгновенное переключение всего интерфейса браузера**: панель вкладок, навигация, адресная строка (Omnibox), меню, диалоги, настройки, менеджеры загрузок, паролей и стартовая страница мгновенно адаптируются под выбранную тему.
  - **Поддержка динамической системной темы**: режим «Системная» автоматически отслеживает тему Windows в реальном времени и плавно переключает тему браузера и страниц при смене темы в ОС.

### 🎮 Нативная поддержка входа в Riot Games, Steam, Discord и глубоких ссылок (Deep-Link Protocol Delegation)
- **Устранение ошибки входа в аккаунт Riot Games через Google OAuth**:
  - Внедрен системный делегатор протоколов `will-navigate`, `will-redirect` и `setWindowOpenHandler` для кастомных URI-схем (`riotclient://`, `leagueoflegends://`, `steam://`, `discord://`, `tg://`, `mailto:`, `magnet:` и др.).
  - При завершении авторизации в браузере редирект на клиент Riot Games мгновенно перенаправляется в установленный Windows-клиент через системный шелл, исключая ошибку `ERR_UNKNOWN_URL_SCHEME`.
  - В белый список сетевого фильтра Shield добавлены домены верификации и безопасности Riot Games (`riotgames.com`, `riotcdn.net`, `leagueoflegends.com`, `arkoselabs.com`, `datadome.co`).

### 🖼️ Безупречное отображение картинок и постеров на сайтах с аниме (YummyAnime, Shikimori, AnimeGO)
- **Исправление битых постеров и превью**:
  - Устранена проблема в сканере текстовых меток рекламы, когда generic-селектор `div` очищал контейнеры карточек с описаниями аниме.
  - Очищены косметические CSS-фильтры: удалены общие маски (`[class*="ad_info"]`, `[class*="ad_mark"]`, `[class*="ad_header"]`), затрагивавшие карточки контента.
  - В сетевой экран Shield добавлена защита валидных изображений (`.webp`, `.jpg`, `.png`, `.avif`, `.gif`, `.svg`): статические изображения контента на легитимных сайтах никогда не блокируются ложноположительными шаблонами.

### 🛒 Полная поддержка торговых площадок и WAF-сервисов (GGSEL, Qrator, Cloudflare Turnstile)
- Домены `ggsel.net` и `ggsel.com` внесены в доверенный белый список, обеспечена безупречная работа каталогов и покупок.

### 🎛️ Полноценная настройка и кастомизация горячих клавиш (Shortcuts & Hotkeys Manager)
- **Отдельная вкладка «Горячие клавиши» в Настройках браузера**:
  - Полный список всех функций браузера (управление вкладками, навигация, масштаб, закладки, история, загрузки, менеджер паролей, Shield, PiP, devtools и др.).
  - Удобная фильтрация по категориям: *«Все»*, *«Вкладки и Окна»*, *«Навигация и Страница»*, *«Инструменты и Панели»*.
  - Поиск в реальном времени по названию функции, описанию или комбинации клавиш.
- **Интерактивная запись любых пользовательских комбинаций**:
  - Клик по кнопке комбинации клавиш переводит её в режим захвата (нажмите нужные клавиши на клавиатуре для автоматического назначения).
  - Поддержка модификаторов `Ctrl`, `Alt`, `Shift` и функциональных клавиш (`F1`-`F12`).
  - Полная поддержка русской и английской раскладок (горячие клавиши срабатывают стабильно независимо от текущего языка ввода).
- **Тумблер включения/отключения для каждого действия**:
  - Рядом с каждой функцией добавлен индивидуальный переключатель, позволяющий **полностью выключить** ненужную горячую клавишу (чтобы исключить случайные нажатия).
  - При отключении хоткей деактивируется на уровне ядра как в интерфейсе браузера, так и внутри открытых веб-страниц.
- **Сброс и восстановление по умолчанию**:
  - Кнопка быстрого сброса для каждой отдельной клавиши (`↺`).
  - Кнопка общего сброса всех комбинаций к стандартным настройкам (*«↺ Сбросить все»*).

### 📥 Встроенный менеджер и история загрузок (Downloads Manager)
- **Панель и журнал загрузок (`Ctrl+J`)**:
  - Новая кнопка загрузок на панели инструментов (`#btn-downloads-menu`) и отдельное окно «История загрузок».
  - Отслеживание загрузки файлов в реальном времени с индикацией прогресса (%), скорости и статуса.
  - Красивые иконки типов файлов (архивы, программы `.exe`, медиа, документы, расширения `.crx`).
  - Кнопки быстрого открытия скачанного файла и показа файла в проводнике Windows (*«Показать в папке»*).
  - Кнопка быстрого открытия системной папки «Загрузки» (*«📂 Папка загрузок»*).
  - Поиск по списку загруженных файлов и кнопка очистки истории.

### ⚙️ Обновленный интерфейс настроек (Tabbed Settings Modal)
- Настройки браузера разделены на удобные тематические вкладки с мгновенным переключением:
  - ⚙️ **Основные** (поисковая система, браузер по умолчанию, гибернация неактивных вкладок, аппаратное ускорение GPU, панель закладок, восстановление сессий).
  - ⌨️ **Горячие клавиши** (редактор и переключатели горячих клавиш).
  - 🛡️ **Блокировщик Shield** (глобальный переключатель, Deep Video Ad-Destroyer, сброс статистики).
  - 🧹 **Очистка данных** (быстрая очистка кэша, сервисных воркеров и временных файлов).
- **Выравнивание в один ряд**: бейджи сочетаний клавиш и переключатели выровнены строго по одной горизонтальной линии.

### 🌐 Стабильная связь с сервисами Google (Google Docs, Drive, Sheets, Translate, Gmail)
- **Устранение ошибки «Нет соединения с интернетом»**:
  - Исправлена рассинхронизация сетевых мониторов и внутреннего тайминга Chromium при подключении к сервисам Google.
  - Удален флаг `ignore-certificate-errors`, нарушавший защищенные протоколы TLS и HTTP/2 WebChannel Google Docs.
  - Унифицированы заголовки `User-Agent` и `sec-ch-ua` между окнами входа и основными веб-страницами.
  - Все служебные домены синхронизации Google (`googleapis.com`, `gstatic.com`, `1e100.net`) добавлены в доверенный белый список.

### 📷 Мгновенный перевод по фото (Google Lens & Яндекс Переводчик OCR)
- **Устранение бесконечной загрузки при переводе изображений**:
  - Устранена ошибка `XMLHttpRequest.send()`, блокировавшая отправку бинарных данных формы (FormData) на серверы распознавания изображений.
  - Внедрен сквозной Fast Pass-through для запросов распознавания изображений и OCR Google и Яндекс Переводчика. Перевод картинок теперь происходит мгновенно.

### 🛡️ Тотальное устранение рекламы Яндекс Директ и РСЯ (Yandex Direct & RSYA Defuser)
- **Нейтрализация скриптов Яндекс Директ, AdFox и Переводчика**:
  - Внедрены сквозные заглушки для `window.Ya.Context.AdvManager`, `window.Ya.adfoxCode`, `window.Ya.Direct` и очередей `window.yaContextCb`, предотвращающие рендеринг рекламных блоков и схлопывающие контейнеры с рекламой.
  - Расширена база блокировки сетевых запросов: `an.yandex.ru`, `yabs.yandex.ru`, `adfox.ru`, `awaps.yandex.net`, `direct.yandex.ru`, `context.js`, `yandexadexchange.net` и др.
  - Полностью вырезаны вертикальные баннеры РСЯ и боковые рекламные колонки в интерфейсе Яндекс Переводчика (`.b-direct`, `.sidebar-banner`, `.translate-sidebar`, блоки «РЕКЛАМА • 16+»).

### 🎮 Режим сетевой оптимизации для онлайн-игр (Zero-Packet-Loss Gaming Engine)
- **Устранение потерь пакетов и скачков пинга в играх (Dota 2, CS2, Valorant и др.)**:
  - Отключён протокол QUIC (`--disable-quic`): браузер больше не забивает сетевой стек UDP-пакетами, освобождая 100% пропускной способности UDP для серверов Dota 2.
  - Подавлены фоновые широковещательные mDNS/SSDP-сканеры (`--disable-features=MediaRouter,DialMediaRouteProvider`): прекращены периодические опросы локальной сети на поиск Cast/SmartTV устройств, вызывавшие спайки задержки.
  - Отключены спекулятивные соединения на старте (`--disable-speculative-connections`, `--dns-prefetch-disable`): предотвращена перегрузка NAT-таблицы маршрутизатора при открытии браузера.
  - Полное отключение фонового сетевого мусора (`--disable-background-networking`, `--disable-domain-reliability`, `--disable-component-update`, `--no-pings`).
  - Фоновый троттлинг: свернутый браузер переходит в энергосберегающий режим с околонулевым потреблением CPU и сети.

### 🛡️ Полный обход WAF и антибот-защиты сайтов (DNS-Shop, Qrator, Variti, Cloudflare Turnstile, VChecks)
- **Устранение ошибки «403 Error Forbidden» на сайтах DNS-Shop и сервисах с WAF-защитой**:
  - Внедрен полноценный нативный маскировочный движок (Full Native Stealth Suite): эмуляция массива плагинов `navigator.plugins` (5 плагинов по стандарту Chrome Windows), `navigator.mimeTypes`, естественное скрытие `navigator.webdriver`, подлинные объекты `window.chrome.app`, `runtime`, `csi`, `loadTimes` и `navigator.languages`.
  - Защита нативного кода (`makeNative` & `Function.prototype.toString` Proxy): все системные перехватчики (`fetch`, `XMLHttpRequest.send`, `JSON.parse`, `window.open`) возвращают подлинный `[native code]`, исключая триггеры антибот-скриптов.
  - Нормализация Client Hints: удалены аномальные заголовки (`sec-ch-ua-platform-version`), настроены аутентичные заголовки Chrome 130 и `Accept-Language`.
  - Белый список токенов верификации: обеспечен беспрепятственный пропуск систем проверки браузера (`vchecks.me`, `qrator.net`, `servicepipe`, `smartcaptcha`, `fp.hybrid.ai`).

### 🎨 Исправление отображения сайтов Google (Google Translate, Google Docs и др.)
- **Устранение бага с двухцветным фоном**:
  - Исправлена проблема на сайтах Google, когда часть страницы отображалась белой, а часть черной, из-за чего сливался текст.
  - Настроен холст Chromium: стандартный белый фон для веб-страниц и фирменный темный фон для системных страниц браузера. Страницы отображаются чисто и контрастно.

### 🌌 Умное скрытие и центрирование стартовой страницы
- **Кнопка скрытия ченджлога**: в левом нижнем углу и в шапке истории обновлений добавлена плавающая кнопка «📜 Скрыть ченджлог».
- **Интеллектуальное центрирование**: при скрытии ченджлога весь основной блок (часы, поисковая строка, ярлыки сайтов и виджет памяти) плавно и идеально центрируется посередине экрана.
- **Сохранение предпочтений**: состояние скрытия автоматически сохраняется в `localStorage`.

---

## [v1.8.3] — 2026-09-26

### 🛡️ Deep Video Ad-Destroyer Engine (Тотальная блокировка и вырезание видеорекламы под корень)
- **Объяснение проблемы со сторонними расширениями (uBlock, AdGuard в Electron)**:
  - В среде Electron сторонние Chrome-расширения имеют ограниченный доступ к `chrome.declarativeNetRequest`, `chrome.scripting` и не могут внедрять свои дефьюзеры (scriptlets) в изолированные кросс-доменные iframe-фреймы (Kodik, Alloha, Sibnet, VK плееры). Из-за этого расширения скрывают лишь статические баннеры, но пропускают видеорекламу.
- **Вырезание рекламы под корень (Root-Level Excision & uBO json-prune)**:
  - Внедрен рекурсивный JSON-прюнер (`pruneAdProperties`) на уровне `JSON.parse`, вычищающий свойства `ad_config`, `ads`, `preroll`, `midroll`, `postroll`, `ad_sections`, `video_ads`, `adman`, `vast_url` до того, как плеер успеет инициализировать рекламную сессию.
  - Сетевой перехватчик `onBeforeRequest` перенаправляет все VAST/VPAID рекламные эндпоинты на пустые валидные заглушки `data:application/xml;charset=utf-8,<VAST version="3.0"></VAST>`, а VK `al_video.php` на чистый `has_ads: false` JSON.
  - Ответы `fetch` и `XMLHttpRequest` автоматически дезинфицируются с удалением рекламных секций. Плеер определяет, что реклама отсутствует, и мгновенно воспроизводит основное видео с 0-й секунды без первого рекламного кадра и таймеров.
- **Сквозная инъекция движка защиты во все фреймы (`WebFrameMain`)**:
  - На уровне ядра браузера (`viewManager.js`) подключены хуки `frame-created` и `did-frame-finish-load`. Скрипт защиты и косметические стили теперь принудительно внедряются в **каждый вложенный iframe и подфрейм** плеера.
- **VK Video Ad Defuser (Блокировка рекламы ВКонтакте и VK Видео)**:
  - Перехват AJAX / Fetch запросов к `al_video.php?act=get_video_ads`, `al_video.php?act=get_ad_info` и подмена ответа на чистый JSON `{ has_ads: false }`.
  - Дефьюзинг глобальных объектов `vk.videoAds`, `vk.preroll`, `vk.adman` и стаб `window.VideoAds()`.
  - Автоматический пропуск и клик по кнопкам `.videoplayer_ad_skip`, `.videoplayer__ad_skip`.
- **Google IMA SDK Stub & VAST / VPAID Defuser**:
  - Полный мок-стаб библиотеки `google.ima` (`AdsLoader`, `AdDisplayContainer`), моментально переводящий плееры в статус `allAdsCompleted` или `adError` для старта основного видео.
- **Аниме-плееры (YummyAnime, Kodik, Alloha, VideoCDN, Sibnet, Voidboost, Ashdi, Collaps, Lumex)**:
  - Нейтрализация рекламных конфигураций плееров (`window.adv = false`, `window.preroll_url = ''`, `window.vast_url = ''`).
  - Быстрый 50мс сканер и мгновенная перемотка видео-рекламы (`video.currentTime = duration + 1`, `video.playbackRate = 16.0`, `video.muted = true`) при обнаружении рекламных контейнеров или сигнатур в URL (`/adv/`, `/video_adv/`, `1xbet`, `vavada`, `refpa`, `videonow`, `viqeo`).
  - Автоматический клик по кнопкам «Пропустить» во всех плеерах (русских, английских, кастомных).
  - Защита от клик-ловушек (Click-Traps) и невидимых оверлеев поверх кнопки воспроизведения с автоматической нейтрализацией спам-ссылок.
- **Сетевой фильтр Black hole Shield**:
  - База блокировки расширена десятками новых видеорекламных сетей, бирж VAST/VPAID и трекеров (`imasdk.googleapis.com`, `dt00-dt05.net`, `adtarget.me`, `digitaltarget`, `bidvol`, `springserve`, `spotx`, `viqeo`, `videonow`, `buzzoola` и др.).

---

## [v1.8.2] — 2026-09-26

### 🕶️ Режим инкогнито и приватный безопасный сёрфинг (Incognito Mode)
- **Полная изоляция сессии в памяти (Ephemeral In-Memory Partition)**:
  - Приватные окна и вкладки используют изолированный RAM-раздел `session.fromPartition('incognito')` без записи данных на диск.
  - Все куки, сессионные данные, кэш и хранилище сайтов мгновенно и безвозвратно стираются из памяти при закрытии окна инкогнито.
- **Нулевая запись истории и данных (Zero Tracking)**:
  - Посещённые страницы и скачанные файлы не записываются в журнал истории браузера (`storage.addHistory` отключен).
  - Отключены автозаполнение сохранённых паролей и всплывающие запросы на сохранение учетных записей.
  - Сессия инкогнито не сохраняется при перезапуске браузера.
- **Стартовая страница инкогнито (`eclipse://incognito`)**:
  - Атмосферный OLED киберпанк дизайн с аметистовой подсветкой и иконкой скрытности.
  - Приватная поисковая строка с быстрым переключением между конфиденциальными поисковиками в 1 клик:
    - 🦆 **DuckDuckGo** (по умолчанию, максимальная анонимность)
    - 🔍 **Google**
    - 🛡️ **Startpage** (анонимные результаты Google без слежки)
    - ⚡ **Яндекс**
  - Информационные карточки параметров безопасности и ссылки быстрого доступа к популярным сервисам.
- **Удобное управление, контекстное меню и горячие клавиши**:
  - Горячие клавиши `Ctrl+Shift+N` (и русская раскладка `Ctrl+Shift+Т`) для мгновенного запуска приватного окна.
  - Кнопка режима инкогнито в верхней панели инструментов (`#btn-incognito`).
  - Пункт *«🕶️ Открыть ссылку в окне инкогнито»* в контекстном меню любых ссылок на веб-страницах.
  - Неоновый фиолетовый индикатор `🕶️ ИНКОГНИТО` в заголовке и стилизованная подсветка поисковой строки (*«🔒 Безопасный поиск инкогнито или адрес сайта...»*).
  - Полная интеграция со встроенным блокировщиком **Black hole Shield** (защита от трекеров и рекламы активна в инкогнито).

### 🔑 100% совместимость с авторизацией в Google Аккаунтах
- **Устранение ошибки «Браузер может быть не безопасным» при входе в Google**:
  - Внедрён динамический анализатор заголовков запросов (`onBeforeSendHeaders`) для всех сессий.
  - При обращении к авторизационным сервисам Google (`accounts.google.com`, `accounts.youtube.com`, `oauth2.googleapis.com`, `myaccount.google.com`, `/signin/`, `/servicelogin`) браузер автоматически подставляет чистый профиль User-Agent Firefox и удаляет специфические Client Hints (`sec-ch-ua`), гарантируя успешный вход в аккаунт без блокировок.
  - Для всех остальных сайтов используется стандартный современный Chrome User-Agent.

### ⚡ Оптимизация скорости запуска и распаковки установщика
- **Мгновенный старт инсталлятора**:
  - Изменён алгоритм компрессии Inno Setup на `lzma2/fast`, что сократило время предварительной распаковки и запуска инсталлятора в несколько раз (с нескольких минут до считанных секунд).
  - Оптимизирована фоновая загрузка и воспроизведение кинематографичного видеофона.

---

## [v1.8.1] — 2026-09-25

### 🚀 Исправления стабильности YouTube и защита от спам-вкладок
- **Устранение бесконечного открытия вкладок на YouTube**:
  - Полностью переработан алгоритм обнаружения и пропуска рекламы в `tabPreload.js`.
  - Устранено слепое сканирование DOM-элементов и синтетические клики по карточкам и ссылкам плеера.
  - Пропуск рекламы теперь работает через прямое управление HTML5 Video (`currentTime = duration`, приглушение звука `muted = true`) и точечный клик исключительно по специализированным кнопкам пропуска YouTube (`.ytp-ad-skip-button`, `.ytp-ad-skip-button-modern`, `.ytp-skip-ad-button`).
  - Добавлен дебаунс для `MutationObserver` (300 мс) и снижение частоты фонового таймера до 500 мс для минимизации нагрузки на процессор.
- **Защита от всплывающих окон и спам-штормов (Popup Flood Guard)**:
  - В `viewManager.js` внедрено ограничение частоты открытия новых вкладок (`setWindowOpenHandler`): блокировка спам-скриптов при попытке открыть более 3 окон за 2 секунды.
  - Автоматическая фильтрация мусорных протоколов (`javascript:`, `data:`, `about:blank`) и черных списков сомнительных редиректов (казино, кликандеры).
- **Устранение критической ошибки `TypeError: Object has been destroyed`**:
  - Добавлены строгие проверки жизненного цикла (`isDestroyed()`) и `try-catch` блоки в `switchTab`, `closeTab`, `hibernateTab` и `updateActiveViewBounds`.
  - Вкладки теперь стабильно закрываются и переключаются даже при экстремальной нагрузке и мгновенном закрытии подряд.

### 🌌 Минималистичный инсталлятор с кинематографичным видеофоном
- **Новый ультра-современный дизайн установщика**:
  - Полноэкранный кинематографичный зацикленный видеофон (`black_hole_cinematic_loop.mp4`) в неоновом киберпанк/космическом стиле.
  - Определение текущей установленной версии браузера в системе.
  - Кнопка мгновенной установки/обновления («Установить Black hole» / «Обновить до v1.8.x»).
  - Кнопка удаления («Удалить Black hole Browser») прямо из окна инсталлятора, если браузер уже установлен.
  - Отображение прогресса распаковки файлов с плавной анимацией и статусом.

### 🧹 Очистка интерфейса
- **Полное удаление мини-аудиоплеера**:
  - Полностью удален виджет плеера из правого верхнего угла навигационной панели и все связанные обработчики для обеспечения максимальной производительности, легкости и чистоты интерфейса.

---

## [v1.8.0] — 2026-09-22

### 🛡️ Встроенный блокировщик рекламы (Black hole Shield)
- **Сетевой уровень фильтрации (Network Blocker Engine)**:
  - Прямой перехват и блокировка нежелательных сетевых запросов через `session.defaultSession.webRequest.onBeforeRequest` без необходимости установки сторонних расширений.
  - Встроенная высокопроизводительная база фильтрации:
    - **Рекламные гиганты**: Google Ads, DoubleClick, Яндекс Директ, Яндекс Метрика, AdFox, Mail.ru Ads, Criteo, Taboola, Outbrain, PopAds, Adsterra, MGID, ExoClick, TrafficJunky, Media.net, Rubicon, OpenX, Unity Ads.
    - **Казино и сомнительные редиректы**: 1xBet, 1xStavka, Vavada, CatCasino, Up-X, Vulkan, JoyCasino, Pin-Up, MostBet, MelBet, Azino777, SpinBetter, 1Win, реферальные баннеры `refpa` и навязчивые попандеры.
    - **Трекеры слежки и веб-визоры**: Hotjar, Microsoft Clarity, Segment, Mixpanel, ScorecardResearch, Gemius, TNS Counter, Top100 Rambler.
- **Блокировка видеорекламы в плеерах (YummyAnime, Kodik, Alloha, VideoCDN, HDRezka и др.)**:
  - Блокировка VAST / VPAID / Pre-roll / Mid-roll видеосетей (`videonow`, `viqeo`, `buzzoola`, `moevideo`, `adtarget`, `admixer`, `videoroll`, `aniview`, `traffim`, `dt00` и др.).
  - Универсальный автопропуск прероллов и мидроллов: мгновенная перемотка видеорекламы в конец, приглушение звука и автоклик по кнопкам «Пропустить» / «Skip».
  - Защита от анти-адблока: нейтрализация проверок `canRunAds` и `isAdBlockActive` для предотвращения ошибок и зависания видеоплееров.
  - Защита от всплывающих окон (popunder guard): блокировка открытия спам-вкладок при клике на видеоплеер.
- **Интеллектуальный автопропуск рекламы YouTube**:
  - Мгновенная перемотка прероллов/мидроллов, приглушение звука и скрытие баннеров и промо-блоков (`ytd-ad-slot-renderer`, `#masthead-ad`, `.ytp-ad-module`).
- **Интерфейс Black hole Shield**:
  - Кнопка со щитом в адресной строке (Omnibox) с динамическим счётчиком заблокированных элементов на текущей странице.
  - Модальное окно управления Shield: отображение текущего домена, статистика (на странице и всего), переключатель белого списка для сайта (в 1 клик с перезагрузкой), глобальный тумблер защиты.
  - Раздел управления блокировщиком в Настройках браузера со сбросом статистики.

### 🖼️ Контекстное меню ПКМ для медиа и скачивания
- **Интеллектуальный анализатор медиаконтента**:
  - Определение реального источника изображений (`data-src`, `srcset` с выбором максимального разрешения, CSS `background-image`).
  - Определение видео и видеоплееров на страницах.
- **Контекстное меню для изображений**:
  - Быстрое сохранение в исходном формате.
  - Конвертация на лету: в **PNG (Lossless)**, **JPEG (High Quality)**, **WebP (Modern)**.
  - Апскейл разрешения: **Оригинал (1x)**, **2x Upscale**, **4x Ultra HD**.
  - Копирование изображения и ссылки на изображение в буфер обмена.
  - Пакетное скачивание всех картинок со страницы в 1 клик.
- **Контекстное меню для видео**:
  - Копирование ссылки на видео и страницу.
  - Скачивание через встроенный менеджер загрузок.
  - Открытие в режиме «Картинка в картинке» (PiP).

### 🎬 Улучшения плеера и YouTube
- **Фикс комментариев и скролла**: устранение проблемы с резким прыжком страницы вверх и отменой клика при попытке поставить лайк на комментарий в YouTube (защита от сброса фокуса на заголовок комментариев и перехват скролл-прыжков).
- **Режим широкого экрана (Theater Mode)** по умолчанию с сохранением предпочтений.
- **Устранение белой вспышки при загрузке**: мгновенная инъекция темных стилей через `webFrame.insertCSS({ cssOrigin: 'user' })` до загрузки контента страницы.
- **Плавающая кнопка PiP** («Картинка в картинке») над любыми видео на веб-сайтах.

### 🎨 Оформление и брендинг
- Браузер переименован в **Black hole Browser**.
- Установлен глубокий OLED темный стиль, стилизованный New Tab с космической черной дырой и персонажем Enigma.
- Интерактивная пасхалка в настройках.

---

## [v1.5.0] — 2026-09-20

### 📁 Папки и группировка вкладок (Tab Groups)
- Создание цветных папок для вкладок (8 цветов на выбор: Purple, Blue, Cyan, Green, Yellow, Orange, Red, Pink).
- Сворачивание и разворачивание групп вкладок в 1 клик.
- Drag-and-drop перемещение вкладок внутрь папок и переупорядочивание папок на панели.
- Сохранение и восстановление структуры папок между сессиями.

### 🔑 Менеджер паролей
- Автоматическое распознавание отправки форм логина и всплывающее уведомление с предложением сохранить пароль.
- Автоматическое заполнение (Autofill) логинов и паролей при переходе на сайт.
- Импорт паролей из Chrome, Edge, Yandex Browser, Opera, CSV и Bitwarden/JSON.
- Экспорт сохраненных учетных записей в формат CSV.

### 🌐 Нативная поддержка Chrome Web Store
- Прямая установка расширений с сайта `chromewebstore.google.com` кликом по нативной кнопке «Установить в Chrome».
- Установка расширений по ссылке или 32-значному ID через интерфейс браузера.

---

## [v1.0.0] — 2026-09-18

### 🚀 Первоначальный релиз
- Сверхбыстрый движок на базе Chromium (Blink + V8).
- Полная поддержка расширений Google Chrome (Manifest V2 и Manifest V3, `.crx`, `.zip`, папки).
- **Tab Hibernation**: автоматическая выгрузка неактивных вкладок из оперативной памяти (освобождение до 80% RAM).
- Zero-copy растеризация и прямое аппаратное GPU ускорение.
- Адресная строка (Omnibox) со встроенным поиском (Google, Yandex, DuckDuckGo, Bing).
- Менеджер закладок, истории и поиск по странице (Ctrl+F).
- Инсталлятор Inno Setup с интеграцией в систему Windows и ассоциацией протоколов HTTP/HTTPS.
