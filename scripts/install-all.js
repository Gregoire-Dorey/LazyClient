const { execSync } = require('child_process');
const path = require('path');

const root = __dirname;
const steps = [
  { dir: 'shared', cmd: 'npm install' },
  { dir: 'shared', cmd: 'npm run build' },
  { dir: 'server', cmd: 'npm install' },
  { dir: 'web', cmd: 'npm install' },
  { dir: 'client-vendor', cmd: 'npm install' },
];

const nodeMajor = parseInt(process.version.slice(1), 10);
if (nodeMajor < 20) {
  console.error(`\n  Node.js ${process.version} detecte — version 20+ requise.`);
  console.error('  Telechargez la LTS sur https://nodejs.org/\n');
  process.exit(1);
}

for (const { dir, cmd } of steps) {
  const cwd = path.join(root, dir);
  console.log(`\n> ${cmd}  (${dir}/)\n`);
  execSync(cmd, { cwd, stdio: 'inherit', shell: true });
}

console.log('\n  Installation terminee.\n');
