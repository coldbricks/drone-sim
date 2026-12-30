// npm start: gets what is missing, builds what is new, and opens the page.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url)), windows = process.platform === 'win32', age = (file) => (existsSync(file) ? statSync(file).mtimeMs : 0);
const run = (command, options = {}) => { const { status } = spawnSync(command, { cwd: here, stdio: 'inherit', shell: true, ...options }); if (status) process.exit(status); };
if (!existsSync(`${here}/node_modules/three`)) { console.log('Getting the libraries, once.'); run('npm ci --include=dev --ignore-scripts --no-fund --no-audit'); }
if (Math.max(...readdirSync(`${here}/src`).map((f) => age(`${here}/src/${f}`))) > age(`${here}/web/app.js`)) run(`"${process.execPath}" build.js`);
const python = (windows ? ['python', 'py'] : ['python3', 'python']).find((p) => spawnSync(p, ['-c', 'import sys; sys.exit(sys.version_info < (3, 10))']).status === 0);
if (!python) { console.error('It needs Python 3.10 or newer: https://www.python.org/downloads/'); process.exit(1); }
console.log(`Drone Sim is at http://127.0.0.1:${process.env.DRONE_SIM_PORT ?? 8107}/ (Chrome or Edge). Ctrl+C stops it.`);
spawn(python, ['server.py', '--open'], { cwd: here, stdio: 'inherit' }).on('exit', (code) => process.exit(code ?? 0));
