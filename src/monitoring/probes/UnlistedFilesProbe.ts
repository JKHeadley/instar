/**
 * Unlisted Files Probe — Tier 3 (one line in the health view, never a message to a person).
 *
 * Every `git status` in the agent's home goes through all files that are neither tracked nor listed in .gitignore.
 * With very many of them each call costs seconds of processor time, and nothing said so. Git counts them itself here;
 * the count runs only with the scheduled review.
 */

import type { Probe, ProbeResult } from '../SystemReviewer.js';
import { SafeGitExecutor } from '../../core/SafeGitExecutor.js';

/** Above this many files the line names the number and the fullest folders. */
export const UNLISTED_FILES_LIMIT = 50_000;
const COUNT_TIMEOUT_MS = 20_000;
const FOLDERS_NAMED = 3;

export interface UnlistedFilesProbeDeps {
  /** The agent's home, the folder git runs in */
  home: string;
  /** Test seam; default UNLISTED_FILES_LIMIT */
  limit?: number;
}

interface UnlistedCount { total: number; folders: Array<[string, number]>; finished: boolean }

/** The first two folder names of a path: enough to say where the files lie. */
function folderOf(file: string): string {
  const parts = file.split('/');
  return parts.slice(0, Math.min(2, parts.length - 1)).join('/') || 'the top folder';
}

function countUnlisted(home: string): Promise<UnlistedCount> {
  return new Promise((resolve, reject) => {
    const child = SafeGitExecutor.readStream(['--no-optional-locks', 'ls-files', '-z', '--others', '--exclude-standard'], {
      cwd: home, operation: 'src/monitoring/probes/UnlistedFilesProbe.ts:countUnlisted', timeout: COUNT_TIMEOUT_MS, stdio: ['ignore', 'pipe', 'ignore'],
    });
    const perFolder = new Map<string, number>();
    let total = 0;
    let rest = '';
    child.stdout?.setEncoding('utf-8');
    child.stdout?.on('data', (chunk: string) => {
      const names = (rest + chunk).split('\0');
      rest = names.pop() ?? '';
      total += names.length;
      for (const name of names) perFolder.set(folderOf(name), (perFolder.get(folderOf(name)) ?? 0) + 1);
    });
    child.once('error', reject);
    child.once('close', (code, signal) => {
      if (code !== 0 && signal === null) { reject(new Error(`git ended with ${code}`)); return; }
      resolve({ total, finished: code === 0, folders: [...perFolder].sort((a, b) => b[1] - a[1]).slice(0, FOLDERS_NAMED) });
    });
  });
}

export function createUnlistedFilesProbes(deps: UnlistedFilesProbeDeps): Probe[] {
  const limit = deps.limit ?? UNLISTED_FILES_LIMIT;
  const n = (value: number) => value.toLocaleString('en-US');
  return [{
    id: 'instar.platform.unlisted-files',
    name: 'Files git goes through',
    tier: 3,
    feature: 'Platform Readiness',
    timeoutMs: COUNT_TIMEOUT_MS + 5_000,
    prerequisites: () => true,
    async run(): Promise<ProbeResult> {
      const start = Date.now();
      const result = (passed: boolean, description: string, more: Partial<ProbeResult> = {}): ProbeResult =>
        ({ probeId: this.id, name: this.name, tier: 3, durationMs: Date.now() - start, passed, description, ...more });
      try {
        const { total, folders, finished } = await countUnlisted(deps.home);
        const diagnostics = { total, finished, limit, folders: Object.fromEntries(folders) };
        const counted = `${n(total)} files in this agent's home are neither in git nor in .gitignore`;
        if (finished && total <= limit) return result(true, counted, { diagnostics });
        // The folder names stay in the description: only `error` and `remediation` go into a fault report.
        const where = folders.length ? ` Most lie in ${folders.map(([folder, count]) => `${folder} (${n(count)})`).join(', ')}.` : '';
        return result(false, `Git goes through very many files at every check.${where}`, {
          diagnostics,
          error: finished ? counted : `Git did not finish counting the files in this agent's home within ${COUNT_TIMEOUT_MS / 1000} seconds, ${n(total)} so far`,
          remediation: ['Add folders that hold only run-time files to the .gitignore of this home, after checking that git sync does not carry them'],
        });
      } catch (err) {
        // Not a git folder, or git is missing: there is nothing to count, and the line says so.
        return result(true, 'The files outside .gitignore were not counted', { diagnostics: { reason: err instanceof Error ? err.message : String(err) } });
      }
    },
  }];
}
