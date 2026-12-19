/**
 * Governed by: Framework-Agnostic — and Framework-Optimizing; No Silent Degradation to Brittle Fallback.
 *
 * Instar's pre-tool guard hook for Gemini CLI interactive sessions
 * (docs/specs/engine-guard-hooks-agy-gemini.md §2.3, §2.4).
 *
 * Gemini interactive sessions launch with `--yolo`. Instar writes one path-free hook into the
 * launch folder's PROJECT settings file (`<folder>/.gemini/settings.json`) and, before every such
 * launch, checks that the merged settings Gemini would load would really run that hook. Facts
 * from the installed Gemini CLI 0.72.0 package that decide whether the hook loads at all:
 *
 *  - settings hooks register only in a trusted folder; trust resolves FIRST from
 *    `GEMINI_CLI_TRUST_WORKSPACE` (`checkPathTrust`), so every guarded launch sets it to true,
 *    unless the operator explicitly chose not to trust (then the launch is refused);
 *  - `hooksConfig.enabled` defaults to true; `hooksConfig.disabled` is united across layers and
 *    matched by `name || command`;
 *  - a system settings file loads only when it and every folder above it are root-owned and not
 *    group/other writable; the project layer has no such rule;
 *  - every settings string is expanded (`$NAME`, `${NAME}`, `${NAME:-default}`) at load, after a
 *    `.env` file is loaded into the environment for names not already set;
 *  - hooks run with Gemini's environment redaction applied, which never removes a `GEMINI_CLI_`
 *    name; a hook's own `env` field is merged over the launch environment last.
 *
 * So the hook object carries no `env`, no path and no `$NAME` text: the command reads its
 * variables at run time with `"$(printenv NAME)"`, which Gemini's expansion does not match, and the
 * launch sets them with the `GEMINI_CLI_` prefix. Instar writes ONLY this project file (and the
 * repository's local `info/exclude`); never the user, system or system-defaults settings, the
 * trusted-folders file or the trusted-hooks file.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ENGINE_GUARD_HOOK_NAME,
  EngineGuardHooksRefusedError,
  enginePretoolAdapterPath,
  isExecutableFile,
  recordEngineGuardWrite,
} from '../../../core/engineGuardHooks.js';
import { SafeFsExecutor } from '../../../core/SafeFsExecutor.js';
import { SafeGitExecutor } from '../../../core/SafeGitExecutor.js';

const ENGINE_LABEL = 'Gemini CLI';

/** Gemini hook timeout in milliseconds (under Gemini's 60000 ms default; the adapter finishes within 25 s). */
export const GEMINI_GUARD_HOOK_TIMEOUT_MS = 30_000;

/** The launch variables the hook reads at run time. The `GEMINI_CLI_` prefix keeps them beyond redaction. */
export const GEMINI_GUARD_LAUNCH_VARS = Object.freeze({
  trust: 'GEMINI_CLI_TRUST_WORKSPACE',
  node: 'GEMINI_CLI_INSTAR_NODE',
  adapter: 'GEMINI_CLI_INSTAR_ADAPTER',
  projectDir: 'GEMINI_CLI_INSTAR_PROJECT_DIR',
  version: 'GEMINI_CLI_INSTAR_ENGINE_VERSION',
});
const HOOK_READ_VARS = [GEMINI_GUARD_LAUNCH_VARS.node, GEMINI_GUARD_LAUNCH_VARS.adapter, GEMINI_GUARD_LAUNCH_VARS.projectDir, GEMINI_GUARD_LAUNCH_VARS.version];

/**
 * The fixed hook command. An empty adapter variable (a hand-started or headless run) exits 0
 * with no output: today's behaviour for runs outside this change. Otherwise it runs the adapter
 * with the launch's node, and exits 2 (a Gemini block) if that fails.
 */
export const GEMINI_GUARD_HOOK_COMMAND =
  `[ -z "$(printenv ${GEMINI_GUARD_LAUNCH_VARS.adapter})" ] && exit 0; ` +
  `"$(printenv ${GEMINI_GUARD_LAUNCH_VARS.node})" "$(printenv ${GEMINI_GUARD_LAUNCH_VARS.adapter})" --engine gemini || exit 2`;

export interface GeminiGuardHook {
  type: 'command';
  name: string;
  command: string;
  timeout: number;
}

export function renderGeminiGuardHook(): GeminiGuardHook {
  return { type: 'command', name: ENGINE_GUARD_HOOK_NAME, command: GEMINI_GUARD_HOOK_COMMAND, timeout: GEMINI_GUARD_HOOK_TIMEOUT_MS };
}

export function renderGeminiGuardGroup(): { matcher: string; hooks: GeminiGuardHook[] } {
  return { matcher: '.*', hooks: [renderGeminiGuardHook()] };
}

export function geminiProjectSettingsPath(folder: string): string {
  return path.join(folder, '.gemini', 'settings.json');
}

// ── JSON helpers ─────────────────────────────────────────────────────────────────────────────

/** Remove // and /* *\/ comments outside strings (Gemini reads settings with comments stripped). */
export function stripJsonComments(text: string): string {
  let out = '';
  let i = 0;
  let inStr = false;
  while (i < text.length) {
    const c = text[i];
    const n = text[i + 1];
    if (inStr) {
      out += c;
      if (c === '\\') { out += n ?? ''; i += 2; continue; }
      if (c === '"') inStr = false;
      i += 1;
      continue;
    }
    if (c === '"') { inStr = true; out += c; i += 1; continue; }
    if (c === '/' && n === '/') { while (i < text.length && text[i] !== '\n') i += 1; continue; }
    if (c === '/' && n === '*') { i += 2; while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i += 1; i += 2; continue; }
    out += c;
    i += 1;
  }
  return out;
}

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

function parseSettings(text: string): Record<string, Json> | null {
  try {
    const v = JSON.parse(stripJsonComments(text)) as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, Json>) : null;
  } catch {
    // @silent-fallback-ok — null = unparsable, which every caller treats as a refusal.
    return null;
  }
}

function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') {
    const keys = Object.keys(v as Record<string, unknown>).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
}

function isObj(v: unknown): v is Record<string, Json> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function isInstarHook(h: unknown): boolean {
  return isObj(h) && h.name === ENGINE_GUARD_HOOK_NAME;
}

// ── project settings: merge-safe rendering ───────────────────────────────────────────────────

export type GeminiProjectPlan =
  | { ok: true; next: Record<string, Json>; text: string; changed: boolean }
  | { ok: false; reason: 'unparsable' };

/**
 * The project settings Instar would leave in a folder, merged with what is there (spec §2.3
 * "Merge-safe"): only Instar's own BeforeTool group is written; other keys and groups are kept.
 * An Instar hook found in a group an operator extended is moved into a group of its own and the
 * operator's hooks stay. An `instar-guards` entry in `hooksConfig.disabled` is left as set.
 */
export function planGeminiProjectSettings(currentText: string | null): GeminiProjectPlan {
  const current = currentText === null || currentText.trim() === '' ? {} : parseSettings(currentText);
  if (current === null) return { ok: false, reason: 'unparsable' };
  const hooks = isObj(current.hooks) ? current.hooks : {};
  const groups = Array.isArray(hooks.BeforeTool) ? hooks.BeforeTool : [];
  const canonicalGroup = renderGeminiGuardGroup() as unknown as Json;
  const kept: Json[] = [];
  let insertAt = -1;
  for (const g of groups) {
    if (!isObj(g) || !Array.isArray(g.hooks) || !g.hooks.some(isInstarHook)) { kept.push(g); continue; }
    if (insertAt < 0) insertAt = kept.length;
    const others = g.hooks.filter((h) => !isInstarHook(h));
    if (others.length) kept.push({ ...g, hooks: others });
  }
  if (insertAt < 0) insertAt = kept.length;
  kept.splice(insertAt, 0, canonicalGroup);
  const next: Record<string, Json> = { ...current, hooks: { ...hooks, BeforeTool: kept } };
  const changed = currentText === null || canonical(next) !== canonical(current);
  return { ok: true, next, text: `${JSON.stringify(next, null, 2)}\n`, changed };
}

/**
 * The project settings with Instar's hook removed (the N+1 rollback step, spec §5): every other
 * key, group and hook is kept; a group left with no hooks is dropped, and an emptied BeforeTool
 * list or hooks object is removed. `changed` false when no Instar hook was present.
 */
export function planGeminiProjectSettingsRemoval(currentText: string | null): GeminiProjectPlan {
  if (currentText === null || currentText.trim() === '') return { ok: true, next: {}, text: currentText ?? '', changed: false };
  const current = parseSettings(currentText);
  if (current === null) return { ok: false, reason: 'unparsable' };
  if (!isObj(current.hooks) || !Array.isArray(current.hooks.BeforeTool)) return { ok: true, next: current, text: currentText, changed: false };
  let removed = false;
  const kept: Json[] = [];
  for (const g of current.hooks.BeforeTool) {
    if (!isObj(g) || !Array.isArray(g.hooks) || !g.hooks.some(isInstarHook)) { kept.push(g); continue; }
    removed = true;
    const others = g.hooks.filter((h) => !isInstarHook(h));
    if (others.length) kept.push({ ...g, hooks: others });
  }
  if (!removed) return { ok: true, next: current, text: currentText, changed: false };
  const hooks: Record<string, Json> = { ...current.hooks };
  if (kept.length) hooks.BeforeTool = kept; else delete hooks.BeforeTool;
  const next: Record<string, Json> = { ...current };
  if (Object.keys(hooks).length) next.hooks = hooks; else delete next.hooks;
  return { ok: true, next, text: `${JSON.stringify(next, null, 2)}\n`, changed: true };
}

// ── git helpers (read-only) ──────────────────────────────────────────────────────────────────

function gitRead(cwd: string, args: string[], operation: string): string | null {
  try {
    return SafeGitExecutor.readSync(args, { cwd, operation, sourceTreeReadOk: true, timeout: 10_000 }).trim();
  } catch {
    // @silent-fallback-ok — not a repository (or git unavailable): the caller treats it as "no repository".
    return null;
  }
}

function realOrSelf(p: string): string {
  try { return fs.realpathSync(p); } catch { /* @silent-fallback-ok — unresolved path compared as given */ return path.resolve(p); }
}

function isInside(child: string, parent: string): boolean {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/** The repository's shared git folder (`--git-common-dir`), absolute, or null outside a repository. */
export function gitCommonDir(folder: string): string | null {
  const out = gitRead(folder, ['rev-parse', '--path-format=absolute', '--git-common-dir'], 'geminiGuardHooks:common-dir');
  return out ? realOrSelf(out) : null;
}

// ── launch folder decision (spec §2.3) ───────────────────────────────────────────────────────

export interface GeminiFolderDecision {
  cwd: string;
  redirected: boolean;
  /** The resume reference is dropped: Gemini keys resumable chats by project folder. */
  dropResume: boolean;
  notice?: string;
}

export const GEMINI_FOLDER_REDIRECT_NOTICE =
  'This conversation was set to work in a folder outside my own project, so I started a fresh Gemini session in my project folder instead. Earlier messages are carried over as context.';

/**
 * Instar guards (and so trusts and writes) only a folder that is the agent home, inside it, or a
 * worktree of the agent home's repository. Any other folder launches in the agent home as a fresh
 * session (the resume reference is dropped) and the conversation is told once.
 */
export function decideGeminiLaunchFolder(input: { agentHome: string; requestedCwd?: string; resumeSessionId?: string }): GeminiFolderDecision {
  const home = realOrSelf(input.agentHome);
  const requested = input.requestedCwd ? realOrSelf(input.requestedCwd) : home;
  if (isInside(requested, home)) return { cwd: input.requestedCwd ?? input.agentHome, redirected: false, dropResume: false };
  const homeCommon = gitCommonDir(home);
  if (homeCommon && fs.existsSync(requested) && gitCommonDir(requested) === homeCommon) {
    return { cwd: input.requestedCwd as string, redirected: false, dropResume: false };
  }
  return { cwd: input.agentHome, redirected: true, dropResume: !!input.resumeSessionId, notice: GEMINI_FOLDER_REDIRECT_NOTICE };
}

// ── installer (spec §2.3 "Written by a new installGeminiHooks(folder)") ─────────────────────

export interface GeminiInstallOutcome {
  state: 'unchanged' | 'written';
  path: string;
  /** The repository already tracks the settings file and Instar changed it: true on the first write per folder only. */
  trackedFileChanged: boolean;
  /** Set when the rollback record could not be written (the caller reports it). */
  recordError?: string;
}

function refused(detail: string, plain?: string): EngineGuardHooksRefusedError {
  return new EngineGuardHooksRefusedError(
    ENGINE_LABEL,
    plain ?? 'This Gemini session could not start because its safety checks could not be set up on this machine. The agent has been told and is fixing it.',
    detail,
  );
}

function readTextOrNull(file: string): string | null {
  try { return fs.readFileSync(file, 'utf8'); } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
}

/** Add the project settings file to the repository's shared info/exclude once (never .gitignore). */
function excludeFromCommits(folder: string): { tracked: boolean } {
  const common = gitCommonDir(folder);
  if (!common) return { tracked: false };
  const top = gitRead(folder, ['rev-parse', '--show-toplevel'], 'geminiGuardHooks:toplevel');
  if (!top) return { tracked: false };
  const rel = path.relative(realOrSelf(top), geminiProjectSettingsPath(realOrSelf(folder))).split(path.sep).join('/');
  const tracked = !!gitRead(folder, ['ls-files', '--', '.gemini/settings.json'], 'geminiGuardHooks:tracked');
  const excludeFile = path.join(common, 'info', 'exclude');
  const line = `/${rel}`;
  let text = '';
  try { text = fs.readFileSync(excludeFile, 'utf8'); } catch { /* @silent-fallback-ok — no exclude file yet */ text = ''; }
  if (!text.split('\n').some((l) => l.trim() === line)) {
    fs.mkdirSync(path.dirname(excludeFile), { recursive: true });
    fs.appendFileSync(excludeFile, `${text === '' || text.endsWith('\n') ? '' : '\n'}# Instar pre-tool guard hook (machine-local)\n${line}\n`);
  }
  return { tracked };
}

/**
 * Write Instar's hook into a folder's project settings (atomic; skipped when it already
 * matches), re-read and compare, keep it out of commits, and list the folder in this machine's
 * rollback record. Throws EngineGuardHooksRefusedError when the file cannot be read as settings
 * or the re-read differs.
 */
export function installGeminiHooks(folder: string, opts: { agentHome: string; machineId: string }): GeminiInstallOutcome {
  const file = geminiProjectSettingsPath(folder);
  const plan = planGeminiProjectSettings(readTextOrNull(file));
  if (!plan.ok) throw refused(`${file} cannot be read as settings`);
  let state: 'unchanged' | 'written' = 'unchanged';
  if (plan.changed) {
    SafeFsExecutor.atomicWriteFileSync(file, plan.text, { operation: 'geminiGuardHooks.installGeminiHooks', mode: 0o644 });
    state = 'written';
    const after = planGeminiProjectSettings(readTextOrNull(file));
    if (!after.ok || after.changed) throw refused(`${file} still differs from Instar's rendering after the write`);
  }
  let tracked = false;
  try { tracked = excludeFromCommits(folder).tracked; } catch { /* @silent-fallback-ok — the exclude line is housekeeping; the hook is written */ tracked = false; }
  const rec = recordEngineGuardWrite(opts.agentHome, opts.machineId, { kind: 'gemini-folder', path: folder });
  // Reported once per folder (spec §2.3): only on the write that first lists the folder in this
  // machine's record (or when the record could not be read, so it is never silently lost).
  const firstForFolder = rec.recorded || !!rec.error;
  return { state, path: file, trackedFileChanged: tracked && state === 'written' && firstForFolder, ...(rec.error ? { recordError: rec.error } : {}) };
}

// ── settings layers and the launch check (spec §2.4) ─────────────────────────────────────────

export type GeminiLayerName = 'system-defaults' | 'user' | 'project' | 'system';

export interface GeminiLayerPaths {
  systemDefaults: string;
  user: string;
  project: string;
  system: string;
  trustedFolders: string;
  geminiHome: string;
}

export type EnvLookup = (name: string) => string | undefined;

/** The paths the launched Gemini process will use, from the launch's variables, else the defaults. */
export function geminiLayerPaths(folder: string, lookup: EnvLookup, platform: NodeJS.Platform = process.platform, homedir: string = os.homedir()): GeminiLayerPaths {
  const geminiHome = lookup('GEMINI_CLI_HOME') || homedir;
  const systemDefault = platform === 'darwin'
    ? '/Library/Application Support/GeminiCli/settings.json'
    : platform === 'win32' ? 'C:\\ProgramData\\gemini-cli\\settings.json' : '/etc/gemini-cli/settings.json';
  const system = lookup('GEMINI_CLI_SYSTEM_SETTINGS_PATH') || systemDefault;
  return {
    systemDefaults: lookup('GEMINI_CLI_SYSTEM_DEFAULTS_PATH') || path.join(path.dirname(system), 'system-defaults.json'),
    user: path.join(geminiHome, '.gemini', 'settings.json'),
    project: geminiProjectSettingsPath(folder),
    system,
    trustedFolders: lookup('GEMINI_CLI_TRUSTED_FOLDERS_PATH') || path.join(geminiHome, '.gemini', 'trustedFolders.json'),
    geminiHome,
  };
}

/** Gemini's root-ownership rule for the system layers: the file and every folder above it. */
export function systemFileIsSecure(file: string): boolean {
  if (process.platform === 'win32') return true;
  try {
    let p = path.resolve(file);
    for (;;) {
      const st = fs.statSync(p);
      if (st.uid !== 0 || (st.mode & 0o022) !== 0) return false;
      const parent = path.dirname(p);
      if (parent === p) return true;
      p = parent;
    }
  } catch {
    // @silent-fallback-ok — a file that cannot be checked is not loaded by Gemini either.
    return false;
  }
}

/** Gemini's settings-string expansion: `$NAME`, `${NAME}`, `${NAME:-default}`; unresolved stays as is. */
export function expandGeminiString(value: string, env: Record<string, string | undefined>): { value: string; unresolved: string[] } {
  const unresolved: string[] = [];
  const out = value.replace(/\$(?:(\w+)|{([^}]+?)(?::-([^}]*))?})/g, (match, n1: string | undefined, n2: string | undefined, def: string | undefined) => {
    const name = n1 || n2 || '';
    if (!name) return match;
    const val = env[name];
    if (val !== undefined && (val !== '' || def === undefined)) return val;
    if (def !== undefined) return def;
    unresolved.push(name);
    return match;
  });
  return { value: out, unresolved };
}

function expandDeep(v: Json, env: Record<string, string | undefined>, unresolved: string[]): Json {
  if (typeof v === 'string') { const r = expandGeminiString(v, env); unresolved.push(...r.unresolved); return r.value; }
  if (Array.isArray(v)) return v.map((x) => expandDeep(x, env, unresolved));
  if (isObj(v)) { const o: Record<string, Json> = {}; for (const [k, x] of Object.entries(v)) o[k] = expandDeep(x, env, unresolved); return o; }
  return v;
}

/** A small dotenv reader (KEY=VALUE, optional `export`, quotes, # comments). */
export function parseDotenv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const m = raw.match(/^\s*(?:export\s+)?([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (!m) continue;
    let v = (m[2] ?? '').trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    else { const hash = v.indexOf(' #'); if (hash >= 0) v = v.slice(0, hash).trim(); }
    out[m[1]] = v;
  }
  return out;
}

/** The `.env` file Gemini would load for a trusted folder (`findEnvFile`), or null. */
export function findGeminiEnvFile(folder: string, geminiHome: string, ignoreLocalEnv: boolean): string | null {
  let dir = path.resolve(folder);
  for (;;) {
    const g = path.join(dir, '.gemini', '.env');
    if (fs.existsSync(g)) return g;
    const e = path.join(dir, '.env');
    if (fs.existsSync(e) && (!ignoreLocalEnv || dir === geminiHome)) return e;
    const parent = path.dirname(dir);
    if (parent === dir) {
      const hg = path.join(geminiHome, '.gemini', '.env');
      if (fs.existsSync(hg)) return hg;
      const he = path.join(geminiHome, '.env');
      return fs.existsSync(he) ? he : null;
    }
    dir = parent;
  }
}

const DEFAULT_EXCLUDED_ENV_VARS = ['DEBUG', 'DEBUG_MODE'];

interface LoadedLayer { name: GeminiLayerName; file: string; settings: Record<string, Json> }

function getPath(o: Record<string, Json> | undefined, keys: string[]): Json | undefined {
  let cur: Json | undefined = o;
  for (const k of keys) { if (!isObj(cur)) return undefined; cur = cur[k]; }
  return cur;
}

/** Longest-match trusted-folders rule for a folder: DO_NOT_TRUST covering it is an explicit choice. */
function trustRuleFor(folder: string, trustedFoldersFile: string): string | null {
  let text: string | null = null;
  try { text = readTextOrNull(trustedFoldersFile); } catch { /* @silent-fallback-ok — unreadable: no explicit rule known */ return null; }
  if (text === null) return null;
  const rules = parseSettings(text);
  if (!rules) return null;
  const loc = realOrSelf(folder);
  let best: { len: number; level: string } | null = null;
  for (const [rulePath, level] of Object.entries(rules)) {
    if (typeof level !== 'string') continue;
    const eff = realOrSelf(level === 'TRUST_PARENT' ? path.dirname(rulePath) : rulePath);
    if (isInside(loc, eff) && (!best || rulePath.length > best.len)) best = { len: rulePath.length, level };
  }
  return best ? best.level : null;
}

export interface GeminiLaunchCheckInput {
  /** The launch folder, after the folder decision. */
  folder: string;
  agentHome: string;
  machineId: string;
  nodePath: string | null;
  engineVersion: string;
  /** The launch's own -e values (spec: these win), then the tmux server's global environment. */
  launchEnv: Record<string, string | undefined>;
  tmuxGlobalEnv: ReadonlyMap<string, string> | null;
  /** Whether the installed Gemini never redacts a `GEMINI_CLI_` name (true on proven versions). */
  redactionExemptsGeminiCliPrefix: boolean;
  platform?: NodeJS.Platform;
  homedir?: string;
  isSecureSystemFile?: (file: string) => boolean;
  isExecutable?: (p: string) => boolean;
}

export interface GeminiLaunchCheckResult {
  envOverrides: Record<string, string>;
  install: GeminiInstallOutcome;
}

function settingRefusal(file: string, setting: string): EngineGuardHooksRefusedError {
  return refused(
    `${file}: ${setting}`,
    `This Gemini session could not start: the setting "${setting}" in ${file} would stop Instar's safety checks from running, and a Gemini session without them is not started. Gemini stays off on this machine until that setting changes; other engines are unaffected.`,
  );
}

/**
 * The launch check before a `--yolo` launch (spec §2.4). Reads the four settings layers at the
 * paths the launched process will use, computes the project file Instar would write and the
 * merged result Gemini would load with it (expansion included), and refuses — writing nothing —
 * when that result would not run Instar's hook exactly as rendered. Otherwise writes the project
 * file (skipped when it already matches) and returns the launch variables.
 */
export function checkGeminiLaunch(input: GeminiLaunchCheckInput): GeminiLaunchCheckResult {
  const tmuxEnv = input.tmuxGlobalEnv;
  const lookup: EnvLookup = (n) => (input.launchEnv[n] !== undefined ? input.launchEnv[n] : tmuxEnv?.get(n));
  const secure = input.isSecureSystemFile ?? systemFileIsSecure;
  const isExec = input.isExecutable ?? isExecutableFile;

  // An explicit operator choice not to trust is never overridden.
  if (lookup('GEMINI_RESTRICTED_MODE') === 'true') throw settingRefusal('the launch environment', 'GEMINI_RESTRICTED_MODE=true');
  if (lookup('GEMINI_CLI_TRUST_WORKSPACE') === 'false') throw settingRefusal('the launch environment', 'GEMINI_CLI_TRUST_WORKSPACE=false');

  const paths = geminiLayerPaths(input.folder, lookup, input.platform, input.homedir);
  if (trustRuleFor(input.folder, paths.trustedFolders) === 'DO_NOT_TRUST') {
    throw settingRefusal(paths.trustedFolders, `DO_NOT_TRUST for ${input.folder}`);
  }

  const adapter = enginePretoolAdapterPath(input.agentHome);
  const envOverrides: Record<string, string> = {
    [GEMINI_GUARD_LAUNCH_VARS.trust]: 'true',
    [GEMINI_GUARD_LAUNCH_VARS.node]: input.nodePath ?? '',
    [GEMINI_GUARD_LAUNCH_VARS.adapter]: adapter,
    [GEMINI_GUARD_LAUNCH_VARS.projectDir]: input.agentHome,
    [GEMINI_GUARD_LAUNCH_VARS.version]: input.engineVersion || 'unknown',
  };

  // Load the layers (an absent layer counts as Gemini's default).
  const loaded: LoadedLayer[] = [];
  const order: Array<{ name: GeminiLayerName; file: string; system: boolean }> = [
    { name: 'system-defaults', file: paths.systemDefaults, system: true },
    { name: 'user', file: paths.user, system: false },
    { name: 'project', file: paths.project, system: false },
    { name: 'system', file: paths.system, system: true },
  ];
  let projectPlan: GeminiProjectPlan | null = null;
  for (const layer of order) {
    let text: string | null;
    try { text = readTextOrNull(layer.file); } catch (err) {
      throw refused(`${layer.file} cannot be read: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (layer.name === 'project') {
      projectPlan = planGeminiProjectSettings(text);
      if (!projectPlan.ok) throw refused(`${layer.file} cannot be read as settings`);
      loaded.push({ name: 'project', file: layer.file, settings: projectPlan.next });
      continue;
    }
    if (text === null) continue;
    if (layer.system && !secure(layer.file)) continue; // Gemini ignores it too
    const parsed = parseSettings(text);
    if (!parsed) throw refused(`${layer.file} cannot be read as settings`);
    loaded.push({ name: layer.name, file: layer.file, settings: parsed });
  }

  // The environment Gemini expands with: the launch environment, then the .env file it would load.
  const expandEnv: Record<string, string | undefined> = {};
  if (tmuxEnv) for (const [k, v] of tmuxEnv) expandEnv[k] = v;
  for (const [k, v] of Object.entries(input.launchEnv)) if (v !== undefined) expandEnv[k] = v;
  Object.assign(expandEnv, envOverrides);
  const lastDefined = (keys: string[]): Json | undefined => {
    let v: Json | undefined;
    for (const l of loaded) { const x = getPath(l.settings, keys); if (x !== undefined) v = x; }
    return v;
  };
  const ignoreLocalEnv = lastDefined(['advanced', 'ignoreLocalEnv']) === true;
  const envFile = findGeminiEnvFile(input.folder, paths.geminiHome, ignoreLocalEnv);
  let envUnreadable = false;
  if (envFile) {
    try {
      const parsed = parseDotenv(fs.readFileSync(envFile, 'utf8'));
      const excludedSetting = lastDefined(['advanced', 'excludedEnvVars']);
      const excluded = Array.isArray(excludedSetting) ? excludedSetting.filter((x): x is string => typeof x === 'string') : DEFAULT_EXCLUDED_ENV_VARS;
      const isProjectEnv = !envFile.includes(`${path.sep}.gemini${path.sep}`);
      for (const [k, v] of Object.entries(parsed)) {
        if (isProjectEnv && excluded.includes(k)) continue;
        if (expandEnv[k] === undefined) expandEnv[k] = v;
      }
    } catch {
      // @silent-fallback-ok — recorded: an unresolved hook-related reference then refuses below.
      envUnreadable = true;
    }
  }

  const expanded = loaded.map((l) => {
    const unresolved: string[] = [];
    const hooksPart = expandDeep({ hooks: l.settings.hooks ?? null, hooksConfig: l.settings.hooksConfig ?? null } as Json, expandEnv, unresolved) as Record<string, Json>;
    const settings = { ...l.settings, hooks: hooksPart.hooks, hooksConfig: hooksPart.hooksConfig } as Record<string, Json>;
    return { ...l, settings, unresolved };
  });
  for (const l of expanded) {
    if (envUnreadable && l.unresolved.length) {
      throw settingRefusal(l.file, `a hook setting refers to ${l.unresolved[0]}, which comes from an unreadable .env file (${envFile})`);
    }
  }

  // hooksConfig.enabled: the last loaded layer that sets it wins.
  let enabledFrom: string | null = null;
  let enabled: Json | undefined;
  for (const l of expanded) { const v = getPath(l.settings, ['hooksConfig', 'enabled']); if (v !== undefined) { enabled = v; enabledFrom = l.file; } }
  if (enabled === false) throw settingRefusal(enabledFrom as string, 'hooksConfig.enabled: false');

  // hooksConfig.disabled is united across layers and matched by name || command.
  for (const l of expanded) {
    const disabled = getPath(l.settings, ['hooksConfig', 'disabled']);
    if (Array.isArray(disabled) && disabled.some((d) => d === ENGINE_GUARD_HOOK_NAME || d === GEMINI_GUARD_HOOK_COMMAND)) {
      throw settingRefusal(l.file, `hooksConfig.disabled contains ${ENGINE_GUARD_HOOK_NAME}`);
    }
  }

  // A twin (same name and command) elsewhere could be run in Instar's place by first-seen dedup.
  for (const l of expanded) {
    const events = isObj(l.settings.hooks) ? l.settings.hooks : {};
    for (const [event, groups] of Object.entries(events)) {
      if (!Array.isArray(groups)) continue;
      groups.forEach((g, gi) => {
        if (!isObj(g) || !Array.isArray(g.hooks)) return;
        const isOurs = l.name === 'project' && event === 'BeforeTool' && canonical(g) === canonical(renderGeminiGuardGroup());
        if (isOurs) return;
        for (const h of g.hooks) {
          if (isObj(h) && h.name === ENGINE_GUARD_HOOK_NAME && h.command === GEMINI_GUARD_HOOK_COMMAND) {
            throw settingRefusal(l.file, `a second ${ENGINE_GUARD_HOOK_NAME} hook (hooks.${event}[${gi}])`);
          }
        }
      });
    }
  }

  // Redaction: Gemini never redacts a GEMINI_CLI_ name on proven versions; elsewhere a layer
  // that turns redaction on, or blocks a launch variable by name, could remove what the hook needs.
  if (!input.redactionExemptsGeminiCliPrefix) {
    for (const l of loaded) {
      const red = getPath(l.settings, ['security', 'environmentVariableRedaction']);
      if (!isObj(red)) continue;
      const blocked = Array.isArray(red.blocked) ? red.blocked.filter((x): x is string => typeof x === 'string').map((x) => x.toUpperCase()) : [];
      if (red.enabled === true || HOOK_READ_VARS.some((v) => blocked.includes(v))) {
        throw settingRefusal(l.file, 'security.environmentVariableRedaction (could remove a launch variable the hook needs)');
      }
    }
  }

  if (!input.nodePath || !isExec(input.nodePath)) throw refused(`no executable node for the hook command (${input.nodePath ?? 'none found'})`);
  if (!fs.existsSync(adapter)) throw refused(`the agent's pre-tool adapter is missing at ${adapter}`);

  const install = installGeminiHooks(input.folder, { agentHome: input.agentHome, machineId: input.machineId });
  return { envOverrides, install };
}

// ── engine version (spec §2.7 canary) ────────────────────────────────────────────────────────

const versionCache = new Map<string, { mtimeMs: number; size: number; version: string }>();

/** Test seam. */
export function _resetGeminiVersionCache(): void { versionCache.clear(); }

/**
 * The installed Gemini version: the nearest package.json named `@google/gemini-cli` above the
 * binary's real path, cached by that file's path, modification time and size. "unknown" when
 * none is found.
 */
export function readGeminiEngineVersion(binaryPath: string | null | undefined): string {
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
      if (parsed.name === '@google/gemini-cli') {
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
