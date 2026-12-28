/**
 * Earlier Git backups of an agent's state could take settings, machine keys or the secret store
 * along. This looks once, by names only, whether that happened and whether it was sent, and has the
 * owner told once. It reads; it never changes, sends or removes anything in a copy.
 *
 * Sent counts as proven in two ways only, and the two are kept apart. FETCH_HEAD: Git writes the
 * address and the branch beside the commit it found there. Or Git's own record of a successful push
 * ("update by push") with the exact commit; that one names no address, so none is claimed.
 * Everything else is a private note.
 *
 * Known window: if this stops between the post and its mark, or the lead is gone before another
 * machine has read its mark, the owner can get the same message a second time. Never none.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseGitHubRepo } from '../recommended/githubBackup.js';
import { LOCAL_ONLY_HISTORY, LOCAL_ONLY_PATTERNS } from './GitStateManager.js';
import { isSettingsFile } from './keyMaterialPaths.js';
import { SafeGitExecutor } from './SafeGitExecutor.js';

/** In the order they are named in the message. */
const KINDS = { settings: 'settings', keys: 'machine keys', secrets: 'the secret store' } as const;
type Kind = keyof typeof KINDS;
const ALL_KINDS = Object.keys(KINDS) as Kind[];
export type Visibility = 'public' | 'private' | 'unknown';
/** The one with the most to lose first: two machines may know different things about one backup. */
const VISIBILITIES: readonly Visibility[] = ['public', 'unknown', 'private'];

/**
 * Files that hold a key, a token or a secret a person would replace. The backup leaves out more than
 * these (import lists, records of the owner, seen button taps); those are no reason to replace a key.
 */
const KEY_FILES = [
  'identity.json', 'threadline/identity.json', 'threadline/inbox-hmac.key', 'threadline/invitation-secret.key', 'threadline/secure-invitations.json',
  'machine/signing-key.pem', 'machine/encryption-key.pem', 'machine/secrets-master.key', 'machine/owner-record-key.pem',
  'relay-tokens.json', 'local-state/keys.enc', 'origin-sessions-', 'remediation-keys.age', 'telemetry/local-secret',
  'state/.manifest-key', 'state/always-available-token', 'state/conversation-bind-token.secret', 'state/fold-leases/.local-key.pem',
  'state/inbound-delivery.hmac-key', 'state/lifeline-ingress-secret', 'state/local-mcp-secret', 'state/same-network-tls.key', 'state/telegram-test-groups.key',
];
function kindOf(name: string): Kind | null {
  if (isSettingsFile(name)) return 'settings';
  if (name.startsWith('secrets/')) return 'secrets';
  if (/^machine-ssh\/.*-ed25519-/.test(name) && !name.endsWith('.pub')) return 'keys';
  return KEY_FILES.some((prefix) => name.startsWith(prefix)) && !name.endsWith('.guard.json') ? 'keys' : null;
}

const kindsOf = (names: string[]): Kind[] => ALL_KINDS.filter((k) => names.some((n) => kindOf(n) === k));

/** `key` stands for one backup and one kind of proof, the same on every machine. No name, no address. */
export interface SentBackup { key: string; kinds: Kind[]; visibility: Visibility }
/** What one machine tells the others: kinds and opaque marks, nothing else. */
export interface BackupHold { sent: SentBackup[]; told: string[] }
/** 'other-private': files the backup leaves out, but none with a key; a private remark, never read as clean. */
type Note = 'nothing' | 'only-local' | 'other-private' | 'sent' | 'incomplete';
interface Saved extends BackupHold { note: Note }

const DAY_MS = 24 * 60 * 60_000;
const MARK = /^[0-9a-f]{64}$/;
const mark = (...parts: string[]): string => crypto.createHash('sha256').update(['earlier-backup', ...parts].join('\0')).digest('hex');
const file = (stateDir: string): string => path.join(stateDir, 'state', 'earlier-backup.json');
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v.slice(0, 200) : []);

/** Another machine's word, or a file on disk: only what is known by name gets through. */
function clean(raw: unknown): BackupHold {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    told: list(r.told).filter((k): k is string => typeof k === 'string' && MARK.test(k)),
    sent: list(r.sent).flatMap((x) => {
      const s = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
      const kinds = ALL_KINDS.filter((k) => list(s.kinds).includes(k));
      if (typeof s.key !== 'string' || !MARK.test(s.key) || kinds.length === 0) return [];
      return [{ key: s.key, kinds, visibility: VISIBILITIES.find((v) => v === s.visibility) ?? 'unknown' }];
    }),
  };
}

function read(stateDir: string): Saved | null {
  try {
    const raw = JSON.parse(fs.readFileSync(file(stateDir), 'utf8')) as { note?: Note };
    return { note: raw.note ?? 'incomplete', ...clean(raw) };
  } catch {
    return null; // @silent-fallback-ok: no file yet, or not readable: the look is made again
  }
}

/** For the other machines; undefined when there is nothing to say. */
export function backupHold(stateDir: string): BackupHold | undefined {
  const s = read(stateDir);
  return s && (s.sent.length || s.told.length) ? { sent: s.sent, told: s.told } : undefined;
}

/** One entry for each backup: every kind anybody found, and the visibility with the most to lose. */
function merge(all: readonly SentBackup[]): SentBackup[] {
  const out = new Map<string, SentBackup>();
  for (const s of all) {
    const had = out.get(s.key) ?? s;
    out.set(s.key, {
      key: s.key,
      kinds: ALL_KINDS.filter((k) => had.kinds.includes(k) || s.kinds.includes(k)),
      visibility: VISIBILITIES.find((v) => v === had.visibility || v === s.visibility)!,
    });
  }
  return [...out.values()];
}

const urgent = (s: SentBackup): boolean => s.visibility !== 'private';
/** What is said of a backup. It changes, and is said once more, only with a further kind or from mild to urgent. */
const toldMark = (s: SentBackup): string => mark('told', s.key, s.kinds.join(), String(urgent(s)));
/** What the owner has not heard. */
export const dueBackups = (h: BackupHold): SentBackup[] => h.sent.filter((s) => !h.told.includes(toldMark(s)));
export function noteTold(h: BackupHold, s: SentBackup): void { h.told.push(toldMark(s)); }

export function backupNotice(s: SentBackup): { conditionKey: string; title: string; text: string; once: true; urgent: boolean } {
  const names = s.kinds.map((k) => KINDS[k]);
  const what = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
  const text = s.visibility === 'private'
    ? `Your agent's Git backup included ${what}. The repository is private. Anyone with access to that copy may still have those files. The update prevents new uploads of these files. Would you like me to help replace the affected keys?`
    : `Your agent's Git backup included ${what}. ${s.visibility === 'public' ? 'The repository is public, so anyone could have copied them.' : "I couldn't verify who can see the repository."} The update prevents new uploads, but it doesn't remove the old copies. I recommend replacing the affected keys now. Shall I start?`;
  return { conditionKey: `earlier-git-backup:${toldMark(s)}`, title: "Your agent's earlier Git backup", text, once: true, urgent: urgent(s) };
}

export interface EarlierBackupDeps {
  stateDir: string;
  /** The branch the ordinary Git backup sends; the recommended one always sends to main. */
  branch?: string;
  visibility: (repo: string) => Promise<Visibility>;
  /** False means the owner was not reached; the next pass tries again. */
  raise: (notice: ReturnType<typeof backupNotice>) => Promise<boolean>;
}

export class EarlierBackupCheck {
  private state: Saved;
  private lookAgainAt = 0;
  private running = false;
  private saved = '';

  constructor(private readonly deps: EarlierBackupDeps) {
    const kept = read(deps.stateDir);
    this.state = kept ?? { note: 'incomplete', told: [], sent: [] };
    if (kept) this.saved = JSON.stringify(kept);
  }

  /** One turn: look if that is still open, exchange with the other machines, and let the lead tell. Never throws. */
  async pass(leads: () => boolean, peerHolds: () => Promise<ReadonlyArray<Record<string, unknown>>>): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.look();
      if (!leads() && dueBackups(this.state).length === 0) return;
      // A machine that does not answer is asked again next time. What the others say is kept
      // before the owner is told: the machine that found it may be away when a failed post is tried again.
      const holds = (await peerHolds().catch(() => [])).map((h) => clean(h.earlierBackup));
      this.state.sent = merge([...this.state.sent, ...holds.flatMap((h) => h.sent)]);
      this.state.told = [...new Set([...this.state.told, ...holds.flatMap((h) => h.told)])];
      this.save();
      /* @self-action-controller: earlier-git-backup-notice */
      for (const s of dueBackups(this.state)) {
        if (!leads()) return;
        if (!(await this.deps.raise(backupNotice(s)).catch(() => false))) continue;
        noteTold(this.state, s);
        this.save();
      }
    } catch {
      // @silent-fallback-ok: the next pass goes on. A fixed text, because Git's own words may name private files.
      console.warn('[earlier-backup] pass stopped, the next one goes on.');
    } finally {
      this.running = false;
    }
  }

  private save(): void {
    const text = JSON.stringify(this.state);
    if (text === this.saved) return;
    try {
      const target = file(this.deps.stateDir);
      const temp = `${target}.${process.pid}.tmp`;
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(temp, text, { mode: 0o600 });
      fs.renameSync(temp, target);
      this.saved = text;
    } catch {
      // @silent-fallback-ok: this server still knows it, and the owner is told all the same
      console.warn('[earlier-backup] The result could not be saved.');
    }
  }

  private git(...args: string[]): Promise<string> {
    return SafeGitExecutor.read(args, { cwd: this.deps.stateDir, operation: 'src/core/earlierBackup.ts', timeout: 60_000 });
  }

  /** Once for a backup. Only a look that could not be finished is made again: after a start, and once a day. */
  private async look(): Promise<void> {
    if (this.state.note !== 'incomplete' || Date.now() < this.lookAgainAt || !fs.existsSync(path.join(this.deps.stateDir, '.git'))) return;
    this.lookAgainAt = Date.now() + DAY_MS;
    let whole = true;
    // One record or branch that cannot be read takes nothing away from the others: what they prove is told now.
    const part = async <T>(read: () => Promise<T>): Promise<T | null> => {
      try { return await read(); } catch { whole = false; return null; } // @silent-fallback-ok: kept as incomplete and looked at again
    };
    for (const branch of new Set([this.deps.branch ?? 'main', 'main'])) {
      const covered = await part(() => this.lookAtAddress(branch));
      await part(() => this.lookAtPushes(branch, covered));
    }
    const names = await part(() => this.names(['--all']));
    // A cut-off history proves nothing about what is missing from it.
    await part(async () => { if ((await this.git('rev-parse', '--is-shallow-repository')).trim() !== 'false') whole = false; });
    this.state.note = !whole ? 'incomplete' : this.state.sent.length ? 'sent' : kindsOf(names!).length ? 'only-local' : names!.length ? 'other-private' : 'nothing';
    this.save();
  }

  private add(found: SentBackup): void {
    this.state.sent = merge([...this.state.sent, found]);
  }

  /** Answers the commit that was found, when the owner hears of it as urgent. */
  private async lookAtAddress(branch: string): Promise<string | null> {
    const found = await this.fetched(branch);
    const kinds = found ? kindsOf(await this.names([found.tip])) : [];
    if (!found || !kinds.length) return null;
    const repo = parseGitHubRepo(plain(found.address));
    const visibility = repo ? await this.deps.visibility(repo).catch(() => 'unknown' as const) : 'unknown';
    this.add({ key: mark('place', place(found.address), branch), kinds, visibility });
    return visibility === 'private' ? null : found.tip;
  }

  /**
   * A pushed commit that is in the history found at the address is that same copy. Any later one, or
   * one beside a private copy, may have gone elsewhere: its whole history counts, and no address is claimed.
   */
  private async lookAtPushes(branch: string, covered: string | null): Promise<void> {
    let pushed = await this.pushed(branch);
    if (covered && pushed.length) {
      const later = new Set<string>();
      for (const some of parts(pushed)) for (const c of (await this.git('rev-list', ...some, '--not', covered)).split('\n')) later.add(c);
      pushed = pushed.filter((c) => later.has(c));
    }
    const kinds = pushed.length ? kindsOf(await this.names(pushed)) : [];
    if (!kinds.length) return;
    // The first commit is the same on every machine that shares this history, and says nothing about it.
    const first = (await this.git('rev-list', '--max-parents=0', pushed[0])).split('\n').filter(Boolean).sort()[0];
    this.add({ key: mark('push', first, branch), kinds, visibility: 'unknown' });
  }

  /** The commit that the last fetch found at the backup's own address, on this branch. */
  private async fetched(branch: string): Promise<{ tip: string; address: string } | null> {
    const own = (await this.git('remote', '-v')).split('\n').map((l) => /^origin\t(.+) \(push\)$/.exec(l)?.[1]).find(Boolean);
    if (!own) return null;
    const head = path.resolve(this.deps.stateDir, (await this.git('rev-parse', '--git-path', 'FETCH_HEAD')).trim());
    let text = '';
    try { text = fs.readFileSync(head, 'utf8'); } catch (err) { if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err; }
    for (const line of text.split('\n')) {
      const m = /^([0-9a-f]{40,64})\t[^\t]*\tbranch '(.+)' of (.+)$/.exec(line);
      if (m && m[2] === branch && place(m[3]) === place(own)) return { tip: m[1], address: own };
    }
    return null;
  }

  /** Commits that Git itself recorded as pushed, newest first. The record names no address. */
  private async pushed(branch: string): Promise<string[]> {
    const ref = `refs/remotes/origin/${branch}`;
    if (!(await this.git('for-each-ref', '--format=%(refname)', ref)).split('\n').includes(ref)) return [];
    const lines = (await this.git('log', '-g', '--format=%H %gs', ref, '--')).split('\n');
    return [...new Set(lines.flatMap((l) => /^([0-9a-f]{40,64}) update by push$/.exec(l)?.[1] ?? []))];
  }

  /** Names of the files a backup leaves out, anywhere in the history behind these commits. */
  private async names(from: string[]): Promise<string[]> {
    const out = new Set<string>();
    for (const some of parts(from)) {
      for (const name of (await this.git(...LOCAL_ONLY_HISTORY, ...some, '--', ...LOCAL_ONLY_PATTERNS)).split('\0')) if (name) out.add(name);
    }
    return [...out];
  }
}

/** A command line has a limit; a long record of pushes is asked in pieces, none is left out. */
function parts(commits: string[]): string[][] {
  return Array.from({ length: Math.ceil(commits.length / 1000) }, (_, i) => commits.slice(i * 1000, (i + 1) * 1000));
}

/** One spelling for one place: Git drops ".git" and closing slashes in FETCH_HEAD, and GitHub has two addresses. */
const plain = (url: string): string => url.trim().replace(/^(https?:\/\/)[^@/]*@/, '$1').replace(/\/+$/, '').replace(/\.git$/, '');
const place = (url: string): string => parseGitHubRepo(plain(url))?.toLowerCase() ?? plain(url);
