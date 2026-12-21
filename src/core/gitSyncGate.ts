/**
 * Governed by: Migration Parity
 * Governed by: Signal vs. Authority
 * Setup and upgrades use the same packaged script. Its classification can
 * advise model selection only after the ordinary admission check succeeds.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { SUPPORTED_FRAMEWORKS } from './TopicFrameworksStore.js';

export function scriptFrameworks(raw: unknown, defaults: readonly string[]): readonly string[] {
  const known = Array.isArray(raw)
    ? raw.filter(f => typeof f === 'string' && (SUPPORTED_FRAMEWORKS as readonly string[]).includes(f))
    : [];
  return known.length ? known : defaults;
}

export const syncCommand = 'bash ${CLAUDE_PROJECT_DIR}/.claude/scripts/git-sync-gate.sh';
export type SyncHint = 'clean' | 'state' | 'code';
export function syncHintFrom(stdout: string): SyncHint | undefined {
  const hint = stdout.endsWith('\n') ? stdout.slice(0, -1) : stdout;
  return hint === 'clean' || hint === 'state' || hint === 'code' ? hint : undefined;
}

const shipped = fileURLToPath(new URL('../../src/templates/scripts/git-sync-gate.sh', import.meta.url));
const legacy = new Set([
  '068dac2794373f0343d7dedc77a860ddff5cb4e075f4a0f6cef738e905fa6ad9',
  '87afa6b95e3b0d8387017bad19e5883a546645927a912333c259197f9987b432',
]);

function inspect(project: string) {
  const file = path.join(project, '.claude', 'scripts', 'git-sync-gate.sh');
  const st = fs.lstatSync(file, { throwIfNoEntry: false });
  if (st && (!st.isFile() || st.nlink !== 1)) throw new Error('Unexpected sync gate file');
  const raw = st ? fs.readFileSync(file, 'utf8') : undefined;
  return { file, st, raw };
}

export function installGitSyncGate(project: string, existingOnly = false): boolean {
  const { file, st, raw } = inspect(project);
  if (existingOnly && !st) return false;
  const content = fs.readFileSync(shipped, 'utf8');
  if (raw === content) return false;
  if (raw !== undefined && !legacy.has(createHash('sha256').update(raw).digest('hex'))) {
    if (raw.includes('/tmp/instar-git-sync-severity')) throw new Error('Custom git-sync gate requires review');
    return false;
  }
  SafeFsExecutor.atomicWriteFileSync(file, content, {
    operation: 'installGitSyncGate', mode: st ? st.mode & 0o777 : 0o755,
  });
  return true;
}

export function syncGateInvocation(project: string) {
  const { file, raw } = inspect(project);
  if (raw === undefined) throw new Error('Missing sync gate');
  const managed = raw === fs.readFileSync(shipped, 'utf8');
  if (!managed && raw.includes('/tmp/instar-git-sync-severity')) throw new Error('Sync gate needs an update');
  // Run the exact managed bytes that were compared. Custom commands keep their own output contract.
  return { managed, args: managed ? ['-c', raw, file] : [file] };
}
