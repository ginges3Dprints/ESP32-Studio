// Downloads arduino-cli for Windows into resources/bin so the installer can bundle it.
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const URL_ZIP = 'https://downloads.arduino.cc/arduino-cli/arduino-cli_latest_Windows_64bit.zip';
const outDir = path.join(__dirname, '..', 'resources', 'bin');
const exe = path.join(outDir, 'arduino-cli.exe');

if (fs.existsSync(exe)) { console.log('arduino-cli is already in resources/bin'); process.exit(0); }
fs.mkdirSync(outDir, { recursive: true });
const zip = path.join(os.tmpdir(), 'arduino-cli-win64.zip');

function download(u, hops = 0) {
  return new Promise((resolve, reject) => {
    https.get(u, (res) => {
      if ([301, 302, 307, 308].includes(res.statusCode) && res.headers.location && hops < 5) {
        res.resume();
        return resolve(download(new URL(res.headers.location, u).href, hops + 1));
      }
      if (res.statusCode !== 200) return reject(new Error('HTTP ' + res.statusCode));
      const file = fs.createWriteStream(zip);
      res.pipe(file);
      file.on('finish', () => file.close(resolve));
      file.on('error', reject);
    }).on('error', reject);
  });
}

(async () => {
  console.log('Downloading arduino-cli...');
  await download(URL_ZIP);
  if (process.platform === 'win32') {
    execFileSync('powershell', ['-NoProfile', '-Command', `Expand-Archive -Force -Path '${zip}' -DestinationPath '${outDir}'`], { stdio: 'inherit' });
  } else {
    execFileSync('unzip', ['-o', zip, '-d', outDir], { stdio: 'inherit' });
  }
  if (!fs.existsSync(exe)) throw new Error('arduino-cli.exe was not found in the download');
  console.log('arduino-cli is ready.');
})().catch((e) => { console.error('Could not get arduino-cli:', e.message); process.exit(1); });
