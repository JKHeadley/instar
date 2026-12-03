/**
 * Scope-coherence rules — the ONE list of what counts as an implementation action,
 * a read-only command, a design/scope document and a grounding skill, plus the
 * per-session key rule, the machine-directory resolver and the pure state step.
 *
 * Spec: docs/specs/scope-coherence-per-session.md (items 1, 2, 5; Multi-machine posture).
 * Credit: outside pull request #133 (brianjones) found that the counter was one
 * shared number for every session on a machine.
 *
 * The generated hooks (PostUpdateMigrator.getScopeCoherenceCollectorHook /
 * getScopeCoherenceCheckpointHook) embed SCOPE_COHERENCE_RULES and
 * SCOPE_COHERENCE_LIMITS as JSON and re-implement the small pure functions below
 * in plain JS. Two parity tests keep them identical: one compares the embedded
 * JSON list by list, the other runs the same tool-event sequences through the
 * generated collector and through applyToolEvent().
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// ── Rule lists (the live hook's lists are authoritative, item 5) ─────

export const SCOPE_COHERENCE_RULES = {
  /** Tools whose every call is one implementation action. */
  implementationTools: ['Edit', 'Write'],
  /** Path fragments (case-insensitive) that make a Read a scope check. */
  scopeDocPatterns: [
    'docs/', 'specs/', 'SPEC', 'PROPOSAL', 'DESIGN', 'ARCHITECTURE',
    'README', '.instar/AGENT.md', '.instar/USER.md', '.claude/context/',
    '.claude/grounding/', 'CLAUDE.md',
  ],
  /** Extensions for which an ALL-CAPS file stem counts as a design doc. */
  scopeDocExtensions: ['.md', '.txt', '.rst'],
  /**
   * Bash command prefixes that are queries, not implementation. This is the list
   * the live generated hook has always used; the server tracker's extra
   * `curl -s` / `python3 -c` entries are dropped so the two agree (item 5).
   */
  queryPrefixes: [
    'git status', 'git log', 'git diff', 'ls ', 'cat ', 'grep ',
    'echo ', 'which ', 'head ', 'tail ', 'wc ', 'pwd', 'date',
  ],
  /** Skills that ground the session and reset depth to zero. */
  groundingSkills: ['grounding', 'dawn', 'reflect', 'introspect', 'session-bootstrap'],
} as const;

export const SCOPE_COHERENCE_LIMITS = {
  depthThreshold: 20,
  cooldownMinutes: 30,
  minSessionAgeMinutes: 5,
  scopeCheckReduction: 10,
  /** A Bash command must be longer than this to count (unchanged rule). */
  bashMinLength: 10,
  maxDocsRead: 20,
  maxPathChars: 512,
  maxFileBytes: 4096,
  maxIdBytes: 1024,
  keyHexChars: 32,
  docBasenameChars: 100,
  idleSweepMs: 48 * 60 * 60 * 1000,
  tmpMaxAgeMs: 60 * 60 * 1000,
  orphanCheckpointMaxAgeMs: 60 * 60 * 1000,
  peerIdleMs: 7 * 24 * 60 * 60 * 1000,
  legacyMaxAgeMs: 7 * 24 * 60 * 60 * 1000,
  sessionCap: 1000,
  sweepBatch: 50,
  summaryCap: 200,
  sweepIntervalMs: 60 * 60 * 1000,
} as const;

export const MACHINE_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
export const LOCAL_MACHINE_DIR = 'local';
export const SCOPE_STATE_SUBDIR = 'scope-coherence';
/** The only file names any sweep may delete (Multi-machine posture). */
export const SCOPE_FILE_NAME_RE = /^[0-9a-f]{32}(\.checkpoint)?\.json(\.tmp-.+)?$/;
export const COLLECTOR_FILE_RE = /^([0-9a-f]{32})\.json$/;
export const CHECKPOINT_FILE_RE = /^([0-9a-f]{32})\.checkpoint\.json$/;
export const TMP_FILE_RE = /^[0-9a-f]{32}(\.checkpoint)?\.json\.tmp-.+$/;

// ── Classification ───────────────────────────────────────────────────

export function isScopeDocument(filePath: string): boolean {
  if (!filePath) return false;
  const lower = filePath.toLowerCase();
  if (SCOPE_COHERENCE_RULES.scopeDocPatterns.some(p => lower.includes(p.toLowerCase()))) return true;
  const parts = filePath.split('/');
  const name = parts[parts.length - 1] || '';
  const dot = name.lastIndexOf('.');
  if (dot > 0) {
    const ext = name.slice(dot);
    const stem = name.slice(0, dot);
    if ((SCOPE_COHERENCE_RULES.scopeDocExtensions as readonly string[]).includes(ext)
      && stem === stem.toUpperCase() && stem.length > 3) return true;
  }
  return false;
}

export function isQueryCommand(command: string): boolean {
  const trimmed = command.trim();
  return SCOPE_COHERENCE_RULES.queryPrefixes.some(p => trimmed.startsWith(p));
}

// ── Session key (item 2) ─────────────────────────────────────────────

/** One id contract: a non-empty string of at most 1,024 bytes in UTF-8. */
export function isValidSessionId(id: unknown): id is string {
  if (typeof id !== 'string' || id.length === 0) return false;
  return Buffer.byteLength(id, 'utf8') <= SCOPE_COHERENCE_LIMITS.maxIdBytes;
}

/**
 * The hook input's `session_id` first (per process, so a nested `claude -p` gets
 * its own count); `INSTAR_SESSION_ID` only when the input has none. Returns null
 * when neither is present or the chosen id breaks the contract — the hooks then
 * write nothing (no shared fallback file).
 */
export function resolveSessionId(hookSessionId: unknown, envSessionId: unknown): string | null {
  const chosen = typeof hookSessionId === 'string' && hookSessionId.length > 0
    ? hookSessionId
    : (typeof envSessionId === 'string' && envSessionId.length > 0 ? envSessionId : null);
  return chosen !== null && isValidSessionId(chosen) ? chosen : null;
}

/** First 32 hex characters of SHA-256 over the id's UTF-8 bytes. */
export function sessionKey(sessionId: string): string {
  return crypto.createHash('sha256').update(Buffer.from(sessionId, 'utf8')).digest('hex')
    .slice(0, SCOPE_COHERENCE_LIMITS.keyHexChars);
}

// ── Machine directory (Multi-machine posture) ────────────────────────

export type ScopeResolver = 'ok' | 'local' | 'identity-unreadable' | 'id-invalid';

export interface MachineDirResolution {
  resolver: ScopeResolver;
  /** Directory name under state/scope-coherence/, or null when writes must be skipped. */
  machine: string | null;
}

export function isValidMachineId(id: unknown): id is string {
  return typeof id === 'string' && MACHINE_ID_PATTERN.test(id) && id !== LOCAL_MACHINE_DIR;
}

/**
 * Reads `<instarDir>/machine/identity.json`. Missing file → `local` (a
 * single-machine install never paired). Unreadable file or invalid id → skip.
 */
export function resolveMachineDir(instarDir: string): MachineDirResolution {
  const identityPath = path.join(instarDir, 'machine', 'identity.json');
  let raw: string;
  try {
    raw = fs.readFileSync(identityPath, 'utf-8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
      return { resolver: 'local', machine: LOCAL_MACHINE_DIR };
    }
    return { resolver: 'identity-unreadable', machine: null };
  }
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return { resolver: 'identity-unreadable', machine: null }; }
  const id = parsed && typeof parsed === 'object' ? (parsed as { machineId?: unknown }).machineId : undefined;
  if (!isValidMachineId(id)) return { resolver: 'id-invalid', machine: null };
  return { resolver: 'ok', machine: id };
}

export function scopeRootDir(instarDir: string): string {
  return path.join(instarDir, 'state', SCOPE_STATE_SUBDIR);
}

// ── State (item 1) ───────────────────────────────────────────────────

export interface CollectorState {
  version: 2;
  implementationDepth: number;
  lastScopeCheck: string | null;
  sessionDocsRead: string[];
  lastImplementationTool: string | null;
  sessionStart: string | null;
  lastActivity: string;
  resetAt: string | null;
}

export interface CheckpointFileState {
  lastCheckpointPrompt: string | null;
  checkpointsDismissed: number;
  /**
   * The collector's `resetAt` this checkpoint was recorded under
   * (docs/specs/scope-checkpoint-signal-only.md, Epoch binding). Absent on files
   * written before that change, which keep the older timestamp rule.
   */
  epoch?: string | null;
}

export function emptyCollectorState(nowIso: string): CollectorState {
  return {
    version: 2,
    implementationDepth: 0,
    lastScopeCheck: null,
    sessionDocsRead: [],
    lastImplementationTool: null,
    sessionStart: null,
    lastActivity: nowIso,
    resetAt: null,
  };
}

export interface ToolEventResult {
  state: CollectorState | null;
  /** True when the file must be (re)written. */
  changed: boolean;
}

/**
 * The pure collector step. `prev` is null when no file exists. A file is created
 * only by a depth increase; a document read with no file writes nothing; only a
 * depth increase sets `sessionStart` (item 1). Returns the same object reference
 * semantics as the hook: `changed` false means "write nothing".
 */
export function applyToolEvent(
  prev: CollectorState | null,
  toolName: string,
  toolInput: Record<string, unknown>,
  nowIso: string,
): ToolEventResult {
  const L = SCOPE_COHERENCE_LIMITS;
  const isIncrement = (() => {
    if ((SCOPE_COHERENCE_RULES.implementationTools as readonly string[]).includes(toolName)) return true;
    if (toolName === 'Bash') {
      const cmd = String(toolInput.command ?? '').trim();
      return !isQueryCommand(cmd) && cmd.length > L.bashMinLength;
    }
    return false;
  })();

  if (isIncrement) {
    const s: CollectorState = prev ? { ...prev, sessionDocsRead: [...prev.sessionDocsRead] } : emptyCollectorState(nowIso);
    s.implementationDepth += 1;
    s.lastImplementationTool = `${toolName}:${nowIso}`;
    if (!s.sessionStart) s.sessionStart = nowIso;
    s.lastActivity = nowIso;
    return { state: trimToFit(s), changed: true };
  }

  if (!prev) return { state: null, changed: false };

  if (toolName === 'Read') {
    const fp = String(toolInput.file_path ?? '').slice(0, L.maxPathChars);
    if (!isScopeDocument(fp)) return { state: prev, changed: false };
    const s: CollectorState = { ...prev, sessionDocsRead: [...prev.sessionDocsRead] };
    s.implementationDepth = Math.max(0, s.implementationDepth - L.scopeCheckReduction);
    s.lastScopeCheck = nowIso;
    if (!s.sessionDocsRead.includes(fp)) {
      s.sessionDocsRead.push(fp);
      if (s.sessionDocsRead.length > L.maxDocsRead) s.sessionDocsRead = s.sessionDocsRead.slice(-L.maxDocsRead);
    }
    s.lastActivity = nowIso;
    return { state: trimToFit(s), changed: true };
  }

  if (toolName === 'Skill') {
    const skill = String(toolInput.skill ?? '');
    if (!(SCOPE_COHERENCE_RULES.groundingSkills as readonly string[]).includes(skill)) return { state: prev, changed: false };
    const s: CollectorState = { ...prev, sessionDocsRead: [...prev.sessionDocsRead] };
    s.implementationDepth = 0;
    s.lastScopeCheck = nowIso;
    s.lastActivity = nowIso;
    return { state: s, changed: true };
  }

  return { state: prev, changed: false };
}

/** Drop the oldest `sessionDocsRead` entries until the serialized file fits in 4 KB. */
export function trimToFit(s: CollectorState): CollectorState {
  while (s.sessionDocsRead.length > 0
    && Buffer.byteLength(JSON.stringify(s, null, 2), 'utf8') > SCOPE_COHERENCE_LIMITS.maxFileBytes) {
    s.sessionDocsRead.shift();
  }
  return s;
}
