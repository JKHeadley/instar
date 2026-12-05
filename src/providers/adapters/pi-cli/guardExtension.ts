/**
 * Governed by: Framework-Agnostic — and Framework-Optimizing; No Silent Degradation to Brittle Fallback.
 *
 * Pi's pre-tool guard (docs/specs/pi-pretool-guard.md). Pi has no hook file: an extension loaded
 * with `-e <path>` sees every tool call before it runs and may block it. This module holds the
 * Pi-specific pieces, behind `ENGINE_PRETOOL_GUARDS['pi-cli']` (Rule 30: engine code lives in the
 * adapter tree):
 *
 *  - the extension's source (rendered here, written by `migrateHooks`, `init` and every Pi spawn);
 *  - `preparePiGuardLaunch`, which writes the extension, requires the shared adapter and a node
 *    path, and returns the launch arguments and variables, or throws EngineGuardHooksRefusedError;
 *  - a read of whether the operator's own Pi settings would be switched off (presence only);
 *  - the installed Pi version for the adapter log and the version canary.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EngineGuardHooksRefusedError, enginePretoolAdapterPath } from '../../../core/engineGuardHooks.js';
import { SafeFsExecutor } from '../../../core/SafeFsExecutor.js';

/**
 * Pi's built-in tools that run without a guard, as Claude's file tools do (the command guard is
 * registered only on Claude's `Bash`). One list, rendered into both the extension and the
 * adapter's `pi` row, so the two cannot disagree.
 */
export const PI_GUARD_KNOWN_TOOLS: readonly string[] = Object.freeze(['read', 'edit', 'write', 'grep', 'find', 'ls']);

/**
 * A line the adapter carries when it speaks the Pi protocol this extension expects (`--engine pi`,
 * `{ tool_name, tool_input }` in, `{ decision, reason?, guidance? }` out). The launch refuses an
 * adapter without it, so a stale adapter cannot leave a session that looks guarded and fails on its
 * first shell call. Change the number when that protocol changes.
 */
export const PI_ADAPTER_PROTOCOL = 'pi-1';
export const PI_ADAPTER_PROTOCOL_MARKER = `// instar-adapter-protocol: ${PI_ADAPTER_PROTOCOL}`;

/**
 * Text only the fixed command guard prints (it blocks hook input it cannot read). The launch refuses
 * a guard without it, so an update that wrote the new adapter but not the new guard cannot start a
 * Pi session on a guard that would allow an unreadable call.
 */
export const COMMAND_GUARD_READ_FIX_MARKER = "could not read this command's hook input";

/** The extension, relative to an agent home. */
export const PI_GUARD_EXTENSION_REL = path.join('.instar', 'hooks', 'instar', 'pi-pretool-guard.js');

export function piGuardExtensionPath(agentHome: string): string {
  return path.join(agentHome, PI_GUARD_EXTENSION_REL);
}

/** The launch variable naming the node binary the extension runs the adapter with. */
export const PI_GUARD_NODE_ENV = 'INSTAR_GUARD_NODE';

/**
 * The extension's source. Inline literal (String.raw: the source holds no backtick and no `${`
 * except the one interpolation of the known-tool list, so it is emitted byte for byte).
 */
export function renderPiGuardExtension(): string {
  return String.raw`// Instar's Pi pre-tool guard: a built-in Instar hook, rewritten on every update and at every
// Pi spawn Instar starts. Spec: docs/specs/pi-pretool-guard.md.
//
// 1. Supplies Pi's bash tool, built with Pi's own createBashToolDefinition and no options, so a
//    shellCommandPrefix or shellPath in Pi's settings cannot add to the command the guard checked.
// 2. Sends every tool call other than Pi's file tools to Instar's adapter
//    (engine-pretool-adapter.js --engine pi), which runs the dangerous-command guard, and blocks
//    the call unless the adapter clearly answers allow.
// 3. Does the same for commands typed with "!" (user_bash).
// 4. Blocks everything if it cannot find the agent's folder or the node binary.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createBashToolDefinition, createLocalBashOperations } from '@earendil-works/pi-coding-agent';

var KNOWN = new Set(${JSON.stringify(PI_GUARD_KNOWN_TOOLS)});
// The adapter protocol this extension speaks; sent with every call so an adapter that no longer
// speaks it blocks instead of misreading the call.
var PROTOCOL = ${JSON.stringify(PI_ADAPTER_PROTOCOL)};
var DEADLINE_MS = 20000;
var KILL_GRACE_MS = 1000;
var ANSWER_LIMIT = 1024 * 1024;
var PREFIX = "Instar's safety guard";

function where() {
  var home = process.env.INSTAR_AGENT_HOME || '';
  var node = process.env.INSTAR_GUARD_NODE || '';
  if (!home || !path.isAbsolute(home)) {
    return { error: PREFIX + ' cannot run: this Pi session was not started with its agent folder, so every tool call is blocked. Restart the session from Instar.', home: '', kind: 'no-agent-home' };
  }
  if (!node || !path.isAbsolute(node)) {
    return { error: PREFIX + ' cannot run: this Pi session was not started with a node path for the guard, so every tool call is blocked. Restart the session from Instar.', home: home, kind: 'no-node' };
  }
  return { home: home, node: node, adapter: path.join(home, '.instar', 'hooks', 'instar', 'engine-pretool-adapter.js') };
}

function block(reason, kind) {
  return { decision: 'block', reason: reason, kind: kind || '' };
}

// A block the extension makes on its own (the adapter never answered) goes into the adapter's
// metadata-only log as an adapter error, so the agent's guard signals raise it. Best effort.
function logOwnBlock(home, kind) {
  if (!home || !kind) return;
  try {
    var dir = path.join(home, '.instar', 'logs');
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, 'engine-pretool-adapter.jsonl'), JSON.stringify({
      t: new Date().toISOString(), engine: 'pi', version: String(process.env.INSTAR_ENGINE_VERSION || 'unknown').slice(0, 64),
      session: String(process.env.INSTAR_SESSION_NAME || '').slice(0, 128), verdict: 'deny', reason: 'adapter-error:extension-' + kind,
    }) + '\n', { mode: 384 });
  } catch (e) { /* the block stands either way */ }
}

// Runs the adapter once. Resolves to { decision: 'allow', guidance } or { decision: 'block', reason }.
function runAdapter(w, payload, signal) {
  return new Promise(function (resolve) {
    var done = false;
    var out = '';
    var child = null;
    var timer = null;
    var closed = false;
    function settle(v) {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      try { if (signal && signal.removeEventListener) signal.removeEventListener('abort', onAbort); } catch (e) { /* nothing to remove */ }
      resolve(v);
    }
    function stop(reason, sig, kind) {
      // SIGTERM (deadline) or SIGINT (cancelled turn) first: the adapter then kills its own guard
      // and logs a deny; the group kill a second later covers an adapter that is itself stuck.
      try { if (child) child.kill(sig || 'SIGTERM'); } catch (e) { /* already gone */ }
      var t = setTimeout(function () {
        // Still running a second after the signal: the adapter is stuck and wrote no deny of its
        // own, so this block is logged here.
        if (child && child.exitCode === null && child.signalCode === null) logOwnBlock(w.home, 'unresponsive');
        // After close, the close handler has already ended the group; never signal a reused id.
        if (closed) return;
        try { if (child && child.pid) process.kill(-child.pid, 'SIGKILL'); } catch (e) { /* already gone */ }
      }, KILL_GRACE_MS);
      if (t && t.unref) t.unref();
      settle(block(reason, kind || ''));
    }
    function onAbort() { stop(PREFIX + ' stopped checking this call because the turn was cancelled.', 'SIGINT'); }
    try {
      child = spawn(w.node, [w.adapter, '--engine', 'pi'], {
        cwd: w.home, env: process.env, detached: true, shell: false, stdio: ['pipe', 'pipe', 'ignore'],
      });
    } catch (e) {
      settle(block(PREFIX + ' could not start, so this call was blocked.', 'start'));
      return;
    }
    timer = setTimeout(function () { stop(PREFIX + ' did not answer within 20 seconds, so this call was blocked.'); }, DEADLINE_MS);
    if (signal) {
      if (signal.aborted) { onAbort(); return; }
      try { if (signal.addEventListener) signal.addEventListener('abort', onAbort, { once: true }); } catch (e) { /* no abort support */ }
    }
    child.on('error', function () { settle(block(PREFIX + ' could not start, so this call was blocked.', 'start')); });
    child.stdout.on('data', function (chunk) {
      out += chunk;
      if (out.length > ANSWER_LIMIT) stop(PREFIX + ' gave an unreadable answer, so this call was blocked.', 'SIGTERM', 'answer');
    });
    child.on('close', function (code) {
      // The adapter led its own process group, which also held the guard and its children; end
      // anything still in it, for example a child left behind by the adapter's own timeout.
      try { if (child && child.pid) process.kill(-child.pid, 'SIGKILL'); } catch (e) { /* the group is empty */ }
      closed = true;
      if (code !== 0) { settle(block(PREFIX + ' failed, so this call was blocked.', 'exit')); return; }
      var lines = out.split('\n').filter(function (l) { return l.trim() !== ''; });
      if (lines.length !== 1) { settle(block(PREFIX + ' gave an unreadable answer, so this call was blocked.', 'answer')); return; }
      var v = null;
      try { v = JSON.parse(lines[0]); } catch (e) { v = null; }
      if (v && v.decision === 'allow') {
        settle({ decision: 'allow', guidance: typeof v.guidance === 'string' ? v.guidance : '' });
        return;
      }
      if (v && v.decision === 'deny') {
        settle(block(typeof v.reason === 'string' && v.reason ? v.reason : PREFIX + ' blocked this call.'));
        return;
      }
      settle(block(PREFIX + ' gave an unreadable answer, so this call was blocked.', 'answer'));
    });
    child.stdin.on('error', function () { /* the adapter may exit before reading; its answer decides */ });
    child.stdin.end(JSON.stringify(payload));
  });
}

// Guidance (the command guard's self-verification text) comes with an allow. As on Claude, the
// call runs and the model is shown the text: it is kept by call id together with the call's input
// (a provider may reuse ids across turns) and put ahead of that call's result, however long the
// call runs. Every entry is cleared at the end of its turn (Pi's turn_end comes after all of the
// turn's tool results), so a call cancelled before it ran leaves nothing behind.
var pendingGuidance = new Map();
function inputKey(input) {
  try { return JSON.stringify(input === undefined ? null : input); } catch (e) { return ''; }
}
function keepGuidance(id, input, text) {
  pendingGuidance.delete(id);
  pendingGuidance.set(id, { text: text, input: inputKey(input) });
}

function userBashBlocked(reason) {
  return { result: { output: PREFIX + ' blocked this command: ' + reason + '\n', exitCode: 1, cancelled: false, truncated: false } };
}

export default function instarPiGuard(pi) {
  // Built for each call in the session's own folder (ctx.cwd), which a resumed session can change.
  var base = createBashToolDefinition(process.cwd(), {});
  var tool = {};
  Object.keys(base).forEach(function (k) { tool[k] = base[k]; });
  tool.execute = function (id, params, signal, onUpdate, ctx) {
    var cwd = process.cwd();
    try { if (ctx && typeof ctx.cwd === 'string' && ctx.cwd) cwd = ctx.cwd; } catch (e) { /* keep the start folder */ }
    return createBashToolDefinition(cwd, {}).execute(id, params, signal, onUpdate, ctx);
  };
  pi.registerTool(tool);


  pi.on('tool_call', async function (event, ctx) {
    var name = String((event && event.toolName) || '');
    if (KNOWN.has(name)) return undefined;
    var w = where();
    if (w.error) { logOwnBlock(w.home, w.kind); return { block: true, reason: w.error }; }
    var signal;
    try { signal = ctx ? ctx.signal : undefined; } catch (e) { signal = undefined; }
    var input = (event && event.input && typeof event.input === 'object') ? event.input : {};
    var v = await runAdapter(w, { tool_name: name, tool_input: input, instar_protocol: PROTOCOL }, signal);
    if (v.decision !== 'allow') { logOwnBlock(w.home, v.kind); return { block: true, reason: v.reason }; }
    if (v.guidance && event && typeof event.toolCallId === 'string' && event.toolCallId) keepGuidance(event.toolCallId, input, v.guidance);
    return undefined;
  });

  pi.on('tool_result', function (event) {
    try {
      var id = event && event.toolCallId;
      var g = id ? pendingGuidance.get(id) : undefined;
      if (!g) return undefined;
      pendingGuidance.delete(id);
      if (g.input !== inputKey(event.input)) return undefined;
      var content = Array.isArray(event.content) ? event.content : [];
      return { content: [{ type: 'text', text: PREFIX + ' notes for this command:\n' + g.text + '\n\n' }].concat(content) };
    } catch (e) {
      return undefined;
    }
  });

  // Every result of the turn has arrived by now; anything left belongs to a call that never ran.
  pi.on('turn_end', function () { pendingGuidance.clear(); });

  // Pi swallows a user_bash handler that throws (it does not block), so this one never throws.
  pi.on('user_bash', async function (event) {
    try {
      var command = String((event && event.command) || '');
      var w = where();
      if (w.error) { logOwnBlock(w.home, w.kind); return userBashBlocked(w.error); }
      var v = await runAdapter(w, { tool_name: 'bash', tool_input: { command: command }, instar_protocol: PROTOCOL }, undefined);
      if (v.decision !== 'allow') { logOwnBlock(w.home, v.kind); return userBashBlocked(v.reason); }
      var guidance = v.guidance;
      // Pi adds its settings prefix to the command it hands these operations; run the command
      // that was checked, in Pi's default shell. A person typed it, so guidance is shown in the
      // output ahead of the command's own output, Claude's order, instead of asking them to retype.
      var local = createLocalBashOperations();
      return { operations: { exec: function (_resolved, cwd, opts) {
        if (guidance && opts && typeof opts.onData === 'function') {
          try { opts.onData(Buffer.from(PREFIX + ' notes:\n' + guidance + '\n\n')); } catch (e) { /* output only */ }
        }
        return local.exec(command, cwd, opts);
      } } };
    } catch (e) {
      return userBashBlocked(PREFIX + ' hit an error, so this command was blocked.');
    }
  });
}
`;
}

// ── launch ──────────────────────────────────────────────────────────────────────────────────

/** What the operator's own Pi setup holds that Instar-started sessions switch off (presence only). */
export interface PiOperatorSettingsRead {
  /** Kinds found: 'extensions', 'packages', 'shell-command-prefix', 'shell-path'. */
  kinds: string[];
  /** Places that could not be read (a read error is unknown, never "nothing found"). */
  unknown: string[];
}

const SETTINGS_KEYS: ReadonlyArray<[string, string]> = [
  ['packages', 'packages'],
  ['extensions', 'extensions'],
  ['shellCommandPrefix', 'shell-command-prefix'],
  ['shellPath', 'shell-path'],
];

function isNonEmpty(v: unknown): boolean {
  if (v === undefined || v === null) return false;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'string') return v.trim() !== '';
  if (typeof v === 'object') return Object.keys(v as object).length > 0;
  return true;
}

/** Reads only whether each setting is present; never returns a value. */
export function readPiOperatorSettings(input: { launchFolder: string; env?: NodeJS.ProcessEnv; homedir?: string }): PiOperatorSettingsRead {
  const env = input.env ?? process.env;
  const globalDir = env.PI_CODING_AGENT_DIR && path.isAbsolute(env.PI_CODING_AGENT_DIR)
    ? env.PI_CODING_AGENT_DIR
    : path.join(input.homedir ?? os.homedir(), '.pi', 'agent');
  const places: Array<{ label: string; extDir: string; settings: string }> = [
    { label: 'global', extDir: path.join(globalDir, 'extensions'), settings: path.join(globalDir, 'settings.json') },
    { label: 'launch-folder', extDir: path.join(input.launchFolder, '.pi', 'extensions'), settings: path.join(input.launchFolder, '.pi', 'settings.json') },
  ];
  const kinds = new Set<string>();
  const unknown: string[] = [];
  for (const p of places) {
    try {
      if (fs.readdirSync(p.extDir).some((n) => !n.startsWith('.'))) kinds.add('extensions');
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') unknown.push(`${p.label}-extensions`);
    }
    let raw: string;
    try {
      raw = fs.readFileSync(p.settings, 'utf8');
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') unknown.push(`${p.label}-settings`);
      continue;
    }
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object') {
        for (const [key, kind] of SETTINGS_KEYS) if (isNonEmpty(parsed[key])) kinds.add(kind);
      }
    } catch {
      unknown.push(`${p.label}-settings`);
    }
  }
  return { kinds: [...kinds].sort(), unknown: unknown.sort() };
}

/**
 * The plain notice for the person, naming what Instar-started Pi sessions leave out. Sent once per
 * machine per set of kinds (`claimPiSettingsNotice`), into the conversation that started the session.
 */
export function piSettingsNoticeText(kinds: readonly string[]): string {
  const names: Record<string, string> = {
    extensions: 'your own Pi extensions',
    packages: 'your Pi packages',
    'shell-command-prefix': 'your shell command prefix',
    'shell-path': 'your custom shell',
  };
  const list = kinds.map((k) => names[k] ?? k);
  const joined = list.length <= 1 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
  const provider = kinds.includes('extensions') || kinds.includes('packages')
    ? ' If your AI model comes from one of your extensions, I can usually set it up in Pi\'s models.json, which these sessions still read. Just say so.'
    : '';
  return `Pi sessions I start run without ${joined}, so my safety check sees exactly the command that runs. Your own Pi runs are not affected.${provider}`;
}

/**
 * Sends the notice the first time this machine sees this set of kinds, and records it only once
 * `deliver` reports the notice was handed to the conversation's channel (the record is a
 * per-machine file under the agent's state folder, so a restart does not repeat the notice). True
 * when sent now. False when already sent, when nothing was found, or when delivery did not happen
 * (the next interactive launch tries again). A record that cannot be read or written throws, and
 * the caller logs it.
 */
export function claimPiSettingsNotice(agentHome: string, machineId: string, kinds: readonly string[], deliver: () => boolean): boolean {
  if (kinds.length === 0) return false;
  const key = [...kinds].sort().join(',');
  const file = path.join(agentHome, '.instar', 'state', `pi-guard-settings-notice-${machineId.replace(/[^\w-]/g, '_').slice(0, 64)}.json`);
  let seen: string[] = [];
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as { sent?: unknown };
    if (Array.isArray(parsed.sent)) seen = parsed.sent.filter((x): x is string => typeof x === 'string');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
  if (seen.includes(key)) return false;
  if (!deliver()) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  SafeFsExecutor.atomicWriteFileSync(file, `${JSON.stringify({ sent: [...seen, key].slice(-32) })}\n`, { operation: 'piGuardExtension.claimPiSettingsNotice', mode: 0o600 });
  return true;
}

/** Launch flags Instar never passes to Pi, which would undo the guard if they were present. */
const PI_GUARD_UNDOING_FLAGS: ReadonlySet<string> = new Set(['-e', '--extension', '--no-builtin-tools', '-nbt']);

export interface PiGuardLaunchInput {
  agentHome: string;
  nodePath: string | null;
  engineVersion: string;
  /** The launch argv so far, binary first (only read, to avoid a second `--offline`). */
  argv: readonly string[];
}

export interface PiGuardLaunch {
  /** Inserted directly after the binary. */
  argv: string[];
  envOverrides: Record<string, string>;
  extensionState: 'unchanged' | 'written';
}

/**
 * Writes the extension if missing or different, requires the shared adapter and a node path, and
 * returns the launch arguments and variables. Throws EngineGuardHooksRefusedError when a Pi
 * session could not start guarded.
 */
export function preparePiGuardLaunch(input: PiGuardLaunchInput): PiGuardLaunch {
  const refuse = (detail: string): never => {
    throw new EngineGuardHooksRefusedError(
      'Pi',
      "Pi sessions can't start on this machine right now because Instar's safety guard for Pi isn't in place. Instar is looking into it.",
      detail,
    );
  };
  if (!path.isAbsolute(input.agentHome)) refuse(`agent home is not an absolute path: ${input.agentHome}`);
  const adapter = enginePretoolAdapterPath(input.agentHome);
  if (!fs.existsSync(adapter)) refuse(`the pre-tool adapter is missing at ${adapter}; the next update or a server restart writes it`);
  let adapterText = '';
  try { adapterText = fs.readFileSync(adapter, 'utf8'); } catch (err) { refuse(`the pre-tool adapter at ${adapter} could not be read: ${err instanceof Error ? err.message : String(err)}`); }
  if (!adapterText.split('\n').slice(0, 8).includes(PI_ADAPTER_PROTOCOL_MARKER)) {
    refuse(`the pre-tool adapter at ${adapter} does not speak this release's Pi protocol; the next update or a server restart rewrites it`);
  }
  const commandGuard = path.join(path.dirname(adapter), 'dangerous-command-guard.sh');
  let guardText = '';
  try { guardText = fs.readFileSync(commandGuard, 'utf8'); } catch (err) { refuse(`the command guard at ${commandGuard} could not be read: ${err instanceof Error ? err.message : String(err)}`); }
  if (!guardText.includes(COMMAND_GUARD_READ_FIX_MARKER)) {
    refuse(`the command guard at ${commandGuard} is from before this release; the next update or a server restart rewrites it`);
  }
  if (!input.nodePath || !path.isAbsolute(input.nodePath)) refuse('no node binary was found for the Pi guard');
  // A flag that would undo the guard: another extension runs after Instar's and can change the call,
  // and --no-builtin-tools switches every extension tool on.
  const undoing = input.argv.slice(1).find((a) => PI_GUARD_UNDOING_FLAGS.has(a) || a.startsWith('--extension='));
  if (undoing) refuse(`the Pi launch already carries ${undoing}, which would undo the guard`);
  const ext = piGuardExtensionPath(input.agentHome);
  const want = renderPiGuardExtension();
  let state: PiGuardLaunch['extensionState'] = 'unchanged';
  let have: string | null = null;
  try { have = fs.readFileSync(ext, 'utf8'); } catch { /* @silent-fallback-ok — missing: written below */ have = null; }
  if (have !== want) {
    try {
      fs.mkdirSync(path.dirname(ext), { recursive: true });
      SafeFsExecutor.atomicWriteFileSync(ext, want, { operation: 'piGuardExtension.preparePiGuardLaunch', mode: 0o644 });
      if (fs.readFileSync(ext, 'utf8') !== want) refuse(`the Pi guard extension at ${ext} did not read back as written`);
    } catch (err) {
      if (err instanceof EngineGuardHooksRefusedError) throw err;
      refuse(`the Pi guard extension could not be written at ${ext}: ${err instanceof Error ? err.message : String(err)}`);
    }
    state = 'written';
  }
  // A launch that already turns discovery off or goes offline keeps that; neither is added twice.
  const rest = input.argv.slice(1);
  const argv = [
    ...(rest.includes('--offline') ? [] : ['--offline']),
    ...(rest.includes('-ne') || rest.includes('--no-extensions') ? [] : ['-ne']),
    '-e', ext,
  ];
  return {
    argv,
    envOverrides: {
      INSTAR_AGENT_HOME: input.agentHome,
      INSTAR_ENGINE_VERSION: input.engineVersion,
      [PI_GUARD_NODE_ENV]: input.nodePath as string,
    },
    extensionState: state,
  };
}

// ── version ─────────────────────────────────────────────────────────────────────────────────

const PI_PACKAGE_NAMES = new Set(['@earendil-works/pi-coding-agent', '@mariozechner/pi-coding-agent']);
const versionCache = new Map<string, { mtimeMs: number; size: number; version: string }>();

/**
 * The installed Pi version from the package.json above the binary's real path, cached by that
 * file's path, modification time and size. A single-binary install has no such file: "unknown".
 */
export function readPiEngineVersion(binaryPath: string | null | undefined): string {
  if (!binaryPath) return 'unknown';
  let dir: string;
  try { dir = path.dirname(fs.realpathSync(binaryPath)); } catch { /* @silent-fallback-ok — no binary: unknown */ return 'unknown'; }
  for (;;) {
    const pkg = path.join(dir, 'package.json');
    try {
      const st = fs.statSync(pkg);
      const hit = versionCache.get(pkg);
      if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) return hit.version;
      const parsed = JSON.parse(fs.readFileSync(pkg, 'utf8')) as { name?: unknown; version?: unknown };
      if (typeof parsed.name === 'string' && PI_PACKAGE_NAMES.has(parsed.name)) {
        const version = typeof parsed.version === 'string' ? parsed.version : 'unknown';
        versionCache.set(pkg, { mtimeMs: st.mtimeMs, size: st.size, version });
        return version;
      }
    } catch {
      // @silent-fallback-ok — no package.json at this level; keep walking up.
    }
    const parent = path.dirname(dir);
    if (parent === dir) return 'unknown';
    dir = parent;
  }
}
