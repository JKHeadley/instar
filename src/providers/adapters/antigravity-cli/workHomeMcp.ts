/**
 * Instar's MCP servers in an agy WORK home (round-6 decision D1).
 *
 * agy reads its user-level MCP servers from `$HOME/.gemini/config/mcp_config.json`
 * (agy 1.5.21 built-in docs, "MCP Servers (`mcp_config.json`)": one `mcpServers`
 * map; a stdio server is `{ command, args?, env? }`, a Streamable-HTTP server is
 * `{ url, headers? }` — the legacy key `serverUrl` is also accepted). There is no
 * per-run switch, so the tool surface is chosen by HOME (config.ts):
 *   - the WORK home (`<slot>/tools`, sessions + jobs) gets exactly Instar's set —
 *     threadline + playwright, the same servers Claude/Codex sessions get from the
 *     agent's `.mcp.json`;
 *   - the REVIEW home (`<slot>/toolless`, review lane + canary) gets none.
 *
 * The writer is idempotent, writes atomically (tmp + rename), 0600 in a 0700
 * folder, rewrites ONLY the entries Instar wrote (recorded in a sidecar, D57) and
 * leaves every other entry alone. It never touches anything else in the home — in
 * particular never the OAuth token (terms clause 6). The admission config gate
 * (D11/D44) checks a work home with `agyWorkHomeHasInstarSet` and a review home
 * with `agyHomeHasNoMcp`.
 */

import { SafeFsExecutor } from '../../../core/SafeFsExecutor.js';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { withUmask077 } from './slotFolder.js';

/** The Instar MCP servers an agy work home carries (same set Claude/Codex sessions get). */
export const AGY_INSTAR_MCP_SERVER_NAMES: readonly string[] = Object.freeze(['threadline', 'playwright']);

/** One server in agy's `mcp_config.json` format. */
export interface AgyMcpServer {
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  url?: string;
  headers?: Record<string, string>;
}

export type AgyMcpServers = Record<string, AgyMcpServer>;

/** `<home>/.gemini/config/mcp_config.json` — agy's global (user-level) MCP config. */
export function agyMcpConfigPath(home: string): string {
  return path.join(home, '.gemini', 'config', 'mcp_config.json');
}

function stringRecord(v: unknown): Record<string, string> | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    if (typeof val === 'string') out[k] = val;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * Convert one Claude-format `.mcp.json` entry to agy's format, or null when it has
 * neither a command nor a URL (or uses the legacy SSE transport, which agy refuses).
 */
export function toAgyMcpServer(entry: unknown): AgyMcpServer | null {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
  const e = entry as Record<string, unknown>;
  if (e.type === 'sse') return null;
  const url = typeof e.url === 'string' ? e.url : typeof e.serverUrl === 'string' ? e.serverUrl : null;
  if (url) {
    const headers = stringRecord(e.headers);
    return { url, ...(headers ? { headers } : {}) };
  }
  if (typeof e.command !== 'string' || e.command.trim() === '') return null;
  const args = Array.isArray(e.args) ? e.args.filter((a): a is string => typeof a === 'string') : undefined;
  const env = stringRecord(e.env);
  return { command: e.command, ...(args && args.length > 0 ? { args } : {}), ...(env ? { env } : {}) };
}

/**
 * Instar's MCP servers for an agy work home, from the agent's own `.mcp.json` (the
 * file Claude sessions read): only the names in AGY_INSTAR_MCP_SERVER_NAMES. An
 * explicit threadline entry (the per-agent override Codex sessions get,
 * `codexThreadlineMcp`) wins over the file's. A missing/unreadable file yields what
 * the override alone provides — never a throw.
 */
export function instarMcpServersForAgy(input: {
  projectDir: string;
  threadlineOverride?: { command: string; args: string[] };
  readFile?: (p: string) => string;
}): AgyMcpServers {
  const out: AgyMcpServers = {};
  let parsed: unknown = null;
  try {
    const text = (input.readFile ?? ((p: string) => fs.readFileSync(p, 'utf8')))(path.join(input.projectDir, '.mcp.json'));
    parsed = JSON.parse(text);
  } catch {
    // @silent-fallback-ok — no .mcp.json means no file-declared servers; the override (if any) still applies.
    parsed = null;
  }
  const servers = (parsed && typeof parsed === 'object' && (parsed as { mcpServers?: unknown }).mcpServers) || null;
  if (servers && typeof servers === 'object') {
    for (const name of AGY_INSTAR_MCP_SERVER_NAMES) {
      const conv = toAgyMcpServer((servers as Record<string, unknown>)[name]);
      if (conv) out[name] = conv;
    }
  }
  if (input.threadlineOverride && typeof input.threadlineOverride.command === 'string' && input.threadlineOverride.command) {
    out.threadline = { command: input.threadlineOverride.command, args: [...(input.threadlineOverride.args ?? [])] };
  }
  return out;
}

/** Canonical JSON (sorted keys) so equality ignores key order. */
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') {
    const keys = Object.keys(v as Record<string, unknown>).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
}

/**
 * The `mcpServers` map currently in a home's mcp_config.json: `{}` when the file is
 * absent or empty, null when it exists but cannot be read as strict JSON (agy tolerates
 * comments; Instar never writes them, so an unparseable file is someone else's edit).
 */
export function readAgyHomeMcpServers(home: string): AgyMcpServers | null {
  const file = agyMcpConfigPath(home);
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return {};
    return null;
  }
  // agy creates this file with zero bytes on its first start (seen live on 1.5.21): empty = no servers.
  if (text.trim() === '') return {};
  try {
    const parsed = JSON.parse(text) as { mcpServers?: unknown };
    const servers = parsed?.mcpServers;
    if (servers === undefined) return {};
    if (!servers || typeof servers !== 'object' || Array.isArray(servers)) return null;
    return servers as AgyMcpServers;
  } catch {
    // @silent-fallback-ok — reported to the caller as null (unknown), which the drift gate treats as drift.
    return null;
  }
}

/** True when the home's MCP servers are exactly `servers` (config-drift gate, work home). */
export function agyHomeMcpMatches(home: string, servers: AgyMcpServers): boolean {
  const current = readAgyHomeMcpServers(home);
  return current !== null && canonical(current) === canonical(servers);
}

/** True when the home declares no MCP server at all (config-drift gate, review home). */
export function agyHomeHasNoMcp(home: string): boolean {
  const current = readAgyHomeMcpServers(home);
  return current !== null && Object.keys(current).length === 0;
}

export type AgyMcpWriteOutcome = { state: 'unchanged' | 'written'; path: string; managed: string[] };

/**
 * D57: which entries in a work home's mcp_config.json Instar wrote. A SIDECAR file
 * (never an extra field inside agy's own config, which agy might reject or rewrite):
 * `<home>/.gemini/config/instar-mcp-managed.json` =
 *   `{ "version": 1, "servers": { "<name>": "<sha256 of the canonical entry>" } }`.
 * An entry is Instar's when its name is listed AND its canonical form still hashes to
 * the recorded value; anything else in the file belongs to someone else and is left
 * alone. Helper C's config gate reads the same sidecar (`readAgyManagedMcp`).
 */
export function agyManagedMcpSidecarPath(home: string): string {
  return path.join(home, '.gemini', 'config', 'instar-mcp-managed.json');
}

export function agyMcpEntryHash(entry: AgyMcpServer): string {
  return createHash('sha256').update(canonical(entry)).digest('hex');
}

/** The sidecar's name → hash map ({} when absent or unreadable). */
export function readAgyManagedMcp(home: string): Record<string, string> {
  try {
    const parsed = JSON.parse(fs.readFileSync(agyManagedMcpSidecarPath(home), 'utf8')) as { servers?: unknown };
    const out: Record<string, string> = {};
    if (parsed?.servers && typeof parsed.servers === 'object') {
      for (const [k, v] of Object.entries(parsed.servers as Record<string, unknown>)) if (typeof v === 'string') out[k] = v;
    }
    return out;
  } catch {
    // @silent-fallback-ok — no sidecar means Instar has written nothing here yet.
    return {};
  }
}

/** True when every Instar server is present, current, and recorded as Instar's (config gate, work home). */
export function agyWorkHomeHasInstarSet(home: string, servers: AgyMcpServers): boolean {
  const current = readAgyHomeMcpServers(home);
  if (current === null) return false;
  const managed = readAgyManagedMcp(home);
  return Object.entries(servers).every(([name, entry]) =>
    current[name] !== undefined && canonical(current[name]) === canonical(entry) && managed[name] === agyMcpEntryHash(entry));
}

/** Atomic private write (tmp + rename, 0600), shared with the work-home hooks writer. */
export function atomicWritePrivate(file: string, text: string): void {
  const tmp = `${file}.instar-tmp.${process.pid}.${Math.random().toString(36).slice(2, 8)}`;
  withUmask077(() => fs.writeFileSync(tmp, text, { mode: 0o600, flag: 'wx' }));
  try {
    fs.renameSync(tmp, file);
  } catch (err) {
    try { SafeFsExecutor.safeRmSync(tmp, { force: true, operation: 'antigravity-cli/workHomeMcp:tmp-cleanup' }); } catch { /* @silent-fallback-ok — best-effort tmp cleanup; the original error is rethrown */ }
    throw err;
  }
}

// ─── D69: per-home mutex around the MCP write ───────────────────────────────

/** Lock folder for one home's MCP write (atomic mkdir; holds `owner` = "<pid> <ms>"). */
export function agyHomeMcpLockPath(home: string): string {
  return path.join(home, '.gemini', 'config', '.instar-mcp.lock');
}
/** A lock older than this, or whose owner pid is gone, is broken. */
export const AGY_HOME_MCP_LOCK_STALE_MS = 60_000;
/** How long a writer waits for the lock before giving up (the spawn then reports, never hangs). */
export const AGY_HOME_MCP_LOCK_WAIT_MS = 5_000;

function pidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; }
}

function lockIsStale(dir: string, nowMs: number, staleMs: number): boolean {
  try {
    const [pidStr, atStr] = fs.readFileSync(path.join(dir, 'owner'), 'utf8').trim().split(/\s+/);
    const at = Number(atStr);
    return !pidAlive(Number(pidStr)) || !Number.isFinite(at) || nowMs - at > staleMs;
  } catch {
    // @silent-fallback-ok — an owner file not yet written (just created) is fresh unless the folder itself is old.
    try { return nowMs - fs.statSync(dir).mtimeMs > staleMs; } catch { /* @silent-fallback-ok — vanished: free */ return true; }
  }
}

/**
 * Run `fn` holding the per-home MCP mutex (cross-process: an atomic `mkdir` under the
 * home's `.gemini/config`). Waits up to `waitMs`, breaking a stale lock (dead owner or
 * older than AGY_HOME_MCP_LOCK_STALE_MS); throws `agy-home-mcp-busy` past the wait.
 */
export function withAgyHomeMcpLock<T>(home: string, fn: () => T, opts: { waitMs?: number; staleMs?: number; now?: () => number } = {}): T {
  const dir = agyHomeMcpLockPath(home);
  const now = opts.now ?? Date.now;
  const deadline = now() + (opts.waitMs ?? AGY_HOME_MCP_LOCK_WAIT_MS);
  withUmask077(() => fs.mkdirSync(path.dirname(dir), { recursive: true, mode: 0o700 }));
  const sleeper = new Int32Array(new SharedArrayBuffer(4));
  for (;;) {
    try {
      fs.mkdirSync(dir, { mode: 0o700 });
      break;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
      if (lockIsStale(dir, now(), opts.staleMs ?? AGY_HOME_MCP_LOCK_STALE_MS)) {
        try { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'antigravity-cli/workHomeMcp:break-stale-lock' }); } catch { /* @silent-fallback-ok — another writer broke it first; retry */ }
        continue;
      }
      if (now() >= deadline) throw new Error(`agy-home-mcp-busy: another writer holds ${dir}`);
      Atomics.wait(sleeper, 0, 0, 25);
    }
  }
  try {
    fs.writeFileSync(path.join(dir, 'owner'), `${process.pid} ${now()}`, { mode: 0o600 });
    return fn();
  } finally {
    try { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'antigravity-cli/workHomeMcp:release-lock' }); } catch { /* @silent-fallback-ok — a leftover lock is broken as stale */ }
  }
}

/**
 * Make a WORK home's mcp_config.json carry Instar's current `servers` (D1, D57):
 *   - every Instar server is (re)written to its current definition;
 *   - an entry Instar wrote earlier that is no longer in the set is removed;
 *   - every other entry (written by the person or another tool) is left alone.
 * Idempotent (no write when nothing changes). Atomic, file 0600, `.gemini/config`
 * 0700. An existing file that is not strict JSON is never overwritten (that would
 * drop someone else's entries): it throws, and the config gate reports drift.
 */
export function writeAgyWorkHomeMcpConfig(home: string, servers: AgyMcpServers): AgyMcpWriteOutcome {
  // D69: every writer (each work-lane spawn, boot, the update path) takes the per-home mutex.
  return withAgyHomeMcpLock(home, () => writeAgyWorkHomeMcpConfigLocked(home, servers));
}

function writeAgyWorkHomeMcpConfigLocked(home: string, servers: AgyMcpServers): AgyMcpWriteOutcome {
  const file = agyMcpConfigPath(home);
  const current = readAgyHomeMcpServers(home);
  if (current === null) throw new Error(`${file} is not strict JSON; left untouched (it may hold entries Instar did not write)`);
  const managedBefore = readAgyManagedMcp(home);
  const next: AgyMcpServers = { ...current };
  for (const [name, hash] of Object.entries(managedBefore)) {
    // Remove a retired Instar entry only if it is still exactly what Instar wrote.
    if (!(name in servers) && next[name] !== undefined && agyMcpEntryHash(next[name]) === hash) delete next[name];
  }
  for (const [name, entry] of Object.entries(servers)) next[name] = entry;
  const managedNext: Record<string, string> = {};
  for (const [name, entry] of Object.entries(servers)) managedNext[name] = agyMcpEntryHash(entry);

  const configChanged = canonical(next) !== canonical(current);
  const sidecarChanged = canonical(managedNext) !== canonical(managedBefore);
  if (!configChanged && !sidecarChanged) return { state: 'unchanged', path: file, managed: Object.keys(managedNext) };
  const dir = path.dirname(file);
  withUmask077(() => fs.mkdirSync(dir, { recursive: true, mode: 0o700 }));
  fs.chmodSync(dir, 0o700);
  if (configChanged) atomicWritePrivate(file, `${JSON.stringify({ mcpServers: next }, null, 2)}\n`);
  atomicWritePrivate(agyManagedMcpSidecarPath(home), `${JSON.stringify({ version: 1, servers: managedNext }, null, 2)}\n`);
  return { state: 'written', path: file, managed: Object.keys(managedNext) };
}

/**
 * D57: bring every given WORK home's Instar entries up to date — at server boot and
 * on the update path (refreshHooksAndSettings). Homes that do not exist yet (not
 * signed in on this machine) are skipped. Never throws; returns per-home outcomes.
 */
export function refreshAgyWorkHomesMcp(input: {
  workHomes: readonly string[];
  projectDir: string;
  threadlineOverride?: { command: string; args: string[] };
}): Array<{ home: string; state: 'unchanged' | 'written' | 'skipped' | 'failed'; detail?: string }> {
  const servers = instarMcpServersForAgy({
    projectDir: input.projectDir,
    ...(input.threadlineOverride ? { threadlineOverride: input.threadlineOverride } : {}),
  });
  return input.workHomes.map((home) => {
    if (!fs.existsSync(home)) return { home, state: 'skipped' as const };
    try {
      return { home, state: writeAgyWorkHomeMcpConfig(home, servers).state };
    } catch (err) {
      // @silent-fallback-ok — returned to the caller, who reports it to the repair queue.
      return { home, state: 'failed' as const, detail: err instanceof Error ? err.message : String(err) };
    }
  });
}

// ── toolless (review) home config (D44, requests-C §1c) ─────────────────────

/** `<home>/.gemini/config/config.json` — agy's plugin config (agy 1.5.21 default: swarm enabled). */
export function agyPluginConfigFilePath(home: string): string {
  return path.join(home, '.gemini', 'config', 'config.json');
}

export interface AgyToollessConfigResult {
  /**
   * 'written' when either file changed; 'unchanged' when both already matched;
   * 'refused' (D84) when the home holds something not recordable: the config files
   * were still rewritten, the earlier manifest stays in place, and the repair is filed.
   */
  state: 'written' | 'unchanged' | 'refused';
  /** D84: what made the manifest recording refuse (only with state 'refused'). */
  violations?: string[];
  /** Plugins this run turned off. */
  disabledPlugins: string[];
  /** MCP server names removed from the toolless home. */
  removedMcpServers: string[];
}

/**
 * Make a REVIEW (`toolless`) home carry no enabled plugin and no MCP server (the D44
 * gate refuses either). Every plugin in config.json — and `swarm`, agy's default — is
 * set `enabled:false`; other config keys are kept. An unreadable config.json is
 * replaced by the disabled default (the toolless home is Instar's alone). mcp_config.json
 * is rewritten with an empty `mcpServers` when it lists any server. Then the home's
 * integrity manifest is recorded (`recordAgyHomeManifest(home, 'config-rewrite')`), so
 * the D28 check measures the rewritten files. D84: a refused recording returns
 * state 'refused' with its violations instead of throwing. Never reads or touches the login token.
 */
export async function writeAgyToollessConfig(home: string, nowMs: number = Date.now()): Promise<AgyToollessConfigResult> {
  const cfgFile = agyPluginConfigFilePath(home);
  withUmask077(() => fs.mkdirSync(path.dirname(cfgFile), { recursive: true, mode: 0o700 }));
  let cfg: Record<string, unknown> = {};
  let cfgText: string | null = null;
  try { cfgText = fs.readFileSync(cfgFile, 'utf8'); } catch { /* @silent-fallback-ok — agy has not written one yet */ }
  if (cfgText !== null && cfgText.trim() !== '') {
    try {
      const parsed = JSON.parse(cfgText) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) cfg = parsed as Record<string, unknown>;
    } catch {
      // @silent-fallback-ok — unreadable config in the Instar-only toolless home: replaced by the disabled default.
      cfg = {};
    }
  }
  const pluginsIn = cfg.plugins && typeof cfg.plugins === 'object' && !Array.isArray(cfg.plugins) ? cfg.plugins as Record<string, unknown> : {};
  const plugins: Record<string, unknown> = {};
  const disabledPlugins: string[] = [];
  for (const name of new Set([...Object.keys(pluginsIn), 'swarm'])) {
    const cur = pluginsIn[name];
    const obj = cur && typeof cur === 'object' && !Array.isArray(cur) ? { ...(cur as Record<string, unknown>) } : {};
    if (obj.enabled !== false) disabledPlugins.push(name);
    obj.enabled = false;
    plugins[name] = obj;
  }
  const nextCfg = `${JSON.stringify({ ...cfg, plugins }, null, 2)}\n`;
  let changed = false;
  if (nextCfg !== cfgText) { atomicWritePrivate(cfgFile, nextCfg); changed = true; }

  const mcpFile = agyMcpConfigPath(home);
  const removedMcpServers = Object.keys(readAgyHomeMcpServers(home) ?? {});
  let mcpText: string | null = null;
  try { mcpText = fs.readFileSync(mcpFile, 'utf8'); } catch { /* @silent-fallback-ok — absent = no servers */ }
  let mcpParses = true;
  if (mcpText !== null && mcpText.trim() !== '') { try { JSON.parse(mcpText); } catch { /* @silent-fallback-ok — rewritten below */ mcpParses = false; } }
  if (removedMcpServers.length > 0 || !mcpParses) { atomicWritePrivate(mcpFile, '{\n  "mcpServers": {}\n}\n'); changed = true; }

  const { recordAgyHomeManifest, AgyManifestRefusedError } = await import('./admission.js');
  try {
    recordAgyHomeManifest(home, 'config-rewrite', nowMs);
  } catch (err) {
    // D84: recordAgyHomeManifest wrote nothing (the earlier manifest stays) and filed
    // the 'antigravity-home-integrity' repair; the review gate keeps refusing the drift.
    if (!(err instanceof AgyManifestRefusedError)) throw err;
    return { state: 'refused', violations: [...err.violations], disabledPlugins: disabledPlugins.sort(), removedMcpServers: removedMcpServers.sort() };
  }
  return { state: changed ? 'written' : 'unchanged', disabledPlugins: disabledPlugins.sort(), removedMcpServers: removedMcpServers.sort() };
}

// ── P14: skip the per-spawn parse when nothing changed ───────────────────────

interface AgyMcpSourceStamp {
  /** sha256 of the raw project `.mcp.json` bytes (or its absence) + the threadline override. */
  sourceHash: string;
  /** The work home's mcp_config.json as Instar last left it (size + mtime), or null when absent. */
  homeFile: { size: number; mtimeMs: number } | null;
}

const agyMcpSourceStamps = new Map<string, AgyMcpSourceStamp>();

/** Test seam: forget the per-home stamps. */
export function _resetAgyMcpSourceStamps(): void {
  agyMcpSourceStamps.clear();
}

/** The hash of what the Instar MCP set is derived from: the raw `.mcp.json` and the override. */
export function agyMcpSourceHash(input: { projectDir: string; threadlineOverride?: { command: string; args: string[] }; readFile?: (p: string) => string }): string {
  let raw = '\u0000absent';
  try {
    raw = (input.readFile ?? ((p: string) => fs.readFileSync(p, 'utf8')))(path.join(input.projectDir, '.mcp.json'));
  } catch {
    // @silent-fallback-ok — an absent/unreadable .mcp.json hashes as "absent" (a later appearance changes the hash).
  }
  const override = input.threadlineOverride ? JSON.stringify({ c: input.threadlineOverride.command, a: input.threadlineOverride.args ?? [] }) : '';
  return createHash('sha256').update(raw).update('\u0000').update(override).digest('hex');
}

function homeFileStat(home: string): { size: number; mtimeMs: number } | null {
  try {
    const st = fs.statSync(agyMcpConfigPath(home));
    return { size: st.size, mtimeMs: st.mtimeMs };
  } catch {
    // @silent-fallback-ok — absent file: recorded as null.
    return null;
  }
}

/**
 * D69 + P14: the per-spawn entry point. Hashes the raw `.mcp.json` and the threadline
 * override; when the hash AND the home's mcp_config.json (size + mtime) match what this
 * process recorded after its last write for that home, nothing is parsed or written
 * (`skipped`). Otherwise the source is parsed and the idempotent locked writer runs, and
 * the stamp is recorded. The boot/update refresh paths call the writer directly.
 */
export function ensureAgyWorkHomeMcpCurrent(home: string, input: {
  projectDir: string;
  threadlineOverride?: { command: string; args: string[] };
  readFile?: (p: string) => string;
}): { state: 'skipped' | 'written' | 'unchanged'; servers?: AgyMcpServers } {
  const sourceHash = agyMcpSourceHash(input);
  const prior = agyMcpSourceStamps.get(home);
  const nowStat = homeFileStat(home);
  if (prior && prior.sourceHash === sourceHash && nowStat && prior.homeFile
    && prior.homeFile.size === nowStat.size && prior.homeFile.mtimeMs === nowStat.mtimeMs) {
    return { state: 'skipped' };
  }
  const servers = instarMcpServersForAgy(input);
  const r = writeAgyWorkHomeMcpConfig(home, servers);
  agyMcpSourceStamps.set(home, { sourceHash, homeFile: homeFileStat(home) });
  return { state: r.state, servers };
}
