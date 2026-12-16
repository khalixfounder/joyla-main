// Lokal ishga tushirish: har bir servis ALOHIDA jarayon (process). Ishlab chiqishda — alohida konteynerlar.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const services = [
  ['auth', 4001], ['venue', 4002], ['booking', 4003], ['payment', 4004], ['notify', 4005], ['social', 4006], ['gateway', 8090],
];
const colors = [35, 36, 33, 32, 34, 91, 95];
const procs = services.map(([name, port], i) => {
  const p = spawn(process.execPath, [`${name}/src/index.mjs`], { cwd: fileURLToPath(new URL('.', import.meta.url)), env: { ...process.env, PORT: String(port) } });
  const tag = `\x1b[${colors[i]}m${name.padEnd(8)}\x1b[0m`;
  p.stdout.on('data', (d) => process.stdout.write(String(d).split('\n').filter(Boolean).map((l) => `${tag} ${l}\n`).join('')));
  p.stderr.on('data', (d) => process.stderr.write(`${tag} ${d}`));
  p.on('error', (e) => console.error(`${tag} ishga tushmadi: ${e.message}`));
  p.on('exit', (c) => console.log(`${tag} to'xtadi (${c})`));
  return p;
});
const stop = () => { for (const p of procs) p.kill(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
