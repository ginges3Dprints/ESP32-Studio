const { app, BrowserWindow, ipcMain, dialog, Menu, shell, safeStorage } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const tools = require('./tools');

const ESP_URL = 'https://espressif.github.io/arduino-esp32/package_esp32_index.json';
let win = null;

// Use the arduino-cli that ships inside the installed app; fall back to one on the PATH when developing.
function findCli() {
  const exe = process.platform === 'win32' ? 'arduino-cli.exe' : 'arduino-cli';
  const candidates = [path.join(process.resourcesPath || '', 'bin', exe), path.join(__dirname, 'resources', 'bin', exe)];
  return candidates.find((p) => { try { return fs.existsSync(p); } catch { return false; } }) || 'arduino-cli';
}
const CLI = findCli();
let serial = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1480, height: 920, minWidth: 1040, minHeight: 640,
    backgroundColor: '#0b1f3a',
    icon: path.join(__dirname, 'build', 'icon.png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0b1f3a', symbolColor: '#e9eef7', height: 38 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

const send = (ch, data) => win && win.webContents.send(ch, data);
const log = (text, kind = 'out') => send('log', { text, kind });
const prog = (name, pct = null) => send('progress', { name, pct });

// ---------- arduino-cli ----------
function cli(args, stream = true, onData = null) {
  return new Promise((resolve) => {
    let out = '', err = '';
    let p;
    try { p = spawn(CLI, args); }
    catch (e) { return resolve({ code: -1, out, err: String(e) }); }
    p.stdout.on('data', (d) => { const s = d.toString(); out += s; if (stream) log(s); if (onData) onData(s, false); });
    p.stderr.on('data', (d) => { const s = d.toString(); err += s; if (stream) log(s, 'err'); if (onData) onData(s, true); });
    p.on('error', () => {
      const msg = 'arduino-cli was not found. Install it from https://arduino.github.io/arduino-cli and make sure it is on your PATH.\n';
      if (stream || onData) log(msg, 'err');
      resolve({ code: -1, out, err: msg });
    });
    p.on('close', (code) => resolve({ code, out, err }));
  });
}

function stage(files, mainName, mainPath) {
  const safe = (mainName || 'sketch').replace(/\.ino$/i, '').replace(/[^A-Za-z0-9_]/g, '_') || 'sketch';
  const dir = path.join(os.tmpdir(), 'esp32-studio', safe);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) {
    if (/\.(ino|h|hpp|c|cpp|csv)$/i.test(f)) fs.rmSync(path.join(dir, f), { force: true });
  }
  const open = new Set(files.map((f) => f.name.toLowerCase()));
  if (mainPath && fs.existsSync(path.dirname(mainPath))) {
    const src = path.dirname(mainPath);
    for (const f of fs.readdirSync(src)) {
      if ((/\.(h|hpp|c|cpp)$/i.test(f) || f.toLowerCase() === 'partitions.csv') && !open.has(f.toLowerCase())) fs.copyFileSync(path.join(src, f), path.join(dir, f));
    }
  }
  for (const f of files) {
    const target = f.name === mainName ? safe + '.ino' : path.basename(f.name);
    fs.writeFileSync(path.join(dir, target), f.code);
  }
  return { dir, safe };
}

// Removes the harmless "In file included from ... #pragma message" blocks.
function filterNoise(text) {
  const lines = text.split(/\r?\n/);
  const keep = [];
  let hidden = 0;
  for (let i = 0; i < lines.length;) {
    if (/^In file included from /.test(lines[i])) {
      let j = i + 1;
      while (j < lines.length && /^\s+from /.test(lines[j])) j++;
      if (j < lines.length && /note: '#pragma message/.test(lines[j])) {
        j++;
        if (j < lines.length && /^\s*\d+ \|/.test(lines[j])) j++;
        if (j < lines.length && /^\s*\|/.test(lines[j])) j++;
        hidden++; i = j; continue;
      }
    }
    keep.push(lines[i]); i++;
  }
  return { text: keep.join('\n'), hidden };
}

function parseDiags(text, safe, mainName) {
  const out = [], seen = new Set();
  const marker = '/esp32-studio/' + safe.toLowerCase() + '/';
  const re = /^(.+?):(\d+):(\d+): (fatal error|error|warning): (.*)$/gm;
  let m;
  while ((m = re.exec(text))) {
    const p = m[1].replace(/\\/g, '/');
    if (!p.toLowerCase().includes(marker)) continue;
    let file = p.split('/').pop();
    if (file.toLowerCase() === (safe + '.ino').toLowerCase()) file = mainName;
    const key = `${file}:${m[2]}:${m[3]}:${m[5]}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ file, line: +m[2], col: +m[3], severity: m[4] === 'warning' ? 'warning' : 'error', message: m[5] });
  }
  return out;
}

function parseMem(text) {
  const a = /Sketch uses (\d+) bytes \((\d+)%\) of program storage space\. Maximum is (\d+)/.exec(text);
  const b = /Global variables use (\d+) bytes \((\d+)%\) of dynamic memory, leaving (\d+) bytes for local variables\. Maximum is (\d+)/.exec(text);
  return {
    flash: a ? { used: +a[1], max: +a[3] } : null,
    ram: b ? { used: +b[1], max: +b[4] } : null,
  };
}

async function resolveLib(header) {
  const base = header.replace(/\.(h|hpp)$/i, '').split('/').pop();
  const r = await cli(['lib', 'search', base, '--format', 'json'], false);
  if (r.code !== 0) return null;
  let data;
  try { data = JSON.parse(r.out); } catch { return null; }
  const libs = Array.isArray(data) ? data : (data.libraries || []);
  const h = header.toLowerCase();
  const short = h.split('/').pop();
  const provides = (l) => ((l.latest && l.latest.provides_includes) || l.provides_includes || []).map((x) => x.toLowerCase());
  let hit = libs.find((l) => provides(l).includes(h)) || libs.find((l) => provides(l).includes(short));
  if (!hit) hit = libs.find((l) => (l.name || '').toLowerCase() === base.toLowerCase());
  return hit ? hit.name : null;
}

// ---------- library problem detection ----------
const KNOWN_DUP = [{
  re: /^esp32[ _]ble[ _]arduino$/i,
  reason: 'This is an old copy of the BLE library. BLE support is already built into the ESP32 board package, and this copy is not compatible with it. Remove it.',
}];

async function inventory() {
  const [all, upd] = await Promise.all([
    cli(['lib', 'list', '--format', 'json'], false),
    cli(['lib', 'list', '--updatable', '--format', 'json'], false),
  ]);
  const latest = new Map(parseLibs(upd).map((x) => [(x.library || {}).name, (x.release || {}).version]));
  return parseLibs(all).map((x) => {
    const l = x.library || {};
    const raw = l.install_dir || l.InstallDir || '';
    return { name: l.name, version: l.version, rawDir: raw, dir: raw.replace(/\\/g, '/').toLowerCase(), user: l.location === 'user', latest: latest.get(l.name) || null };
  }).filter((x) => x.name);
}

// Looks at a failed build and suggests one-click fixes: missing libraries, and libraries that break the build.
async function findFixes(full) {
  const fixes = [], seen = new Set();
  for (const m of full.matchAll(/fatal error: ([^:\s]+\.(?:h|hpp)): No such file or directory/gi)) {
    if (!seen.has(m[1])) { seen.add(m[1]); fixes.push({ kind: 'missing', header: m[1] }); }
  }
  const errs = [];
  for (const m of full.matchAll(/^(.+?):(\d+):(\d+): (?:fatal error|error): (.*)$/gm)) {
    errs.push({ p: m[1].replace(/\\/g, '/'), line: +m[2], msg: m[4] });
  }
  if (errs.length) {
    const inv = await inventory();
    const done = new Set();
    for (const e of errs) {
      const lp = e.p.toLowerCase();
      const lib = inv.find((l) => l.user && l.dir && lp.startsWith(l.dir + '/'));
      if (!lib || done.has(lib.name)) continue;
      done.add(lib.name);
      const dup = KNOWN_DUP.find((k) => k.re.test(lib.name));
      fixes.push({
        kind: 'conflict', name: lib.name, version: lib.version, dir: lib.rawDir, latest: lib.latest,
        reason: dup ? dup.reason : 'The compiler reported an error inside this library. It may be outdated or not compatible with your board package, or your sketch may be using it wrongly.',
        example: `${e.p.split('/').pop()}:${e.line} ${e.msg}`.slice(0, 180),
      });
    }
  }
  return fixes;
}

async function providedBy(header, fqbn) {
  const r = await cli(['lib', 'list', '--fqbn', fqbn.split(':').slice(0, 3).join(':'), '--format', 'json'], false);
  const h = header.toLowerCase();
  const hit = parseLibs(r).find((x) => ((x.library || {}).provides_includes || []).some((i) => i.toLowerCase() === h));
  return hit ? hit.library.name : null;
}

async function compileFlow({ fqbn, files, mainName, mainPath, autoLibs }) {
  if (!fqbn) { log('Pick a board first.\n', 'err'); return { ok: false, diags: [] }; }
  const { dir, safe } = stage(files, mainName, mainPath);
  const buildDir = path.join(os.tmpdir(), 'esp32-studio', 'build', safe);
  const tried = new Set();
  for (let i = 0; i < 10; i++) {
    prog('Compiling');
    log(`\n> Building for ${fqbn.split(':').slice(0, 3).join(':')}\n`, 'info');
    const r = await cli(['compile', '--fqbn', fqbn, '--build-path', buildDir, dir], false);
    const full = r.err + r.out;
    const quiet = filterNoise(r.err);
    if (r.code === 0) {
      log((quiet.text.trim() ? quiet.text.trim() + '\n' : '') + r.out);
      return {
        ok: true, dir, safe, buildDir, elf: path.join(buildDir, safe + '.ino.elf'), mem: parseMem(full),
        usage: tools.analyzeMap(path.join(buildDir, safe + '.ino.map')),
        diags: parseDiags(full, safe, mainName), full, hidden: quiet.hidden,
      };
    }
    const m = autoLibs && /fatal error: ([^:\s]+\.(?:h|hpp)): No such file or directory/i.exec(full);
    if (m && !tried.has(m[1])) {
      tried.add(m[1]);
      const owner = await providedBy(m[1], fqbn);
      if (owner) {
        log(`\n${m[1]} belongs to "${owner}", which is already installed, so nothing was downloaded. The build still cannot use it. Check that the selected board supports this library.\n`, 'info');
      } else {
        log(`${m[1]} is missing. Looking it up in the library index...\n`, 'info');
        const lib = await resolveLib(m[1]);
        if (lib && KNOWN_DUP.some((k) => k.re.test(lib))) {
          log(`The only match is "${lib}", an old library that conflicts with the ESP32 board package, so it was not installed.\n`, 'err');
        } else if (lib) {
          log(`Installing "${lib}"\n`, 'info');
          prog('Installing library');
          const ins = await cli(['lib', 'install', lib]);
          if (ins.code === 0) { send('lib-installed', lib); continue; }
        } else {
          log(`No library in the index provides ${m[1]}.\n`, 'err');
        }
      }
    }
    log(quiet.text.trim() + '\n', 'err');
    if (/sketch too big|exceeds available space|overflowed by/i.test(full)) {
      log('\nThe sketch is too big for the selected partition scheme. Pick a larger Partition Scheme in the left panel. "Minimal SPIFFS" keeps room for OTA updates; "Huge APP" gives the most space but has no OTA.\n', 'info');
    }
    return { ok: false, dir, safe, buildDir, elf: path.join(buildDir, safe + '.ino.elf'), diags: parseDiags(full, safe, mainName), full, hidden: quiet.hidden, fixes: await findFixes(full) };
  }
  return { ok: false, dir, diags: [] };
}

// ---------- IPC ----------
ipcMain.handle('setup', async () => {
  log('> Setting up ESP32 support. The first run downloads a few hundred MB.\n', 'info');
  const cur = await cli(['config', 'get', 'board_manager.additional_urls'], false);
  if (!cur.out.includes(ESP_URL)) {
    const a = await cli(['config', 'add', 'board_manager.additional_urls', ESP_URL]);
    if (a.code !== 0) return { ok: false };
  }
  if ((await cli(['core', 'update-index'])).code !== 0) return { ok: false };
  if ((await cli(['core', 'install', 'esp32:esp32'])).code !== 0) return { ok: false };
  await cli(['lib', 'update-index']);
  log('\nSetup finished.\n', 'ok');
  return { ok: true };
});

ipcMain.handle('boards', async () => {
  const r = await cli(['board', 'listall', '--format', 'json'], false);
  if (r.code !== 0) return { ok: false, error: r.err || 'arduino-cli failed' };
  let d;
  try { d = JSON.parse(r.out); } catch { return { ok: false, error: 'Could not read the board list.' }; }
  const arr = Array.isArray(d) ? d : (d.boards || []);
  const boards = arr
    .filter((b) => b.fqbn && b.fqbn.startsWith('esp32:esp32:'))
    .map((b) => ({ name: b.name, fqbn: b.fqbn }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { ok: true, boards };
});

ipcMain.handle('board-options', async (_, fqbn) => {
  const r = await cli(['board', 'details', '--fqbn', fqbn, '--format', 'json'], false);
  if (r.code !== 0) return [];
  let d;
  try { d = JSON.parse(r.out); } catch { return []; }
  const want = ['PartitionScheme', 'FlashSize', 'UploadSpeed'];
  return (d.config_options || [])
    .filter((o) => want.includes(o.option))
    .map((o) => ({
      id: o.option,
      label: o.option_label || o.option,
      values: (o.values || []).map((v) => ({ value: v.value, label: v.value_label || v.value, selected: !!v.selected })),
    }));
});

ipcMain.handle('ports', async (_, net) => {
  const r = await cli(['board', 'list', '--format', 'json', ...(net ? ['--discovery-timeout', '6s'] : [])], false);
  if (r.code !== 0) return [];
  let d;
  try { d = JSON.parse(r.out); } catch { return []; }
  const arr = Array.isArray(d) ? d : (d.detected_ports || []);
  return arr
    .map((x) => {
      const p = x.port || {};
      const m = (x.matching_boards || x.boards || [])[0];
      return { address: p.address, label: p.label || p.address, protocol: p.protocol || 'serial', board: m ? { name: m.name, fqbn: m.fqbn } : null };
    })
    .filter((x) => x.address && (x.protocol === 'serial' || x.protocol === 'network'));
});

// ---------- libraries ----------
const parseLibs = (r) => {
  try { const d = JSON.parse(r.out); return Array.isArray(d) ? d : (d.installed_libraries || d.libraries || []); }
  catch { return []; }
};

ipcMain.handle('lib:list', async (_, fqbn) => {
  const extra = fqbn ? ['--fqbn', fqbn] : [];
  const [all, upd] = await Promise.all([
    cli(['lib', 'list', ...extra, '--format', 'json'], false),
    cli(['lib', 'list', ...extra, '--updatable', '--format', 'json'], false),
  ]);
  const latest = new Map(parseLibs(upd).map((x) => [(x.library || {}).name, (x.release || {}).version]));
  return parseLibs(all)
    .map((x) => {
      const l = x.library || {};
      return {
        name: l.name, version: l.version, sentence: l.sentence || '', website: l.website || '',
        user: l.location === 'user', latest: latest.get(l.name) || null,
      };
    })
    .filter((x) => x.name)
    .sort((a, b) => a.name.localeCompare(b.name));
});

ipcMain.handle('lib:search', async (_, q) => {
  const r = await cli(['lib', 'search', q, '--format', 'json'], false);
  let d;
  try { d = JSON.parse(r.out); } catch { return []; }
  const libs = Array.isArray(d) ? d : (d.libraries || []);
  return libs.slice(0, 60).map((l) => {
    const v = l.latest || {};
    return { name: l.name, version: v.version, author: v.author || '', sentence: v.sentence || '', website: v.website || '' };
  });
});

ipcMain.handle('lib:install', async (_, name) => (await cli(['lib', 'install', name])).code === 0);
ipcMain.handle('lib:uninstall', async (_, name) => (await cli(['lib', 'uninstall', name])).code === 0);
ipcMain.handle('lib:upgrade', async (_, name) => (await cli(name ? ['lib', 'upgrade', name] : ['lib', 'upgrade'])).code === 0);
ipcMain.handle('lib:fix-missing', async (_, header) => {
  const name = await resolveLib(header);
  if (!name) return { ok: false, error: `No library in the index provides ${header}.` };
  if (KNOWN_DUP.some((k) => k.re.test(name))) return { ok: false, error: `The only match is "${name}", an old library that conflicts with the ESP32 board package, so it was not installed.` };
  log(`Installing "${name}"\n`, 'info');
  const r = await cli(['lib', 'install', name]);
  return r.code === 0 ? { ok: true, name } : { ok: false, error: 'The install failed. See the Output tab.' };
});
ipcMain.handle('show-folder', async (_, p) => {
  try {
    if (fs.statSync(p).isDirectory() && /libraries/i.test(p)) { await shell.openPath(p); return true; }
  } catch { /* not a folder */ }
  return false;
});
ipcMain.handle('lib:index', async () => (await cli(['lib', 'update-index'])).code === 0);
ipcMain.handle('open-external', async (_, url) => {
  if (/^https?:\/\//i.test(url)) { await shell.openExternal(url); return true; }
  return false;
});

ipcMain.handle('compile', async (_, o) => {
  const c = await compileFlow(o);
  return { ok: c.ok, mem: c.mem, diags: c.diags || [], full: c.full, hidden: c.hidden || 0, fixes: c.fixes || [], usage: c.usage || null, elf: c.elf };
});

async function uploadOne(o, c, port, protocol) {
  const net = protocol === 'network';
  const args = ['upload', '-p', port, '--fqbn', o.fqbn, '--input-dir', c.buildDir];
  if (net) {
    args.push('--protocol', 'network');
    if (o.otaPassword) args.push('--upload-field', 'password=' + o.otaPassword);
  }
  args.push(c.dir);
  const u = await cli(args, false, (s2, isErr) => {
    const p = [...s2.matchAll(/(\d{1,3})\s*%/g)].pop();
    if (p) prog('Uploading', Math.min(100, +p[1]));
    s2.split(/\r?\n|\r/).filter((l) => l.trim() && !/Writing at 0x/.test(l)).forEach((l) => log(l + '\n', isErr ? 'err' : 'out'));
  });
  if (u.code !== 0) {
    log(net
      ? '\nWireless upload failed. Check that the board is on the same Wi-Fi, that its sketch runs ArduinoOTA, and that the password matches.\n'
      : '\nUpload failed. If the board does not enter flash mode by itself, hold its BOOT button while it connects.\n', 'err');
    return false;
  }
  return true;
}

ipcMain.handle('upload', async (_, o) => {
  if (!o.port) { log('Pick a port first.\n', 'err'); return { ok: false, diags: [] }; }
  await closeSerial();
  const c = await compileFlow(o);
  const base = { mem: c.mem, diags: c.diags || [], full: c.full, hidden: c.hidden || 0, fixes: c.fixes || [], usage: c.usage || null, elf: c.elf };
  if (!c.ok) return { ok: false, ...base };
  log(`\n> Uploading to ${o.port}\n`, 'info');
  prog('Uploading', 0);
  if (!(await uploadOne(o, c, o.port, o.protocol))) return { ok: false, ...base };
  log('\nUpload finished.\n', 'ok');
  tools.saveSnapshot(c.safe, c.dir, { mainName: o.mainName, fqbn: o.fqbn });
  return { ok: true, ...base };
});

ipcMain.handle('file:open', async () => {
  const r = await dialog.showOpenDialog(win, {
    filters: [{ name: 'Sketch and source files', extensions: ['ino', 'cpp', 'c', 'h', 'hpp'] }],
    properties: ['openFile', 'multiSelections'],
  });
  if (r.canceled) return [];
  return r.filePaths.map((p) => ({ path: p, name: path.basename(p), code: fs.readFileSync(p, 'utf8') }));
});

ipcMain.handle('file:read', async (_, p) => {
  try { return { path: p, name: path.basename(p), code: fs.readFileSync(p, 'utf8') }; } catch { return null; }
});

ipcMain.handle('file:save', async (_, { filePath, name, code }) => {
  let p = filePath;
  if (!p) {
    const r = await dialog.showSaveDialog(win, { defaultPath: name || 'sketch.ino' });
    if (r.canceled || !r.filePath) return null;
    p = r.filePath;
  }
  fs.writeFileSync(p, code);
  return { path: p, name: path.basename(p) };
});

ipcMain.handle('save-text', async (_, { name, text }) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: name || 'log.txt' });
  if (r.canceled || !r.filePath) return false;
  fs.writeFileSync(r.filePath, text);
  return true;
});

ipcMain.handle('titlebar', async (_, { color, symbolColor }) => {
  try { win.setTitleBarOverlay({ color, symbolColor, height: 38 }); win.setBackgroundColor(color); } catch { /* not supported */ }
  return true;
});

// ---------- serial ----------
let userClose = false, autoReco = true, lastOpen = null, recoTimer = null;

function closeSerial() {
  clearInterval(recoTimer); userClose = true;
  return new Promise((resolve) => {
    if (serial && serial.isOpen) serial.close(() => resolve());
    else resolve();
  });
}

function openSerial(port, baud) {
  let SerialPort;
  try { ({ SerialPort } = require('serialport')); }
  catch { return Promise.resolve({ ok: false, error: 'The serialport module is not installed. Run npm install.' }); }
  return new Promise((resolve) => {
    userClose = false; lastOpen = { port, baud };
    serial = new SerialPort({ path: port, baudRate: +baud, autoOpen: false });
    serial.on('data', (d) => send('serial-data', d.toString('utf8')));
    serial.on('close', () => { send('serial-state', false); if (!userClose && autoReco) startReconnect(); });
    serial.on('error', (e) => log(`Serial error: ${e.message}\n`, 'err'));
    serial.open((err) => {
      if (err) return resolve({ ok: false, error: err.message });
      send('serial-state', true);
      resolve({ ok: true });
    });
  });
}

function startReconnect() {
  clearInterval(recoTimer);
  let tries = 0;
  send('serial-note', 'Connection lost. Waiting for the board to come back');
  recoTimer = setInterval(async () => {
    if (++tries > 90 || !lastOpen) { clearInterval(recoTimer); return; }
    try {
      const { SerialPort } = require('serialport');
      const list = await SerialPort.list();
      if (!list.some((p) => p.path === lastOpen.port)) return;
      clearInterval(recoTimer);
      const r = await openSerial(lastOpen.port, lastOpen.baud);
      send('serial-note', r.ok ? 'Reconnected' : 'Could not reopen the port: ' + r.error);
    } catch { /* keep trying */ }
  }, 1000);
}

ipcMain.handle('serial:open', async (_, { port, baud }) => { await closeSerial(); return openSerial(port, baud); });
ipcMain.handle('serial:close', async () => { await closeSerial(); return true; });
ipcMain.handle('serial:write', async (_, text) => {
  if (serial && serial.isOpen) serial.write(text);
  return true;
});
ipcMain.handle('serial:opts', async (_, o) => { autoReco = !!o.autoReco; return true; });
ipcMain.handle('serial:reset', async () => new Promise((resolve) => {
  if (!serial || !serial.isOpen) return resolve(false);
  serial.set({ dtr: false, rts: true }, () => setTimeout(() => serial.set({ dtr: false, rts: false }, () => resolve(true)), 120));
}));

tools.register({ ipcMain, cli, log, send, prog, dialog, app, safeStorage, getWin: () => win, closeSerial, compileFlow, uploadOne });

app.whenReady().then(() => { app.setAppUserModelId('com.esp32studio.app'); Menu.setApplicationMenu(null); createWindow(); });
app.on('window-all-closed', () => app.quit());
