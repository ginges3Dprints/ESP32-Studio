(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const api = window.api;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const store = {
    get(k, d) { try { const v = localStorage.getItem('st.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('st.' + k, JSON.stringify(v)); } catch { /* ignore */ } },
  };
  const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  const THEMES = {
    solder: { name: 'Solder', light: false },
    graphite: { name: 'Graphite', light: false },
    daylight: { name: 'Daylight', light: true },
    contrast: { name: 'High contrast', light: false },
  };
  const settings = Object.assign({ theme: 'solder', fontSize: 14, autoLibs: true, autoSerial: true, timestamps: false, autoscroll: true, autoReco: true, autoUpdate: true, aiModel: 'claude-sonnet-5-5' }, store.get('settings', {}));
  const layout = Object.assign({ left: 260, right: 320, bottom: 250, hideLeft: false, hideRight: false, hideBottom: false, leftView: 'board' }, store.get('layout', {}));
  const saveSettings = () => store.set('settings', settings);
  const saveLayout = () => store.set('layout', layout);

  // ---------- templates ----------
  const TEMPLATES = [
    { title: 'Blank sketch', desc: 'An empty setup and loop.', name: 'sketch.ino', code: 'void setup() {\n\n}\n\nvoid loop() {\n\n}\n' },
    { title: 'Blink', desc: 'Flash the on-board LED.', name: 'blink.ino', code: `const int LED = 2;

void setup() {
  pinMode(LED, OUTPUT);
}

void loop() {
  digitalWrite(LED, HIGH);
  delay(500);
  digitalWrite(LED, LOW);
  delay(500);
}
` },
    { title: 'Signal demo', desc: 'Prints two waves to the Signal panel.', name: 'signal_demo.ino', code: `// Values printed like name:number are plotted live.
const int LED = 2;

void setup() {
  Serial.begin(115200);
  pinMode(LED, OUTPUT);
}

void loop() {
  digitalWrite(LED, (millis() / 500) % 2);
  Serial.printf("wave:%.2f,saw:%d\\n", sin(millis() / 600.0) * 50, (int)((millis() / 20) % 100) - 50);
  delay(40);
}
` },
    { title: 'Wi-Fi scanner', desc: 'Lists nearby networks every few seconds.', name: 'wifi_scan.ino', code: `#include <WiFi.h>

void setup() {
  Serial.begin(115200);
  WiFi.mode(WIFI_STA);
  WiFi.disconnect();
  delay(100);
}

void loop() {
  Serial.println("Scanning...");
  int n = WiFi.scanNetworks();
  for (int i = 0; i < n; i++) {
    Serial.printf("%d: %s (%d dBm)\\n", i + 1, WiFi.SSID(i).c_str(), WiFi.RSSI(i));
  }
  Serial.printf("networks:%d\\n", n);
  delay(5000);
}
` },
    { title: 'Web server', desc: 'Serves a page over your Wi-Fi.', name: 'web_server.ino', code: `#include <WiFi.h>
#include <WebServer.h>

const char* WIFI_SSID = "YOUR_WIFI";
const char* WIFI_PASS = "YOUR_PASSWORD";
WebServer server(80);

void setup() {
  Serial.begin(115200);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) { delay(300); Serial.print('.'); }
  Serial.println();
  Serial.println(WiFi.localIP());
  server.on("/", []() { server.send(200, "text/html", "<h1>Hello from ESP32</h1>"); });
  server.begin();
}

void loop() {
  server.handleClient();
}
` },
    { title: 'BLE server', desc: 'Advertises a readable and writable value.', name: 'ble_server.ino', code: `#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>

#define SERVICE_UUID "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
#define CHAR_UUID    "beb5483e-36e1-4688-b7f5-ea07361b26a8"

void setup() {
  Serial.begin(115200);
  BLEDevice::init("ESP32-Studio");
  BLEServer* server = BLEDevice::createServer();
  BLEService* service = server->createService(SERVICE_UUID);
  BLECharacteristic* ch = service->createCharacteristic(CHAR_UUID, BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_WRITE);
  ch->setValue("Hello BLE");
  service->start();
  BLEAdvertising* adv = BLEDevice::getAdvertising();
  adv->addServiceUUID(SERVICE_UUID);
  BLEDevice::startAdvertising();
  Serial.println("Advertising as ESP32-Studio");
}

void loop() {
  delay(1000);
}
` },
    { title: 'LED strip (FastLED)', desc: 'Rainbow on a WS2812B strip. Installs FastLED for you.', name: 'led_strip.ino', code: `#include <FastLED.h>

#define LED_PIN 5
#define NUM_LEDS 30
CRGB leds[NUM_LEDS];

void setup() {
  FastLED.addLeds<WS2812B, LED_PIN, GRB>(leds, NUM_LEDS);
  FastLED.setBrightness(64);
}

void loop() {
  fill_rainbow(leds, NUM_LEDS, millis() / 20, 7);
  FastLED.show();
  delay(20);
}
` },
    { title: 'Wireless upload (OTA)', desc: 'Join Wi-Fi and accept uploads over the network.', name: 'ota_ready.ino', code: `#include <WiFi.h>
#include <ArduinoOTA.h>

const char* WIFI_SSID = "YOUR_WIFI";
const char* WIFI_PASS = "YOUR_PASSWORD";

void setup() {
  Serial.begin(115200);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) { delay(300); Serial.print('.'); }
  Serial.println();
  Serial.println(WiFi.localIP());
  ArduinoOTA.setHostname("esp32-studio");
  // ArduinoOTA.setPassword("change-me");
  ArduinoOTA.begin();
}

void loop() {
  ArduinoOTA.handle();
}
` },
  ];

  // ---------- state ----------
  const tabs = [];
  let active = null, uid = 0, busy = false, connected = false, boards = [], editor = null, diags = [], fixes = [], lastBuild = null, lastFull = '';
  const outEl = $('#out');

  // ---------- toasts and modal ----------
  function toast(msg, kind = 'info', onClick = null, ms = 0) {
    const t = el('div', 'toast ' + kind, msg);
    if (onClick) { t.classList.add('click'); t.addEventListener('click', () => { onClick(); t.remove(); }); }
    $('#toasts').appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 260); }, ms || (kind === 'bad' ? 6500 : 3500));
  }

  let modalDone = null;
  const closeModal = (id = 'close') => { if (modalDone) modalDone(id); };
  function modal({ title, text, input, node, buttons, wide }) {
    return new Promise((resolve) => {
      const ov = $('#overlay'), box = $('#modalBox');
      box.innerHTML = ''; box.className = wide ? 'wide' : '';
      box.appendChild(el('h3', '', title));
      if (text) box.appendChild(el('p', 'muted', text));
      if (node) box.appendChild(node);
      let inp = null;
      if (input) { inp = el('input'); inp.placeholder = input.placeholder || ''; inp.value = input.value || ''; box.appendChild(inp); }
      const row = el('div', 'mrow');
      const done = (id) => { ov.hidden = true; window.removeEventListener('keydown', onKey, true); resolve({ id, value: inp ? inp.value.trim() : '' }); };
      buttons.forEach((b) => { const x = el('button', b.primary ? 'primary' : 'ghost', b.label); x.addEventListener('click', () => done(b.id)); row.appendChild(x); });
      box.appendChild(row); modalDone = done;
      const onKey = (e) => {
        if (e.key === 'Escape') { e.stopPropagation(); done('cancel'); }
        else if (e.key === 'Enter' && inp) { e.stopPropagation(); done((buttons.find((b) => b.primary) || buttons[0]).id); }
      };
      window.addEventListener('keydown', onKey, true);
      ov.hidden = false;
      (inp || box.querySelector('button.primary') || box).focus();
    });
  }

  // ---------- theme ----------
  function applyTheme() {
    document.documentElement.dataset.theme = settings.theme;
    api.setTitlebar({ color: cssVar('--mask'), symbolColor: cssVar('--silk') });
    if (editor) defineMonacoTheme();
    schedule();
  }
  function defineMonacoTheme() {
    const v = cssVar, hex = (c) => c.replace('#', '');
    monaco.editor.defineTheme('studio', {
      base: THEMES[settings.theme].light ? 'vs' : 'vs-dark', inherit: true,
      rules: [
        { token: 'comment', foreground: hex(v('--silk-dim')), fontStyle: 'italic' },
        { token: 'keyword', foreground: hex(v('--accent')) },
        { token: 'string', foreground: hex(v('--ok')) },
        { token: 'number', foreground: hex(v('--bad')) },
        { token: 'type', foreground: hex(v('--info')) },
      ],
      colors: {
        'editor.background': v('--mask'), 'editor.foreground': v('--silk'),
        'editor.lineHighlightBackground': v('--mask-2'), 'editorLineNumber.foreground': v('--silk-dim'),
        'editorLineNumber.activeForeground': v('--accent'), 'editor.selectionBackground': v('--sel'),
        'editorCursor.foreground': v('--accent'), 'editorGutter.background': v('--mask'),
      },
    });
    monaco.editor.setTheme('studio');
  }

  // ---------- layout: panels and splitters ----------
  function applyLayout() {
    const app = $('#app');
    app.style.setProperty('--left', layout.hideLeft ? '0px' : layout.left + 'px');
    app.style.setProperty('--sl', layout.hideLeft ? '0px' : '5px');
    app.style.setProperty('--right', layout.hideRight ? '0px' : layout.right + 'px');
    app.style.setProperty('--sr', layout.hideRight ? '0px' : '5px');
    app.style.setProperty('--bottom', layout.hideBottom ? '0px' : layout.bottom + 'px');
    app.style.setProperty('--sb', layout.hideBottom ? '0px' : '5px');
    app.classList.toggle('no-left', layout.hideLeft);
    app.classList.toggle('no-right', layout.hideRight);
    app.classList.toggle('no-bottom', layout.hideBottom);
    $('[data-act=board]').classList.toggle('on', !layout.hideLeft && layout.leftView === 'board');
    $('[data-act=libs]').classList.toggle('on', !layout.hideLeft && layout.leftView === 'libs');
    $('#rail').classList.toggle('libs', layout.leftView === 'libs');
    $('[data-act=out]').classList.toggle('on', !layout.hideBottom);
    $('[data-act=signal]').classList.toggle('on', !layout.hideRight);
    saveLayout(); schedule();
  }
  const toggle = (k) => { layout[k] = !layout[k]; applyLayout(); };
  function setLeftView(v) {
    if (!layout.hideLeft && layout.leftView === v) layout.hideLeft = true;
    else { layout.hideLeft = false; layout.leftView = v; }
    applyLayout();
    if (v === 'libs' && !layout.hideLeft && !libLoaded) loadInstalled();
  }
  function dragger(elm, axis, get, set) {
    elm.addEventListener('pointerdown', (e) => {
      e.preventDefault(); elm.setPointerCapture(e.pointerId);
      const start = axis === 'x' ? e.clientX : e.clientY, init = get();
      elm.classList.add('drag');
      const mv = (ev) => { set(init, (axis === 'x' ? ev.clientX : ev.clientY) - start); applyLayout(); };
      const up = () => { elm.classList.remove('drag'); elm.removeEventListener('pointermove', mv); elm.removeEventListener('pointerup', up); };
      elm.addEventListener('pointermove', mv); elm.addEventListener('pointerup', up);
    });
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  dragger($('#splitL'), 'x', () => layout.left, (i, d) => { layout.left = clamp(i + d, 200, 460); });
  dragger($('#splitR'), 'x', () => layout.right, (i, d) => { layout.right = clamp(i - d, 240, 600); });
  dragger($('#splitB'), 'y', () => layout.bottom, (i, d) => { layout.bottom = clamp(i - d, 120, window.innerHeight * 0.7); });

  function showBottom(name) {
    if (layout.hideBottom) { layout.hideBottom = false; applyLayout(); }
    $$('.btab').forEach((b) => b.classList.toggle('on', b.dataset.t === name));
    ['out', 'prob', 'ser'].forEach((p) => $('#' + p).classList.toggle('on', p === name));
    if (name === 'ser') scrollSer();
  }
  $$('.btab').forEach((b) => b.addEventListener('click', () => showBottom(b.dataset.t)));

  // ---------- output (clickable error lines, quiet) ----------
  let pend = {}, flushT = null;
  function log(text, kind = 'out') {
    pend[kind] = (pend[kind] || '') + text;
    const parts = pend[kind].split('\n'); pend[kind] = parts.pop();
    parts.forEach((l) => addLine(l, kind));
    clearTimeout(flushT); flushT = setTimeout(flushPend, 200);
  }
  function flushPend() { for (const k in pend) { if (pend[k]) { addLine(pend[k], k); pend[k] = ''; } } }
  function addLine(line, kind) {
    const d = el('div', 'ln ' + kind, line || '\u00a0');
    const m = /^(.+?):(\d+):(\d+): (?:fatal error|error|warning): /.exec(line);
    if (m && /esp32-studio/i.test(m[1])) {
      const name = m[1].replace(/\\/g, '/').split('/').pop();
      const t = tabForStaged(name);
      if (t) { d.classList.add('link'); d.addEventListener('click', () => goTo(t, +m[2], +m[3])); }
    }
    outEl.appendChild(d);
    while (outEl.childElementCount > 2500) outEl.removeChild(outEl.firstChild);
    outEl.scrollTop = outEl.scrollHeight;
  }
  api.onLog((m) => log(m.text, m.kind));
  api.onLibInstalled((n) => { toast(`Installed library: ${n}`, 'ok'); if (libLoaded) loadInstalled(); });
  $('#btnClearOut').addEventListener('click', () => { outEl.innerHTML = ''; });

  // ---------- tabs and files ----------
  const isIno = (t) => /\.ino$/i.test(t.name);
  function mainTab() { return (active && isIno(active)) ? active : tabs.find(isIno) || null; }
  const safeName = (n) => (n || 'sketch').replace(/\.ino$/i, '').replace(/[^A-Za-z0-9_]/g, '_') || 'sketch';
  function tabForStaged(file) {
    const m = mainTab();
    if (m && file.toLowerCase() === (safeName(m.name) + '.ino').toLowerCase()) return m;
    return tabs.find((t) => t.name === file) || null;
  }
  function uniqueName(name) {
    if (!tabs.some((t) => t.name === name)) return name;
    const dot = name.lastIndexOf('.'), base = name.slice(0, dot), ext = name.slice(dot);
    let i = 2; while (tabs.some((t) => t.name === `${base}_${i}${ext}`)) i++;
    return `${base}_${i}${ext}`;
  }
  async function addTab({ name, path = null, code = '' }) {
    await monacoReady;
    const ex = path && tabs.find((t) => t.path === path);
    if (ex) { activate(ex); return ex; }
    const model = monaco.editor.createModel(code, 'cpp');
    const t = { id: ++uid, name: path ? name : uniqueName(name), path, model, dirty: false };
    model.onDidChangeContent(() => { if (!t.dirty) { t.dirty = true; renderTabs(); } });
    tabs.push(t); activate(t); return t;
  }
  function activate(t) {
    active = t; editor.setModel(t.model); hideWelcome(); renderTabs(); editor.focus();
    if (isIno(t)) restoreSketchPrefs(t);
  }
  function renderTabs() {
    const box = $('#tabs'); box.innerHTML = '';
    tabs.forEach((t) => {
      const d = el('div', 'ftab' + (t === active ? ' on' : '')); d.title = t.path || 'Not saved yet';
      d.appendChild(el('span', '', t.name));
      const x = el('button', 'tx', t.dirty ? '\u25CF' : '\u00D7'); x.title = 'Close';
      x.addEventListener('click', (e) => { e.stopPropagation(); closeTab(t); });
      d.appendChild(x);
      d.addEventListener('click', () => activate(t));
      d.addEventListener('auxclick', (e) => { if (e.button === 1) closeTab(t); });
      box.appendChild(d);
    });
    const label = active ? active.name + (active.dirty ? ' (unsaved)' : '') : '';
    $('#fileLabel').textContent = label; document.title = label ? `${label} - ESP32 Studio` : 'ESP32 Studio';
  }
  async function closeTab(t) {
    if (t.dirty) {
      const r = await modal({ title: `Save changes to ${t.name}?`, buttons: [{ id: 'cancel', label: 'Cancel' }, { id: 'no', label: "Don't save" }, { id: 'yes', label: 'Save', primary: true }] });
      if (r.id === 'cancel') return;
      if (r.id === 'yes' && !(await saveTab(t))) return;
    }
    const i = tabs.indexOf(t);
    tabs.splice(i, 1); setMarkers(t, []); t.model.dispose();
    if (active === t) {
      active = tabs[Math.min(i, tabs.length - 1)] || null;
      if (active) editor.setModel(active.model); else { editor.setModel(null); showWelcome(); }
    }
    renderTabs();
  }
  async function newFile() {
    const r = await modal({ title: 'New file', text: 'Use .h or .cpp for extra files in this sketch, or .ino for another sketch.', input: { placeholder: 'helpers.h' }, buttons: [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'Create', primary: true }] });
    if (r.id !== 'ok' || !r.value) return;
    const name = /\.\w+$/.test(r.value) ? r.value : r.value + '.h';
    await addTab({ name, code: /\.h(pp)?$/i.test(name) ? '#pragma once\n\n' : '' });
  }
  function addRecent(path, name) {
    if (!path) return;
    const list = store.get('recent', []).filter((r) => r.path !== path);
    list.unshift({ path, name }); store.set('recent', list.slice(0, 8));
  }
  async function openFiles() {
    const files = await api.openFile();
    for (const f of files) { await addTab(f); addRecent(f.path, f.name); }
  }
  async function saveTab(t, as = false) {
    const r = await api.saveFile({ filePath: as ? null : t.path, name: t.name, code: t.model.getValue() });
    if (!r) return false;
    t.path = r.path; t.name = r.name; t.dirty = false; addRecent(r.path, r.name); renderTabs(); toast(`Saved ${r.name}`, 'ok');
    if (isIno(t)) saveSketchPrefs();
    return true;
  }
  const saveActive = () => active && saveTab(active);
  async function saveAll() { for (const t of tabs.filter((x) => x.dirty || !x.path)) await saveTab(t); }

  // ---------- welcome ----------
  async function startTemplate(tpl) { await addTab({ name: tpl.name, code: tpl.code }); }
  function showWelcome() {
    const w = $('#welcome'); w.innerHTML = '';
    if (tabs.length) { const c = el('button', 'ghost', 'Close'); c.id = 'wclose'; c.addEventListener('click', hideWelcome); w.appendChild(c); }
    w.appendChild(el('h1', '', 'ESP32 Studio'));
    w.appendChild(el('p', 'muted', 'Pick a template, open a sketch, or start with a blank file.'));
    const row = el('div', 'wrow');
    const b1 = el('button', 'primary', 'New blank sketch'); b1.addEventListener('click', () => startTemplate(TEMPLATES[0]));
    const b2 = el('button', '', 'Open sketch'); b2.addEventListener('click', openFiles);
    row.append(b1, b2); w.appendChild(row);
    w.appendChild(el('h3', '', 'Templates'));
    const cards = el('div', 'cards');
    TEMPLATES.slice(1).forEach((t) => {
      const c = el('button', 'card'); c.appendChild(el('b', '', t.title)); c.appendChild(el('span', '', t.desc));
      c.addEventListener('click', () => startTemplate(t)); cards.appendChild(c);
    });
    w.appendChild(cards);
    const recent = store.get('recent', []);
    if (recent.length) {
      w.appendChild(el('h3', '', 'Recent'));
      recent.forEach((r) => {
        const b = el('button', 'recent', r.name); b.appendChild(el('small', '', r.path));
        b.addEventListener('click', async () => { const f = await api.readFile(r.path); if (f) addTab(f); else toast('That file no longer exists.', 'bad'); });
        w.appendChild(b);
      });
    }
    w.classList.add('show');
  }
  function hideWelcome() { $('#welcome').classList.remove('show'); }

  // ---------- editor ----------
  const base = new URL('../node_modules/monaco-editor/min/', location.href).href.replace(/\/$/, '');
  self.MonacoEnvironment = {
    getWorkerUrl() {
      const src = `self.MonacoEnvironment={baseUrl:'${base}/'};importScripts('${base}/vs/base/worker/workerMain.js');`;
      return 'data:text/javascript;charset=utf-8,' + encodeURIComponent(src);
    },
  };
  require.config({ paths: { vs: base + '/vs' } });
  const monacoReady = new Promise((res) => require(['vs/editor/editor.main'], () => res()));
  monacoReady.then(() => {
    editor = monaco.editor.create($('#editor'), {
      model: null, language: 'cpp', theme: 'vs-dark', automaticLayout: true,
      fontFamily: '"Cascadia Code","JetBrains Mono",Consolas,monospace', fontSize: settings.fontSize, fontLigatures: true,
      minimap: { enabled: false }, smoothScrolling: true, padding: { top: 12 }, scrollBeyondLastLine: false,
    });
    defineMonacoTheme();
    registerIntelligence();
    editor.onDidChangeCursorPosition((e) => { $('#sbPos').textContent = `Ln ${e.position.lineNumber}, Col ${e.position.column}`; });
    showWelcome();
  });

  function goTo(t, line, col) {
    activate(t); showBottom(layout.hideBottom ? 'out' : $('.btab.on').dataset.t);
    editor.revealLineInCenter(line); editor.setPosition({ lineNumber: line, column: col || 1 }); editor.focus();
  }
  function setMarkers(t, list) {
    monaco.editor.setModelMarkers(t.model, 'build', list.map((d) => {
      const w = t.model.getWordAtPosition({ lineNumber: d.line, column: d.col });
      return {
        startLineNumber: d.line, startColumn: d.col, endLineNumber: d.line, endColumn: w ? Math.max(w.endColumn, d.col + 1) : d.col + 1,
        message: d.message, severity: d.severity === 'error' ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning,
      };
    }));
  }
  function setDiags(list) {
    diags = list;
    tabs.forEach((t) => setMarkers(t, list.filter((d) => d.file === t.name)));
    renderProblems();
  }

  function renderProblems() {
    const box = $('#prob'); box.innerHTML = '';
    if (diags.length || fixes.length) { const ex = el('button', 'ghost small', 'Explain these problems with AI'); ex.style.marginBottom = '10px'; ex.addEventListener('click', explainErrors); box.appendChild(ex); }
    fixes.forEach((f) => box.appendChild(fixCard(f)));
    diags.forEach((d) => {
      const r = el('div', 'prow ' + d.severity);
      r.appendChild(el('span', 'sev', d.severity)); r.appendChild(el('span', '', d.message)); r.appendChild(el('span', 'loc', `${d.file}:${d.line}`));
      r.addEventListener('click', () => { const t = tabs.find((x) => x.name === d.file); if (t) goTo(t, d.line, d.col); });
      box.appendChild(r);
    });
    if (!diags.length && !fixes.length) box.appendChild(el('p', 'muted', 'No problems found in the last build.'));
    const n = diags.filter((d) => d.severity === 'error').length + fixes.length;
    $('#probCount').hidden = !n; $('#probCount').textContent = n;
  }

  async function fixAction(f, title, fn, okMsg) {
    if (busy) { toast('Wait for the current task to finish.'); return; }
    startBusy(title);
    const res = await fn(); endBusy();
    if (res === true || (res && res.ok)) {
      fixes = fixes.filter((x) => x !== f); renderProblems();
      toast(`${okMsg(res)} Click here to verify again.`, 'ok', verify);
      if (libLoaded) loadInstalled();
    } else toast((res && res.error) || `${title} failed. See the Output tab.`, 'bad');
  }
  function fixCard(f) {
    const c = el('div', 'fixcard'), row = el('div', 'librow');
    if (f.kind === 'missing') {
      c.appendChild(el('b', '', `Missing library for ${f.header}`));
      c.appendChild(el('p', 'muted', 'No installed library provides this file. The IDE can look it up in the library index and install it.'));
      const b = el('button', 'primary small', 'Find and install');
      b.addEventListener('click', () => fixAction(f, 'Installing library', () => api.libFixMissing(f.header), (r) => `Installed ${r.name}.`));
      row.appendChild(b); c.appendChild(row); return c;
    }
    c.appendChild(el('b', '', `Library problem: ${f.name}${f.version ? ' v' + f.version : ''}`));
    c.appendChild(el('p', 'muted', f.reason));
    if (f.example) c.appendChild(el('code', '', f.example));
    const rm = el('button', 'primary small', 'Remove library');
    rm.addEventListener('click', async () => {
      const r = await modal({ title: `Remove ${f.name}?`, text: 'Sketches that include it will need it installed again.', buttons: [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'Remove', primary: true }] });
      if (r.id !== 'ok') return;
      fixAction(f, 'Removing library', async () => ((await api.libUninstall(f.name)) ? true : { ok: false, error: `Could not remove it automatically. Delete this folder by hand: ${f.dir}` }), () => `Removed ${f.name}.`);
    });
    row.appendChild(rm);
    if (f.latest) {
      const u = el('button', 'ghost small', `Update to ${f.latest}`);
      u.addEventListener('click', () => fixAction(f, 'Updating library', () => api.libUpgrade(f.name), () => `Updated ${f.name}.`));
      row.appendChild(u);
    }
    if (f.dir) { const o = el('button', 'ghost small', 'Open folder'); o.addEventListener('click', () => api.showFolder(f.dir)); row.appendChild(o); }
    c.appendChild(row); return c;
  }

  // ---------- boards and ports ----------
  async function loadBoards() {
    const r = await api.boards();
    if (!r.ok) { log(r.error + '\n', 'err'); return; }
    boards = r.boards;
    $('#boardList').innerHTML = '';
    boards.forEach((b) => { const o = el('option'); o.value = b.name; $('#boardList').appendChild(o); });
    $('#setupBanner').hidden = boards.length > 0;
    if (!boards.length) log('No ESP32 boards found. Click "First-time setup" to install ESP32 support.\n', 'info');
    const saved = store.get('board', '');
    if (saved && boards.some((b) => b.name === saved)) $('#boardInput').value = saved;
    else if (boards.length) $('#boardInput').value = (boards.find((b) => b.fqbn === 'esp32:esp32:esp32') || boards[0]).name;
    await loadOptions(); updateStatus();
  }
  function selectedBoard() {
    const v = $('#boardInput').value.trim().toLowerCase();
    return boards.find((b) => b.name.toLowerCase() === v || b.fqbn.toLowerCase() === v) || null;
  }
  function fullFqbn() {
    const b = selectedBoard();
    if (!b) return null;
    const o = $$('#boardOpts select').map((s) => `${s.dataset.id}=${s.value}`);
    return o.length ? `${b.fqbn}:${o.join(',')}` : b.fqbn;
  }
  async function loadOptions() {
    const box = $('#boardOpts'), b = selectedBoard();
    box.innerHTML = '';
    if (!b) return;
    const opts = await api.boardOptions(b.fqbn);
    if (selectedBoard() !== b) return;
    opts.forEach((o) => {
      const l = el('label', '', o.label); l.htmlFor = 'opt_' + o.id;
      const s = el('select'); s.id = 'opt_' + o.id; s.dataset.id = o.id;
      o.values.forEach((v) => { const op = el('option', '', v.label); op.value = v.value; if (v.selected) op.selected = true; s.appendChild(op); });
      const saved = store.get('opt.' + o.id, '');
      if (saved && o.values.some((v) => v.value === saved)) s.value = saved;
      s.addEventListener('change', () => { store.set('opt.' + o.id, s.value); saveSketchPrefs(); });
      box.appendChild(l); box.appendChild(s);
    });
  }
  $('#boardInput').addEventListener('change', async () => { const b = selectedBoard(); if (b) store.set('board', b.name); await loadOptions(); updateStatus(); saveSketchPrefs(); });

  async function refreshPorts(net) {
    const list = await api.ports(net === true);
    const sel = $('#portSel'), prev = sel.value || store.get('port', '');
    sel.innerHTML = '';
    list.forEach((p) => {
      const o = el('option', '', p.protocol === 'network' ? `${p.label} (wireless)` : p.address + (p.board ? ` (${p.board.name})` : '')); o.value = p.address; o.dataset.fqbn = p.board ? p.board.fqbn : ''; o.dataset.protocol = p.protocol; sel.appendChild(o);
    });
    if (!list.length) { const o = el('option', '', 'No board connected'); o.value = ''; sel.appendChild(o); }
    if ([...sel.options].some((o) => o.value === prev)) sel.value = prev;
    updateOta(); updateStatus();
  }
  $('#portSel').addEventListener('change', () => {
    store.set('port', $('#portSel').value);
    const b = boards.find((x) => x.fqbn === $('#portSel').selectedOptions[0]?.dataset.fqbn);
    if (b) { $('#boardInput').value = b.name; loadOptions(); }
    updateStatus();
  });
  $('#refreshPorts').addEventListener('click', refreshPorts);
  setInterval(() => { if (!busy) refreshPorts(); }, 5000);

  function updateStatus() {
    $('#sbBoard').textContent = $('#boardInput').value || 'No board';
    $('#sbPort').textContent = $('#portSel').value || '';
    $('#sbSerial').textContent = connected ? 'Serial connected' : '';
  }

  // ---------- build, upload, progress ----------
  let phase = { name: '', pct: null }, t0 = 0, tick = null;
  api.onProgress((p) => { phase = p; renderProgress(); });
  function startBusy(name) {
    busy = true; t0 = Date.now(); phase = { name, pct: null };
    ['#btnVerify', '#btnUpload', '#btnSetup'].forEach((s) => ($(s).disabled = true));
    clearInterval(tick); tick = setInterval(renderProgress, 500); renderProgress();
  }
  function endBusy() {
    busy = false; clearInterval(tick); $('#progress').className = ''; $('#progressBar').style.width = '';
    ['#btnVerify', '#btnUpload', '#btnSetup'].forEach((s) => ($(s).disabled = false));
  }
  function renderProgress() {
    if (!busy) return;
    const p = $('#progress'), s = Math.floor((Date.now() - t0) / 1000);
    p.className = 'on' + (phase.pct == null ? ' indet' : '');
    $('#progressBar').style.width = phase.pct == null ? '' : phase.pct + '%';
    $('#sbBuild').textContent = `${phase.name}${phase.pct != null ? ' ' + phase.pct + '%' : '...'} ${s}s`;
  }
  function payload() {
    const main = mainTab();
    if (!main) { toast('Open or create a .ino sketch first.', 'bad'); return null; }
    if (!selectedBoard()) { toast('Pick a board first.', 'bad'); return null; }
    const extra = tabs.filter((t) => t !== main && !isIno(t));
    return {
      fqbn: fullFqbn(), mainName: main.name, mainPath: main.path, port: $('#portSel').value, autoLibs: $('#autoLibs').checked,
      protocol: ($('#portSel').selectedOptions[0] || {}).dataset ? $('#portSel').selectedOptions[0].dataset.protocol || 'serial' : 'serial', otaPassword: $('#otaPw').value,
      files: [main, ...extra].map((t) => ({ name: t.name, code: t.model.getValue() })),
    };
  }
  function showMem(m) {
    const box = $('#mem'); box.innerHTML = '';
    const add = (label, v) => {
      if (!v) return;
      const pct = Math.round((v.used / v.max) * 100);
      const d = el('div', 'bar');
      const top = el('div', 'top'); top.appendChild(el('span', '', label)); top.appendChild(el('span', '', pct + '%'));
      const track = el('div', 'track'), fill = el('div', 'fill'); fill.style.width = Math.min(pct, 100) + '%'; if (pct > 85) fill.classList.add('hot'); track.appendChild(fill);
      d.append(top, track, el('small', '', `${v.used.toLocaleString()} of ${v.max.toLocaleString()} bytes`));
      box.appendChild(d);
    };
    add('Flash', m.flash); add('RAM', m.ram);
  }
  function applyResult(r, verb) {
    flushPend();
    if (r.mem) showMem(r.mem);
    if (r.usage) showUsage(r.usage);
    if (r.elf) lastBuild = { elf: r.elf, chip: chipFromBoard() };
    if (r.full) lastFull = r.full;
    fixes = r.fixes || []; setDiags(r.diags || []);
    if (fixes.length) showBottom('prob');
    if (r.hidden) {
      const dt = el('details', 'fulllog');
      dt.appendChild(el('summary', '', `${r.hidden} routine compiler note${r.hidden > 1 ? 's' : ''} hidden. Show full build log`));
      dt.appendChild(el('pre', '', r.full)); outEl.appendChild(dt); outEl.scrollTop = outEl.scrollHeight;
    }
    const errs = (r.diags || []).filter((d) => d.severity === 'error');
    const mem = r.mem && r.mem.flash ? `Flash ${Math.round((r.mem.flash.used / r.mem.flash.max) * 100)}%` + (r.mem.ram ? `, RAM ${Math.round((r.mem.ram.used / r.mem.ram.max) * 100)}%` : '') : '';
    if (r.ok) {
      log(`\nBuild succeeded. ${mem}\n`, 'ok');
      $('#sbBuild').textContent = verb === 'upload' ? `Uploaded. ${mem}` : `Build ok. ${mem}`;
      toast(verb === 'upload' ? 'Upload finished' : 'Build succeeded', 'ok');
    } else {
      $('#sbBuild').textContent = verb === 'upload' && !errs.length ? 'Upload failed' : 'Build failed';
      if (errs.length) {
        log(`\nBuild failed with ${errs.length} error${errs.length > 1 ? 's' : ''}.\n`, 'err');
        toast(`Build failed: ${errs.length} error${errs.length > 1 ? 's' : ''}. Click to see them.`, 'bad', () => { showBottom('prob'); const t = tabs.find((x) => x.name === errs[0].file); if (t) goTo(t, errs[0].line, errs[0].col); });
      } else if (fixes.length) toast('Build failed. A library problem was found. The fix is in the Problems tab.', 'bad', () => showBottom('prob'));
      else toast(verb === 'upload' ? 'Upload failed. See the Output tab.' : 'Build failed. See the Output tab.', 'bad');
    }
  }
  async function verify() {
    if (busy) return; const p = payload(); if (!p) return;
    showBottom('out'); startBusy('Compiling');
    const r = await api.compile(p); endBusy(); applyResult(r, 'verify');
  }
  async function upload() {
    if (busy) return; const p = payload(); if (!p) return;
    showBottom('out'); startBusy('Compiling');
    const r = await api.upload(p); endBusy(); applyResult(r, 'upload');
    if (r.ok && $('#autoSerial').checked && p.protocol !== 'network') setTimeout(connectSerial, 1500);
  }
  async function setup() {
    if (busy) return; showBottom('out'); startBusy('Installing ESP32 support');
    const r = await api.setup(); endBusy(); $('#sbBuild').textContent = r.ok ? 'Setup finished' : 'Setup failed';
    if (r.ok) { toast('ESP32 support installed', 'ok'); await loadBoards(); refreshPorts(); }
  }

  // ---------- serial monitor ----------
  const serLines = [], serPartial = $('#serPartial');
  let buf = '', partial = '';
  const fmtTs = (t) => { const d = new Date(t); return d.toTimeString().slice(0, 8) + '.' + String(d.getMilliseconds()).padStart(3, '0'); };
  const serMatch = (l) => { const q = $('#serFilter').value.trim().toLowerCase(); return !q || l.text.toLowerCase().includes(q); };
  function serNode(l) {
    const d = el('div', l.sys ? 'sysl' : serClass(l.text));
    if (settings.timestamps) d.appendChild(el('span', 'ts', fmtTs(l.t) + ' '));
    d.appendChild(document.createTextNode(l.text || '\u00a0')); return d;
  }
  function scrollSer() { if (settings.autoscroll) { const b = $('#serOut'); b.scrollTop = b.scrollHeight; } }
  function renderSer() {
    const box = $('#serOut'); box.innerHTML = '';
    serLines.filter(serMatch).slice(-3000).forEach((l) => box.appendChild(serNode(l)));
    box.appendChild(serPartial); serPartial.textContent = partial; scrollSer();
  }
  api.onSerial((d) => {
    partial += d;
    const parts = partial.split(/\r?\n/); partial = parts.pop();
    const box = $('#serOut'), now = Date.now();
    parts.forEach((text) => {
      feed(text); watchCrash(text);
      const l = { t: now, text }; serLines.push(l); if (serLines.length > 5000) serLines.shift();
      if (serMatch(l)) box.insertBefore(serNode(l), serPartial);
    });
    while (box.childElementCount > 3001) box.removeChild(box.firstChild);
    serPartial.textContent = partial; scrollSer(); schedule();
  });
  async function connectSerial() {
    const port = $('#portSel').value;
    if (!port) { toast('Pick a port first.', 'bad'); return; }
    if (($('#portSel').selectedOptions[0] || {}).dataset && $('#portSel').selectedOptions[0].dataset.protocol === 'network') { toast('That is a wireless port. Pick a USB port for the serial monitor.', 'bad'); return; }
    if (connected) { await api.serialClose(); return; }
    const r = await api.serialOpen({ port, baud: $('#baud').value });
    if (!r.ok) { toast('Could not open the port: ' + r.error, 'bad'); return; }
    showBottom('ser');
  }
  api.onSerialState((on) => { connected = on; $('#btnConnect').textContent = on ? 'Disconnect' : 'Connect'; updateStatus(); });
  $('#btnConnect').addEventListener('click', connectSerial);
  $('#serFilter').addEventListener('input', renderSer);
  $('#optTs').addEventListener('change', (e) => { settings.timestamps = e.target.checked; saveSettings(); renderSer(); });
  $('#optScroll').addEventListener('change', (e) => { settings.autoscroll = e.target.checked; saveSettings(); scrollSer(); });
  $('#btnClearSer').addEventListener('click', () => { serLines.length = 0; partial = ''; series.clear(); renderSer(); schedule(); });
  $('#btnSaveSer').addEventListener('click', async () => {
    const text = serLines.map((l) => (settings.timestamps ? `[${fmtTs(l.t)}] ` : '') + l.text).join('\n');
    if (await api.saveText({ name: 'serial-log.txt', text })) toast('Serial log saved', 'ok');
  });
  $('#serIn').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !$('#serIn').value) return;
    const eol = { nl: '\n', none: '', crlf: '\r\n' }[$('#eol').value];
    api.serialWrite($('#serIn').value + eol); $('#serIn').value = '';
  });

  // ---------- signal plotter ----------
  const series = new Map(), MAXPTS = 300;
  let planned = false;
  function push(name, v) {
    if (!series.has(name)) { if (series.size >= 8) return; series.set(name, []); }
    const a = series.get(name); a.push(v); if (a.length > MAXPTS) a.shift();
  }
  function feed(line) {
    const pairs = [...line.matchAll(/([A-Za-z_]\w*)\s*[:=]\s*(-?\d+(?:\.\d+)?)/g)];
    if (pairs.length) { pairs.forEach((m) => push(m[1], parseFloat(m[2]))); return; }
    const parts = line.trim().split(/[\s,;]+/);
    if (parts.length && parts.every((x) => x !== '' && !isNaN(x))) parts.forEach((x, i) => push('ch' + (i + 1), parseFloat(x)));
  }
  function schedule() { if (!planned) { planned = true; requestAnimationFrame(draw); } }
  function draw() {
    planned = false;
    const c = $('#plot'), dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const dim = cssVar('--silk-dim'), colors = [1, 2, 3, 4, 5, 6].map((i) => cssVar('--p' + i));
    g.strokeStyle = cssVar('--line'); g.globalAlpha = .6; g.lineWidth = 1;
    for (let i = 1; i < 4; i++) { const y = Math.round((h * i) / 4) + .5; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.globalAlpha = 1;
    let min = Infinity, max = -Infinity;
    series.forEach((a) => a.forEach((v) => { if (v < min) min = v; if (v > max) max = v; }));
    const leg = $('#legend'); leg.innerHTML = '';
    if (!isFinite(min)) { g.fillStyle = dim; g.font = '12.5px system-ui'; g.fillText('Print values like temp:24.5 to see them here', 14, h / 2); return; }
    if (min === max) { min -= 1; max += 1; }
    const pad = (max - min) * 0.08; min -= pad; max += pad;
    let i = 0;
    series.forEach((a, name) => {
      const col = colors[i % colors.length];
      g.strokeStyle = col; g.lineWidth = 1.8; g.beginPath();
      a.forEach((v, k) => { const x = (k / (MAXPTS - 1)) * w, y = h - ((v - min) / (max - min)) * h; k ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.stroke();
      const s = el('span'), dot = el('i'); dot.style.background = col;
      s.append(dot, document.createTextNode(`${name} ${a[a.length - 1]}`)); leg.appendChild(s); i++;
    });
    g.fillStyle = dim; g.font = '11px ui-monospace,Consolas,monospace';
    g.fillText(max.toFixed(1), 6, 13); g.fillText(min.toFixed(1), 6, h - 6);
  }
  window.addEventListener('resize', schedule);

  // ---------- settings ----------
  async function openSettings() {
    const node = el('div');
    node.appendChild(el('p', 'muted', 'Theme'));
    const sw = el('div', 'swatches');
    Object.entries(THEMES).forEach(([id, t]) => {
      const b = el('button', 'sw' + (settings.theme === id ? ' on' : ''));
      const chip = el('i'); chip.style.background = { solder: '#0b1f3a', graphite: '#14161b', daylight: '#f6f8fc', contrast: '#000000' }[id]; chip.style.borderColor = { solder: '#e7c25a', graphite: '#7ea6ff', daylight: '#9a6a00', contrast: '#ffd400' }[id];
      b.append(chip, document.createTextNode(t.name));
      b.addEventListener('click', () => { settings.theme = id; saveSettings(); applyTheme(); $$('.sw', sw).forEach((x) => x.classList.remove('on')); b.classList.add('on'); });
      sw.appendChild(b);
    });
    node.appendChild(sw);
    node.appendChild(el('p', 'muted', 'Editor font size'));
    const st = el('div', 'stepper'), val = el('b', '', String(settings.fontSize));
    const step = (d) => { settings.fontSize = clamp(settings.fontSize + d, 10, 24); val.textContent = settings.fontSize; saveSettings(); if (editor) editor.updateOptions({ fontSize: settings.fontSize }); };
    const minus = el('button', '', '\u2212'), plus = el('button', '', '+');
    minus.addEventListener('click', () => step(-1)); plus.addEventListener('click', () => step(1));
    st.append(minus, val, plus); node.appendChild(st);

    node.appendChild(el('p', 'muted', 'Updates'));
    const ur = el('div', 'stepper'), ver = el('span', 'muted', 'Version');
    api.appVersion().then((v) => { ver.textContent = 'Version ' + v; });
    const cu = el('button', 'ghost small', 'Check now'); cu.addEventListener('click', () => checkUpdates(true));
    ur.append(ver, cu); node.appendChild(ur);
    const al = el('label', 'check'), ac = el('input'); ac.type = 'checkbox'; ac.checked = settings.autoUpdate;
    ac.addEventListener('change', () => { settings.autoUpdate = ac.checked; saveSettings(); });
    al.append(ac, document.createTextNode('Check for updates when the app starts')); node.appendChild(al);

    node.appendChild(el('p', 'muted', 'AI helper (optional)'));
    const kr = el('div', 'keyrow'), key = el('input'), status = el('p', 'muted', '');
    key.type = 'password'; key.placeholder = 'Anthropic API key'; key.autocomplete = 'off';
    api.aiKey({ action: 'status' }).then((r) => { status.textContent = r.has ? 'A key is saved.' : 'No key saved.'; });
    const sv = el('button', 'small', 'Save key'), cl = el('button', 'ghost small', 'Remove');
    sv.addEventListener('click', async () => { if (!key.value.trim()) return; const r = await api.aiKey({ action: 'set', key: key.value }); key.value = ''; status.textContent = r.ok ? 'Key saved, stored encrypted.' : r.error; });
    cl.addEventListener('click', async () => { await api.aiKey({ action: 'clear' }); status.textContent = 'Key removed.'; });
    kr.append(key, sv, cl); node.append(kr, status);
    const mr = el('div', 'keyrow'), mi = el('input'); mi.value = settings.aiModel;
    mi.addEventListener('change', () => { settings.aiModel = mi.value.trim() || 'claude-sonnet-5-5'; saveSettings(); });
    mr.appendChild(mi); node.append(el('p', 'muted', 'Model'), mr);
    node.appendChild(el('p', 'muted', 'When you click Explain, the error text and your sketch are sent to Anthropic using your key. Nothing is sent otherwise.'));
    await modal({ title: 'Settings', node, buttons: [{ id: 'close', label: 'Done', primary: true }] });
  }

  // ---------- command palette ----------
  const commands = () => [
    { name: 'Verify sketch', key: 'Ctrl+R', run: verify },
    { name: 'Upload to board', key: 'Ctrl+U', run: upload },
    { name: 'Save', key: 'Ctrl+S', run: saveActive },
    { name: 'Save all', key: 'Ctrl+Shift+S', run: saveAll },
    { name: 'New file', key: 'Ctrl+N', run: newFile },
    { name: 'Open sketch', key: '', run: openFiles },
    { name: 'Close tab', key: 'Ctrl+W', run: () => active && closeTab(active) },
    { name: 'Show start page', key: '', run: showWelcome },
    { name: 'Open pinout viewer', key: '', run: openPinout },
    { name: 'Open library manager', key: '', run: () => { layout.hideLeft = false; layout.leftView = 'libs'; applyLayout(); if (!libLoaded) loadInstalled(); } },
    { name: 'Connect or disconnect serial', key: '', run: connectSerial },
    { name: 'Toggle left panel', key: 'Ctrl+B', run: () => toggle('hideLeft') },
    { name: 'Toggle bottom panel', key: 'Ctrl+J', run: () => toggle('hideBottom') },
    { name: 'Toggle signal panel', key: '', run: () => toggle('hideRight') },
    { name: 'Settings', key: '', run: openSettings },
    { name: 'Tools', key: '', run: openTools },
    { name: 'Crash decoder', key: '', run: () => openCrash('') },
    { name: 'Flash tools: erase, flash a .bin, back up', key: '', run: openFlash },
    { name: 'Partitions: view and edit', key: '', run: openPartitions },
    { name: 'History of uploaded versions', key: '', run: openHistory },
    { name: 'Upload to several boards', key: '', run: openMulti },
    { name: 'Scan network for wireless boards', key: '', run: () => $('#scanNet').click() },
    { name: 'Explain errors with AI', key: '', run: explainErrors },
    { name: 'Check for updates', key: '', run: () => checkUpdates(true) },
    { name: 'About and feedback', key: '', run: openAbout },
    { name: 'Rescan ports', key: '', run: refreshPorts },
    { name: 'Run first-time setup', key: '', run: setup },
    ...Object.entries(THEMES).map(([id, t]) => ({ name: `Theme: ${t.name}`, key: '', run: () => { settings.theme = id; saveSettings(); applyTheme(); } })),
  ];
  let sel = 0, shown = [];
  function renderPalette() {
    const q = $('#pIn').value.toLowerCase();
    shown = commands().filter((c) => c.name.toLowerCase().includes(q));
    sel = Math.min(sel, Math.max(shown.length - 1, 0));
    const ul = $('#pList'); ul.innerHTML = '';
    shown.forEach((c, i) => {
      const li = el('li', i === sel ? 'sel' : '', c.name); li.appendChild(el('span', '', c.key));
      li.addEventListener('click', () => runCmd(c)); ul.appendChild(li);
    });
  }
  function runCmd(c) { closePalette(); if (c) c.run(); }
  function openPalette() { $('#palette').hidden = false; $('#pIn').value = ''; sel = 0; renderPalette(); $('#pIn').focus(); }
  function closePalette() { $('#palette').hidden = true; if (editor && active) editor.focus(); }
  $('#pIn').addEventListener('input', () => { sel = 0; renderPalette(); });
  $('#pIn').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closePalette();
    else if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, shown.length - 1); renderPalette(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); renderPalette(); e.preventDefault(); }
    else if (e.key === 'Enter') runCmd(shown[sel]);
  });
  $('#palette').addEventListener('mousedown', (e) => { if (e.target.id === 'palette') closePalette(); });

  // Capture phase, so Monaco never sees these shortcuts (Ctrl+U would otherwise be "cursor undo").
  window.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || !$('#overlay').hidden) return;
    const k = e.key.toLowerCase();
    const map = {
      p: e.shiftKey ? openPalette : null, s: e.shiftKey ? saveAll : saveActive, r: verify, u: upload,
      n: newFile, w: () => active && closeTab(active), b: () => toggle('hideLeft'), j: () => toggle('hideBottom'),
    };
    if (map[k]) { e.preventDefault(); e.stopPropagation(); map[k](); }
  }, true);

  // ---------- library manager ----------
  let libTab = 'installed', libInstalled = [], libResults = [], libLoaded = false, libSearched = false;
  const installedNames = () => new Set(libInstalled.map((l) => l.name));
  const isKnownConflict = (name) => /^esp32[ _]ble[ _]arduino$/i.test(name);
  let conflictWarned = false;
  async function loadInstalled() {
    const b = selectedBoard();
    libInstalled = await api.libList(b ? b.fqbn : null); libLoaded = true; renderLibs();
    const bad = libInstalled.filter((l) => l.user && isKnownConflict(l.name));
    if (bad.length && !conflictWarned) {
      conflictWarned = true;
      toast(`The old "${bad[0].name}" library can break BLE builds. Click to review it.`, 'bad', () => {
        layout.hideLeft = false; layout.leftView = 'libs'; applyLayout(); setLibTab('installed'); $('#libFilter').value = 'BLE'; renderLibs();
      });
    }
  }
  function setLibTab(t) {
    libTab = t;
    $$('.libtab').forEach((x) => x.classList.toggle('on', x.dataset.t === t));
    $('#libSearchRow').hidden = t !== 'browse'; $('#libFilter').hidden = t !== 'installed';
    renderLibs();
  }
  async function libAction(title, fn, okMsg) {
    if (busy) { toast('Wait for the current task to finish.'); return; }
    showBottom('out'); startBusy(title);
    const ok = await fn(); endBusy();
    toast(ok ? okMsg : `${title} failed. See the Output tab.`, ok ? 'ok' : 'bad');
    await loadInstalled();
  }
  async function removeLib(l) {
    const r = await modal({ title: `Remove ${l.name}?`, text: 'Sketches that include it will need it installed again.', buttons: [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'Remove', primary: true }] });
    if (r.id === 'ok') libAction('Removing library', () => api.libUninstall(l.name), `Removed ${l.name}`);
  }
  function libItem(l, mode) {
    const d = el('div', 'lib');
    const top = el('div', 'libtop'); top.appendChild(el('b', '', l.name)); top.appendChild(el('span', 'ver', l.version ? 'v' + l.version : '')); d.appendChild(top);
    if (l.sentence) d.appendChild(el('p', 'libdesc', l.sentence));
    const row = el('div', 'librow');
    if (mode === 'installed') {
      if (l.user && isKnownConflict(l.name)) { d.classList.add('bad'); row.appendChild(el('span', 'libtag bad', 'Conflicts with built-in BLE')); }
      if (l.latest) { const b = el('button', 'primary small', `Update to ${l.latest}`); b.addEventListener('click', () => libAction('Updating library', () => api.libUpgrade(l.name), `Updated ${l.name}`)); row.appendChild(b); }
      if (l.user) { const b = el('button', 'ghost small', 'Remove'); b.addEventListener('click', () => removeLib(l)); row.appendChild(b); }
      else row.appendChild(el('span', 'libtag', 'Built in'));
    } else if (installedNames().has(l.name)) row.appendChild(el('span', 'libtag ok', 'Installed'));
    else { const b = el('button', 'primary small', 'Install'); b.addEventListener('click', () => libAction('Installing library', () => api.libInstall(l.name), `Installed ${l.name}`)); row.appendChild(b); }
    if (l.website) { const b = el('button', 'ghost small', 'Info'); b.addEventListener('click', () => api.openExternal(l.website)); row.appendChild(b); }
    d.appendChild(row); return d;
  }
  function renderLibs() {
    const box = $('#libList'); box.innerHTML = '';
    if (libTab === 'installed') {
      if (!libLoaded) { box.appendChild(el('p', 'muted', 'Loading...')); return; }
      const q = $('#libFilter').value.trim().toLowerCase();
      const list = libInstalled.filter((l) => !q || l.name.toLowerCase().includes(q));
      list.forEach((l) => box.appendChild(libItem(l, 'installed')));
      if (!list.length) box.appendChild(el('p', 'muted', q ? 'No installed library matches.' : 'No libraries installed yet. Use Browse to find some, or just build a sketch and missing ones install themselves.'));
    } else {
      libResults.forEach((l) => box.appendChild(libItem(l, 'browse')));
      if (!libResults.length) box.appendChild(el('p', 'muted', libSearched ? 'Nothing found. Try another word.' : 'Search the official Arduino library index, for example "FastLED" or "DHT".'));
    }
  }
  async function searchLibs() {
    const q = $('#libQ').value.trim();
    if (q.length < 2) { toast('Type at least two letters.'); return; }
    $('#libList').innerHTML = ''; $('#libList').appendChild(el('p', 'muted', 'Searching...'));
    libResults = await api.libSearch(q); libSearched = true; renderLibs();
  }
  $$('.libtab').forEach((b) => b.addEventListener('click', () => setLibTab(b.dataset.t)));
  $('#libFilter').addEventListener('input', renderLibs);
  $('#libGo').addEventListener('click', searchLibs);
  $('#libQ').addEventListener('keydown', (e) => { if (e.key === 'Enter') searchLibs(); });
  $('#libIndex').addEventListener('click', () => libAction('Refreshing library index', () => api.libIndex(), 'Library index refreshed'));
  $('#libUpAll').addEventListener('click', () => libAction('Updating libraries', () => api.libUpgrade(null), 'Libraries updated'));

  // ---------- pinout viewer ----------
  const PIN = window.PINOUT;
  const pinState = { chip: 'esp32', view: 'board', filter: 'all', sel: null };
  const STATUS = {
    ok: ['Good for general use', '--ok'], warn: ['Usable with care', '--accent'], bad: ['Avoid', '--bad'],
    in: ['Input only', '--info'], pwr: ['Power or reset', '--silk-dim'],
  };
  const FILTERS = [['all', 'All'], ['safe', 'Safe to use'], ['adc', 'ADC'], ['touch', 'Touch'], ['dac', 'DAC'], ['i2c', 'I2C'], ['spi', 'SPI'], ['uart', 'UART']];
  function chipFromBoard() {
    const b = selectedBoard(), id = b ? b.fqbn.split(':')[2].toLowerCase() : '';
    if (/s3/.test(id)) return 'esp32s3';
    if (/s2/.test(id)) return 'esp32s2';
    if (/c3/.test(id)) return 'esp32c3';
    if (/c6/.test(id)) return 'esp32c6';
    return 'esp32';
  }
  // Finds the GPIO numbers a sketch uses, resolving simple #define and const int names.
  function scanSketch() {
    const t = mainTab(), used = new Map();
    if (!t) return { used, wifi: false, has: false };
    const code = t.model.getValue(), names = {};
    for (const m of code.matchAll(/#define\s+(\w+)\s+(\d+)\b/g)) names[m[1]] = +m[2];
    for (const m of code.matchAll(/\b(?:const\s+)?(?:u?int\d*_t|int|byte|gpio_num_t)\s+(\w+)\s*=\s*(\d+)\s*;/g)) names[m[1]] = +m[2];
    const val = (s) => (/^\d+$/.test(s) ? +s : names[s]);
    const add = (pin, what) => {
      if (pin == null || isNaN(pin)) return;
      if (!used.has(pin)) used.set(pin, []);
      if (!used.get(pin).includes(what)) used.get(pin).push(what);
    };
    for (const m of code.matchAll(/\b(pinMode|digitalWrite|digitalRead|analogRead|analogWrite|ledcAttach|touchRead|dacWrite|attachInterrupt)\s*\(\s*(?:digitalPinToInterrupt\s*\(\s*)?(\w+)/g)) add(val(m[2]), m[1]);
    for (const m of code.matchAll(/Wire\.begin\s*\(\s*(\w+)\s*,\s*(\w+)/g)) { add(val(m[1]), 'I2C SDA'); add(val(m[2]), 'I2C SCL'); }
    return { used, wifi: /#include\s*<(WiFi|WiFiClient|WebServer|ArduinoOTA|ESPAsyncWebServer|HTTPClient)/.test(code), has: true };
  }
  function sketchChecks(chip, scan) {
    const out = [];
    [...scan.used.entries()].sort((a, b) => a[0] - b[0]).forEach(([n, uses]) => {
      const info = chip[n];
      if (!info) { out.push({ level: 'bad', text: `GPIO${n} does not exist on this chip.` }); return; }
      if (info.status === 'bad') out.push({ level: 'bad', text: `GPIO${n} is reserved. ${info.notes[0] || ''}` });
      else if (info.status === 'warn') out.push({ level: 'warn', text: `GPIO${n}: ${info.notes[0] || 'use with care.'}` });
      if (info.status === 'in' && uses.some((u) => /^(digitalWrite|ledcAttach|dacWrite|analogWrite)$/.test(u))) out.push({ level: 'bad', text: `GPIO${n} is input only, but your sketch writes to it.` });
      if (scan.wifi && uses.includes('analogRead') && info.tags.some((t) => t.startsWith('ADC2'))) out.push({ level: 'bad', text: `GPIO${n} is an ADC2 pin, and analogRead fails while Wi-Fi is on. Use an ADC1 pin.` });
    });
    return out;
  }
  function pinMatches(info) {
    const f = pinState.filter;
    if (f === 'all') return true;
    if (f === 'safe') return info.status === 'ok';
    const key = { adc: 'ADC', touch: 'TOUCH', dac: 'DAC', i2c: 'I2C', spi: 'SPI', uart: 'UART' }[f];
    return info.tags.some((t) => t.toUpperCase().includes(key));
  }
  function snippets(n, info) {
    const out = [], isIn = info.status === 'in';
    if (!isIn) out.push({ label: 'Output (LED, relay)', text: `pinMode(${n}, OUTPUT);\ndigitalWrite(${n}, HIGH);\n` });
    out.push({ label: 'Digital input', text: isIn ? `pinMode(${n}, INPUT);\nint value = digitalRead(${n});\n` : `pinMode(${n}, INPUT_PULLUP);\nint value = digitalRead(${n});\n` });
    if (info.tags.some((t) => t.startsWith('ADC'))) out.push({ label: 'Analog read', text: `int raw = analogRead(${n});  // 0 to 4095\n` });
    if (!isIn) out.push({ label: 'PWM (dimming, servos)', text: `ledcAttach(${n}, 5000, 8);  // 5 kHz, 8-bit\nledcWrite(${n}, 128);       // 0 to 255\n` });
    if (info.tags.some((t) => t.startsWith('Touch'))) out.push({ label: 'Touch read', text: `int touch = touchRead(${n});\n` });
    if (info.tags.some((t) => t.startsWith('DAC'))) out.push({ label: 'DAC output', text: `dacWrite(${n}, 128);  // 0 to 255\n` });
    return out;
  }
  function insertSnippet(text) {
    if (!active) { toast('Open a sketch first, then insert code.', 'bad'); return; }
    editor.executeEdits('pinout', [{ range: editor.getSelection(), text, forceMoveMarkers: true }]);
    toast(`Inserted into ${active.name} at the cursor.`, 'ok');
  }
  function openPinout() { pinState.chip = chipFromBoard(); pinState.view = 'board'; pinState.sel = null; $('#pinout').classList.add('show'); renderPinout(); }
  function closePinout() { $('#pinout').classList.remove('show'); }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('#pinout').classList.contains('show') && $('#overlay').hidden && $('#palette').hidden) closePinout();
  });

  function renderPinout() {
    const box = $('#pinout'); box.innerHTML = '';
    const chip = PIN.chips[pinState.chip], scan = scanSketch(), checks = sketchChecks(chip, scan);
    const layouts = PIN.layouts[pinState.chip], lay = layouts ? layouts[0] : null, specials = {};
    const main = el('div', 'pmain'), side = el('div', 'pside');

    const head = el('div', 'phead'); head.appendChild(el('h1', '', 'Pinout'));
    const cs = el('select');
    Object.entries(PIN.names).forEach(([id, n]) => { const o = el('option', '', n); o.value = id; cs.appendChild(o); });
    cs.value = pinState.chip; cs.addEventListener('change', () => { pinState.chip = cs.value; pinState.sel = null; pinState.view = 'board'; renderPinout(); });
    head.appendChild(cs);
    if (lay) [['board', lay.name], ['list', 'GPIO list']].forEach(([id, label]) => {
      const b = el('button', 'chipb' + (pinState.view === id ? ' on' : ''), label); b.addEventListener('click', () => { pinState.view = id; renderPinout(); }); head.appendChild(b);
    });
    const rs = el('button', 'ghost small', 'Rescan sketch'); rs.addEventListener('click', renderPinout);
    const cl = el('button', 'ghost pclose', 'Close'); cl.addEventListener('click', closePinout);
    head.append(rs, cl); main.appendChild(head);

    const chips = el('div', 'chips');
    FILTERS.forEach(([id, label]) => { const b = el('button', 'chipb' + (pinState.filter === id ? ' on' : ''), label); b.addEventListener('click', () => { pinState.filter = id; renderPinout(); }); chips.appendChild(b); });
    main.appendChild(chips);
    const lg = el('div', 'legend');
    ['ok', 'warn', 'bad', 'in'].forEach((k) => { const s = el('span'), i = el('i'); i.style.setProperty('--st', `var(${STATUS[k][1]})`); s.append(i, document.createTextNode(STATUS[k][0])); lg.appendChild(s); });
    main.appendChild(lg);

    const mk = (n, label) => {
      const info = chip[n], b = el('button', 'pin');
      if (!info) { b.classList.add('static'); b.disabled = true; b.title = 'Not available on this chip'; b.appendChild(el('span', '', label || 'GPIO' + n)); return b; }
      b.style.setProperty('--st', `var(${STATUS[info.status][1]})`);
      b.appendChild(el('i')); b.appendChild(el('span', '', label || (info.alt ? `GPIO${n} (${info.alt})` : 'GPIO' + n)));
      if (scan.used.has(n)) b.appendChild(el('span', 'u', 'in sketch'));
      if (!pinMatches(info)) b.classList.add('dim');
      if (pinState.sel === n) b.classList.add('sel');
      b.addEventListener('click', () => { pinState.sel = n; renderPinout(); });
      return b;
    };
    const mkSpecial = (item) => {
      const key = 'p:' + item.label + ':' + (specials.__n = (specials.__n || 0) + 1);
      specials[key] = item;
      const b = el('button', 'pin'); b.style.setProperty('--st', 'var(--silk-dim)');
      b.appendChild(el('i')); b.appendChild(el('span', '', item.label));
      if (pinState.filter !== 'all') b.classList.add('dim');
      if (pinState.sel === key) b.classList.add('sel');
      b.addEventListener('click', () => { pinState.sel = key; renderPinout(); });
      return b;
    };

    if (lay && pinState.view === 'board') {
      const row = el('div', 'boardrow'), L = el('div', 'pcol left'), R = el('div', 'pcol right');
      lay.left.forEach((i) => L.appendChild(i.g != null ? mk(i.g, i.label) : mkSpecial(i)));
      lay.right.forEach((i) => R.appendChild(i.g != null ? mk(i.g, i.label) : mkSpecial(i)));
      const pcb = el('div', 'pcb'); pcb.append(el('div', 'ant', 'antenna'), el('div', 'die', PIN.names[pinState.chip]), el('div', 'usb', 'USB'));
      row.append(L, pcb, R); main.appendChild(row);
      main.appendChild(el('p', 'pnote', 'Pin order matches the common 30-pin DOIT DevKit V1. Other boards arrange the same GPIOs differently, so check the labels printed on your board.'));
    } else {
      const grid = el('div', 'gpiogrid');
      Object.keys(chip).map(Number).sort((a, b) => a - b).forEach((n) => grid.appendChild(mk(n)));
      main.appendChild(grid);
      main.appendChild(el('p', 'pnote', 'This shows the chip\'s GPIOs. Your board may not break out every pin, and some boards wire pins to on-board parts such as LEDs, buttons or PSRAM.'));
    }

    // side panel: sketch check, then the selected pin
    side.appendChild(el('h4', '', 'Sketch check'));
    if (!scan.has) side.appendChild(el('p', 'muted', 'Open a sketch to check the pins it uses.'));
    else if (!scan.used.size) side.appendChild(el('p', 'muted', 'No pin numbers found in your sketch yet.'));
    else {
      side.appendChild(el('p', 'muted', 'Pins used: ' + [...scan.used.keys()].sort((a, b) => a - b).join(', ')));
      if (!checks.length) side.appendChild(el('p', 'check-ok', 'No problems found.'));
      else { const ul = el('ul'); checks.forEach((c) => ul.appendChild(el('li', c.level === 'bad' ? 'check-bad' : '', c.text))); side.appendChild(ul); }
    }
    const sel = pinState.sel;
    if (typeof sel === 'string' && specials[sel]) {
      const it = specials[sel]; side.appendChild(el('h4', '', 'Selected'));
      side.appendChild(el('h3', '', it.label)); side.appendChild(el('p', 'muted', it.desc));
    } else if (typeof sel === 'number' && chip[sel]) {
      const info = chip[sel]; side.appendChild(el('h4', '', 'Selected'));
      side.appendChild(el('h3', '', `GPIO${sel}` + (info.alt ? ` (${info.alt})` : '')));
      const st = el('p', 'muted', STATUS[info.status][0]); side.appendChild(st);
      if (info.tags.length) { const t = el('div', 'tags'); info.tags.forEach((x) => t.appendChild(el('span', 'tag', x))); side.appendChild(t); }
      if (info.notes.length) { side.appendChild(el('h4', '', 'Good to know')); const ul = el('ul'); info.notes.forEach((x) => ul.appendChild(el('li', '', x))); side.appendChild(ul); }
      side.appendChild(el('h4', '', 'Insert code at the cursor'));
      if (info.status === 'bad') side.appendChild(el('p', 'muted', 'This pin is reserved, so no code is offered.'));
      else { const sn = el('div', 'snips'); snippets(sel, info).forEach((s) => { const b = el('button', 'ghost small', s.label); b.addEventListener('click', () => insertSnippet(s.text)); sn.appendChild(b); }); side.appendChild(sn); }
    } else {
      side.appendChild(el('h4', '', 'Selected')); side.appendChild(el('p', 'muted', 'Click a pin to see what it can do and to insert code for it.'));
    }
    box.append(main, side);
  }

  // ---------- smarter editing: autocomplete, hover help, go to definition ----------
  function registerIntelligence() {
    const API = window.ARDUINO_API || [];
    const byName = new Map(API.map((a) => [a.n, a]));
    const K = monaco.languages.CompletionItemKind;
    const kinds = { f: K.Function, c: K.Constant, k: K.Keyword, t: K.Class, o: K.Variable };
    const objs = new Set(API.filter((a) => /\.|::/.test(a.n)).map((a) => a.n.split(/\.|::/)[0]));
    const fileSymbols = () => {
      const out = new Map();
      tabs.forEach((t) => {
        const code = t.model.getValue();
        for (const m of code.matchAll(/^[ \t]*(?:static\s+|inline\s+|const\s+)*[\w:<>*&]+[\s*&]+(\w+)\s*\(([^;{)]*)\)\s*(?:const\s*)?\{/gm)) out.set(m[1], { kind: 'f', detail: `${m[1]}(${m[2].trim()})` });
        for (const m of code.matchAll(/^\s*#define\s+(\w+)/gm)) out.set(m[1], { kind: 'c', detail: '#define' });
        for (const m of code.matchAll(/^\s*(?:static\s+|const\s+|volatile\s+)*(?:u?int\d*_t|int|long|float|double|bool|char|byte|String)\s+[*&]*(\w+)\s*(?:=|;|\[)/gm)) out.set(m[1], { kind: 'o', detail: 'variable' });
      });
      return out;
    };
    monaco.languages.registerCompletionItemProvider('cpp', {
      triggerCharacters: ['.', ':'],
      provideCompletionItems(model, pos) {
        const word = model.getWordUntilPosition(pos);
        const range = { startLineNumber: pos.lineNumber, endLineNumber: pos.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
        const before = model.getValueInRange({ startLineNumber: pos.lineNumber, startColumn: 1, endLineNumber: pos.lineNumber, endColumn: word.startColumn });
        const mem = /(\w+)(?:\.|::)$/.exec(before), items = [];
        if (mem) {
          API.filter((a) => a.n.startsWith(mem[1] + '.') || a.n.startsWith(mem[1] + '::')).forEach((a) => {
            const short = a.n.split(/\.|::/)[1];
            items.push({ label: short, kind: K.Method, detail: a.sig, documentation: a.doc, insertText: short, range });
          });
          return { suggestions: items };
        }
        API.filter((a) => !/\.|::/.test(a.n)).forEach((a) => items.push({ label: a.n, kind: kinds[a.k] || K.Function, detail: a.sig, documentation: a.doc, insertText: a.n, range }));
        objs.forEach((o) => items.push({ label: o, kind: K.Module, detail: 'object', insertText: o, range }));
        fileSymbols().forEach((v, name) => items.push({ label: name, kind: kinds[v.kind], detail: v.detail, insertText: name, range }));
        return { suggestions: items };
      },
    });
    monaco.languages.registerHoverProvider('cpp', {
      provideHover(model, pos) {
        const w = model.getWordAtPosition(pos);
        if (!w) return null;
        const pre = model.getValueInRange({ startLineNumber: pos.lineNumber, startColumn: Math.max(1, w.startColumn - 40), endLineNumber: pos.lineNumber, endColumn: w.startColumn });
        const m = /(\w+)(\.|::)$/.exec(pre);
        const a = byName.get(m ? m[1] + m[2] + w.word : w.word);
        if (!a) return null;
        return { range: new monaco.Range(pos.lineNumber, w.startColumn, pos.lineNumber, w.endColumn), contents: [{ value: '```cpp\n' + a.sig + '\n```' }, { value: a.doc }] };
      },
    });
    monaco.languages.registerDefinitionProvider('cpp', {
      provideDefinition(model, pos) {
        const w = model.getWordAtPosition(pos);
        if (!w) return null;
        const pats = [
          new RegExp(`^[ \\t]*(?:static\\s+|inline\\s+|const\\s+)*[\\w:<>*&]+[\\s*&]+${w.word}\\s*\\([^;{)]*\\)\\s*(?:const\\s*)?\\{`, 'm'),
          new RegExp(`^\\s*#define\\s+${w.word}\\b`, 'm'),
          new RegExp(`\\b(?:int|long|float|double|bool|char|byte|String|u?int\\d*_t)\\s+[*&]*${w.word}\\b\\s*(?:=|;|\\[)`, 'm'),
        ];
        const out = [];
        tabs.forEach((t) => {
          const code = t.model.getValue();
          for (const re of pats) {
            const m = re.exec(code);
            if (m) {
              const p = t.model.getPositionAt(m.index + m[0].indexOf(w.word));
              out.push({ uri: t.model.uri, range: new monaco.Range(p.lineNumber, p.column, p.lineNumber, p.column + w.word.length) });
              break;
            }
          }
        });
        return out;
      },
    });
  }

  // ---------- remember board settings for each sketch ----------
  const prefKey = (t) => 'sketch.' + (t.path || t.name);
  function saveSketchPrefs() {
    const t = mainTab(), b = selectedBoard();
    if (!t || !b) return;
    const opts = {};
    $$('#boardOpts select').forEach((s) => { opts[s.dataset.id] = s.value; });
    store.set(prefKey(t), { board: b.name, opts, port: $('#portSel').value });
  }
  async function restoreSketchPrefs(t) {
    const p = store.get(prefKey(t), null);
    if (!p || !boards.length) return;
    const b = boards.find((x) => x.name === p.board);
    if (!b) return;
    $('#boardInput').value = b.name; await loadOptions();
    $$('#boardOpts select').forEach((s) => { const v = p.opts && p.opts[s.dataset.id]; if (v && [...s.options].some((o) => o.value === v)) s.value = v; });
    if (p.port && [...$('#portSel').options].some((o) => o.value === p.port)) $('#portSel').value = p.port;
    updateOta(); updateStatus();
  }
  $('#portSel').addEventListener('change', saveSketchPrefs);

  // ---------- wireless boards ----------
  function updateOta() {
    const o = $('#portSel').selectedOptions[0];
    $('#otaRow').hidden = !(o && o.dataset.protocol === 'network');
  }
  $('#portSel').addEventListener('change', updateOta);
  $('#scanNet').addEventListener('click', async () => {
    toast('Scanning the network. This takes a few seconds.');
    await refreshPorts(true);
    const n = $$('#portSel option').filter((o) => o.dataset.protocol === 'network').length;
    toast(n ? `Found ${n} wireless board${n > 1 ? 's' : ''}.` : 'No wireless boards found. A board must be on the same Wi-Fi and run ArduinoOTA.', n ? 'ok' : 'info', null, 5000);
  });

  // ---------- serial monitor extras ----------
  function serClass(t) {
    if (/Guru Meditation|Brownout|abort\(\)|Backtrace:|assert failed|CORRUPT HEAP/i.test(t)) return 'hot';
    if (/rst:0x[0-9a-f]+|task_wdt|watchdog/i.test(t)) return 'warnl';
    return '';
  }
  let crashT = null, crashAt = 0;
  function watchCrash(text) {
    if (!/Guru Meditation Error|Backtrace:|abort\(\) was called/.test(text)) return;
    clearTimeout(crashT);
    crashT = setTimeout(() => {
      if (Date.now() - crashAt < 20000) return;
      crashAt = Date.now();
      const recent = serLines.slice(-80).map((l) => l.text).join('\n');
      toast('The board crashed. Click here to decode where.', 'bad', () => openCrash(recent), 9000);
    }, 1500);
  }
  api.onSerialNote((t) => {
    const l = { t: Date.now(), text: `-- ${t} --`, sys: true };
    serLines.push(l); $('#serOut').insertBefore(serNode(l), serPartial); scrollSer();
  });
  $('#btnReset').addEventListener('click', async () => {
    if (!connected) { toast('Connect the serial monitor first.'); return; }
    await api.serialReset();
  });
  $('#optReco').checked = settings.autoReco; api.serialOpts({ autoReco: settings.autoReco });
  $('#optReco').addEventListener('change', (e) => { settings.autoReco = e.target.checked; saveSettings(); api.serialOpts({ autoReco: e.target.checked }); });

  // ---------- what is using the flash ----------
  function showUsage(u) {
    const box = $('#usage'); box.innerHTML = '';
    if (!u || !u.total) { box.appendChild(el('p', 'muted', 'No size breakdown was found for this build.')); return; }
    const max = u.items[0].bytes;
    u.items.forEach((i) => {
      const d = el('div', 'ubar'), top = el('div', 'top'), tr = el('div', 'track'), f = el('div', 'fill');
      top.append(el('span', '', i.name), el('span', '', `${(i.bytes / 1024).toFixed(1)} KB`));
      f.style.width = Math.max(2, (i.bytes / max) * 100) + '%'; tr.appendChild(f); d.append(top, tr); box.appendChild(d);
    });
    if (u.others) box.appendChild(el('p', 'muted', `Everything else: ${(u.others / 1024).toFixed(1)} KB`));
  }

  // ---------- tools hub ----------
  function openTools() {
    const node = el('div'), grid = el('div', 'toolgrid');
    [
      ['Crash decoder', 'Turn a crash and backtrace into file names and line numbers.', () => openCrash('')],
      ['Flash tools', 'Erase the flash, flash a .bin file, or back up the firmware.', openFlash],
      ['Partitions', 'See and edit how the flash is split between program and data.', openPartitions],
      ['History', 'Go back to an earlier uploaded version of this sketch.', openHistory],
      ['Upload to several boards', 'Compile once and flash every board you choose.', openMulti],
      ['Explain errors with AI', 'Plain-English help with the last build problems. Needs your API key.', explainErrors],
      ['About and feedback', 'Version, the project page, and where to report a problem.', openAbout],
      ['USB driver help', 'Links to the CP210x and CH340 drivers many boards need on Windows.', openDrivers],
    ].forEach(([t, d, fn]) => {
      const b = el('button', 'card'); b.appendChild(el('b', '', t)); b.appendChild(el('span', '', d));
      b.addEventListener('click', () => { closeModal(); fn(); }); grid.appendChild(b);
    });
    node.appendChild(grid);
    modal({ title: 'Tools', node, buttons: [{ id: 'close', label: 'Close', primary: true }] });
  }

  async function openAbout() {
    const info = await api.appInfo(), ok = info.repo && !/^YOUR_/.test(info.repo), base = `https://github.com/${info.repo}`;
    const node = el('div');
    node.appendChild(el('p', '', `ESP32 Studio version ${info.version}`));
    if (!ok) node.appendChild(el('p', 'muted', 'The GitHub page is not set up in this copy yet.'));
    else [['Open the project page', base], ['Report a problem or suggest something', base + '/issues/new/choose'], ['Downloads and release notes', base + '/releases']].forEach(([t, u]) => {
      const b = el('button', 'ghost', t); b.style.display = 'block'; b.style.marginTop = '8px'; b.addEventListener('click', () => api.openExternal(u)); node.appendChild(b);
    });
    modal({ title: 'About ESP32 Studio', node, buttons: [{ id: 'close', label: 'Close', primary: true }] });
  }
  function openDrivers() {
    const node = el('div');
    node.appendChild(el('p', 'muted', 'If your board does not show up as a port, it probably needs a driver for its USB chip. Boards with a native USB port (like the S3 and C3) usually do not.'));
    [['CP210x driver (Silicon Labs)', 'https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers'], ['CH340 driver (WCH)', 'https://www.wch-ic.com/downloads/CH341SER_EXE.html']].forEach(([t, u]) => {
      const b = el('button', 'ghost', t); b.style.display = 'block'; b.style.marginTop = '8px'; b.addEventListener('click', () => api.openExternal(u)); node.appendChild(b);
    });
    modal({ title: 'USB drivers', node, buttons: [{ id: 'close', label: 'Close', primary: true }] });
  }

  // ---------- crash decoder ----------
  async function openCrash(prefill) {
    const node = el('div');
    node.appendChild(el('p', 'muted', 'Paste the crash text from the serial monitor. It is matched against your last build, so build and upload the same sketch first.'));
    const ta = el('textarea'); ta.rows = 9; ta.value = prefill || ''; ta.placeholder = 'Guru Meditation Error ... Backtrace: 0x400d1234:0x3ffb1f50 ...';
    const out = el('div', 'crashout'), go = el('button', 'primary', 'Decode'); go.style.margin = '10px 0';
    go.addEventListener('click', async () => {
      out.innerHTML = ''; out.appendChild(el('p', 'muted', 'Decoding...'));
      const r = await api.crashDecode({ text: ta.value, elf: lastBuild ? lastBuild.elf : '', chip: lastBuild ? lastBuild.chip : chipFromBoard() });
      out.innerHTML = '';
      if (r.reasons && r.reasons.length) { out.appendChild(el('h4', '', 'What it means')); const ul = el('ul'); r.reasons.forEach((x) => ul.appendChild(el('li', '', x))); out.appendChild(ul); }
      if (!r.ok) { out.appendChild(el('p', 'check-bad', r.error)); return; }
      out.appendChild(el('h4', '', 'Where it happened, newest first'));
      const ul = el('ul');
      r.lines.forEach((ln) => {
        const m = /at (?:.*[\\/])?([^\\/\s:]+):(\d+)/.exec(ln);
        const text = ln.replace(/^0x[0-9a-f]+:\s*/i, '').replace(/ at (?:.*[\\/])?([^\\/\s:]+:\d+)/, ' at $1');
        const li = el('li', m ? 'hit' : '', text);
        if (m) li.addEventListener('click', () => { const t = tabForStaged(m[1]); if (t) { closeModal(); goTo(t, +m[2], 1); } else toast('That line is in the system code, not your sketch.'); });
        ul.appendChild(li);
      });
      out.appendChild(ul);
    });
    node.append(ta, go, out);
    const p = modal({ title: 'Crash decoder', node, wide: true, buttons: [{ id: 'close', label: 'Close', primary: true }] });
    if (prefill) setTimeout(() => go.click(), 50);
    await p;
  }

  // ---------- flash tools ----------
  async function runFlash(action) {
    const port = $('#portSel').value, opt = $('#portSel').selectedOptions[0];
    if (!port || (opt && opt.dataset.protocol === 'network')) { toast('Pick a USB port first.', 'bad'); return; }
    let address = '0x0';
    if (action === 'erase') {
      const r = await modal({ title: 'Erase all flash?', text: 'This removes your program and saved data from the board. You can upload again afterwards.', buttons: [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'Erase', primary: true }] });
      if (r.id !== 'ok') return;
    }
    if (action === 'write') {
      const r = await modal({ title: 'Flash a .bin file', text: 'Use 0x0 for a merged firmware file, or 0x10000 for an app-only file.', input: { value: '0x0', placeholder: '0x0' }, buttons: [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'Choose file', primary: true }] });
      if (r.id !== 'ok') return;
      address = r.value || '0x0';
    }
    if (busy) { toast('Wait for the current task to finish.'); return; }
    showBottom('out'); startBusy(action === 'erase' ? 'Erasing flash' : action === 'write' ? 'Flashing file' : 'Backing up flash');
    const r = await api.flashTool({ action, port, address });
    endBusy();
    if (r.canceled) return;
    toast(r.ok ? 'Done.' : (r.error || 'The flash tool reported a problem. See the Output tab.'), r.ok ? 'ok' : 'bad');
  }
  function openFlash() {
    const node = el('div'), grid = el('div', 'toolgrid');
    node.appendChild(el('p', 'muted', 'These act on the board at the selected USB port. The serial monitor is closed first.'));
    [['Erase flash', 'Wipe the board completely.', 'erase'], ['Flash a .bin file', 'Write a firmware file to the board.', 'write'], ['Back up firmware', 'Save everything on the board to a file.', 'read']].forEach(([t, d, a]) => {
      const b = el('button', 'card'); b.appendChild(el('b', '', t)); b.appendChild(el('span', '', d));
      b.addEventListener('click', () => { closeModal(); runFlash(a); }); grid.appendChild(b);
    });
    node.appendChild(grid);
    modal({ title: 'Flash tools', node, buttons: [{ id: 'close', label: 'Close', primary: true }] });
  }

  // ---------- partitions ----------
  function parseSize(s) {
    s = String(s).trim();
    if (/^0x/i.test(s)) return parseInt(s, 16);
    const m = /^(\d+)\s*([KkMm])?$/.exec(s);
    return m ? +m[1] * (m[2] ? (/k/i.test(m[2]) ? 1024 : 1048576) : 1) : NaN;
  }
  function parsePartitions(csv) {
    const rows = []; let end = 0x9000;
    csv.split(/\r?\n/).forEach((line) => {
      const c = line.replace(/#.*/, '').trim().split(',').map((x) => x.trim());
      if (c.length < 5 || !c[0]) return;
      const size = parseSize(c[4]); if (isNaN(size)) return;
      let off = c[3] ? parseSize(c[3]) : NaN;
      if (isNaN(off)) { const al = c[1] === 'app' ? 0x10000 : 0x1000; off = Math.ceil(end / al) * al; }
      rows.push({ name: c[0], type: c[1], sub: c[2], off, size }); end = off + size;
    });
    return { rows, end };
  }
  async function openPartitions() {
    const sel = $('#opt_PartitionScheme');
    if (!sel) { toast('Pick a board first.'); return; }
    const r = await api.partitionsGet(sel.value), existing = tabs.find((t) => t.name === 'partitions.csv');
    const fsz = $('#opt_FlashSize'), mb = fsz ? parseInt(fsz.value, 10) : 4, flash = (isNaN(mb) ? 4 : mb) * 1048576;
    const node = el('div');
    node.appendChild(el('p', 'muted', `Scheme: ${sel.selectedOptions[0].textContent}. Edit the table below to design your own, then use it in this sketch. Flash size: ${flash / 1048576} MB.`));
    const bar = el('div', 'pbar'), info = el('p', 'muted'), table = el('div');
    const ta = el('textarea'); ta.rows = 9; ta.spellcheck = false;
    ta.value = existing ? existing.model.getValue() : (r.ok ? r.csv : '# Name, Type, SubType, Offset, Size, Flags\nnvs, data, nvs, 0x9000, 0x5000,\notadata, data, ota, 0xe000, 0x2000,\napp0, app, ota_0, 0x10000, 0x140000,\napp1, app, ota_1, , 0x140000,\nspiffs, data, spiffs, , 0x20000,\n');
    const colorOf = (p) => (p.type === 'app' ? '--accent' : p.sub === 'spiffs' || p.sub === 'littlefs' || p.sub === 'fat' ? '--ok' : p.sub === 'nvs' ? '--info' : '--silk-dim');
    const paint = () => {
      const { rows, end } = parsePartitions(ta.value);
      bar.innerHTML = ''; table.innerHTML = '';
      rows.forEach((p) => { const d = el('div'); d.style.width = Math.max(0.4, (p.size / flash) * 100) + '%'; d.style.background = `var(${colorOf(p)})`; d.title = `${p.name}: ${(p.size / 1024).toFixed(0)} KB`; bar.appendChild(d); });
      if (end < flash) { const d = el('div'); d.style.flex = '1'; d.style.background = 'transparent'; d.title = 'Unused'; bar.appendChild(d); }
      const t = el('table', 'ptable'); t.innerHTML = '<tr><th>Name</th><th>Type</th><th>Offset</th><th>Size</th></tr>';
      rows.forEach((p) => { const tr = el('tr'); [p.name, `${p.type}/${p.sub}`, '0x' + p.off.toString(16), `${(p.size / 1024).toFixed(0)} KB`].forEach((x) => tr.appendChild(el('td', '', x))); t.appendChild(tr); });
      table.appendChild(t);
      const apps = rows.filter((p) => p.type === 'app').map((p) => p.size);
      info.textContent = `Uses ${(end / 1024).toFixed(0)} KB of ${(flash / 1024).toFixed(0)} KB.` + (apps.length ? ` Largest program slot: ${(Math.max(...apps) / 1024).toFixed(0)} KB.` : ' No program slot found.') + (end > flash ? ' This is larger than your flash size.' : '');
      info.style.color = end > flash ? 'var(--bad)' : '';
    };
    ta.addEventListener('input', paint); paint();
    node.append(bar, info, ta, table);
    const res = await modal({ title: 'Partitions', node, wide: true, buttons: [{ id: 'close', label: 'Close' }, { id: 'use', label: 'Use as partitions.csv in this sketch', primary: true }] });
    if (res.id !== 'use') return;
    if (existing) { existing.model.setValue(ta.value); activate(existing); } else await addTab({ name: 'partitions.csv', code: ta.value });
    toast('partitions.csv added to your sketch. Verify to use it. Close that tab and delete the file to go back to the dropdown scheme.', 'ok', null, 7000);
  }

  // ---------- history of uploads ----------
  async function openHistory() {
    const m = mainTab();
    if (!m) { toast('Open a sketch first.'); return; }
    const list = await api.snapList(m.name), node = el('div');
    if (!list.length) node.appendChild(el('p', 'muted', 'No history yet. A copy is saved automatically after every successful upload.'));
    list.forEach((s) => {
      const row = el('div', 'histrow');
      row.appendChild(el('span', '', new Date(s.time).toLocaleString() + (s.fqbn ? '   ' + s.fqbn.split(':').slice(2).join(':') : '')));
      const b = el('button', 'small', 'Restore');
      b.addEventListener('click', async () => {
        closeModal();
        const ok = await modal({ title: 'Restore this version?', text: 'Open tabs with the same file names are replaced. Nothing is saved to disk until you save.', buttons: [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'Restore', primary: true }] });
        if (ok.id !== 'ok') return;
        const files = await api.snapRead({ mainName: m.name, id: s.id });
        for (const f of files) { const t = tabs.find((x) => x.name === f.name); if (t) t.model.setValue(f.code); else await addTab({ name: f.name, code: f.code }); }
        toast(`Restored ${files.length} file${files.length === 1 ? '' : 's'}. Save to keep them.`, 'ok');
      });
      row.appendChild(b); node.appendChild(row);
    });
    await modal({ title: `History for ${m.name}`, node, buttons: [{ id: 'close', label: 'Close', primary: true }] });
  }

  // ---------- several boards at once ----------
  async function openMulti() {
    const opts = $$('#portSel option').filter((o) => o.value);
    if (!opts.length) { toast('No boards found. Plug them in and rescan.', 'bad'); return; }
    const node = el('div', 'checklist');
    node.appendChild(el('p', 'muted', 'The sketch is compiled once and sent to every board you tick, one after another.'));
    const boxes = opts.map((o) => {
      const l = el('label', 'check'), c = el('input'); c.type = 'checkbox'; c.checked = o.selected;
      l.append(c, document.createTextNode(o.textContent)); node.appendChild(l); return { c, o };
    });
    const r = await modal({ title: 'Upload to several boards', node, buttons: [{ id: 'cancel', label: 'Cancel' }, { id: 'go', label: 'Upload', primary: true }] });
    if (r.id !== 'go') return;
    const ports = boxes.filter((b) => b.c.checked).map((b) => ({ address: b.o.value, protocol: b.o.dataset.protocol || 'serial' }));
    const p = payload();
    if (!ports.length || !p || busy) return;
    showBottom('out'); startBusy('Compiling');
    const res = await api.uploadMany({ ...p, ports });
    endBusy(); applyResult(res, 'upload');
    if (res.results && res.results.length) toast(`${res.results.filter((x) => x.ok).length} of ${res.results.length} boards updated.`, res.ok ? 'ok' : 'bad', null, 6000);
  }

  // ---------- AI helper ----------
  async function explainErrors() {
    const lines = [
      ...fixes.map((f) => (f.kind === 'missing' ? `Missing header ${f.header}` : `Problem in library ${f.name}: ${f.example}`)),
      ...diags.map((d) => `${d.file}:${d.line}:${d.col} ${d.severity}: ${d.message}`),
    ];
    const text = lines.join('\n') || String(lastFull).slice(-3000);
    if (!text.trim()) { toast('Nothing to explain yet. Build the sketch first.'); return; }
    const m = mainTab(), node = el('div');
    node.appendChild(el('p', 'muted', 'Asking. This sends the error text and your sketch to Anthropic using your own API key.'));
    const done = modal({ title: 'Explain the problem', node, wide: true, buttons: [{ id: 'close', label: 'Close', primary: true }] });
    const r = await api.aiExplain({ text, code: m ? m.model.getValue() : '', model: settings.aiModel });
    node.innerHTML = '';
    if (!r.ok) node.appendChild(el('p', 'check-bad', r.error));
    else r.text.split(/\n{2,}/).forEach((para) => { const e = el('p', '', para); e.style.whiteSpace = 'pre-wrap'; node.appendChild(e); });
    await done;
  }

  // ---------- update check ----------
  async function checkUpdates(manual) {
    const r = await api.updateCheck();
    if (!r.ok) {
      if (manual) toast(r.notConfigured ? 'Update checking is not set up yet. Put your GitHub name and repository in app-config.json.' : 'Could not check for updates. Try again later.', 'bad', null, 6000);
      return;
    }
    if (r.newer) toast(`Version ${r.version} is available (you have ${r.current}). Click here to open the download page.`, 'ok', () => api.openExternal(r.url), 12000);
    else if (manual) toast(`You are up to date (version ${r.current}).`, 'ok');
  }
  function autoUpdateCheck() {
    if (!settings.autoUpdate || Date.now() - store.get('lastUpdateCheck', 0) < 86400000) return;
    store.set('lastUpdateCheck', Date.now()); checkUpdates(false);
  }

  // ---------- wire up ----------
  $('#btnVerify').addEventListener('click', verify);
  $('#btnUpload').addEventListener('click', upload);
  $('#btnOpen').addEventListener('click', openFiles);
  $('#btnSave').addEventListener('click', saveActive);
  $('#btnSetup').addEventListener('click', setup);
  $('#bannerSetup').addEventListener('click', setup);
  $('#newTab').addEventListener('click', newFile);
  $$('#activity button').forEach((b) => b.addEventListener('click', () => {
    const a = b.dataset.act;
    if (a === 'home') showWelcome();
    else if (a === 'board') setLeftView('board');
    else if (a === 'libs') setLeftView('libs');
    else if (a === 'pins') { if ($('#pinout').classList.contains('show')) closePinout(); else openPinout(); }
    else if (a === 'out') toggle('hideBottom');
    else if (a === 'serial') showBottom('ser');
    else if (a === 'signal') toggle('hideRight');
    else if (a === 'tools') openTools();
    else if (a === 'settings') openSettings();
  }));
  $('#autoLibs').checked = settings.autoLibs; $('#autoSerial').checked = settings.autoSerial;
  $('#optTs').checked = settings.timestamps; $('#optScroll').checked = settings.autoscroll;
  $('#autoLibs').addEventListener('change', (e) => { settings.autoLibs = e.target.checked; saveSettings(); });
  $('#autoSerial').addEventListener('change', (e) => { settings.autoSerial = e.target.checked; saveSettings(); });

  applyTheme(); applyLayout();
  loadBoards().then(() => {
    refreshPorts(); loadInstalled();
    // First run: install ESP32 support automatically, once.
    if (!boards.length && !store.get('setupTried', false)) {
      store.set('setupTried', true);
      toast('Setting up ESP32 support. This only happens once and needs internet.', 'info', null, 6000);
      setup();
    }
  });
  schedule();
  setTimeout(autoUpdateCheck, 4000);
})();
