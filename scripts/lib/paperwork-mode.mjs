// safe-git-allow: paperwork-mode owed record — READ-ONLY git only (rev-parse --abbrev-ref HEAD, rev-parse HEAD).
/**
 * paperwork-mode.mjs — one switch that turns the LOCAL paperwork checks in
 * scripts/pre-push-gate.js and scripts/instar-dev-precommit.js from REFUSE into
 * WARN-AND-RECORD.
 *
 * Paperwork = release-note presence/format, version-not-lower, internal-only
 * fragment lane, side-effects review recency, the
 * /instar-dev trace + artifact, and the Tier-2 spec stamps. Engineering checks
 * (lints, adapter contract evidence, URL.pathname guard, secret scan, …) are
 * NOT governed by this switch and keep refusing. Neither is the release note for
 * a release-relevant push (pre-push-gate.js 3b): the landing tool refuses that
 * miss with no switch, so warning here only moved the refusal after the full run.
 *
 * OFF by default. ON only when:
 *   - the environment variable INSTAR_PAPERWORK_MODE is exactly "warn", or
 *   - the file $HOME/.instar/paperwork-mode exists and its trimmed content is
 *     exactly "warn" (ignored under VITEST, so a machine that turned the switch
 *     on cannot change what the repo's own refusal tests observe).
 * Anything else — absent, empty, "refuse", garbage — means today's refuse
 * behavior, byte for byte.
 *
 * When ON, a covered check that fails prints one warning block and appends one
 * JSON line to $HOME/.instar/paperwork-owed.jsonl so the owed paperwork is a
 * durable record, not a scrolled-away message. Recording never throws.
 *
 * Plain ESM, no dependencies: these scripts run before TypeScript is compiled.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

export const PAPERWORK_WARN_PREFIX = '⚠️ paperwork owed (warn mode):';
export const PAPERWORK_MODE_FILE = path.join('.instar', 'paperwork-mode');
export const PAPERWORK_OWED_FILE = path.join('.instar', 'paperwork-owed.jsonl');

function homeOf(env) {
  return env.HOME || os.homedir();
}

/**
 * @param {{ env?: Record<string, string | undefined> }} [opts]
 * @returns {'warn' | 'refuse'}
 */
export function resolvePaperworkMode({ env = process.env } = {}) {
  if (env.INSTAR_PAPERWORK_MODE === 'warn') return 'warn';
  if (env.VITEST) return 'refuse';
  try {
    const content = fs.readFileSync(path.join(homeOf(env), PAPERWORK_MODE_FILE), 'utf8');
    if (content.trim() === 'warn') return 'warn';
  } catch {
    // Absent or unreadable file: refuse mode (today's behavior).
  }
  return 'refuse';
}

/** The one line printed at the start of a hook run in warn mode. */
export function paperworkModeBanner() {
  return 'paperwork mode: warn (owed items recorded in ~/.instar/paperwork-owed.jsonl)';
}

function gitRead(args, cwd) {
  try {
    const out = execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 3000 }).trim();
    return out || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Print the warning block for a failed paperwork check and append the owed
 * record. Never throws.
 *
 * @param {{ hook: 'pre-push' | 'pre-commit', check: string, message: string,
 *   cwd?: string, env?: Record<string, string | undefined>,
 *   log?: (line: string) => void }} opts
 */
export function owePaperwork({ hook, check, message, cwd, env = process.env, log = (l) => console.log(l) }) {
  const text = String(message ?? '');
  log('');
  log(`  ${PAPERWORK_WARN_PREFIX} ${check}`);
  for (const line of text.split('\n')) log(`      ${line}`);
  log('');
  try {
    const record = { ts: new Date().toISOString(), hook, check };
    if (cwd) {
      const branch = gitRead(['rev-parse', '--abbrev-ref', 'HEAD'], cwd);
      const head = gitRead(['rev-parse', 'HEAD'], cwd);
      if (branch) record.branch = branch;
      if (head) record.head = head;
    }
    record.message = text.slice(0, 300);
    const file = path.join(homeOf(env), PAPERWORK_OWED_FILE);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify(record) + '\n');
  } catch (err) {
    log(`  (could not record owed paperwork: ${err instanceof Error ? err.message : String(err)})`);
  }
}
