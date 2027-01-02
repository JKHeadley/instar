/**
 * The newest backup of this agent on one other computer of the same agent, once a night.
 *
 * A backup that lies only beside the original is lost together with it. With a second computer paired, this one
 * makes a snapshot in the night (BackupManager, in a worker), packs it and offers it to one paired computer. That
 * computer looks at its own free space and at what it is doing, then fetches the pack in small pieces, each sealed
 * for its key with the function that already carries secrets between our computers (`encryptForSync`). It unpacks
 * the pack beside its copies and compares every file with the check value written when the snapshot was made. Only a
 * copy that passed is kept and counted; the oldest beyond three goes after that, never before.
 *
 * Nothing is asked and nothing is stored with anybody else. An agent with one computer does nothing here.
 * Keys, passwords and settings are never in a snapshot (BackupManager's lists); the pack names them, so the way
 * back can say what has to be given again. Spec: docs/specs/backup-off-machine-copy.md
 */
import { execFileSync } from 'node:child_process';
import crypto, { type KeyObject } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { addUnpushedTo, type BackupRepos, type CopyCounts } from './backupUnpushed.js';
import { BackupManager } from './BackupManager.js';
import { runBackupSnapshotJob, runInBackupWorker, type BackupSnapshotJobInput } from './backupSnapshotJob.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { addDocumentsTo, beforeBackup } from '../documents/backup.js';
import { decryptFromSync, encryptForSync, type EncryptedSecretPayload } from './SecretStore.js';

export const COPIES_KEPT = 3;
export const COPY_FREE_FLOOR_BYTES = 10 * 1024 ** 3;
const PIECE_BYTES = 512 * 1024;
const HOUR = 60 * 60_000;
const CONTENTS = 'contents.json';
const OP = 'src/core/BackupSecondCopy.ts';
const SNAPSHOT_ID = /^\d{4}-\d{2}-\d{2}T\d{6}Z(-\d+)?$/;
const MACHINE_ID = /^[A-Za-z0-9_-]{1,80}$/;

interface NightPack extends PackFacts { unpushed?: CopyCounts }
export interface PackFacts { id: string; bytes: number; plainBytes: number; sha256: string }
export type BackupCopyCommand =
  | ({ type: 'backup-copy'; op: 'offer' } & PackFacts)
  | { type: 'backup-copy'; op: 'piece'; id: string; offset: number };
export type OfferAnswer = { ok: true; held: boolean } | { ok: false; reason: string };
export type PieceAnswer = { ok: true; sealed: EncryptedSecretPayload } | { ok: false; reason: string };

/** What the worker thread does: `pack` on the sending side, `check` on the receiving side and on the way back. */
export type SecondCopyJob =
  | { copyJob: 'pack'; repositories?: BackupRepos; snapshot: BackupSnapshotJobInput; secretNames: string[]; file: string }
  | { copyJob: 'check'; file: string; sha256: string | null; id: string; into: string; keep: boolean };
interface Contents { files: Record<string, string>; notInCopy: string[] }

const remove = (target: string): void => SafeFsExecutor.safeRmSync(target, { recursive: true, force: true, operation: OP });

/** Left alone, a Mac's tar adds `._` files that are in no list and rewrites names such as "ü"; its GNU format keeps every byte. */
// lint-allow-sync-spawn: runs only inside the backup worker thread, so the runtime's event loop never waits for it.
const tar = (...args: string[]): void => { execFileSync('tar', args, { stdio: 'ignore', env: { ...process.env, COPYFILE_DISABLE: '1' } }); };
const KEEP_NAMES = process.platform === 'darwin' ? ['--format=gnutar'] : [];

function hashOf(file: string): string {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(file, 'r');
  try {
    const buffer = Buffer.alloc(1024 * 1024);
    for (let n = fs.readSync(fd, buffer); n > 0; n = fs.readSync(fd, buffer)) hash.update(buffer.subarray(0, n));
  } finally { fs.closeSync(fd); }
  return hash.digest('hex');
}

function filesBelow(dir: string, prefix = ''): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? filesBelow(path.join(dir, e.name), `${prefix}${e.name}/`) : [`${prefix}${e.name}`]);
}

/** Runs in the worker (backupSnapshot.worker.ts); synchronous, so a test can call it directly. */
export function runSecondCopyJob(job: SecondCopyJob): NightPack | Contents {
  if (job.copyJob === 'pack') {
    const snapshot = runBackupSnapshotJob(job.snapshot);
    const dir = path.join(job.snapshot.stateDir, 'backups', snapshot.id);
    try {
      const documents = addDocumentsTo(job.snapshot.stateDir, dir);
      const work = addUnpushedTo(job.repositories, job.snapshot.stateDir, dir);
      const files = Object.fromEntries(filesBelow(dir).map((name) => [name, hashOf(path.join(dir, name))]));
      const contents: Contents = { files, notInCopy: ['config.json', ...job.secretNames] };
      fs.writeFileSync(path.join(dir, CONTENTS), JSON.stringify(contents), { mode: 0o600 });
      fs.mkdirSync(path.dirname(job.file), { recursive: true, mode: 0o700 });
      remove(job.file);
      fs.closeSync(fs.openSync(job.file, 'wx', 0o600));
      tar(...KEEP_NAMES, '-czf', job.file, '-C', path.dirname(dir), snapshot.id);
      return { id: snapshot.id, bytes: fs.statSync(job.file).size, plainBytes: snapshot.totalBytes + documents + work.bytes, unpushed: work.counts, sha256: hashOf(job.file) };
    } finally { remove(dir); } // the pack is what travels; this computer's own snapshots stay as they were, also when packing fails
  }
  if (job.sha256 !== null && hashOf(job.file) !== job.sha256) throw new Error('the pack is not the one that was sent');
  const room = path.join(job.into, `.opening-${job.id}`);
  remove(room);
  fs.mkdirSync(room, { recursive: true, mode: 0o700 });
  try {
    tar('-xzf', job.file, '-C', room);
    const dir = path.join(room, job.id);
    const contents = JSON.parse(fs.readFileSync(path.join(dir, CONTENTS), 'utf-8')) as Contents;
    const there = filesBelow(dir).filter((name) => name !== CONTENTS);
    const wrong = Object.keys(contents.files).find((name) => !there.includes(name) || !fs.lstatSync(path.join(dir, name)).isFile() || hashOf(path.join(dir, name)) !== contents.files[name])
      ?? there.find((name) => !(name in contents.files));
    if (wrong !== undefined) throw new Error(`a file does not match: ${wrong}`);
    if (job.keep) {
      const target = path.join(job.into, job.id);
      if (fs.existsSync(target)) throw new Error('this backup is already here');
      fs.renameSync(dir, target);
    }
    return contents;
  } finally { remove(room); }
}

export interface SecondCopyDeps {
  stateDir: string;
  backup?: BackupSnapshotJobInput['config'];
  /** This agent's other active computers that are not known to be offline, with their sealing key. */
  peers: () => Array<{ machineId: string; key: string }>;
  send: (machineId: string, command: BackupCopyCommand, timeoutMs: number) => Promise<{ ok: boolean; result?: unknown; reason?: string }>;
  ownKey: () => KeyObject;
  secretNames: () => string[];
  repositories?: () => BackupRepos | undefined;
  /** True while this computer has better things to do than to fetch a copy (tests, high load). */
  busy: () => boolean;
  freeBytes?: (dir: string) => Promise<number>;
  now?: () => Date;
  runJob?: (job: SecondCopyJob) => Promise<PackFacts | Contents>;
}
interface SenderState { unpushed?: CopyCounts; seen?: number; tried?: number; last?: { id: string; to: string; at: number }; out?: PackFacts & { to: string | null; at: number }; refused?: string }
export interface HeldCopy { from: string; id: string; bytes: number }

export class BackupSecondCopy {
  private ticking = false;
  private fetching = false;
  private readonly root: string;
  private readonly statePath: string;
  private readonly outFile: string;

  constructor(private readonly d: SecondCopyDeps) {
    this.root = path.join(d.stateDir, 'state', 'machine-local', 'backup-copies');
    this.statePath = path.join(this.root, 'sent.json');
    this.outFile = path.join(this.root, 'outgoing.tgz');
  }

  private now(): Date { return this.d.now?.() ?? new Date(); }
  private job(job: SecondCopyJob, onFailure?: () => void): Promise<PackFacts | Contents> { return this.d.runJob ? this.d.runJob(job) : runInBackupWorker<PackFacts | Contents>(job, onFailure); }
  private async free(dir: string): Promise<number> {
    if (this.d.freeBytes) return this.d.freeBytes(dir);
    const s = await fs.promises.statfs(dir);
    return s.bavail * s.bsize;
  }
  private read<T>(file: string, otherwise: T): T {
    try { return JSON.parse(fs.readFileSync(file, 'utf-8')) as T; } catch { return otherwise; /* @silent-fallback-ok: no note yet reads as nothing sent; the next night writes one */ }
  }
  private write(file: string, value: unknown): void {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(value), { mode: 0o600 });
    fs.renameSync(`${file}.tmp`, file);
  }

  /** The sending side: once a night make a pack, then offer it until one computer holds it. */
  async tick(): Promise<void> {
    if (this.ticking || this.d.backup?.enabled === false) return;
    this.ticking = true;
    try {
      const peers = this.d.peers();
      if (peers.length === 0) return;
      const state = this.read<SenderState>(this.statePath, {});
      const now = this.now().getTime();
      if (state.out && now - state.out.at > 20 * HOUR) { remove(this.outFile); delete state.out; this.write(this.statePath, state); }
      if (!state.out) {
        if (state.seen === undefined) { state.seen = now; this.write(this.statePath, state); }
        // In the night. A computer that is never on at night sends by day once two days passed without a copy.
        const night = this.now().getHours() >= 1 && this.now().getHours() < 5;
        const due = night || now - (state.last?.at ?? state.seen) >= 48 * HOUR;
        if (!due || this.d.busy() || now - Math.max(state.last?.at ?? 0, state.tried ?? 0) < 20 * HOUR) return;
        state.tried = now; // a pack that fails is tried again the next night, not every quarter of an hour
        // The snapshot, its staging and the pack lie side by side for a while.
        if (await this.free(this.d.stateDir) < COPY_FREE_FLOOR_BYTES) { state.refused = 'no room on this computer'; this.write(this.statePath, state); return; }
        this.write(this.statePath, state);
        const secretNames = this.d.secretNames(); // before the staging: a store that refuses must not leave a staging folder
        // Unlimited here: the nightly snapshot must not push out one that somebody made.
        const config = { ...this.d.backup, maxSnapshots: Number.MAX_SAFE_INTEGER };
        await beforeBackup(this.d.stateDir);
        const manager = new BackupManager(this.d.stateDir, config);
        const snapshot: BackupSnapshotJobInput = { stateDir: this.d.stateDir, config, trigger: 'nightly-copy', staged: manager.stageSqliteFiles() };
        let repositories: BackupRepos | undefined;
        try { repositories = this.d.repositories?.(); }
        catch { console.warn('[backup-copy] repository list unavailable for this snapshot'); }
        const pack = await this.job({ copyJob: 'pack', snapshot, secretNames, repositories, file: this.outFile }, () => manager.removeStaging(snapshot.staged.dir)) as NightPack;
        state.unpushed = pack.unpushed;
        state.out = { ...pack, to: null, at: now };
      }
      const first = state.out.to ?? state.last?.to;
      for (const peer of [...peers].sort((a, b) => Number(b.machineId === first) - Number(a.machineId === first))) {
        state.out.to = peer.machineId; // before the offer: the receiver may ask for the first piece at once
        this.write(this.statePath, state);
        const { id, bytes, plainBytes, sha256 } = state.out;
        const sent = await this.d.send(peer.machineId, { type: 'backup-copy', op: 'offer', id, bytes, plainBytes, sha256 }, 10_000).catch(() => null); // @silent-fallback-ok: an unreachable computer is asked again at the next look
        const answer = (sent?.ok ? sent.result : { ok: false, reason: sent?.reason ?? 'not reached' }) as OfferAnswer;
        if (!answer.ok) { state.refused = answer.reason; continue; }
        delete state.refused;
        if (answer.held) {
          state.last = { id, to: peer.machineId, at: now };
          delete state.out;
          remove(this.outFile);
        }
        break;
      }
      this.write(this.statePath, state);
    } finally { this.ticking = false; }
  }

  /** The mesh verb. `sender` is the computer the signed envelope proved. */
  async handle(command: BackupCopyCommand, sender: string): Promise<OfferAnswer | PieceAnswer> {
    if (!MACHINE_ID.test(sender) || !SNAPSHOT_ID.test(String(command.id))) return { ok: false, reason: 'invalid' };
    if (command.op === 'piece') return this.piece(command.id, command.offset, sender);
    const { id, bytes, plainBytes, sha256 } = command;
    if (![bytes, plainBytes].every((n) => Number.isSafeInteger(n) && n > 0) || !/^[a-f0-9]{64}$/.test(String(sha256))) return { ok: false, reason: 'invalid' };
    const dir = path.join(this.root, sender);
    // The note alone is no copy: the archive itself must still be here, in full size.
    if (this.read<Partial<PackFacts>>(path.join(dir, `${id}.json`), {}).sha256 === sha256 && fs.statSync(path.join(dir, `${id}.tgz`), { throwIfNoEntry: false })?.size === bytes) return { ok: true, held: true };
    if (this.read<{ sha256?: string }>(path.join(dir, 'failed.json'), {}).sha256 === sha256) return { ok: false, reason: 'the copy did not pass its check' };
    if (this.d.backup?.enabled === false || this.d.backup?.secondCopy?.receive === false) return { ok: false, reason: 'off' };
    if (this.fetching) return { ok: true, held: false };
    if (this.d.busy()) return { ok: false, reason: 'busy' };
    this.fetching = true; // before the first wait, or two offers count on the same free space
    let started = false;
    try {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      const free = await this.free(dir);
      if (free - bytes - plainBytes < COPY_FREE_FLOOR_BYTES) return { ok: false, reason: 'no room' };
      started = true;
    } finally { if (!started) this.fetching = false; }
    void this.fetch({ id, bytes, plainBytes, sha256 }, sender, dir)
      .catch((error) => console.warn(`[backup-copy] fetching a copy stopped; the next offer goes on: ${error instanceof Error ? error.message : String(error)}`))
      .finally(() => { this.fetching = false; });
    return { ok: true, held: false };
  }

  private async piece(id: string, offset: number, sender: string): Promise<PieceAnswer> {
    const out = this.read<SenderState>(this.statePath, {}).out;
    const key = this.d.peers().find((p) => p.machineId === sender)?.key;
    if (!key || out?.to !== sender || out.id !== id || !Number.isSafeInteger(offset) || offset < 0 || offset >= out.bytes) return { ok: false, reason: 'not offered' };
    const handle = await fs.promises.open(this.outFile, 'r');
    try {
      const { buffer, bytesRead } = await handle.read(Buffer.alloc(PIECE_BYTES), 0, PIECE_BYTES, offset);
      return { ok: true, sealed: encryptForSync({ piece: buffer.subarray(0, bytesRead).toString('base64') }, key) };
    } finally { await handle.close(); }
  }

  private async fetch(pack: PackFacts, sender: string, dir: string): Promise<void> {
    const part = path.join(dir, `${pack.id}.${pack.sha256.slice(0, 12)}.part`);
    for (const name of fs.readdirSync(dir)) if (name.endsWith('.part') && path.join(dir, name) !== part) remove(path.join(dir, name));
    let have = fs.existsSync(part) ? fs.statSync(part).size : 0;
    while (have < pack.bytes) {
      if (this.d.busy()) return; // the part stays; the next offer goes on from here
      const got = await this.d.send(sender, { type: 'backup-copy', op: 'piece', id: pack.id, offset: have }, 20_000);
      const answer = got.result as PieceAnswer | undefined;
      if (!got.ok || !answer?.ok) return;
      const bytes = Buffer.from(String(decryptFromSync(answer.sealed, this.d.ownKey()).piece), 'base64');
      if (bytes.length === 0) return;
      await fs.promises.appendFile(part, bytes, { mode: 0o600 });
      have += bytes.length;
    }
    try {
      await this.job({ copyJob: 'check', file: part, sha256: pack.sha256, id: pack.id, into: dir, keep: false });
    } catch (error) { // @silent-fallback-ok: named in the log and in failed.json; the earlier copies stay
      remove(part);
      this.write(path.join(dir, 'failed.json'), { id: pack.id, sha256: pack.sha256 });
      console.warn(`[backup-copy] copy ${pack.id} did not pass and was removed; the earlier copies stay: ${error instanceof Error ? error.message : String(error)}`);
      return;
    }
    fs.renameSync(part, path.join(dir, `${pack.id}.tgz`));
    this.write(path.join(dir, `${pack.id}.json`), pack);
    for (const old of this.held().filter((c) => c.from === sender).slice(COPIES_KEPT)) {
      for (const end of ['json', 'tgz']) remove(path.join(dir, `${old.id}.${end}`));
    }
  }

  /** The copies this computer keeps for the others, newest first. */
  held(): HeldCopy[] {
    if (!fs.existsSync(this.root)) return [];
    return fs.readdirSync(this.root, { withFileTypes: true }).filter((e) => e.isDirectory()).flatMap((e) =>
      fs.readdirSync(path.join(this.root, e.name)).filter((n) => n.endsWith('.json') && SNAPSHOT_ID.test(n.slice(0, -5)) && fs.existsSync(path.join(this.root, e.name, `${n.slice(0, -5)}.tgz`)))
        .map((n) => ({ from: e.name, id: n.slice(0, -5), bytes: this.read<Partial<PackFacts>>(path.join(this.root, e.name, n), {}).bytes ?? 0 })))
      .sort((a, b) => b.id.localeCompare(a.id));
  }

  /** `older`: a second computer is paired and its newest copy is more than two days old, or none arrived within two days of the first time that computer could be reached. */
  status(): { unpushed?: CopyCounts; last: SenderState['last'] | null; older: boolean; waiting: boolean; refused: string | null; held: HeldCopy[] } {
    const state = this.read<SenderState>(this.statePath, {});
    const since = state.last?.at ?? state.seen;
    return { ...(state.unpushed && { unpushed: state.unpushed }), last: state.last ?? null, older: since !== undefined && this.now().getTime() - since >= 48 * HOUR, waiting: state.out !== undefined, refused: state.refused ?? null, held: this.held() };
  }

  /** The way back: put a held copy among this computer's own snapshots, from where the ordinary restore takes it. */
  async open(from: string, id: string): Promise<{ id: string; notInCopy: string[] }> {
    if (!this.held().some((c) => c.from === from && c.id === id)) throw new Error('This copy is not on this computer.');
    const into = path.join(this.d.stateDir, 'backups');
    const contents = await this.job({ copyJob: 'check', file: path.join(this.root, from, `${id}.tgz`), sha256: null, id, into, keep: true }) as Contents;
    return { id, notInCopy: contents.notInCopy };
  }
}

let active: BackupSecondCopy | null = null;
export function setActiveBackupSecondCopy(copy: BackupSecondCopy | null): void { active = copy; }
export function activeBackupSecondCopy(): BackupSecondCopy | null { return active; }
