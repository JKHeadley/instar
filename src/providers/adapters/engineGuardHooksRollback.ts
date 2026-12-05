/**
 * Governed by: Framework-Agnostic — and Framework-Optimizing; No Silent Degradation to Brittle Fallback.
 *
 * The release-N+1 rollback step for the engine pre-tool guard hooks
 * (docs/specs/engine-guard-hooks-agy-gemini.md §5). WRITTEN AND TESTED BUT NOT REGISTERED: the
 * rollback release registers it in PostUpdateMigrator, together with the allow-everything stub
 * adapter literal. Nothing in this release calls it.
 * If Pi's guard is rolled back in the same release, the stub must keep the full adapter for
 * `--engine pi`: Pi sessions already running call the adapter on disk for every shell call, so an
 * allow-everything answer would leave them unguarded. It keeps the `pi` path in every later
 * release (docs/specs/pi-pretool-guard.md section 5).
 *
 * It acts only on this machine's own write record (`.instar/state/engine-guard-hooks/<machine>.json`):
 *  - Gemini: removes Instar's BeforeTool group from the project settings file of every recorded
 *    folder and of each worktree of its repository, keeping every other key, group and hook;
 *  - agy: deletes `hooks.json` (through SafeFsExecutor) from the work homes the boot refresh
 *    lists, the recorded work homes, and every slot folder's homes under the agent's account
 *    folder, when the file holds only `instar-guards` (a file with other hooks keeps them and
 *    loses only Instar's entry). Follow-me homes (`~/.antigravity-followme-*`) are left alone:
 *    other agents on the machine share them and may still need the hook.
 * Never throws; returns what it did and what it could not do.
 */
import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../../core/SafeFsExecutor.js';
import { SafeGitExecutor } from '../../core/SafeGitExecutor.js';
import { ENGINE_GUARD_HOOK_NAME, readEngineGuardRecord } from '../../core/engineGuardHooks.js';
import { agyHooksConfigPath } from './antigravity-cli/workHomeHooks.js';
import { atomicWritePrivate } from './antigravity-cli/workHomeMcp.js';
import {
  geminiProjectSettingsPath,
  gitCommonDir,
  planGeminiProjectSettingsRemoval,
} from './gemini-cli/geminiGuardHooks.js';

export interface EngineGuardRollbackResult {
  geminiCleaned: string[];
  agyRemoved: string[];
  agyEdited: string[];
  skippedFollowMe: string[];
  failures: Array<{ path: string; detail: string }>;
}

const FOLLOW_ME_RE = /(^|[\\/])\.antigravity-followme-[^\\/]*([\\/]|$)/;

/** Folders of the repository's worktrees: `git worktree list`, else `<common>/worktrees/<name>/gitdir`. */
export function listRepoWorktrees(folder: string): string[] {
  const out = new Set<string>();
  try {
    const text = SafeGitExecutor.readSync(['worktree', 'list', '--porcelain'], {
      cwd: folder, operation: 'engineGuardHooksRollback:worktree-list', sourceTreeReadOk: true, timeout: 10_000,
    });
    for (const line of text.split('\n')) if (line.startsWith('worktree ')) out.add(line.slice('worktree '.length).trim());
    if (out.size) return [...out];
  } catch {
    // @silent-fallback-ok — read the shared git folder's worktree records instead.
  }
  const common = gitCommonDir(folder);
  if (!common) return [];
  const wtRoot = path.join(common, 'worktrees');
  let names: string[] = [];
  try { names = fs.readdirSync(wtRoot); } catch { /* @silent-fallback-ok — no linked worktrees */ names = []; }
  for (const n of names) {
    try {
      const gitdir = fs.readFileSync(path.join(wtRoot, n, 'gitdir'), 'utf8').trim();
      if (gitdir) out.add(path.dirname(gitdir));
    } catch { /* @silent-fallback-ok — a pruned worktree record */ }
  }
  out.add(path.dirname(common));
  return [...out];
}

function cleanGeminiFolder(folder: string, result: EngineGuardRollbackResult): void {
  const file = geminiProjectSettingsPath(folder);
  let text: string | null;
  try { text = fs.readFileSync(file, 'utf8'); } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return;
    result.failures.push({ path: file, detail: err instanceof Error ? err.message : String(err) });
    return;
  }
  const plan = planGeminiProjectSettingsRemoval(text);
  if (!plan.ok) { result.failures.push({ path: file, detail: 'cannot be read as settings' }); return; }
  if (!plan.changed) return;
  try {
    SafeFsExecutor.atomicWriteFileSync(file, plan.text, { operation: 'engineGuardHooksRollback:gemini', mode: 0o644 });
    result.geminiCleaned.push(file);
  } catch (err) {
    result.failures.push({ path: file, detail: err instanceof Error ? err.message : String(err) });
  }
}

function cleanAgyHome(home: string, result: EngineGuardRollbackResult): void {
  const file = agyHooksConfigPath(home);
  if (FOLLOW_ME_RE.test(path.resolve(home))) { result.skippedFollowMe.push(home); return; }
  let text: string;
  try { text = fs.readFileSync(file, 'utf8'); } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') result.failures.push({ path: file, detail: err instanceof Error ? err.message : String(err) });
    return;
  }
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch {
    // @silent-fallback-ok — reported: an unparsable file is not Instar's to remove.
    result.failures.push({ path: file, detail: 'not valid JSON; left in place' });
    return;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !(ENGINE_GUARD_HOOK_NAME in (parsed as Record<string, unknown>))) return;
  const rest = { ...(parsed as Record<string, unknown>) };
  delete rest[ENGINE_GUARD_HOOK_NAME];
  try {
    if (Object.keys(rest).length === 0) {
      SafeFsExecutor.safeUnlinkSync(file, { operation: 'engineGuardHooksRollback:agy' });
      result.agyRemoved.push(file);
    } else {
      atomicWritePrivate(file, `${JSON.stringify(rest, null, 2)}\n`);
      result.agyEdited.push(file);
    }
  } catch (err) {
    result.failures.push({ path: file, detail: err instanceof Error ? err.message : String(err) });
  }
}

/** The homes inside every `antigravity-cli-*` slot folder under the agent's account folder. */
export function agySlotHomes(accountFolder: string): string[] {
  let names: string[] = [];
  try { names = fs.readdirSync(accountFolder); } catch { /* @silent-fallback-ok — no account folder on this machine */ return []; }
  const out: string[] = [];
  for (const n of names) {
    if (!n.startsWith('antigravity-cli-')) continue;
    for (const sub of ['tools', 'toolless']) out.push(path.join(accountFolder, n, sub));
  }
  return out;
}

export function rollbackEngineGuardHooks(input: {
  agentHome: string;
  machineId: string;
  /** The work homes the boot refresh lists on this machine. */
  bootListedWorkHomes: readonly string[];
  /** `~/.instar/accounts/<agent>` — every slot folder under it is cleaned. */
  agyAccountFolder: string;
}): EngineGuardRollbackResult {
  const result: EngineGuardRollbackResult = { geminiCleaned: [], agyRemoved: [], agyEdited: [], skippedFollowMe: [], failures: [] };
  const record = readEngineGuardRecord(input.agentHome, input.machineId);

  const geminiFolders = new Set<string>();
  for (const f of record.geminiFolders) {
    geminiFolders.add(f);
    try { for (const wt of listRepoWorktrees(f)) geminiFolders.add(wt); } catch { /* @silent-fallback-ok — the recorded folder alone */ }
  }
  for (const f of geminiFolders) cleanGeminiFolder(f, result);

  const agyHomes = new Set<string>([...input.bootListedWorkHomes, ...record.agyWorkHomes, ...agySlotHomes(input.agyAccountFolder)]);
  for (const h of agyHomes) cleanAgyHome(h, result);
  return result;
}
