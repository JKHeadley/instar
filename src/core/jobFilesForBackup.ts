/**
 * Which files of `jobs/`, `scripts/` and `hooks/custom/` go into a snapshot, and how many jobs point to a program
 * the snapshot does not hold. Without these two folders a restore lists every scheduled job and
 * each one runs into nothing. A hook somebody wrote for this agent comes back with no update either.
 *
 * Left out, and counted: caches, old copies, logs, key files, links, single files over 1 MB, and any
 * file with a credential in its CONTENT. A name is never a reason: `secret-get.mjs` is an ordinary
 * program that jobs need. Both folders together over 20 MB: both stay out, and the snapshot says so.
 * Hooks take only the room that the job programs leave; one that no longer fits stays out alone.
 *
 * A program that an active job names and that lies elsewhere in the agent's folder (`beside`) is saved by the same
 * rules, never through a link. A restore puts it back only where nothing lies yet, and turns the path of the
 * folder the snapshot was made in into the new one (`withNewHome`).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { detectOutboundCredential } from '../messaging/outbound-credential-guard.js';
import type { BackupJobFiles } from './types.js';

export const JOB_FOLDERS = ['jobs/', 'scripts/', 'hooks/custom/'] as const;
const MAX_FILE_BYTES = 1_000_000;
const MAX_TOTAL_BYTES = 20_000_000;
const NOT_NEEDED = /^(?:__pycache__|node_modules)$|\.pyc$|\.bak|\.new$|candidate|\.log$/i;
const KEY_FILE = /^\.env|\.(?:pem|key)$/i;
const PROGRAM = /[^\s"'`()<>|;&=,]{1,300}\.(?:sh|py|mjs|cjs|js|ts|rb|pl|ps1|swift)\b/g;

export interface JobFilePlan {
  files: Array<{ relative: string; absolute: string; size: number }>;
  /** Programs of active jobs elsewhere in the agent's folder; `relative` starts at that folder. */
  beside: Array<{ relative: string; absolute: string; size: number }>;
  leftOut: Record<string, number>;
}

export const inJobFolder = (relative: string): boolean => {
  const normalized = path.normalize(relative).split(path.sep).join('/');
  return JOB_FOLDERS.some((folder) => normalized.startsWith(folder));
};

// The server keeps working during a snapshot, so anything listed a moment ago can be gone.
function readText(file: string): string | null {
  try { return fs.readFileSync(file, 'utf-8'); } catch { return null; } // @silent-fallback-ok: callers count it or treat it as absent; one file never costs the whole snapshot
}
function namesIn(folder: string): string[] {
  try { return fs.readdirSync(folder); } catch { return []; } // @silent-fallback-ok: a folder that is absent or just went away holds nothing to save
}

/** `denied` is the backup's own blocked list: it stays in front of everything here. */
export function planJobFiles(stateDir: string, denied: (relative: string) => boolean): JobFilePlan {
  const leftOut: Record<string, number> = {};
  const leave = (reason: string): void => { leftOut[reason] = (leftOut[reason] ?? 0) + 1; };
  const found: JobFilePlan['files'] = [];
  const pending: string[] = JOB_FOLDERS.map((folder) => folder.slice(0, -1));
  while (pending.length > 0) {
    const relative = pending.pop()!;
    const absolute = path.join(stateDir, relative);
    const stat = fs.lstatSync(absolute, { throwIfNoEntry: false });
    if (!stat) continue;
    const name = path.basename(relative);
    if (denied(relative)) leave('blocked');
    else if (stat.isSymbolicLink()) leave('link');
    else if (NOT_NEEDED.test(name)) leave('cache-copy-or-log');
    else if (KEY_FILE.test(name)) leave('key-file');
    else if (stat.isDirectory()) for (const child of namesIn(absolute)) pending.push(path.join(relative, child));
    else if (!stat.isFile()) leave('not-a-plain-file');
    else if (stat.size > MAX_FILE_BYTES) leave('over-1-mb');
    else found.push({ relative, absolute, size: stat.size });
  }
  const isHook = (file: { relative: string }): boolean => file.relative.startsWith(`hooks${path.sep}`);
  let programs = found.filter((file) => !isHook(file));
  let room = MAX_TOTAL_BYTES - programs.reduce((sum, file) => sum + file.size, 0);
  if (room < 0) {
    console.warn(`[BackupManager] jobs/ and scripts/ hold more than 20 MB together: neither is in this snapshot (${programs.length} files)`);
    leftOut['folders-over-20-mb'] = programs.length;
    programs = [];
    room = MAX_TOTAL_BYTES;
  }
  const beside = besidePrograms(stateDir, denied, leave).filter((file) => {
    if (file.size > room) { leave('program-over-20-mb'); return false; }
    room -= file.size;
    return true;
  });
  const files = [...programs, ...found.filter(isHook)].filter((file) => {
    const text = readText(file.absolute);
    if (text === null) { leave('unreadable'); return false; }
    if (!detectOutboundCredential(text).detected) {
      if (!isHook(file)) return true;
      if (file.size > room) { leave('hook-over-20-mb'); return false; }
      room -= file.size;
      return true;
    }
    leave('credential-inside');
    console.warn(`[BackupManager] Left out, a credential seems to be inside: ${file.relative}`);
    return false;
  });
  return { files, beside, leftOut };
}

/** What active jobs name inside the agent's folder but outside the two job folders. */
function besidePrograms(stateDir: string, denied: (relative: string) => boolean, leave: (reason: string) => void): JobFilePlan['beside'] {
  if (!fs.existsSync(stateDir)) return [];
  const root = fs.realpathSync(stateDir);
  const home = path.dirname(root);
  const found = new Map<string, JobFilePlan['beside'][number]>();
  for (const name of new Set(activeJobs(stateDir).flatMap((job) => namedPrograms(root, job)))) {
    // The folder can be written in two ways when it is itself reached through a link (/tmp on a Mac).
    const relative = [home, path.dirname(path.resolve(stateDir))].map((from) => path.relative(from, name)).find(staysInside);
    if (relative === undefined) continue; // outside the agent's folder: counted by describeJobFiles
    const absolute = path.join(home, relative);
    const inState = path.relative(root, absolute);
    if (staysInside(inState) && inJobFolder(inState)) continue; // planJobFiles has judged it
    // The names come out of prose, so one can be impossible (`x.txt/y.py`, too long): it never costs the whole snapshot.
    try {
      const stat = fs.lstatSync(absolute, { throwIfNoEntry: false });
      if (!stat) continue;
      const parts = relative.split(path.sep);
      if (stat.isSymbolicLink() || fs.realpathSync(absolute) !== absolute) leave('link');
      else if (denied(staysInside(inState) ? inState : relative)) leave('blocked');
      else if (parts.some((part) => NOT_NEEDED.test(part))) leave('cache-copy-or-log');
      else if (parts.some((part) => KEY_FILE.test(part))) leave('key-file');
      else if (!stat.isFile()) leave('not-a-plain-file');
      else if (stat.size > MAX_FILE_BYTES) leave('over-1-mb');
      else {
        const text = readText(absolute);
        if (text === null) leave('unreadable');
        else if (detectOutboundCredential(text).detected) {
          leave('credential-inside');
          console.warn(`[BackupManager] Left out, a credential seems to be inside: ${relative}`);
        } else found.set(relative, { relative, absolute, size: stat.size });
      }
    } catch { leave('unreadable'); } // @silent-fallback-ok: counted here, and describeJobFiles counts the job
  }
  return [...found.values()];
}

export const staysInside = (relative: string): boolean =>
  relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);

/** `text` with the old folder replaced where it stands as a whole folder name: `/home/a` never hits `/home/ab`. */
export function withNewHome(text: string, oldHome: string, newHome: string): string {
  const escaped = oldHome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(new RegExp(`(?<![\\p{L}\\p{N}_.-])${escaped}(?![\\p{L}\\p{N}_-]|\\.[\\p{L}\\p{N}_])`, 'gu'), () => newHome);
}

/** The part of the manifest that keeps a snapshot from looking more complete than it is. */
export function describeJobFiles(stateDir: string, plan: JobFilePlan, savedFiles: string[], besideFiles: string[] = []): BackupJobFiles {
  const root = fs.realpathSync(stateDir);
  const saved = new Set([...savedFiles.map((file) => path.join(root, file)), ...besideFiles.map((file) => path.join(path.dirname(root), file))]);
  let jobsWithFileNotSaved = 0;
  for (const job of activeJobs(stateDir)) if (programsOf(root, job).some((file) => !saved.has(file))) jobsWithFileNotSaved++;
  if (jobsWithFileNotSaved > 0) console.warn(`[BackupManager] ${jobsWithFileNotSaved} active job(s) use a program file that is not in this snapshot`);
  return { saved: savedFiles.filter(inJobFolder).length, leftOut: plan.leftOut, jobsWithFileNotSaved };
}

type Job = { slug?: string; enabled?: boolean; origin?: string; gate?: unknown; requiredPaths?: unknown; execute?: { type?: string; value?: unknown; args?: unknown } };

function activeJobs(stateDir: string): Job[] {
  const bySlug = new Map<string, Job>();
  const read = (file: string): unknown => {
    const text = readText(file);
    if (text === null) return null;
    try { return JSON.parse(text); } catch { // @silent-fallback-ok: named in the log here, and the job loader reports a broken job file itself
      console.warn(`[BackupManager] Job file not readable, its jobs are not counted: ${path.basename(file)}`);
      return null;
    }
  };
  const add = (job: Job | null): void => { if (job && typeof job.slug === 'string') bySlug.set(job.slug, job); };
  const list = read(path.join(stateDir, 'jobs.json'));
  for (const job of Array.isArray(list) ? list : []) add(job);
  const schedule = path.join(stateDir, 'jobs', 'schedule');
  // The per-job file wins over an entry of the old list with the same name.
  for (const name of namesIn(schedule)) if (name.endsWith('.json')) add(read(path.join(schedule, name)) as Job | null);
  return [...bySlug.values()].filter((job) => job.enabled === true);
}

/** Program files a job names in its command, gate, needed paths or instructions, as far as they exist here. */
const programsOf = (root: string, job: Job): string[] => namedPrograms(root, job).flatMap(existing);

function namedPrograms(root: string, job: Job): string[] {
  const { type, value, args } = job.execute ?? {};
  if (type === 'script' && job.origin === 'instar') return [path.join(root, 'jobs', 'instar', 'scripts', String(value))];
  const words = [value, args, job.gate, ...(Array.isArray(job.requiredPaths) ? job.requiredPaths : [])];
  if (type === 'agentmd') {
    words.push(readText(path.join(root, 'jobs', job.origin === 'instar' ? 'instar' : 'user', `${job.slug}.md`)));
  }
  const names = new Set(words.filter((word) => typeof word === 'string').join('\n').match(PROGRAM) ?? []);
  return [...names].map((name) => path.resolve(path.dirname(root), name.replace(/^~(?=\/)/, os.homedir()).replace(/^\$\{?\w+\}?\//, '')));
}

function existing(file: string): string[] {
  try { return fs.statSync(file).isFile() ? [fs.realpathSync(file)] : []; } catch { return []; } // @silent-fallback-ok: a file that is missing here already is not something this snapshot lost
}
