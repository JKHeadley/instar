import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { registryTopicId } from '../core/workFrontDoorsGraph.js';
import type { InitiativeTracker } from '../core/InitiativeTracker.js';
import type { MultiMachineCoordinator } from '../core/MultiMachineCoordinator.js';
import type { MeshCommand } from '../core/MeshRpc.js';
import type { MeshRpcClientResult } from '../core/MeshRpcClient.js';

const maxBytes = 2 * 1024 * 1024;
const optional = z.string().optional();
// Parsing at the source strips every other field, including nested execution state.
const row = z.object({
  id: z.string().min(1), kind: z.enum(['project', 'task']), title: z.string(), description: z.string(),
  status: z.enum(['active', 'completed', 'archived', 'abandoned', 'paused', 'halted', 'awaiting-user']),
  createdAt: z.string(), updatedAt: z.string(), pausedAt: optional, parentProjectId: optional,
  telegramTopicId: z.union([z.string(), z.number().int()]).optional(),
  links: z.array(z.object({ type: z.string(), label: z.string(), url: optional, ref: optional })),
});
const snapshot = z.object({ home: z.string(), at: z.number().int().positive(), rows: z.array(row) });
type Snapshot = z.infer<typeof snapshot>;
type Coordinator = Pick<MultiMachineCoordinator, 'isLeaseObserveOnly' | 'managers'>;
const digest = (rows: Snapshot['rows']) => createHash('sha256').update(JSON.stringify(rows)).digest('hex');

/** The two links the lists read: a project inside another one, and work that goes on elsewhere (also in a job). */
const SHOWN_LINKS = ['now-part-of:', 'work-goes-on-in:'];

/** Only the named home serves its own records, and only to a paired machine its own settings list. A sender's word about its role is not enough. */
export function serveProjectList(set: { home?: string; copies?: string[] } | undefined, self: string, coordinator: Coordinator,
  tracker: Pick<InitiativeTracker, 'list' | 'readStatus'>, sender: string, cmd: MeshCommand) {
  const home = set?.home;
  if (cmd.type !== 'project-list-pull' || cmd.mayLead !== true || !Array.isArray(set?.copies) || !set.copies.includes(sender) || !home || home !== self || sender === self ||
      coordinator.isLeaseObserveOnly !== false) return null;
  const identity = coordinator.managers.identityManager;
  if (!identity.isMachineActive(sender) || !identity.isMachineActive(self)) return null;
  const records = tracker.list();
  const status = tracker.readStatus();
  if (status.loadError || status.dropped || status.unknownStatusIds.length) return null;
  const rows = records.filter(r => r.kind === 'project' || (r.status === 'paused' && registryTopicId(r.telegramTopicId) !== null))
    .map(r => row.parse({ ...r, kind: r.kind ?? 'task', links: (r.links ?? []).filter(l => SHOWN_LINKS.some(prefix => l.ref?.startsWith(prefix))) }));
  const at = Date.now();
  if (cmd.have && cmd.have === digest(rows)) return { home, at, unchanged: true };
  const answer = { home, at, rows };
  return Buffer.byteLength(JSON.stringify(answer)) <= maxBytes ? answer : null;
}

interface Options {
  stateDir: string;
  home?: string;
  self?: string;
  coordinator?: Coordinator;
  read?: (id: string, command: MeshCommand, timeout: number) => Promise<MeshRpcClientResult>;
}

export class ProjectListCopy {
  private readonly file: string;
  private timer?: NodeJS.Timeout;
  private online = false;
  private stopped = false;
  constructor(private readonly opts: Options) {
    this.file = path.join(opts.stateDir, 'state', 'chat-copies', 'projects.json');
  }

  private member() {
    const { home, self, coordinator } = this.opts;
    if (coordinator?.isLeaseObserveOnly === true) { this.discard(); return null; }
    if (!home || !self || self === home || coordinator?.isLeaseObserveOnly !== false) return null;
    const machines = coordinator.managers.identityManager.loadRegistry().machines;
    const own = machines[self], peer = machines[home];
    if ([own, peer].some(m => m?.status === 'revoked' || m?.revokedAt)) {
      this.discard();
      return null;
    }
    return own?.status === 'active' && peer?.status === 'active' ? peer : null;
  }

  private discard() {
    if (fs.existsSync(this.file)) SafeFsExecutor.safeUnlinkSync(this.file, { operation: 'discard departed project list' });
  }

  private load(): Snapshot | null {
    if (!fs.existsSync(this.file)) return null;
    const dir = fs.lstatSync(path.dirname(this.file)), stat = fs.lstatSync(this.file);
    if (!dir.isDirectory() || !stat.isFile() || stat.size > maxBytes || ((dir.mode | stat.mode) & 0o077)) return null;
    const saved = snapshot.parse(JSON.parse(fs.readFileSync(this.file, 'utf8')));
    if (saved.home !== this.opts.home) { this.discard(); return null; }
    return saved;
  }

  start() {
    const { home, self, coordinator } = this.opts;
    if (!home || home === self || coordinator?.isLeaseObserveOnly === true) {
      try { this.discard(); } catch { /* @silent-fallback-ok: ineligible machines never use the file */ }
      return;
    }
    if (!self || !coordinator) return;
    try { this.load(); } catch { /* @silent-fallback-ok: a bad file is replaced on refresh */ }
    void this.refresh();
    this.timer = setInterval(() => void this.refresh(), 300_000);
    this.timer.unref();
  }

  stop() { this.stopped = true; clearInterval(this.timer); }

  async refresh() {
    const { home, read } = this.opts;
    try {
      if (!home || !read || !this.member()) return;
      let last: Snapshot | null = null;
      try { last = this.load(); } catch { /* @silent-fallback-ok: request a complete replacement */ }
      const response = await read(home, { type: 'project-list-pull', mayLead: true, have: last ? digest(last.rows) : undefined }, 10_000);
      if (!response.ok || !response.result || this.stopped || !this.member()) { this.online = false; return; }
      const body = response.result as Partial<Snapshot> & { unchanged?: boolean };
      const data = snapshot.parse(body.unchanged === true && last ? { ...body, rows: last.rows } : body);
      const text = JSON.stringify(data);
      if (data.home !== home || Buffer.byteLength(text) > maxBytes) { this.online = false; return; }
      const dir = path.dirname(this.file);
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      if (!fs.lstatSync(dir).isDirectory()) return;
      fs.chmodSync(dir, 0o700);
      const tmp = this.file + '.' + randomUUID();
      fs.writeFileSync(tmp, text, { mode: 0o600, flag: 'wx' });
      fs.renameSync(tmp, this.file);
      this.online = true;
    } catch { this.online = false; } // @silent-fallback-ok: last complete answer survives an unavailable home
  }

  /** Every route that shows these rows keeps the reader checks it has for this machine's own records. */
  display() {
    try {
      const peer = this.member();
      if (!peer) return null;
      const data = this.load();
      if (!data) return null;
      const rows = data.rows;
      return {
        at: data.at,
        list: (f: { kind?: 'project'; status?: 'paused' }) => rows.filter(r => (!f.kind || f.kind === r.kind) && (!f.status || f.status === r.status)),
        readStatus: () => ({ loadError: null, dropped: 0 }),
        refusal: (id: string | null, page: boolean) => {
          if (id !== null && !rows.some(r => r.kind === 'project' && r.id === id)) return null;
          const name = peer.nickname || peer.name;
          if (!this.online) return { error: page ? `This project can't be changed right now. ${name} isn't answering.`
            : `This project is kept on ${name}, which isn't answering. Record it as a promise and do it when ${name} answers.` };
          const topic = rows.find(r => r.id === id)?.telegramTopicId;
          const base = peer.lastKnownUrl && URL.canParse(peer.lastKnownUrl) && /^https:\/\//.test(peer.lastKnownUrl)
            ? new URL(peer.lastKnownUrl).origin : null;
          return { error: `This project is kept on ${name}. Change it there.`,
            ...(page && base ? { href: base + '/console/#/work/board' + (topic ? '?project=telegram:' + topic : '') } : {}) };
        },
      };
    } catch { return null; } // @silent-fallback-ok: unusable copies leave the local tracker in charge
  }
}
