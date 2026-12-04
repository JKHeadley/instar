/**
 * Wave 3: the AI-credit override verification for the INTERACTIVE launch mode (D121).
 *
 * The headless run (`agy -p`, lane 'job') proves only the headless mode, so an account that
 * holds AI credits stayed refused for interactive sessions forever. This is the same check in
 * the interactive mode: ONE turn in a throwaway tmux pane running the interactive launch
 * (buildAgyInteractiveCommand: `useG1Credits:false` asserted on the argv, the D25 allowlisted
 * env), the same fixed prompt and the same 30 s bound. The coordinator reads /credits before
 * and after and records the result with mode 'interactive' (helper C's record API).
 *
 * Outcome, read from the run's own log (records of the pane's own pid only, D91) and the pane:
 *  - 'quota-error' — the run's own log shows the quota wall (what the check needs);
 *  - 'completed'   — the reply came back (the account was not at the wall: proves nothing);
 *  - 'failed'      — anything else, including the bound running out.
 * The pane is always cleared and killed. Nothing reads agy's token.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { AgyUsagePanePorts } from '../cliUsage.js';
import { buildAgyInteractiveCommand } from './agyInteractive.js';
import { agyLogQuotaWallRecord, agyLogRunPid } from '../observability/sessionId.js';

export type AgyInteractiveVerifyOutcome = 'quota-error' | 'completed' | 'failed';

export const AGY_INTERACTIVE_VERIFY_SETTLE_MS = 4_000;
const POLL_MS = 1_000;

/** Did the pane show a reply to `prompt` (a line after the prompt's last echo that is the word)? */
export function agyPaneShowsReply(paneText: string, prompt: string, word = 'ok'): boolean {
  const lines = paneText.split(/\r?\n/);
  let at = -1;
  for (let i = 0; i < lines.length; i++) if (lines[i]!.includes(prompt)) at = i;
  if (at < 0) return false;
  const re = new RegExp(`^[\\s>•*·⏺-]*${word}[.!]?\\s*$`, 'i');
  return lines.slice(at + 1).some((l) => re.test(l));
}

/** The run's own quota wall in its log (a record from another pid — e.g. echoed tool output — never counts). */
export function agyLogShowsOwnWall(logText: string): boolean {
  const wall = agyLogQuotaWallRecord(logText);
  if (!wall) return false;
  const pid = agyLogRunPid(logText);
  return pid !== null && wall.pid === pid;
}

export async function runAgyInteractiveVerification(input: {
  bin: string;
  /** The account's WORK home (the interactive sessions' home). */
  home: string;
  /** A fresh, empty scratch folder (never a repo or a home). */
  cwd: string;
  prompt: string;
  timeoutSec: number;
  ports: AgyUsagePanePorts;
  /** The pane's environment (the D25 allowlist for the work purpose: policy.buildAgyEnv). */
  env: NodeJS.ProcessEnv;
  now?: () => number;
  settleMs?: number;
  /** Test seam (realpath for the trusted-workspace list). */
  realpath?: (p: string) => string;
}): Promise<{ outcome: AgyInteractiveVerifyOutcome; logShowsOverride: null; detail?: string }> {
  const now = input.now ?? Date.now;
  const sleep = input.ports.sleep ?? ((ms: number) => new Promise<void>((r) => { const t = setTimeout(r, ms); t.unref?.(); }));
  const logFile = path.join(input.cwd, 'agy-credit-verify-interactive.log');
  const cmd = buildAgyInteractiveCommand({ bin: input.bin, home: input.home, cwd: input.cwd, logFile, ...(input.realpath ? { realpath: input.realpath } : {}) });
  const name = `agy-credit-verify-${now().toString(36)}`;
  const readLog = (): string => { try { return fs.readFileSync(logFile, 'utf8'); } catch { return ''; } };
  try {
    try {
      await input.ports.start(name, [input.bin, ...cmd.args], { ...input.env, HOME: input.home, AGY_CLI_DISABLE_AUTO_UPDATE: 'true' }, input.cwd);
    } catch (err) {
      return { outcome: 'failed', logShowsOverride: null, detail: `launch failed: ${err instanceof Error ? err.message.slice(0, 120) : 'start'}` };
    }
    await sleep(input.settleMs ?? AGY_INTERACTIVE_VERIFY_SETTLE_MS);
    // A wall already in the log before the turn (agy can refuse at start) is the run's own too.
    if (agyLogShowsOwnWall(readLog())) return { outcome: 'quota-error', logShowsOverride: null };
    await input.ports.sendKeys(name, [input.prompt, 'Enter']);
    const deadline = now() + input.timeoutSec * 1000;
    while (now() < deadline) {
      await sleep(POLL_MS);
      if (agyLogShowsOwnWall(readLog())) return { outcome: 'quota-error', logShowsOverride: null };
      let pane = '';
      try { pane = await input.ports.capture(name); } catch { pane = ''; } // @silent-fallback-ok — the next poll reads again
      if (agyPaneShowsReply(pane, input.prompt)) return { outcome: 'completed', logShowsOverride: null };
    }
    return { outcome: 'failed', logShowsOverride: null, detail: `no reply and no quota error within ${input.timeoutSec} s` };
  } finally {
    try { await input.ports.kill(name); } catch { /* @silent-fallback-ok — the session reaper sweeps agy-credit-verify-* panes */ }
  }
}
