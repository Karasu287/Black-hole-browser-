const { app, session, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const net = require('net');
const os = require('os');
const { spawn, exec, execSync } = require('child_process');
const storage = require('./storage');

function execAsync(command, timeoutMs = 4000) {
  return new Promise((resolve) => {
    exec(command, { windowsHide: true, timeout: timeoutMs }, (err, stdout) => {
      if (err) return resolve('');
      resolve((stdout || '').toString());
    });
  });
}

function compareVersions(v1, v2) {
  if (!v1 && !v2) return 0;
  if (!v1) return -1;
  if (!v2) return 1;
  const clean = (v) => v.toString().trim().replace(/^[vV]/, '');
  const p1 = clean(v1).split('.').map((n) => parseInt(n, 10) || 0);
  const p2 = clean(v2).split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(p1.length, p2.length);
  for (let i = 0; i < len; i++) {
    const a = p1[i] || 0;
    const b = p2[i] || 0;
    if (a > b) return 1;
    if (a < b) return -1;
  }
  return 0;
}

class DpiBypassManager {
  constructor() {
    this.process = null;
    this.ownPid = null;
    this.port = 19808;
    this.enabled = true;
    this.isRunning = false;
    // 'system-zapret' | 'vpn-passthrough' | 'bundled-zapret' | 'byedpi' | 'none'
    this.engine = 'none';
    this.conflictReason = '';
    this._pollInterval = null;
    this._isEvaluating = false;
    this._cachedPacDataUri = null;
    this._cachedPacDir = null;
  }

  readVersionFromDir(dir) {
    if (!dir) return null;
    try {
      const verFile = path.join(dir, 'version.txt');
      if (fs.existsSync(verFile)) {
        const v = fs.readFileSync(verFile, 'utf8').trim().replace(/^[vV]/, '');
        if (v) return v;
      }
      const serviceBat = path.join(dir, 'service.bat');
      if (fs.existsSync(serviceBat)) {
        const content = fs.readFileSync(serviceBat, 'utf8');
        const m = content.match(/LOCAL_VERSION=([0-9.]+)/i);
        if (m && m[1]) return m[1];
      }
    } catch (e) {}
    return null;
  }

  findWinwsInDir(dir) {
    if (!dir) return null;
    const winws2 = path.join(dir, 'bin', 'winws2.exe');
    if (fs.existsSync(winws2)) return { exe: winws2, isV2: true, binDir: path.join(dir, 'bin') };
    const winws1Bin = path.join(dir, 'bin', 'winws.exe');
    if (fs.existsSync(winws1Bin)) return { exe: winws1Bin, isV2: false, binDir: path.join(dir, 'bin') };
    const winws1Root = path.join(dir, 'winws.exe');
    if (fs.existsSync(winws1Root)) return { exe: winws1Root, isV2: false, binDir: dir };
    return null;
  }

  getBundledZapretDir() {
    const candidates = [
      path.join(__dirname, 'bin', 'zapret'),
      path.join(app.getAppPath(), 'src', 'main', 'bin', 'zapret'),
      path.join(process.resourcesPath || '', 'app', 'src', 'main', 'bin', 'zapret'),
      path.join(process.resourcesPath || '', 'app.asar.unpacked', 'src', 'main', 'bin', 'zapret')
    ];
    for (const dir of candidates) {
      if (this.findWinwsInDir(dir)) return dir;
    }
    return null;
  }

  getUserZapretDir() {
    return path.join(storage.userDataPath, 'zapret');
  }

  getZapretDirInfo() {
    const userDir = this.getUserZapretDir();
    const bundledDir = this.getBundledZapretDir();
    const hasUser = Boolean(this.findWinwsInDir(userDir));
    const hasBundled = Boolean(bundledDir);

    if (hasUser && hasBundled) {
      const userVer = this.readVersionFromDir(userDir) || '0.0.0';
      const bundledVer = this.readVersionFromDir(bundledDir) || '0.0.0';
      if (compareVersions(userVer, bundledVer) >= 0) {
        return { dir: userDir, source: 'github-update', version: userVer };
      }
      return { dir: bundledDir, source: 'bundled', version: bundledVer };
    }
    if (hasUser) {
      return { dir: userDir, source: 'github-update', version: this.readVersionFromDir(userDir) || '2.0.0' };
    }
    if (hasBundled) {
      return { dir: bundledDir, source: 'bundled', version: this.readVersionFromDir(bundledDir) || '2.0.0' };
    }
    return { dir: null, source: 'none', version: '0.0.0' };
  }

  getZapretVersion() {
    return this.getZapretDirInfo().version || '2.0.0';
  }

  getCiadpiBinaryPath() {
    const candidates = [
      path.join(__dirname, 'bin', 'ciadpi.exe'),
      path.join(app.getAppPath(), 'src', 'main', 'bin', 'ciadpi.exe'),
      path.join(process.resourcesPath || '', 'app', 'src', 'main', 'bin', 'ciadpi.exe'),
      path.join(process.resourcesPath || '', 'app.asar.unpacked', 'src', 'main', 'bin', 'ciadpi.exe')
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) return p;
    }
    return null;
  }

  async detectExternalDpi() {
    if (process.platform !== 'win32') return { active: false, reason: '' };

    try {
      const queries = [
        execAsync('tasklist /FO CSV /NH'),
        execAsync('sc query zapret'),
        execAsync('sc query GoodbyeDPI'),
        this.process ? Promise.resolve('') : execAsync('sc query WinDivert'),
        this.process ? Promise.resolve('') : execAsync('sc query WinDivert14')
      ];
      const [csvOut, svcZapret, svcGdpi, wd, wd14] = await Promise.all(queries);

      if (csvOut) {
        const lines = csvOut.split(/\r?\n/);
        for (const line of lines) {
          if (!line) continue;
          const m = line.match(/^"([^"]+)","(\d+)"/);
          if (!m) continue;
          const img = m[1].toLowerCase();
          const pid = parseInt(m[2], 10);

          if (img === 'winws.exe' || img === 'winws2.exe' || img === 'goodbyedpi.exe') {
            if (!this.ownPid || pid !== this.ownPid) {
              return { active: true, reason: `Обнаружен системный DPI-обход (${m[1]})` };
            }
          }
        }
      }

      if (/STATE\s*:\s*\d+\s+RUNNING/i.test(svcZapret)) {
        return { active: true, reason: 'Активна служба Windows "zapret"' };
      }
      if (/STATE\s*:\s*\d+\s+RUNNING/i.test(svcGdpi)) {
        return { active: true, reason: 'Активна служба "GoodbyeDPI"' };
      }
      if (!this.process && /STATE\s*:\s*\d+\s+RUNNING/i.test(wd)) {
        return { active: true, reason: 'Активен системный драйвер WinDivert' };
      }
      if (!this.process && /STATE\s*:\s*\d+\s+RUNNING/i.test(wd14)) {
        return { active: true, reason: 'Активен системный драйвер WinDivert14' };
      }
    } catch (e) {}

    return { active: false, reason: '' };
  }

  async detectActiveVpn() {
    if (process.platform !== 'win32') return { active: false, reason: '' };

    try {
      const [regOut, routeOut] = await Promise.all([
        execAsync('reg query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings"'),
        execAsync('route print 0.0.0.0')
      ]);

      // 1. Check Windows System Proxy (v2rayN, Nekobox, Hiddify, Clash, Shadowsocks, etc.)
      if (regOut) {
        const proxyEnableMatch = regOut.match(/ProxyEnable\s+REG_DWORD\s+0x([0-9a-fA-F]+)/i);
        const proxyEnabled = proxyEnableMatch && parseInt(proxyEnableMatch[1], 16) === 1;
        const proxyServerMatch = regOut.match(/ProxyServer\s+REG_SZ\s+([^\r\n]+)/i);
        const autoConfigMatch = regOut.match(/AutoConfigURL\s+REG_SZ\s+([^\r\n]+)/i);

        if (proxyEnabled && proxyServerMatch && proxyServerMatch[1].trim()) {
          const srv = proxyServerMatch[1].trim();
          if (!srv.includes(`127.0.0.1:${this.port}`)) {
            return { active: true, reason: `Системный прокси/VPN (${srv})` };
          }
        }
        if (autoConfigMatch && autoConfigMatch[1].trim()) {
          const pac = autoConfigMatch[1].trim();
          if (!pac.includes(`127.0.0.1:${this.port}`)) {
            return { active: true, reason: 'Системный PAC-прокси/VPN' };
          }
        }
      }

      // 2. Check active TUN / WireGuard / OpenVPN / WARP / VPN default route (0.0.0.0/0 or split 0.0.0.0/1)
      if (routeOut) {
        const netIfaces = os.networkInterfaces();
        const ipToIface = new Map();
        for (const [ifaceName, addrs] of Object.entries(netIfaces)) {
          for (const addr of addrs || []) {
            if (addr.family === 'IPv4' && !addr.internal) {
              ipToIface.set(addr.address, ifaceName);
            }
          }
        }

        const vpnIfacePattern = /wintun|wireguard|openvpn|warp|cloudflare|amnezia|hiddify|nekobox|nekoray|sing-?box|sing-tun|clash|mihomo|v2ray|xray|proton|mullvad|windscribe|adguard|expressvpn|surfshark|nordlynx|nordvpn|cyberghost|psiphon|tor\b|\btun\d*\b|\btap\d*\b|\bwg\d*\b|vpn|ppp|utun/i;
        const ignoredLanVirtualPattern = /radmin|hamachi|virtualbox|vmware|hyper-v|\bwsl\b|vethernet|loopback/i;

        const activeRoutesSection = routeOut.split(/Persistent Routes:|Постоянные маршруты:/i)[0] || routeOut;
        const routes = [];
        for (const line of activeRoutesSection.split(/\r?\n/)) {
          const trimmed = line.trim();
          const m = trimmed.match(/^0\.0\.0\.0\s+(\d+\.\d+\.\d+\.\d+)\s+\S+\s+(\d+\.\d+\.\d+\.\d+)\s+(\d+)/);
          if (!m) continue;
          const netmask = m[1];
          const ifaceIp = m[2];
          const metric = parseInt(m[3], 10);
          const ifaceName = ipToIface.get(ifaceIp) || '';

          // Split default route (0.0.0.0/128.0.0.0) is exclusively created by VPN tunnels
          if (netmask === '128.0.0.0') {
            return { active: true, reason: ifaceName ? `Активен VPN-туннель (${ifaceName})` : 'Активен VPN-туннель (TUN/Split Route)' };
          }

          if (netmask === '0.0.0.0') {
            routes.push({ ifaceIp, ifaceName, metric });
          }
        }

        if (routes.length > 0) {
          routes.sort((a, b) => a.metric - b.metric);
          const primary = routes[0];
          if (primary.ifaceName && vpnIfacePattern.test(primary.ifaceName) && !ignoredLanVirtualPattern.test(primary.ifaceName)) {
            return { active: true, reason: `Активен VPN-интерфейс (${primary.ifaceName})` };
          }
        }
      }
    } catch (e) {}

    return { active: false, reason: '' };
  }

  waitForPort(port, maxAttempts = 15, delayMs = 60) {
    return new Promise(async (resolve) => {
      for (let i = 0; i < maxAttempts; i++) {
        const isUp = await new Promise((r) => {
          const sock = new net.Socket();
          sock.setTimeout(120);
          sock.once('connect', () => { sock.destroy(); r(true); });
          sock.once('error', () => { sock.destroy(); r(false); });
          sock.once('timeout', () => { sock.destroy(); r(false); });
          sock.connect(port, '127.0.0.1');
        });
        if (isUp) return resolve(true);
        await new Promise((r) => setTimeout(r, delayMs));
      }
      resolve(false);
    });
  }

  async init() {
    const settings = storage.getSettings();
    this.enabled = settings.youtubeDpiBypassEnabled !== false;

    if (this.enabled) {
      await this.start();
    } else {
      this.applyProxyToSessions(false);
    }

    // Adaptive background monitoring (20s when browser focused, 45s when minimized/gaming)
    this._reconcileCount = 0;
    const scheduleNextReconcile = () => {
      if (this._pollInterval) clearTimeout(this._pollInterval);
      const anyFocused = BrowserWindow.getAllWindows().some(w => !w.isDestroyed() && w.isFocused());
      const delayMs = anyFocused ? 20000 : 45000;
      this._pollInterval = setTimeout(async () => {
        try {
          await this.reconcileState();
        } catch (_) {}
        if (!this._isStopping) {
          scheduleNextReconcile();
        }
      }, delayMs);
      if (typeof this._pollInterval.unref === 'function') {
        this._pollInterval.unref();
      }
    };
    this._isStopping = false;
    scheduleNextReconcile();

    const cleanup = () => {
      this._isStopping = true;
      if (this._pollInterval) {
        clearTimeout(this._pollInterval);
        this._pollInterval = null;
      }
      this.stop();
    };
    app.on('will-quit', cleanup);
    app.on('before-quit', cleanup);
    process.on('exit', cleanup);
  }

  async reconcileState() {
    if (!this.enabled || this._isEvaluating) return;
    this._isEvaluating = true;
    this._reconcileCount = (this._reconcileCount || 0) + 1;
    try {
      const vpnState = await this.detectActiveVpn();
      if (vpnState.active) {
        if (this.engine !== 'vpn-passthrough' || this.conflictReason !== vpnState.reason) {
          console.log(`[Black hole Browser] 🛡️ VPN detected (${vpnState.reason}). Pausing built-in Zapret for clean passthrough.`);
          this.stopProcessOnly();
          this.engine = 'vpn-passthrough';
          this.isRunning = true;
          this.conflictReason = vpnState.reason;
          this.applyProxyToSessions(false);
          this.broadcastState();
        }
        return;
      }

      // Skip heavy tasklist/sc probes most cycles if our own winws process is alive and healthy
      const ownProcessHealthy = this.engine === 'zapret' && this.process && this.process.exitCode === null;
      if (ownProcessHealthy && (this._reconcileCount % 3 !== 0)) {
        return;
      }

      const extDpi = await this.detectExternalDpi();
      if (extDpi.active) {
        if (this.engine !== 'system-zapret' || this.conflictReason !== extDpi.reason) {
          console.log(`[Black hole Browser] ⚡ External DPI bypass detected (${extDpi.reason}). Switching to transparent passthrough.`);
          this.stopProcessOnly();
          this.engine = 'system-zapret';
          this.isRunning = true;
          this.conflictReason = extDpi.reason;
          this.applyProxyToSessions(false);
          this.broadcastState();
        }
        return;
      }

      // Neither VPN nor external DPI is active anymore: ensure our built-in bypass is running
      if (this.engine === 'vpn-passthrough' || this.engine === 'system-zapret' || !this.isRunning) {
        console.log('[Black hole Browser] ⚡ External VPN/Zapret stopped. Starting built-in Flowseal Zapret...');
        await this.startInternal();
      }
    } finally {
      this._isEvaluating = false;
    }
  }

  async start() {
    if (!this.enabled) {
      this.applyProxyToSessions(false);
      return false;
    }

    if (this._isEvaluating) return false;
    this._isEvaluating = true;
    try {
      return await this.startInternal();
    } finally {
      this._isEvaluating = false;
    }
  }

  async startInternal() {
    if (!this.enabled) return false;

    // 1. If a VPN (Proxy or TUN/WireGuard/WARP/OpenVPN) is running -> let VPN handle all traffic cleanly
    const vpnState = await this.detectActiveVpn();
    if (vpnState.active) {
      console.log(`[Black hole Browser] 🛡️ Active VPN detected (${vpnState.reason}). Skipping built-in DPI bypass.`);
      this.stopProcessOnly();
      this.engine = 'vpn-passthrough';
      this.isRunning = true;
      this.conflictReason = vpnState.reason;
      this.applyProxyToSessions(false);
      this.broadcastState();
      return true;
    }

    // 2. If System Zapret / GoodbyeDPI / WinDivert is already active -> never double-filter packets
    const extDpi = await this.detectExternalDpi();
    if (extDpi.active) {
      console.log(`[Black hole Browser] ⚡ External DPI bypass detected (${extDpi.reason}). Using transparent passthrough.`);
      this.stopProcessOnly();
      this.engine = 'system-zapret';
      this.isRunning = true;
      this.conflictReason = extDpi.reason;
      this.applyProxyToSessions(false);
      this.broadcastState();
      return true;
    }

    this.conflictReason = '';

    // 3. Try launching bundled/updated Flowseal Zapret (winws2.exe or winws.exe)
    const zapretInfo = this.getZapretDirInfo();
    if (zapretInfo.dir) {
      const started = await this.startBundledZapret(zapretInfo.dir);
      if (started) return true;
    }

    // 4. Fallback: launch ByeDPI (ciadpi.exe) with Flowseal domain lists when WinDivert driver cannot load
    console.log('[Black hole Browser] WinDivert unavailable without admin rights, falling back to ByeDPI proxy engine.');
    return await this.startByeDpi();
  }

  buildWinws2Args(zapretDir) {
    const luaDir = path.join(zapretDir, 'lua');
    const listsDir = path.join(zapretDir, 'lists');
    const relLua = (file) => `..\\lua\\${file}`;
    const relList = (file) => `..\\lists\\${file}`;
    const hasLua = (file) => fs.existsSync(path.join(luaDir, file));
    const hasList = (file) => fs.existsSync(path.join(listsDir, file));

    const args = [
      '--wf-tcp-out=80,443,2053,2083,2087,2096,8443',
      '--wf-udp-out=443,19294-19344,50000-50100',
      '--wf-tcp-empty=1',
      '--ipcache-hostname=1'
    ];

    if (hasLua('wssize-compensate.lua')) args.push(`--lua-init=@${relLua('wssize-compensate.lua')}`);
    if (hasLua('wssize-retry.lua')) args.push(`--lua-init=@${relLua('wssize-retry.lua')}`);
    args.push('--blob=zero4:0x00000000');
    if (hasLua('blobs.lua')) args.push(`--lua-init=@${relLua('blobs.lua')}`);
    if (hasLua('zapret-lib.lua')) args.push(`--lua-init=@${relLua('zapret-lib.lua')}`);
    if (hasLua('zapret-antidpi.lua')) args.push(`--lua-init=@${relLua('zapret-antidpi.lua')}`);

    // Exclude IPs & Domains templates
    args.push('--template=i');
    if (hasList('ipset-exclude.txt')) args.push(`--ipset-exclude=${relList('ipset-exclude.txt')}`);
    if (hasList('ipset-exclude-user.txt')) args.push(`--ipset-exclude=${relList('ipset-exclude-user.txt')}`);
    args.push('--new');

    args.push('--template=h');
    if (hasList('list-exclude.txt')) args.push(`--hostlist-exclude=${relList('list-exclude.txt')}`);
    if (hasList('list-exclude-user.txt')) args.push(`--hostlist-exclude=${relList('list-exclude-user.txt')}`);
    args.push('--import=i', '--new');

    // Googlevideo WS profile (prevents YouTube 1080p/4K throttling)
    if (hasLua('wssize-compensate.lua') && hasLua('wssize-retry.lua')) {
      args.push(
        '--name=GooglevideoWS',
        '--filter-tcp=443',
        '--hostlist-domains=googlevideo.com',
        '--payload=all',
        '--in-range=-s1',
        '--lua-desync=wssize_first_retry',
        '--lua-desync=wssize_compensate',
        '--in-range=x',
        '--lua-desync=wssize:wsize=1:scale=1',
        '--payload=tls_client_hello',
        '--lua-desync=multidisorder:pos=1,midsld-1:ip_id=zero',
        '--new'
      );
    }

    // Domain QUIC (general)
    if (hasList('list-general.txt')) {
      args.push('--name=Domain Quic', '--filter-udp=443', `--hostlist=${relList('list-general.txt')}`);
      if (hasList('list-general-user.txt')) args.push(`--hostlist=${relList('list-general-user.txt')}`);
      args.push(
        '--import=h',
        '--payload=quic_initial',
        '--lua-desync=fake:blob=quic_google2:repeats=4',
        '--lua-desync=fake:blob=quic_google3:repeats=1',
        '--lua-desync=udplen:increment=32:min=1200:max=1300',
        '--new'
      );
    }

    // Discord Voice & Media
    args.push(
      '--name=Discord Voice',
      '--filter-udp=19294-19344,50000-50100',
      '--filter-l7=discord,stun',
      '--payload=discord_ip_discovery,stun',
      '--lua-desync=fake:blob=ACTIVE_DISCORD:repeats=6',
      '--new',
      '--name=Discord Media',
      '--filter-tcp=2053,2083,2087,2096,8443',
      '--hostlist-domains=discord.media',
      '--payload=tls_client_hello',
      '--lua-desync=fake:blob=tls_google:tcp_ts=-600000:repeats=8',
      '--lua-desync=multisplit:pos=1:seqovl=681:seqovl_pattern=tls_google',
      '--new'
    );

    // YouTube TCP
    if (hasList('list-google.txt')) {
      args.push(
        '--name=Youtube',
        '--filter-tcp=443',
        `--hostlist=${relList('list-google.txt')}`,
        '--payload=tls_client_hello',
        '--lua-desync=fake:blob=zero4:tcp_seq=-10000:tcp_ack=-66000:ip_id=zero:repeats=7',
        '--lua-desync=fake:blob=fake_default_tls:tls_mod=rnd,dupsid,sni=www.google.com:tcp_seq=-10000:tcp_ack=-66000:ip_id=zero:repeats=6',
        '--lua-desync=multisplit:pos=sld,sld+3,endhost-1:seqovl=600:seqovl_pattern=tls_google3:ip_id=zero',
        '--new'
      );
    }

    // Domain TLS (general blocked services)
    if (hasList('list-general.txt')) {
      args.push('--name=Domain TLS', '--filter-tcp=80,443', `--hostlist=${relList('list-general.txt')}`);
      if (hasList('list-general-user.txt')) args.push(`--hostlist=${relList('list-general-user.txt')}`);
      args.push(
        '--import=h',
        '--payload=tls_client_hello',
        '--lua-desync=fake:blob=stun2:tcp_ts=-600000:repeats=8',
        '--lua-desync=fake:blob=tls_sferum:tcp_ts=-600000:repeats=8',
        '--lua-desync=multisplit:pos=1:seqovl=661:seqovl_pattern=tls_sferum',
        '--payload=http_req',
        '--lua-desync=fake:blob=tls_sferum:tcp_ts=-600000:repeats=8',
        '--lua-desync=multisplit:pos=1:seqovl=661:seqovl_pattern=tls_sferum',
        '--new'
      );
    }

    // IP Quic & IP TLS
    if (hasList('ipset-all.txt')) {
      args.push(
        '--name=IP Quic',
        '--filter-udp=443',
        `--ipset=${relList('ipset-all.txt')}`,
        '--import=h',
        '--payload=quic_initial',
        '--lua-desync=fake:blob=quic_google:repeats=11',
        '--new',
        '--name=IP TLS',
        '--filter-tcp=80,443,8443',
        `--ipset=${relList('ipset-all.txt')}`,
        '--import=h',
        '--payload=tls_client_hello',
        '--lua-desync=fake:blob=stun2:tcp_ts=-600000:repeats=8',
        '--lua-desync=fake:blob=tls_sferum:tcp_ts=-600000:repeats=8',
        '--lua-desync=multisplit:pos=1:seqovl=661:seqovl_pattern=tls_sferum',
        '--payload=http_req',
        '--lua-desync=fake:blob=tls_sferum:tcp_ts=-600000:repeats=8',
        '--lua-desync=multisplit:pos=1:seqovl=661:seqovl_pattern=tls_sferum'
      );
    }

    return args;
  }

  async startBundledZapret(zapretDir) {
    try {
      this.stopProcessOnly();
      const found = this.findWinwsInDir(zapretDir);
      if (!found) return false;

      let args;
      if (found.isV2) {
        args = this.buildWinws2Args(zapretDir);
      } else {
        const listGoogle = path.join(zapretDir, 'lists', 'list-google.txt');
        const listGeneral = path.join(zapretDir, 'lists', 'list-general.txt');
        const fakeTls = path.join(found.binDir, 'tls_clienthello_www_google_com.bin');
        const fakeQuic = path.join(found.binDir, 'quic_initial_www_google_com.bin');
        args = [
          '--wf-tcp=80,443',
          '--wf-udp=443',
          '--filter-udp=443',
          `--hostlist=${listGoogle}`,
          ...(fs.existsSync(listGeneral) ? [`--hostlist=${listGeneral}`] : []),
          '--dpi-desync=fake',
          '--dpi-desync-repeats=6',
          `--dpi-desync-fake-quic=${fakeQuic}`,
          '--new',
          '--filter-tcp=443',
          `--hostlist=${listGoogle}`,
          ...(fs.existsSync(listGeneral) ? [`--hostlist=${listGeneral}`] : []),
          '--ip-id=zero',
          '--dpi-desync=fake,multisplit',
          '--dpi-desync-split-seqovl=681',
          '--dpi-desync-split-pos=1',
          '--dpi-desync-fooling=ts',
          '--dpi-desync-repeats=8',
          `--dpi-desync-split-seqovl-pattern=${fakeTls}`,
          `--dpi-desync-fake-tls=${fakeTls}`
        ];
      }

      const child = spawn(found.exe, args, {
        cwd: found.binDir,
        windowsHide: true,
        stdio: 'ignore',
        detached: false
      });

      this.process = child;
      this.ownPid = child.pid || null;

      let failedEarly = false;
      child.on('error', () => {
        failedEarly = true;
      });

      child.on('exit', () => {
        if (this.process === child) {
          this.process = null;
          this.ownPid = null;
          if (this.engine === 'bundled-zapret') {
            this.isRunning = false;
            this.engine = 'none';
            this.applyProxyToSessions(false);
            this.broadcastState();
          }
        }
      });

      // Wait 450ms to verify winws2/winws stays running (no WinDivert driver error code 5)
      await new Promise((r) => setTimeout(r, 450));
      if (failedEarly || this.process !== child || child.exitCode !== null) {
        if (this.process === child) {
          this.process = null;
          this.ownPid = null;
        }
        return false;
      }

      this.isRunning = true;
      this.engine = 'bundled-zapret';
      this.conflictReason = '';
      this.applyProxyToSessions(false);
      this.broadcastState();
      console.log(`[Black hole Browser] ⚡ Built-in Flowseal Zapret (${found.isV2 ? 'winws2' : 'winws'} v${this.getZapretVersion()}) active!`);
      return true;
    } catch (e) {
      return false;
    }
  }

  async startByeDpi() {
    const binPath = this.getCiadpiBinaryPath();
    if (!binPath) {
      console.warn('[Black hole Browser] DPI Bypass: ciadpi.exe binary not found');
      return false;
    }

    try {
      this.stopProcessOnly();
      try {
        execSync('taskkill /F /IM ciadpi.exe /T 2>nul || exit 0', { windowsHide: true, shell: true });
      } catch (e) {}

      const args = [
        '-i', '127.0.0.1',
        '-p', String(this.port),
        '--split', '1',
        '--disorder', '3+s',
        '--auto=torst',
        '-T', '2',
        '--tlsrec', '1+s'
      ];

      const child = spawn(binPath, args, {
        windowsHide: true,
        stdio: 'ignore',
        detached: false
      });

      this.process = child;
      this.ownPid = child.pid || null;

      child.on('error', (err) => {
        console.error('[Black hole Browser] DPI Bypass error:', err);
        if (this.process === child) {
          this.isRunning = false;
          this.process = null;
          this.ownPid = null;
          this.engine = 'none';
          this.applyProxyToSessions(false);
          this.broadcastState();
        }
      });

      child.on('exit', (code) => {
        console.log(`[Black hole Browser] DPI Bypass exited with code ${code}`);
        if (this.process === child) {
          this.isRunning = false;
          this.process = null;
          this.ownPid = null;
          if (this.engine === 'byedpi') {
            this.engine = 'none';
            this.applyProxyToSessions(false);
            this.broadcastState();
          }
        }
      });

      const isListening = await this.waitForPort(this.port, 15, 60);
      if (!isListening) {
        console.warn(`[Black hole Browser] DPI Bypass: Port ${this.port} did not respond, aborting proxy set`);
        this.stop();
        return false;
      }

      this.isRunning = true;
      this.engine = 'byedpi';
      this.conflictReason = '';
      this.applyProxyToSessions(true);
      this.broadcastState();
      console.log(`[Black hole Browser] ⚡ Flowseal Lists + ByeDPI active on 127.0.0.1:${this.port}`);
      return true;
    } catch (e) {
      console.error('[Black hole Browser] Failed to launch ByeDPI:', e);
      this.isRunning = false;
      this.engine = 'none';
      this.applyProxyToSessions(false);
      return false;
    }
  }

  buildDynamicPacDataUri() {
    const zapretInfo = this.getZapretDirInfo();
    if (this._cachedPacDataUri && this._cachedPacDir === zapretInfo.dir) {
      return this._cachedPacDataUri;
    }

    const baseDomains = new Set([
      'googlevideo.com',
      'youtube.com',
      'youtu.be',
      'ytimg.com',
      'ggpht.com',
      'youtube-nocookie.com',
      'youtubekids.com',
      'youtubei.googleapis.com',
      'jnn-pa.googleapis.com',
      'gvt1.com',
      'video.google.com',
      'discord.com',
      'discord.gg',
      'discordapp.com',
      'discordapp.net',
      'discord.media'
    ]);

    const excludeDomains = new Set();

    const readDomainList = (filePath, targetSet) => {
      try {
        if (!fs.existsSync(filePath)) return;
        const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
        for (let line of lines) {
          line = line.trim().toLowerCase();
          if (!line || line.startsWith('#') || line.startsWith(';')) continue;
          if (/^[a-z0-9.-]+\.[a-z]{2,}$/.test(line)) {
            targetSet.add(line);
          }
        }
      } catch (e) {}
    };

    if (zapretInfo.dir) {
      const listsDir = path.join(zapretInfo.dir, 'lists');
      readDomainList(path.join(listsDir, 'list-google.txt'), baseDomains);
      readDomainList(path.join(listsDir, 'list-general.txt'), baseDomains);
      readDomainList(path.join(listsDir, 'list-general-user.txt'), baseDomains);
      readDomainList(path.join(listsDir, 'list-exclude.txt'), excludeDomains);
      readDomainList(path.join(listsDir, 'list-exclude-user.txt'), excludeDomains);
    }

    const activeDomains = Array.from(baseDomains).filter((d) => !excludeDomains.has(d));
    const domainListJson = JSON.stringify(activeDomains);

    const pacScript = `
      var BYPASS_DOMAINS = ${domainListJson};
      function FindProxyForURL(url, host) {
        if (!host) return "DIRECT";
        host = ("" + host).toLowerCase();
        for (var i = 0; i < BYPASS_DOMAINS.length; i++) {
          var d = BYPASS_DOMAINS[i];
          if (host === d || dnsDomainIs(host, "." + d)) {
            return "SOCKS5 127.0.0.1:${this.port}; SOCKS 127.0.0.1:${this.port}; DIRECT";
          }
        }
        return "DIRECT";
      }
    `.trim();

    this._cachedPacDataUri = `data:application/x-ns-proxy-autoconfig;base64,${Buffer.from(pacScript).toString('base64')}`;
    this._cachedPacDir = zapretInfo.dir;
    return this._cachedPacDataUri;
  }

  stopProcessOnly() {
    if (this.process) {
      try {
        this.process.kill();
      } catch (e) {}
      this.process = null;
      this.ownPid = null;
    }
  }

  prepareForUpdate() {
    this.stopProcessOnly();
    this._cachedPacDataUri = null;
    this._cachedPacDir = null;
  }

  async reloadAfterUpdate() {
    this.stopProcessOnly();
    this._cachedPacDataUri = null;
    this._cachedPacDir = null;
    this.isRunning = false;
    this.engine = 'none';
    if (this.enabled) {
      await this.start();
    } else {
      this.applyProxyToSessions(false);
      this.broadcastState();
    }
    return this.getStatus();
  }

  stop() {
    this.stopProcessOnly();
    this.isRunning = false;
    this.engine = 'none';
    this.conflictReason = '';
    this.applyProxyToSessions(false);
    this.broadcastState();
  }

  applyProxyToSessions(enable) {
    const sessions = [session.defaultSession];
    try {
      sessions.push(session.fromPartition('incognito'));
    } catch (e) {}

    // IMPORTANT: Never force 'direct' mode, because 'direct' bypasses the user's Windows System Proxy / VPN!
    // Using 'system' respects Windows Proxy/VPN settings automatically when not using ByeDPI PAC proxy.
    if (enable && this.isRunning && this.engine === 'byedpi') {
      const pacDataUri = this.buildDynamicPacDataUri();
      for (const ses of sessions) {
        if (ses && typeof ses.setProxy === 'function') {
          ses.setProxy({ pacScript: pacDataUri }).catch((e) => {
            console.warn('[Black hole Browser] Failed to set proxy on session:', e);
          });
        }
      }
    } else {
      for (const ses of sessions) {
        if (ses && typeof ses.setProxy === 'function') {
          ses.setProxy({ mode: 'system' }).catch(() => {});
        }
      }
    }
  }

  broadcastState() {
    BrowserWindow.getAllWindows().forEach((win) => {
      if (!win.isDestroyed()) {
        win.webContents.send('dpi-bypass-state-changed', this.getStatus());
      }
    });
  }

  async toggle(enable) {
    const targetState = typeof enable === 'boolean' ? enable : !this.enabled;
    this.enabled = targetState;
    storage.updateSettings({ youtubeDpiBypassEnabled: this.enabled });

    if (this.enabled) {
      await this.start();
    } else {
      this.stop();
    }

    this.broadcastState();
    return this.enabled;
  }

  getStatus() {
    const info = this.getZapretDirInfo();
    return {
      enabled: this.enabled,
      active: this.isRunning,
      engine: this.engine,
      conflictReason: this.conflictReason,
      port: this.port,
      zapretVersion: info.version,
      zapretSource: info.source
    };
  }
}

const defaultDpiBypass = new DpiBypassManager();
module.exports = defaultDpiBypass;
