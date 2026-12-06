// Usage: node scripts/set-repo.js yourname/esp32-studio
// Writes your GitHub name and repository into every file that needs it.
const fs = require('fs');
const path = require('path');

const arg = process.argv[2];
if (!arg || !/^[\w.-]+\/[\w.-]+$/.test(arg)) {
  console.error('Usage: node scripts/set-repo.js yourname/esp32-studio');
  process.exit(1);
}
const owner = arg.split('/')[0];
const root = path.join(__dirname, '..');
const files = ['app-config.json', 'package.json', 'README.md', 'GITHUB_SETUP.md', 'LICENSE', '.github/ISSUE_TEMPLATE/config.yml'];
files.forEach((f) => {
  const p = path.join(root, f);
  if (!fs.existsSync(p)) return;
  const s = fs.readFileSync(p, 'utf8');
  fs.writeFileSync(p, s.replace(/YOUR_GITHUB_USER\/esp32-studio/g, arg).replace(/YOUR_GITHUB_USER/g, owner));
  console.log('Updated ' + f);
});
console.log('Done. The app will now check ' + arg + ' for updates.');
