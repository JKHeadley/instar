import fs from 'node:fs';
import path from 'node:path';
import { detectProjectDir } from './Config.js';

export interface SessionServerGuardDecision {
  reject: boolean;
  message?: string;
  detail?: string;
  /** Whether a main check or full test run is in flight on this machine, from one read-only look. */
  verifyRun?: LocalVerifyRunState;
  /** What to do next, in plain words. It never names a restart command. */
  next?: string;
}

/** `unknown` covers every case the record could not be read as a clear answer; it is never `idle`. */
export type LocalVerifyRunState = 'in-flight' | 'idle' | 'unknown';

export interface SessionServerGuardInput {
  action: string;
  targetDir?: string;
  currentProjectDir?: string;
  sessionId?: string;
  /** The agent state directory holding the local-verify record. Default: `<project>/.instar`. */
  stateDir?: string;
}

function normalizeDir(dir: string): string {
  const resolved = path.resolve(dir);
  try {
    return fs.realpathSync(resolved);
  } catch {
    return resolved;
  }
}

function defaultCurrentProjectDir(): string {
  const envDir = process.env.INSTAR_PROJECT_DIR || process.env.CLAUDE_PROJECT_DIR;
  return envDir ? normalizeDir(envDir) : normalizeDir(detectProjectDir());
}

function defaultSessionId(): string | undefined {
  return process.env.INSTAR_SESSION_ID || undefined;
}

/**
 * One read-only look at the local-verify in-flight record (the file LocalVerifyService writes
 * before it starts a run and removes when the run is recorded). It writes nothing.
 *
 * - a well-formed record: `in-flight`
 * - no record, in a local-verify state folder that is there and readable: `idle`
 * - anything else (no state folder, a read error, text that is not the record): `unknown`
 *
 * It sees this machine's own run only. A run this server handed to another machine is not in
 * this record, which is one more reason the refusal sends the reader to the test-line owner.
 */
export function readLocalVerifyRunState(stateDir: string): LocalVerifyRunState {
  const dir = path.join(stateDir, 'state', 'local-verify');
  let text: string;
  try {
    text = fs.readFileSync(path.join(dir, 'inflight.json'), 'utf-8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') return 'unknown';
    try {
      // ENOENT also covers a dangling link. Only a missing directory entry means idle.
      return fs.readdirSync(dir).includes('inflight.json') ? 'unknown' : 'idle';
    } catch {
      // @silent-fallback-ok: no readable state folder is reported as unknown, never as idle.
      return 'unknown';
    }
  }
  try {
    const record: unknown = JSON.parse(text);
    if (record !== null && typeof record === 'object' && !Array.isArray(record)
      && typeof (record as { pr?: unknown }).pr === 'number'
      && typeof (record as { attemptToken?: unknown }).attemptToken === 'string'
      && (record as { attemptToken: string }).attemptToken.length > 0) {
      return 'in-flight';
    }
  } catch {
    // @silent-fallback-ok: a record that does not parse is reported as unknown below.
  }
  return 'unknown';
}

const VERIFY_RUN_LINE: Record<LocalVerifyRunState, string> = {
  'in-flight': 'A main check or full test run is in flight on this machine right now: a restart would cancel it.',
  idle: 'No main check or full test run is recorded in flight on this machine at this moment. One can start at any time.',
  unknown: 'Whether a main check or full test run is in flight could not be read. Treat it as running.',
};

export function shouldRejectServerLifecycleFromSession(
  input: SessionServerGuardInput
): SessionServerGuardDecision {
  const sessionId = input.sessionId ?? defaultSessionId();
  if (!sessionId) return { reject: false };

  const currentProjectDir = normalizeDir(input.currentProjectDir ?? defaultCurrentProjectDir());
  const targetDir = normalizeDir(input.targetDir ?? currentProjectDir);

  if (targetDir !== currentProjectDir) return { reject: false };

  const stateDir = input.stateDir ?? path.join(currentProjectDir, '.instar');
  const base = {
    reject: true,
    message: `Cannot '${input.action}' for this agent from inside a session (session ${sessionId}).`,
    detail: 'The managing server owns this session. Restarting it from here can strand the conversation.',
  };
  // Only an agent that runs a local test line has a test-line owner to ask; every other agent
  // is told to ask its operator, who can restart it from the chat with /restart.
  if (!fs.existsSync(path.join(stateDir, 'state', 'local-verify'))) {
    return { ...base, next: 'Ask your operator for a restart; they can use /restart in the chat.' };
  }
  const verifyRun = readLocalVerifyRunState(stateDir);
  return {
    ...base,
    verifyRun,
    next: `${VERIFY_RUN_LINE[verifyRun]} Ask the test-line owner for a gap before any restart of this server, and wait for their answer.`,
  };
}
