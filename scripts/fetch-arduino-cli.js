// Gets arduino-cli for Windows into resources/bin so the installer can bundle it.
// Tries the official download first, then the GitHub release. Set ARDUINO_CLI_ZIP to use a zip you already have.
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const outDir = path.join(__dirname, '..', 'resources', 'bin');
const exe = path.join(outDir, 'arduino-cli.exe');
const zip = path.join(os.tmpdir(), 'arduino-cli-win64.zip');
const UA = { 'User-Agent': 'esp32-studio-build' };

if (fs.existsSync(exe)) { console.log('arduino-cli is already in resources/bin'); process.exit(0); }
fs.mkdirSync(outDir, { recursive: true });

function getBuffer(u, headers = UA, hops = 0) {
  return new Promise((resolve, reject) => {
    https.get(u, { headers }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && hops < 6) {
        res.resume();
        return resolve(getBuffer(new URL(res.headers.location, u).href, headers, hops + 1));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`HTTP ${res.statusCode} from ${u}`)); }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    }).on('error', reject);
  });
}

async function saveZip(u) {
  console.log('Downloading ' + u);
  const buf = await getBuffer(u);
  if (!(buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b)) {
    throw new Error(`That was not a zip file (${buf.length} bytes, starts with: ${buf.slice(0, 80).toString('utf8').replace(/\s+/g, ' ')})`);
  }
  fs.writeFileSync(zip, buf);
  console.log(`Downloaded ${(buf.length / 1048576).toFixed(1)} MB`);
}

async function fromGitHub() {
  const meta = JSON.parse((await getBuffer('https://api.github.com/repos/arduino/arduino-cli/releases/latest', { ...UA, Accept: 'application/vnd.github+json' })).toString());
  const asset = (meta.assets || []).find((a) => /_Windows_64bit\.zip$/.test(a.name));
  if (!asset) throw new Error('No Windows 64-bit file in the latest arduino-cli release');
  await saveZip(asset.browser_download_url);
}

function extract() {
  const tries = process.platform === 'win32'
    ? [
      () => execFileSync('powershell', ['-NoProfile', '-Command', `Expand-Archive -Force -LiteralPath '${zip}' -DestinationPath '${outDir}'`], { stdio: 'inherit' }),
      () => execFileSync('tar', ['-xf', zip, '-C', outDir], { stdio: 'inherit' }),
    ]
    : [() => execFileSync('unzip', ['-o', zip, '-d', outDir], { stdio: 'inherit' })];
  for (const t of tries) {
    try { t(); if (fs.existsSync(exe)) return; } catch (e) { console.log('Extraction attempt failed: ' + e.message); }
  }
  throw new Error('arduino-cli.exe was not found after extracting the zip');
}

(async () => {
  if (process.env.ARDUINO_CLI_ZIP) {
    fs.copyFileSync(process.env.ARDUINO_CLI_ZIP, zip);
    extract();
  } else {
    const sources = [
      () => saveZip('https://downloads.arduino.cc/arduino-cli/arduino-cli_latest_Windows_64bit.zip'),
      fromGitHub,
    ];
    let done = false;
    for (const get of sources) {
      try { await get(); extract(); done = true; break; } catch (e) { console.log('That source failed: ' + e.message); }
    }
    if (!done) throw new Error('Every download source failed. See the messages above.');
  }
  console.log('arduino-cli is ready.');
})().catch((e) => { console.error('Could not get arduino-cli: ' + e.message); process.exit(1); });
