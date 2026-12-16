// Konteyner ichida: mikroservislar (gateway 8090) + veb-server ($PORT) bitta jarayon guruhida
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const run = (args, env) => {
  const p = spawn(process.execPath, args, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } });
  p.on('exit', (c) => { console.error(`${args[0]} to'xtadi (${c}) — konteyner qayta ishga tushadi`); process.exit(c || 1); });
  return p;
};
const procs = [run(['services/start-all.mjs'], {}), run(['deploy/server.mjs'], { PORT: process.env.PORT || '8095' })];
const stop = () => { for (const p of procs) p.kill(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
