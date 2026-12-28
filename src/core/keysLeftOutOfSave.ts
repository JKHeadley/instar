/**
 * Both Git saves of an agent folder leave out a file that holds a key: the one that shares it between machines (GitSync)
 * and the one of its own history (GitStateManager). This is the recognition, and the note of what was left out.
 *
 * Only keys with a form of their own count, so that ordinary saves pass. A key without such a form is not seen here,
 * unless another one stands in the same file.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_MAX_SCRUB_BYTES, DURABLE_SECRET_PATTERNS } from './durableSecretScrub.js';
import { SafeGitExecutor } from './SafeGitExecutor.js';

export interface LeftOutFile { file: string; kinds: string[] }

const FORMS = [
  // A label alone ("token: ...") stands on ordinary code words, and the loose session-key form on dotted names.
  ...DURABLE_SECRET_PATTERNS.filter(p => p.kind !== 'labeled-secret' && p.kind !== 'jwt'),
  { kind: 'jwt', regex: /\beyJ[A-Za-z0-9_-]{8,1024}\.eyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{16,}/g },
];

/** The kinds of the keys in this text, never their value. A text over the limit is not looked at. */
export function keyKindsIn(text: string): string[] {
  if (text.length > DEFAULT_MAX_SCRUB_BYTES) return [];
  return [...new Set(FORMS.filter(p => text.search(p.regex) >= 0).map(p => p.kind))];
}

/** The same for a file on the disk. A link, a folder or a missing file holds nothing that a save would take from here. */
export function keyKindsInFile(full: string): string[] {
  const stat = fs.lstatSync(full, { throwIfNoEntry: false });
  if (!stat?.isFile() || stat.size > DEFAULT_MAX_SCRUB_BYTES) return [];
  return keyKindsIn(fs.readFileSync(full, 'latin1'));
}

/** On, unless the owner switched it off: `gitBackup.leaveOutKeys: false` in config.json. Read at every save. */
export function leavesOutKeys(stateDir: string): boolean {
  try { return JSON.parse(fs.readFileSync(path.join(stateDir, 'config.json'), 'utf-8'))?.gitBackup?.leaveOutKeys !== false; }
  catch { return true; } // @silent-fallback-ok — nothing readable says off
}

/** Beside the machine key: never committed, and each machine has its own. */
const notePath = (stateDir: string) => path.join(stateDir, 'machine', 'git-save-left-out.json');

/** What the save leaves out now. A file whose key is gone, or that is gone itself, is no longer named. */
export function filesLeftOut(stateDir: string): LeftOutFile[] {
  if (!leavesOutKeys(stateDir)) return [];
  let noted: LeftOutFile[];
  try { noted = JSON.parse(fs.readFileSync(notePath(stateDir), 'utf-8')); } catch { return []; } // @silent-fallback-ok — nothing was left out yet
  return Array.isArray(noted) ? noted.flatMap(({ file }) => {
    const kinds = keyKindsInFile(path.join(path.dirname(stateDir), file));
    return kinds.length ? [{ file, kinds }] : [];
  }) : [];
}

/** Notes and says once per file what this save leaves out. `repoDir` is where the names count from. */
export function noteLeftOut(repoDir: string, stateDir: string, held: LeftOutFile[]): void {
  const before = filesLeftOut(stateDir);
  const found = held.map(({ file, kinds }) => ({ file: path.relative(path.dirname(stateDir), path.join(repoDir, file)), kinds }));
  const added = found.filter(f => !before.some(b => b.file === f.file && b.kinds.join() === f.kinds.join()));
  if (!added.length) return;
  const now = [...before.filter(b => !added.some(a => a.file === b.file)), ...added];
  fs.mkdirSync(path.dirname(notePath(stateDir)), { recursive: true, mode: 0o700 });
  fs.writeFileSync(notePath(stateDir), JSON.stringify(now), { mode: 0o600 });
  for (const { file, kinds } of added) {
    console.warn(`[Git save] Left out of the save, because it holds a key (${kinds.join(', ')}): ${JSON.stringify(file)}. The file stays on the disk as it is.`);
  }
}

/** The size out of Git's answer "number size" for exactly this blob; anything else is no answer. */
function blobSize(blob: string, answer: string): number {
  const size = answer.startsWith(`${blob} `) && /^\d+$/.test(answer.slice(blob.length + 1)) ? Number(answer.slice(blob.length + 1)) : NaN;
  if (!Number.isSafeInteger(size)) throw new Error('Unreadable staged file');
  return size;
}

/**
 * Takes the staged files that hold a key out of the index again and says how many. The index is read, not the disk: it is
 * what the commit takes. A removal carries no content, and a file over the limit is saved as before, not looked at.
 * Throws when something staged cannot be read; then nothing may be committed.
 */
export function takeStagedKeysOut(repoDir: string, stateDir: string): number {
  if (!leavesOutKeys(stateDir)) return 0;
  const git = (args: string[], input?: string, encoding: BufferEncoding = 'utf-8') => SafeGitExecutor.run(args, {
    cwd: repoDir, encoding, input, timeout: 60_000, stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 32 * 1024 * 1024,
    ...(args[0] === 'reset' ? { env: { GIT_LITERAL_PATHSPECS: '1' } } : {}), operation: 'src/core/keysLeftOutOfSave.ts:git',
  });
  const raw = git(['diff', '--cached', '--raw', '--no-abbrev', '--no-renames', '--diff-filter=d', '-z']).split('\0');
  const staged: Array<{ file: string; blob: string }> = [];
  for (let i = 0; i + 1 < raw.length; i += 2) {
    const blob = /^:\d{6} 100\d{3} [0-9a-f]+ ([0-9a-f]+) /.exec(raw[i])?.[1];
    if (blob) staged.push({ file: raw[i + 1], blob });
  }
  if (!staged.length) return 0;
  const ask = (part: typeof staged) => part.map(({ blob }) => blob).join('\n') + '\n';
  // Every blob must answer with its own number and size. One that does not, for example a missing one, stops the save.
  const sizes = git(['cat-file', '--batch-check=%(objectname) %(objectsize)'], ask(staged)).trimEnd().split('\n');
  if (sizes.length !== staged.length) throw new Error('Unreadable staged file');
  const small = staged.filter(({ blob }, n) => blobSize(blob, sizes[n]) <= DEFAULT_MAX_SCRUB_BYTES);
  const held: LeftOutFile[] = [];
  // A few at a time, so that one read stays small. latin1 keeps one character per byte, as the sizes count.
  for (let from = 0; from < small.length; from += 16) {
    const part = small.slice(from, from + 16);
    const out = git(['cat-file', '--batch=%(objectname) %(objectsize)'], ask(part), 'latin1');
    let at = 0;
    for (const { file, blob } of part) {
      const head = out.slice(at, out.indexOf('\n', at));
      const start = at + head.length + 1, end = start + blobSize(blob, head);
      if (out[end] !== '\n') throw new Error('Unreadable staged file');
      const kinds = keyKindsIn(out.slice(start, end));
      if (kinds.length) held.push({ file, kinds });
      at = end + 1;
    }
    if (at !== out.length) throw new Error('Unreadable staged file');
  }
  if (!held.length) return 0;
  git(['reset', '-q', '--pathspec-from-file=-', '--pathspec-file-nul'], held.map(({ file }) => file).join('\0') + '\0');
  noteLeftOut(repoDir, stateDir, held);
  return held.length;
}
