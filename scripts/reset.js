const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = __dirname.replace(/[\\/]scripts$/, '');
const dirs = ['shared', 'server', 'web', 'client'];

function rm(target) {
  if (!fs.existsSync(target)) return;
  try {
    fs.rmSync(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
    console.log(`  supprime: ${path.relative(root, target)}`);
  } catch (err) {
    console.warn(`  ignore: ${path.relative(root, target)} (${err.code || err.message})`);
  }
}

console.log('\n  LazyCity Launcher — reset\n');

// Libérer le port 3001 (Windows)
try {
  const out = execSync('netstat -ano | findstr :3001', { encoding: 'utf8', shell: true });
  const pids = [...new Set(out.split('\n').map(l => l.trim().split(/\s+/).pop()).filter(Boolean))];
  for (const pid of pids) {
    if (pid && pid !== '0') {
      try { execSync(`taskkill /PID ${pid} /F`, { shell: true, stdio: 'ignore' }); } catch {}
    }
  }
} catch {}

for (const dir of dirs) {
  const base = path.join(root, dir);
  rm(path.join(base, 'node_modules'));
  rm(path.join(base, 'dist'));
  if (dir === 'web') rm(path.join(base, 'dist'));
}

rm(path.join(root, 'server', 'data'));
rm(path.join(root, 'node_modules'));

console.log('\n  Reinstallation...\n');

const steps = [
  { dir: 'shared', cmd: 'npm install' },
  { dir: 'shared', cmd: 'npm run build' },
  { dir: 'server', cmd: 'npm install' },
  { dir: 'web', cmd: 'npm install' },
  { dir: 'client', cmd: 'npm install' },
];

for (const { dir, cmd } of steps) {
  console.log(`> ${cmd} (${dir}/)`);
  execSync(cmd, { cwd: path.join(root, dir), stdio: 'inherit', shell: true });
}

console.log('\n  Build production...\n');
execSync('npm run build', { cwd: root, stdio: 'inherit', shell: true });

console.log('\n  Reset termine. Lance avec: npm start\n');
