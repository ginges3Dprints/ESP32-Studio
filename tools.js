// Main-process helpers: crash decoding, flash tools, partitions, snapshots, size analysis, AI helper, updates.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { app } = require('electron');

const safeName = (n) => (n || 'sketch').replace(/\.ino$/i, '').replace(/[^A-Za-z0-9_]/g, '_') || 'sketch';

// ---------- flash usage by library (reads the linker map) ----------
function ownerOf(p) {
  const s = p.replace(/\\/g, '/');
  let m = /\/libraries\/([^/]+)\//i.exec(s);
  if (m) return m[1];
  if (/\/core\/core\.a/i.test(s) || /\/cores\/esp32\//i.test(s)) return 'Arduino core';
  m = /\/lib([A-Za-z0-9_+.-]+)\.a(?:\(|$)/.exec(s);
  if (m) return m[1] + ' (system)';
  if (/\/sketch\//i.test(s)) return 'Your sketch';
  return 'Other';
}

function analyzeMap(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { return null; }
  const start = text.indexOf('Linker script and memory map');
  const lines = (start >= 0 ? text.slice(start) : text).split(/\r?\n/);
  const keep = /^\.(text|rodata|data|flash|iram|literal|eh_frame|init|ctors|dtors)/i;
  const tot = new Map();
  let total = 0;
  for (let i = 0; i < lines.length; i++) {
    let m = /^ (\.\S+)\s+0x[0-9a-f]+\s+(0x[0-9a-f]+)\s+(\S.*)$/i.exec(lines[i]);
    let name, size, obj;
    if (m) { name = m[1]; size = parseInt(m[2], 16); obj = m[3]; }
    else if ((m = /^ (\.\S+)\s*$/.exec(lines[i])) && i + 1 < lines.length) {
      const n = /^\s+0x[0-9a-f]+\s+(0x[0-9a-f]+)\s+(\S.*)$/i.exec(lines[i + 1]);
      if (!n) continue;
      name = m[1]; size = parseInt(n[1], 16); obj = n[2]; i++;
    } else continue;
    if (!size || !keep.test(name)) continue;
    const o = ownerOf(obj);
    tot.set(o, (tot.get(o) || 0) + size);
    total += size;
  }
  if (!total) return null;
  const arr = [...tot.entries()].map(([name, bytes]) => ({ name, bytes })).sort((a, b) => b.bytes - a.bytes);
  return { total, items: arr.slice(0, 12), others: arr.slice(12).reduce((s, x) => s + x.bytes, 0) };
}

// ---------- snapshots of every successful upload ----------
const snapRoot = (safe) => path.join(app.getPath('userData'), 'snapshots', safe);

function saveSnapshot(safe, stagedDir, meta) {
  try {
    const id = new Date().toISOString().replace(/[:.]/g, '-');
    const d = path.join(snapRoot(safe), id);
    fs.mkdirSync(d, { recursive: true });
    for (const f of fs.readdirSync(stagedDir)) {
      if (/\.(ino|h|hpp|c|cpp|csv)$/i.test(f)) fs.copyFileSync(path.join(stagedDir, f), path.join(d, f));
    }
    fs.writeFileSync(path.join(d, 'meta.json'), JSON.stringify({ ...meta, time: Date.now() }));
    const all = fs.readdirSync(snapRoot(safe)).sort();
    all.slice(0, Math.max(0, all.length - 20)).forEach((x) => fs.rmSync(path.join(snapRoot(safe), x), { recursive: true, force: true }));
  } catch { /* snapshots are best effort */ }
}

// ---------- crash decoding ----------
const RST = {
  POWERON_RESET: 'The board was powered on or plugged in.',
  SW_CPU_RESET: 'The program restarted the board itself (ESP.restart or a software reset).',
  SW_RESET: 'The program restarted the board itself.',
  RTCWDT_RTC_RESET: 'A watchdog timer reset the board because the program stopped responding.',
  TG0WDT_SYS_RESET: 'A watchdog timer reset the board because the program stopped responding.',
  TG1WDT_SYS_RESET: 'A watchdog timer reset the board because the program stopped responding.',
  DEEPSLEEP_RESET: 'The board woke up from deep sleep.',
  RTCWDT_BROWN_OUT_RESET: 'The supply voltage dipped too low. Check power.',
  BROWNOUT_RESET: 'The supply voltage dipped too low. Check power.',
};
const CRASH_HINTS = [
  [/LoadProhibited|StoreProhibited/, 'The program read or wrote memory it should not. Most often this is a null or uninitialised pointer, or an object that was already deleted.'],
  [/IntegerDivideByZero/, 'The program divided by zero.'],
  [/InstrFetchProhibited/, 'The CPU tried to run code at a bad address. Often a null function pointer or a corrupted return address.'],
  [/Stack canary watchpoint|stack overflow/i, 'A task used more stack than it was given. Increase the task stack size or use less local memory.'],
  [/Brownout detector/i, 'The supply voltage dipped. Check the power supply and USB cable, and anything drawing a lot of current such as LED strips, motors or radios.'],
  [/task_wdt|Task watchdog/i, 'A task ran too long without letting others run. Add delay() or yield() in long loops.'],
  [/abort\(\) was called/, 'The program called abort(), often after a failed assert or running out of memory.'],
  [/Cache disabled but cached memory region accessed/, 'An interrupt handler touched flash while it was unavailable. Mark the handler with IRAM_ATTR.'],
  [/CORRUPT HEAP/i, 'The memory heap was damaged, usually by writing past the end of a buffer.'],
];
function explainCrash(text) {
  const out = [];
  CRASH_HINTS.forEach(([re, msg]) => { if (re.test(text)) out.push(msg); });
  for (const m of text.matchAll(/rst:0x[0-9a-f]+ \(([A-Z0-9_]+)\)/gi)) {
    const msg = RST[m[1].toUpperCase()] || `Reset reason: ${m[1]}.`;
    if (!out.includes(msg)) out.push(msg);
  }
  return out;
}
function extractAddrs(text) {
  const out = [];
  const push = (a) => { if (/^0x4[0-9a-f]{7}$/i.test(a) && !out.includes(a)) out.push(a); };
  for (const m of text.matchAll(/Backtrace:\s*((?:0x[0-9a-fA-F]+:0x[0-9a-fA-F]+\s*)+)/g)) {
    for (const p of m[1].matchAll(/(0x[0-9a-fA-F]+):0x[0-9a-fA-F]+/g)) push(p[1]);
  }
  for (const m of text.matchAll(/\b(?:MEPC|RA|PC)\s*:\s*(0x[0-9a-fA-F]+)/g)) push(m[1]);
  return out;
}

const cmpVer = (a, b) => {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0 ? 1 : -1; }
  return 0;
};

function register(ctx) {
  const { ipcMain, cli, log, prog, dialog, app: electronApp, safeStorage, getWin, closeSerial, compileFlow, uploadOne } = ctx;
  let dataDirCache = null;

  async function dataDir() {
    if (dataDirCache) return dataDirCache;
    const r = await cli(['config', 'dump', '--format', 'json'], false);
    try { const d = JSON.parse(r.out); dataDirCache = (d.directories && d.directories.data) || null; } catch { /* fall through */ }
    if (!dataDirCache) {
      dataDirCache = process.platform === 'win32' ? path.join(process.env.LOCALAPPDATA || '', 'Arduino15')
        : process.platform === 'darwin' ? path.join(os.homedir(), 'Library', 'Arduino15') : path.join(os.homedir(), '.arduino15');
    }
    return dataDirCache;
  }

  function findFiles(root, re, depth = 5) {
    const out = [];
    (function walk(d, n) {
      if (n > depth) return;
      let ents;
      try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
      for (const e of ents) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p, n + 1); else if (re.test(e.name)) out.push(p);
      }
    })(root, 0);
    return out;
  }

  async function findTool(kind, chip) {
    const toolsRoot = path.join(await dataDir(), 'packages', 'esp32', 'tools');
    let dirs = [];
    try { dirs = fs.readdirSync(toolsRoot); } catch { return null; }
    const wanted = kind === 'esptool' ? /^esptool/i : /^(esp-x32|esp-rv32|xtensa|riscv)/i;
    const re = kind === 'esptool'
      ? /^esptool(\.exe)?$/i
      : new RegExp('^' + (chip === 'esp32' ? 'xtensa-esp32-elf' : chip === 'esp32s2' ? 'xtensa-esp32s2-elf' : chip === 'esp32s3' ? 'xtensa-esp32s3-elf' : 'riscv32-esp-elf') + '-addr2line(\\.exe)?$', 'i');
    for (const d of dirs.filter((x) => wanted.test(x))) {
      const hit = findFiles(path.join(toolsRoot, d), re)[0];
      if (hit) return hit;
    }
    return null;
  }

  function runTool(bin, args, onData) {
    return new Promise((resolve) => {
      let out = '', err = '';
      const p = spawn(bin, args);
      p.stdout.on('data', (d) => { const s = d.toString(); out += s; if (onData) onData(s, false); });
      p.stderr.on('data', (d) => { const s = d.toString(); err += s; if (onData) onData(s, true); });
      p.on('error', (e) => resolve({ code: -1, out, err: String(e) }));
      p.on('close', (code) => resolve({ code, out, err }));
    });
  }

  ipcMain.handle('crash:decode', async (_, { text, elf, chip }) => {
    const reasons = explainCrash(text);
    if (!elf || !fs.existsSync(elf)) return { ok: false, reasons, error: 'No build found for this sketch. Verify or upload it first, so the IDE has the matching program file.' };
    const addrs = extractAddrs(text);
    if (!addrs.length) return { ok: false, reasons, error: 'No code addresses found. Paste the "Backtrace:" line (or the MEPC and RA lines on C3 and C6 boards).' };
    const tool = await findTool('addr2line', chip);
    if (!tool) return { ok: false, reasons, error: 'Could not find the addr2line tool in the ESP32 board package.' };
    const r = await runTool(tool, ['-pfiaC', '-e', elf, ...addrs]);
    if (r.code !== 0) return { ok: false, reasons, error: r.err || 'Decoding failed.' };
    return { ok: true, reasons, lines: r.out.split(/\r?\n/).filter(Boolean) };
  });

  ipcMain.handle('flash:tool', async (_, { action, port, address }) => {
    await closeSerial();
    const bin = await findTool('esptool');
    if (!bin) return { ok: false, error: 'Could not find esptool in the ESP32 board package. Run first-time setup.' };
    let args, label;
    if (action === 'erase') { args = ['--port', port, 'erase_flash']; label = 'Erasing flash'; }
    else if (action === 'write') {
      const r = await dialog.showOpenDialog(getWin(), { filters: [{ name: 'Firmware', extensions: ['bin'] }], properties: ['openFile'] });
      if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
      args = ['--port', port, 'write_flash', address || '0x0', r.filePaths[0]]; label = 'Flashing file';
    } else {
      const r = await dialog.showSaveDialog(getWin(), { defaultPath: 'firmware-backup.bin' });
      if (r.canceled || !r.filePath) return { ok: false, canceled: true };
      args = ['--port', port, 'read_flash', '0', 'ALL', r.filePath]; label = 'Backing up flash';
    }
    log(`\n> esptool ${args.join(' ')}\n`, 'info');
    prog(label, 0);
    const res = await runTool(bin, args, (s, isErr) => {
      const p = [...s.matchAll(/(\d{1,3}(?:\.\d+)?)\s*%/g)].pop();
      if (p) prog(label, Math.min(100, Math.round(+p[1])));
      s.split(/\r?\n|\r/).filter((l) => l.trim() && !/Writing at 0x|Reading at 0x/.test(l)).forEach((l) => log(l + '\n', isErr ? 'err' : 'out'));
    });
    if (res.code !== 0) { log('\nThe flash tool reported a problem. If it cannot connect, hold the BOOT button while it connects.\n', 'err'); return { ok: false }; }
    log('\nDone.\n', 'ok');
    return { ok: true };
  });

  ipcMain.handle('partitions:get', async (_, scheme) => {
    const base = path.join(await dataDir(), 'packages', 'esp32', 'hardware', 'esp32');
    let vers = [];
    try { vers = fs.readdirSync(base).sort((a, b) => cmpVer(b, a)); } catch { return { ok: false }; }
    for (const v of vers) {
      const p = path.join(base, v, 'tools', 'partitions', scheme + '.csv');
      if (fs.existsSync(p)) return { ok: true, csv: fs.readFileSync(p, 'utf8') };
    }
    return { ok: false };
  });

  ipcMain.handle('snap:list', async (_, mainName) => {
    const root = snapRoot(safeName(mainName));
    let ids = [];
    try { ids = fs.readdirSync(root).sort().reverse(); } catch { return []; }
    return ids.map((id) => {
      let meta = {};
      try { meta = JSON.parse(fs.readFileSync(path.join(root, id, 'meta.json'), 'utf8')); } catch { /* ignore */ }
      return { id, time: meta.time || 0, fqbn: meta.fqbn || '' };
    });
  });

  ipcMain.handle('snap:read', async (_, { mainName, id }) => {
    const safe = safeName(mainName), d = path.join(snapRoot(safe), id);
    try {
      return fs.readdirSync(d).filter((f) => /\.(ino|h|hpp|c|cpp|csv)$/i.test(f))
        .map((f) => ({ name: f === safe + '.ino' ? mainName : f, code: fs.readFileSync(path.join(d, f), 'utf8') }));
    } catch { return []; }
  });

  ipcMain.handle('upload-many', async (_, o) => {
    await closeSerial();
    const c = await compileFlow(o);
    const base = { mem: c.mem, diags: c.diags || [], full: c.full, hidden: c.hidden || 0, fixes: c.fixes || [], usage: c.usage || null, elf: c.elf };
    if (!c.ok) return { ok: false, results: [], ...base };
    const results = [];
    for (let i = 0; i < o.ports.length; i++) {
      const p = o.ports[i];
      prog(`Uploading ${i + 1} of ${o.ports.length}`, 0);
      log(`\n> Uploading to ${p.address}\n`, 'info');
      results.push({ port: p.address, ok: await uploadOne(o, c, p.address, p.protocol) });
    }
    if (results.some((r) => r.ok)) saveSnapshot(c.safe, c.dir, { mainName: o.mainName, fqbn: o.fqbn });
    return { ok: results.every((r) => r.ok), results, ...base };
  });

  // ---------- AI helper (optional, uses the person's own Anthropic API key) ----------
  const keyFile = () => path.join(electronApp.getPath('userData'), 'ai-key.bin');
  const readKey = () => {
    try { return safeStorage.decryptString(fs.readFileSync(keyFile())); } catch { return ''; }
  };
  ipcMain.handle('ai:key', async (_, { action, key }) => {
    if (action === 'set') {
      if (!safeStorage.isEncryptionAvailable()) return { ok: false, error: 'Secure storage is not available on this system, so the key was not saved.' };
      fs.writeFileSync(keyFile(), safeStorage.encryptString(key.trim()));
      return { ok: true, has: true };
    }
    if (action === 'clear') { try { fs.rmSync(keyFile(), { force: true }); } catch { /* ignore */ } return { ok: true, has: false }; }
    return { ok: true, has: !!readKey() };
  });
  ipcMain.handle('ai:explain', async (_, { text, code, model }) => {
    const key = readKey();
    if (!key) return { ok: false, error: 'Add your Anthropic API key in Settings first.' };
    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({
          model: model || 'claude-sonnet-5-5', max_tokens: 900,
          system: 'You help people debug ESP32 Arduino sketches. Explain the build problem in plain English for a beginner, say what to change, and show the corrected lines of code if useful. Be concise.',
          messages: [{ role: 'user', content: `Build problems:\n${String(text).slice(0, 6000)}\n\nSketch:\n${String(code).slice(0, 8000)}` }],
        }),
      });
      const d = await res.json();
      if (!res.ok) return { ok: false, error: (d.error && d.error.message) || res.statusText };
      return { ok: true, text: (d.content || []).map((c) => c.text || '').join('') };
    } catch (e) { return { ok: false, error: 'Could not reach the API: ' + e.message }; }
  });

  // ---------- version and update check (GitHub releases) ----------
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'app-config.json'), 'utf8')); } catch { /* optional */ }
  ipcMain.handle('app:version', async () => electronApp.getVersion());
  ipcMain.handle('app:info', async () => ({ repo: cfg.githubRepo || '', version: electronApp.getVersion() }));
  ipcMain.handle('update:check', async () => {
    const repo = cfg.githubRepo;
    if (!repo || /^YOUR_/.test(repo)) return { ok: false, notConfigured: true };
    try {
      const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers: { 'User-Agent': 'esp32-studio', Accept: 'application/vnd.github+json' } });
      if (!res.ok) return { ok: false };
      const d = await res.json();
      const version = String(d.tag_name || '').replace(/^v/i, ''), current = electronApp.getVersion();
      return { ok: true, newer: cmpVer(version, current) > 0, version, current, url: d.html_url };
    } catch { return { ok: false }; }
  });
}

module.exports = { register, analyzeMap, saveSnapshot, safeName };
