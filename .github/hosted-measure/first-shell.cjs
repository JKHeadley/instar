// TRIAL: writes the call stack of the first shell a process starts. Never merged.
const cp = require('node:child_process'), fs = require('node:fs'); const out = process.env.FIRST_SHELL_OUT; let done = false;
const note = (how, file) => { if (done || !out) return; done = true; try { fs.appendFileSync(out, `## ${how} ${String(file).slice(0, 160)} | ${process.argv.slice(1, 3).join(' ').slice(0, 160)}\n${new Error().stack.split('\n').slice(2, 16).join('\n')}\n`); } catch {} };
for (const n of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync']) { const real = cp[n]; const w = function (f, ...a) { const o = a.find((x) => x && typeof x === 'object' && !Array.isArray(x)); if (n === 'exec' || n === 'execSync' || o?.shell || /(^|\/)sh$/.test(String(f))) note(n, f); return Reflect.apply(real, this, [f, ...a]); }; Object.defineProperties(w, Object.getOwnPropertyDescriptors(real)); cp[n] = w; }
require('node:module').syncBuiltinESMExports();
