// Lance le serveur API (port 3000) et le client Vite (port 5173) ensemble.
import { spawn } from 'node:child_process';

const run = (cmd, args) =>
  spawn(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' });

const procs = [run('node', ['--watch', 'server/index.ts']), run('npx', ['vite'])];
const stop = () => procs.forEach((p) => p.kill());
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
