'use strict';
// Writes down what a test file reads while it runs: one JSON line per test file. It only records; nothing uses the
// lines to leave a test out. Compare two runs with scripts/compare-test-inputs.mjs.
//
// ON:  INSTAR_TEST_INPUTS=<absolute folder>. A run by hand writes to the folder itself. A Local Verify run gets the
//      variable from `monitoring.localVerify.recordInputs`, only in the hours named there, and writes to a folder of its
//      own in it (named like its report folder). The file is `inputs.jsonl`.
// OFF: the variable is not set. Then this file is not loaded at all (test-runner-bound.config-eval.ts).
//
// In a line, all paths relative to the checkout, grouped by folder:
//   modules  source files the test loaded (from the test runner's own list, and from Node for files loaded natively)
//   files    other files and folders that were opened or looked at   missing  looked for and not there
//   folders  folders that were listed                             trees    folders read with everything below them
//   programs bare names of started programs                       always   why this record does not tell everything
// Never written: contents, values, arguments, paths outside the checkout. node_modules is left out (the lock file
// stands for it). Environment variables are not recorded: that needs a stand-in for process.env, which tests notice.
//
// A Node program started directly is recorded too: it gets this file through NODE_OPTIONS and takes both variables out
// of its environment again before its own code runs. Every other program, a thread and a native add-on read unseen, so
// they put a reason under `always`. So does every fault in here; a fault never reaches the test. No line = no record.
//
// Loaded with --require before the test runner, so that code which keeps its own copy of an fs function gets ours.
// Guard: tests/unit/test-setup-record-inputs.test.ts.
const fs = require('node:fs');
const path = require('node:path');
const { fileURLToPath } = require('node:url');

const KEY = Symbol.for('instar.test.inputs');
const CHILD = 'INSTAR_TEST_INPUTS_CHILD';
const PRELOAD = `--require ${JSON.stringify(__filename)}`;
/** Native add-ons that read nothing of the checkout by themselves. */
const QUIET_ADDONS = new Set(['better_sqlite3.node', 'bufferutil.node']);
/** The test runner's pool (tinypool) counts the processors with these in every process, before any test. They read nothing of the checkout. */
const RUNNER_COMMANDS = new Set(['sysctl -n hw.physicalcpu_max',
  'cat /proc/cpuinfo | grep "physical id" | sort |uniq | wc -l', 'cat /proc/cpuinfo | grep "core id" | sort | uniq | wc -l']);

/** Set only in a Node program that a recorded process started: `<token>:<file to append to>`. */
const fromParent = process.env[CHILD];
const outDir = process.env.INSTAR_TEST_INPUTS;
const progressFile = process.env.LOCAL_VERIFY_PROGRESS_FILE; // .../reports/<head>/<lane>.progress.json
try {
  // Neither the test nor a program it starts sees that it is recorded.
  delete process.env[CHILD];
  delete process.env.INSTAR_TEST_INPUTS;
  if (fromParent && process.env.NODE_OPTIONS?.endsWith(PRELOAD)) {
    const own = process.env.NODE_OPTIONS.slice(0, -PRELOAD.length).trimEnd();
    if (own) process.env.NODE_OPTIONS = own; else delete process.env.NODE_OPTIONS;
  }
  const at = process.execArgv.indexOf(__filename);
  if (at > 0) process.execArgv.splice(at - 1, 2);
} catch { /* the variables stay visible; nothing else depends on it */ }

if ((fromParent || outDir) && require('node:worker_threads').isMainThread && !globalThis[KEY]) {
  try { start(); } catch { /* nothing is recorded: no line, so this file counts as one that always runs */ }
}

function start() {
  const childProcess = require('node:child_process');
  const { promisify } = require('node:util');
  const nodeModule = require('node:module');
  // The real functions, taken before anything below or any test replaces them.
  const { statSync, appendFileSync, readFileSync, mkdirSync } = fs;
  const cwd = process.cwd.bind(process);
  const apply = Reflect.apply;

  const root = path.resolve(__dirname, '..', '..');
  // macOS: /var and /tmp are links into /private, and both spellings reach the checkout.
  const roots = [...new Set([root, root.replace(/^\/private(?=\/(?:var|tmp)\/)/, '')])];
  const seen = { modules: new Set(), files: new Set(), missing: new Set(), folders: new Set(), trees: new Set(), programs: new Set(), always: new Set() };
  /** Started Node programs: token -> the running program, or null once it has ended. */
  const children = new Map();
  const dir = fromParent ? '' : progressFile ? path.join(outDir, path.basename(path.dirname(progressFile))) : outDir;
  if (!fromParent) mkdirSync(dir, { recursive: true });
  /** What the started Node programs write; it lies beside the lines and goes with their folder. */
  const spool = fromParent ? fromParent.slice(fromParent.indexOf(':') + 1)
    : path.join(dir, `programs-${process.pid}-${Date.now().toString(36)}.jsonl`);
  let busy = false; // our own file work is not the test's
  let finished = false;

  const tell = (kind, value) => {
    busy = true;
    try { appendFileSync(spool, `${JSON.stringify([kind, value])}\n`); } finally { busy = false; }
  };
  const add = (kind, value) => {
    if (seen[kind].has(value)) return;
    seen[kind].add(value);
    if (fromParent) tell(kind, value); // at once: a program can be ended at any moment
  };
  /** Runs one step of the recording; whatever goes wrong in it stays here. */
  const quietly = (step, ...args) => {
    if (busy) return undefined;
    try { return step(...args); } catch {
      try { add('always', 'recorder-fault'); } catch { seen.always.add('recorder-fault'); }
      return undefined;
    }
  };

  // ── Paths ────────────────────────────────────────────────────────
  /** Relative to the checkout; null when outside it or below a node_modules. */
  function inside(file) {
    const full = !path.isAbsolute(file) || /[\\/]\.{0,2}(?:[\\/]|$)/.test(file) ? path.resolve(cwd(), file) : file;
    for (const base of roots) {
      if (full === base) return '';
      if (!full.startsWith(base + path.sep)) continue;
      const rel = full.slice(base.length + 1).split(path.sep).join('/');
      return /(?:^|\/)node_modules(?:\/|$)/.test(rel) ? null : rel;
    }
    return null;
  }
  const asPath = (value) => (typeof value === 'string' ? value
    : Buffer.isBuffer(value) ? value.toString()
      : value?.protocol === 'file:' ? fileURLToPath(value) : null); // an open file, or a value fs refuses itself
  const asked = { files: new Set(), folders: new Set(), trees: new Set() };
  function note(kind, value) {
    if (typeof value === 'string' && value.startsWith('/')) { // the first answer counts; the same question again costs only this
      if (asked[kind].has(value)) return;
      asked[kind].add(value);
    }
    const file = asPath(value);
    const rel = file === null ? null : inside(file);
    if (rel === null || seen[kind].has(rel) || seen.missing.has(rel)) return;
    // Asked before the call runs, so a file the test creates itself counts as looked for and not there.
    const stats = statSync(path.join(root, rel), { throwIfNoEntry: false });
    if (!stats) add('missing', rel);
    else add(kind === 'trees' && !stats.isDirectory() ? 'files' : kind, rel);
  }

  // ── Files and folders ────────────────────────────────────────────
  function wrap(owner, name, before) {
    const real = owner[name];
    if (typeof real !== 'function') return;
    const around = (fn) => {
      const wrapped = function (...args) { quietly(before, args); return apply(fn, this, args); };
      const own = Object.getOwnPropertyDescriptors(fn);
      // fs.realpath.native, and the promise form of fs.exists: functions of their own that start at the same path.
      for (const extra of ['native', promisify.custom]) {
        if (typeof own[extra]?.value === 'function' && own[extra].value !== fn) own[extra].value = around(own[extra].value);
      }
      return Object.defineProperties(wrapped, own);
    };
    owner[name] = around(real);
  }
  const looks = (args) => note('files', args[0]);
  const lists = (args) => note(args[1]?.recursive ? 'trees' : 'folders', args[0]);
  const copies = (args) => note('trees', args[0]);
  const matches = (args) => note('trees', (typeof args[1] === 'object' && args[1]?.cwd) || cwd());
  // A link from outside into the checkout would be read under a name that does not say so.
  const links = (args) => {
    const target = asPath(args[0]); const at = asPath(args[1]);
    if (target !== null && at !== null && inside(path.resolve(path.dirname(path.resolve(cwd(), at)), target)) !== null) add('always', 'link-into-checkout');
  };
  const PATH_FIRST = {
    readFile: looks, open: looks, openAsBlob: looks, stat: looks, lstat: looks, exists: looks, access: looks, realpath: looks,
    readlink: looks, copyFile: looks, rename: looks, watch: looks, watchFile: looks, createReadStream: looks,
    readdir: lists, opendir: lists, cp: copies, glob: matches, symlink: links, link: links,
  };
  for (const [name, before] of Object.entries(PATH_FIRST)) {
    wrap(fs, name, before);
    wrap(fs, `${name}Sync`, before);
    wrap(fs.promises, name, before);
  }

  // ── Modules that Node loads itself ───────────────────────────────
  const noteUrl = (url) => {
    if (typeof url !== 'string' || !url.startsWith('file:') || url.includes('/node_modules/')) return;
    const rel = inside(fileURLToPath(url));
    if (rel !== null) add('modules', rel);
  };
  const noteUnresolved = (specifier, parent) => {
    if (!/^(?:\.{0,2}\/|file:)/.test(specifier)) return; // a package: the lock file stands for it
    const file = specifier.startsWith('file:') ? fileURLToPath(specifier)
      : path.resolve(parent?.startsWith('file:') ? path.dirname(fileURLToPath(parent)) : cwd(), specifier);
    const rel = inside(file);
    if (rel !== null) add('modules', rel); // not in the commit, so the comparer runs this test
  };
  if (typeof nodeModule.registerHooks === 'function') {
    nodeModule.registerHooks({
      resolve(specifier, context, next) {
        let found;
        try { found = next(specifier, context); } catch (error) {
          quietly(noteUnresolved, specifier, context?.parentURL);
          throw error;
        }
        quietly(noteUrl, found?.url);
        return found;
      },
    });
  } else add('always', 'no-module-hooks');
  const realDlopen = process.dlopen;
  process.dlopen = function (...args) {
    quietly(() => { const name = path.basename(String(args[1])); if (!QUIET_ADDONS.has(name)) add('always', `addon:${name}`); });
    return apply(realDlopen, this, args);
  };

  // ── Programs and threads ─────────────────────────────────────────
  /** Notes the start. Returns the variables a Node program needs to be recorded, or null for any other program. */
  function starts(file) {
    const name = path.basename(String(file));
    add('programs', name);
    if (file !== process.execPath && name !== 'node') { add('always', `program:${name}`); return null; }
    const token = `${process.pid}.${children.size + 1}`;
    children.set(token, null);
    if (fromParent) tell('started', token);
    return { token, own: `${token}:${spool}` };
  }
  const ended = (token) => tell('ended', token);
  const withPreload = (options) => (options ? `${options} ${PRELOAD}` : PRELOAD);

  for (const name of ['spawnSync', 'execFileSync', 'execSync']) {
    const real = childProcess[name];
    const wrapped = function (...args) {
      let token = null;
      const recorded = quietly(() => {
        if (name === 'execSync' && RUNNER_COMMANDS.has(args[0])) return args;
        // (file, args?, options?); execSync and `shell: true` go through a shell.
        const at = name !== 'execSync' && (args[1] == null || Array.isArray(args[1])) ? 2 : 1;
        const options = args[at];
        if (options != null && typeof options !== 'object') return args; // the real call refuses it
        const child = starts(name === 'execSync' || options?.shell ? 'sh' : args[0]);
        if (!child) return args;
        token = child.token;
        const env = options?.env ?? process.env;
        const changed = [...args];
        while (changed.length < at) changed.push(undefined);
        changed[at] = { ...options, env: { ...env, NODE_OPTIONS: withPreload(env.NODE_OPTIONS), [CHILD]: child.own } };
        return changed;
      });
      try { return apply(real, this, recorded ?? args); } finally { if (token) quietly(ended, token); }
    };
    childProcess[name] = Object.defineProperties(wrapped, Object.getOwnPropertyDescriptors(real));
  }
  // spawn, exec, execFile and fork, with callbacks or promises, all end here.
  const proto = childProcess.ChildProcess.prototype;
  const realSpawn = proto.spawn;
  proto.spawn = function spawn(options) {
    const changed = quietly(() => {
      const child = starts(options.file);
      if (!child) return options;
      children.set(child.token, this);
      const pairs = [...(options.envPairs ?? [])];
      const at = pairs.findIndex((pair) => pair.startsWith('NODE_OPTIONS='));
      const nodeOptions = `NODE_OPTIONS=${withPreload(at < 0 ? '' : pairs[at].slice('NODE_OPTIONS='.length))}`;
      if (at < 0) pairs.push(nodeOptions); else pairs[at] = nodeOptions;
      pairs.push(`${CHILD}=${child.own}`);
      return { ...options, envPairs: pairs };
    });
    return apply(realSpawn, this, [changed ?? options]);
  };
  require('node:diagnostics_channel').subscribe('worker_threads', () => quietly(add, 'always', 'thread'));

  const isRunning = (child) => child !== null && child.exitCode === null && child.signalCode === null;
  nodeModule.syncBuiltinESMExports();

  if (fromParent) {
    tell('running', fromParent.slice(0, fromParent.indexOf(':')));
    if (process.argv[1]) quietly(noteUnresolved, path.resolve(cwd(), process.argv[1]));
    process.on('exit', () => {
      for (const [token, child] of children) if (child !== null && !isRunning(child)) quietly(ended, token);
    });
    globalThis[KEY] = { finish() {} };
    return;
  }

  // ── The line ─────────────────────────────────────────────────────
  /** What the started Node programs wrote. One that left no start, or was not seen to end, may have read more. */
  function takeChildren() {
    if (children.size === 0) return;
    const started = new Set(children.keys());
    const running = new Set();
    const over = new Set([...children].filter(([, child]) => child !== null && !isRunning(child)).map(([token]) => token));
    const told = statSync(spool, { throwIfNoEntry: false }) ? readFileSync(spool, 'utf8') : ''; // no program wrote yet
    for (const row of told.split('\n')) {
      if (!row) continue;
      const [kind, value] = JSON.parse(row);
      if (kind === 'started') started.add(value);
      else if (kind === 'running') running.add(value);
      else if (kind === 'ended') over.add(value);
      else seen[kind].add(value);
    }
    for (const token of started) {
      if (!running.has(token)) seen.always.add('node-not-recorded');
      else if (!over.has(token)) seen.always.add('node-still-running');
    }
  }
  /** The test runner's own list. A module that a mock replaced stays in it, and so does one that was reset. */
  function takeModules(cache) {
    for (const key of cache.keys()) {
      let id = String(key).replace(/^mock:/, '').replace(/[?#].*$/, '');
      if (id.startsWith('file:')) id = fileURLToPath(id);
      if (id.startsWith('.')) seen.always.add('module-not-found');
      if (!id.startsWith('/') || id.startsWith('/@') || id.includes('/node_modules/')) continue;
      const rel = inside(id);
      if (rel !== null) seen.modules.add(rel);
      else if (!statSync(id, { throwIfNoEntry: false })) seen.always.add('module-not-found');
    }
  }
  const count = (task) => (task.tasks ? task.tasks.map(count).reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0])
    : [1, task.result?.state === 'fail' ? 1 : 0]);
  function grouped(names) {
    const folders = {};
    for (const name of [...names].sort()) {
      const cut = name.lastIndexOf('/');
      (folders[cut < 0 ? '.' : name.slice(0, cut)] ??= []).push(name.slice(cut + 1));
    }
    return folders;
  }
  function finish(suite) {
    const worker = globalThis.__vitest_worker__;
    if (finished) seen.always.add('shared-worker');
    finished = true;
    busy = true;
    try {
      const file = inside(worker.filepath);
      if (file === null) return;
      for (const step of [takeChildren, () => takeModules(worker.moduleCache)]) {
        try { step(); } catch { seen.always.add('recorder-fault'); }
      }
      const [tests, failed] = count(suite);
      const line = { v: 1, file, tests, failed, seconds: Math.round(process.uptime() * 100) / 100, always: [...seen.always].sort(), programs: [...seen.programs].sort() };
      for (const name of seen.modules) seen.files.delete(name); // the comparer asks at least as much of a module
      for (const kind of ['modules', 'files', 'missing', 'folders', 'trees']) line[kind] = grouped(seen[kind]);
      appendFileSync(path.join(dir, 'inputs.jsonl'), `${JSON.stringify(line)}\n`);
    } catch { /* no line: this file counts as one that always runs */ } finally { busy = false; }
  }
  globalThis[KEY] = { finish };
}
