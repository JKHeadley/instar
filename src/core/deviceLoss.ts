/** Local observations only. No authentication or authorization decision reads this file. */
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import lockfile from 'proper-lockfile';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import type { TelegramAdapter } from '../messaging/TelegramAdapter.js';

type Event = { id: string; at: number };
type Hub = Pick<TelegramAdapter, 'getChatId' | 'getOwnerUserId' | 'upsertAttentionItem' | 'updateAttentionStatus'>;
type Publish = () => Hub | null | undefined;
const digest = (s: string) => createHash('sha256').update(s).digest('hex');
const limit = 1024;

function writeNotice(file: string, data: string): void {
  const tmp = file + '.' + randomUUID() + '.tmp';
  const fd = fs.openSync(tmp, 'wx', 0o600);
  try {
    try {
      fs.writeFileSync(fd, data);
      fs.fchmodSync(fd, 0o600);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, file);
  } catch (error) {
    try {
      SafeFsExecutor.safeUnlinkSync(tmp, { operation: 'src/core/deviceLoss.ts:writeNotice' });
    } catch { /* @silent-fallback-ok — preserve the original write error if cleanup fails */ }
    throw error;
  }
}

// Even positions report a new incident, odd positions withdraw that exact incident.
function validated(raw: unknown): Event[] {
  if (!Array.isArray(raw) || raw.length > limit) throw new Error('Invalid device notice history');
  const seen = new Set<string>();
  return raw.map((row, i) => {
    const { id, at } = row ?? {};
    if (typeof id !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)
      || !Number.isSafeInteger(at) || at <= 0 || at > 8640000000000000
      || (i % 2 ? id !== raw[i - 1].id || at < raw[i - 1].at : seen.has(id))) {
      throw new Error('Invalid device notice');
    }
    seen.add(id);
    return { id, at };
  });
}

function read(file: string): Event[] {
  try { return validated(JSON.parse(fs.readFileSync(file, 'utf8'))); }
  catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw e;
  }
}

function receipt(events: Event[]): string | undefined {
  return events.length ? digest(JSON.stringify(events)) : undefined;
}

export class DeviceLoss {
  private dir: string;
  private local: string;
  constructor(stateDir: string) {
    this.dir = path.join(stateDir, 'machine', 'device-loss');
    this.local = path.join(this.dir, 'local.json');
  }
  private peer(id: string) { return path.join(this.dir, digest(id)); }
  private locked<T>(fn: () => T): T {
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    const release = lockfile.lockSync(this.dir);
    try { return fn(); } finally { release(); }
  }

  history() { return read(this.local); }
  peerHistory(peer: string) { return read(this.peer(peer) + '.json'); }
  received(peer: string) { return receipt(this.peerHistory(peer)); }
  awaitingAlert() { return this.history().length > read(path.join(this.dir, 'published.json')).length; }
  pending(peers: string[]) {
    const want = receipt(this.history());
    return want ? peers.filter(peer => {
      try { return fs.readFileSync(this.peer(peer) + '.ack', 'utf8') !== want; }
      catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return true; throw e; }
    }) : [];
  }

  // Only the local command calls this. A prompt for an older incident cannot withdraw a later one.
  change(action: 'report' | 'withdraw', verify: () => boolean): boolean {
    const before = this.history();
    if (!verify()) throw new Error('Local verification required.');
    return this.locked(() => {
      const rows = this.history();
      if (receipt(rows) !== receipt(before)) throw new Error('The report changed. Check its status first.');
      const active = rows.length % 2 === 1;
      if (active === (action === 'report')) return false;
      if (rows.length >= limit) throw new Error('This Mac has recorded 512 reports and takes no more.');
      rows.push({ id: active ? rows[rows.length - 1].id : randomUUID(), at: Date.now() });
      writeNotice(this.local, JSON.stringify(validated(rows)));
      return true;
    });
  }

  // Called only on authenticated peer commands. Never derive the origin from the payload.
  accept(peer: string, raw: unknown): void {
    const rows = validated(raw);
    this.locked(() => {
      const file = this.peer(peer) + '.json';
      const prior = read(file);
      if (rows.length < prior.length || receipt(rows.slice(0, prior.length)) !== receipt(prior)) {
        throw new Error('Stale or conflicting device notice');
      }
      if (rows.length > prior.length) writeNotice(file, JSON.stringify(rows));
    });
  }
  catchUp(peer: string, ack?: string): Event[] {
    const rows = this.history();
    if (!rows.length || ack !== receipt(rows)) return rows;
    if (ack && this.pending([peer]).length) writeNotice(this.peer(peer) + '.ack', ack);
    return [];
  }

  // A resolved upsert can mean a muted post or a failed save. Confirm persistence independently.
  private saved(id: string): string | undefined {
    for (const name of ['attention-items.json', 'attention-items-archive.json']) {
      try {
        const file = path.join(this.dir, '..', '..', 'state', name);
        const rows = JSON.parse(fs.readFileSync(file, 'utf8')).items;
        const row = rows.findLast((r: { id: string }) => r.id === id);
        if (row) return row.status;
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
      }
    }
    return undefined;
  }

  // Only the origin posts. Retry the same durable hub identity if interrupted after admission.
  async publish(channel: Publish, machine: string): Promise<void> {
    const rows = this.history();
    if (!rows.length) return;
    const file = path.join(this.dir, 'published.json');
    const sent = read(file);
    if (receipt(rows.slice(0, sent.length)) !== receipt(sent)) throw new Error('Device notice cursor mismatch');
    for (let i = sent.length; i < rows.length; i++) {
      const hub = channel();
      if (!hub) throw new Error('The alerts channel is unavailable.');
      const owner = hub.getOwnerUserId();
      const where = owner && String(owner) === hub.getChatId() ? machine : 'one of your Macs';
      const withdrawn = i % 2 === 1;
      const title = withdrawn ? 'Device loss report withdrawn' : 'Device loss reported';
      const summary = withdrawn ? 'The report on ' + where + ' was withdrawn. Access is unchanged.'
        : 'A device loss was reported on ' + where + '. Access is unchanged. If you made this report, secure the lost devices. If you didn’t, check who used this Mac.';
      const prefix = 'device-loss:' + rows[i].id;
      const id = prefix + (withdrawn ? ':withdraw' : ':report');
      if (!this.saved(id)) {
        await hub.upsertAttentionItem({ id, conditionKey: id, title, summary, description: summary,
          category: 'mesh-alert', priority: 'NORMAL', needsUser: !withdrawn });
        if (!this.saved(id)) throw new Error('Alert admission is still pending.');
      }
      if (withdrawn) {
        for (const key of [prefix + ':report', id]) {
          const status = this.saved(key);
          if (status === 'DONE' || (key !== id && status === undefined)) continue;
          await hub.updateAttentionStatus(key, 'DONE', { silent: true, resolution: title, closedBy: 'cause-cleared' });
          if (this.saved(key) !== 'DONE') throw new Error('Alert closure is still pending.');
        }
      }
      writeNotice(file, JSON.stringify(rows.slice(0, i + 1)));
    }
  }
}
