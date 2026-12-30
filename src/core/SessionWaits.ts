import { ORDER_ID_RE } from '../orders/orderModel.js';
import type { OrderService } from '../orders/OrderService.js';
import type { Commitment } from '../monitoring/CommitmentTracker.js';
import { commitmentConversation, derivedResults, DerivedWaits, type DerivedWaitPorts } from './DerivedWaits.js';
import type { MomentumWaitCheckServiceDeps } from './MomentumWaitCheckService.js';
import type { MomentumUnionEntry } from './ProjectMomentumFold.js';
import { buildMomentumRecordData, momentumRecordKey, PROJECT_MOMENTUM_STORE_KEY } from './ProjectMomentumRecords.js';

interface Target { kind: 'pr' | 'ci-run' | 'order' | 'commitment'; id: string }
interface Wait extends Target { key: string; scope: string; generation: number; previous?: string; at: number; last?: string; uncertain?: boolean }
interface Ports extends Pick<DerivedWaitPorts, 'orders' | 'openCommitments' | 'looksDir'> {
  order: OrderService['read'];
  commitment: (id: string) => Commitment | null | undefined;
  emit: (store: string, key: string, build: ReturnType<typeof buildMomentumRecordData>) => boolean;
  tell: (key: string, id: string, line: string, current: () => boolean) => Promise<boolean | 'uncertain'>;
}

function valid(t: Target): boolean {
  return typeof t?.id === 'string' && (t.kind === 'order' ? ORDER_ID_RE.test(t.id)
    : t.kind === 'commitment' ? /^CMT-[1-9]\d{0,6}$/.test(t.id)
    : t.kind === 'pr' ? /^[1-9]\d{0,6}$/.test(t.id) : t.kind === 'ci-run' && /^[1-9]\d{0,19}$/.test(t.id));
}
function identity(w: Wait) {
  return momentumRecordKey('momentum-state', w.key, ['session-wait', w.kind, w.id, w.scope]);
}

// A server-only, conversation-scoped momentum-state row never enters the project wait fold.
// Closure has its own key so late replication of a registration cannot reopen it.
function records(entries: MomentumUnionEntry[]) {
  const waits = new Map<string, Wait & { closed: boolean; answer?: string }>();
  for (const { data: d } of entries) {
    if (d.recordType !== 'momentum-state' || d.writerRole !== 'server' || typeof d.conversationKey !== 'string') continue;
    const b = d.body as Wait & { sessionWait?: boolean; closed?: boolean; answer?: string };
    if (b?.sessionWait !== true || !valid(b) || typeof b.scope !== 'string') continue;
    const w = { key: d.conversationKey, kind: b.kind, id: b.id, scope: b.scope, generation: b.generation ?? 0,
      at: b.at, uncertain: b.uncertain, last: b.last, previous: b.previous, closed: b.closed === true, answer: b.answer };
    const prior = waits.get(identity(w));
    if (!prior || w.generation > prior.generation || (w.generation === prior.generation && w.closed)) {
      waits.set(identity(w), w);
    }
  }
  return waits;
}

export class SessionWaits {
  private derived: DerivedWaits;
  constructor(private d: MomentumWaitCheckServiceDeps, private ports: Ports) {
    this.derived = new DerivedWaits({ repo: d.waitRepo, now: () => d.now?.() ?? Date.now(), epoch: () => d.leaseEpoch?.() ?? null, isOwnerPaused: (key) => d.isOwnerPaused(key) }, ports);
  }

  private save(w: Wait, closed: boolean, answer?: string) {
    const recordKey = momentumRecordKey('momentum-state', w.key, [identity(w), String(w.generation), closed ? 'closed' : 'open']);
    return this.ports.emit(PROJECT_MOMENTUM_STORE_KEY, recordKey, buildMomentumRecordData({
      type: 'momentum-state', writerRole: 'server', conversationKey: w.key, recordKey,
      body: { sessionWait: true, kind: w.kind, id: w.id, scope: w.scope, generation: w.generation, previous: w.previous ?? null, answer: answer ?? null, last: w.last ?? null, uncertain: w.uncertain === true, closed, at: w.at },
    }));
  }

  private async target(key: string, { kind, id }: Target) {
    if (kind === 'order') {
      const o = await this.ports.order(id);
      if (!o || o.block.issuer.conversationKey !== key || o.view.unconfirmed) return;
      const { state, closingEvent } = o.view;
      if (!['open', 'withdrawn', 'delivered', 'dismissed', 'expired-unconfirmed'].includes(state)) return;
      return { scope: o.block.createdAt, revision: closingEvent?.eventId, result: state === 'open' ? null : state,
        told: state === 'delivered' && !!closingEvent?.eventId.startsWith('letter:') };
    }
    if (kind === 'commitment') {
      const c = this.ports.commitment(id);
      if (!c || commitmentConversation(c) !== key) return;
      if (!['pending', 'verified', 'violated', 'expired', 'withdrawn', 'delivered'].includes(c.status)) return;
      return { scope: c.createdAt, revision: c.resolvedAt, result: c.status === 'pending' ? null : c.status, told: false };
    }
    if (this.d.waitRepo && this.d.deterministicReaders[kind]) return { scope: this.d.waitRepo, revision: undefined, result: null, told: false };
  }

  async register(key: string, t: Target, owns: () => boolean) {
    if (!valid(t)) return false;
    try { this.d.isOwnerPaused(key); }
    catch { return false; /* @silent-fallback-ok: reject registration when ownership checks are unavailable */ }
    const target = await this.target(key, t);
    if (!target || !target.scope || !this.d.enabled() || !owns()) return false;
    const read = this.d.readUnion();
    if (!read.complete) return false;
    // Already told, although nobody had registered it: the same result does not come a second time.
    if (t.kind === 'order' && target.result && derivedResults(read.entries, true).has(`${key}|order/${t.id}`)) return { already: target.result, written: false };
    const w = { key, kind: t.kind, id: t.id, scope: target.scope, generation: 0, at: Date.now() };
    const prior = records(read.entries).get(identity(w));
    if (!prior) return this.save(w, false);
    if (!prior.closed) return prior.last ? { already: prior.last, written: true } : true;
    const already = prior.last;
    if (!already) return false;
    if (already === 'merged' || (w.kind !== 'ci-run' && w.kind !== 'pr')) return { already, written: false, ...(prior.uncertain ? { uncertain: true } : {}) };
    const saved = this.save({ ...w, generation: prior.generation + 1, previous: prior.answer, last: already }, false);
    return saved && { already, written: true };
  }

  private cursor = 0;
  async check(entries: MomentumUnionEntry[], current: () => boolean) {
    const waits = records(entries);
    const results = new Map<string, { state: string; revision: string; ok: boolean; at?: number }>();
    const until = Date.now() + 30_000, most = this.d.maxSourcesPerPass ?? 50;
    const source = async (kind: 'pr' | 'ci-run', id: string) => {
      const known = results.get(kind + ':' + id);
      if (known) return known;
      const r = await this.d.deterministicReaders[kind]?.(id);
      const state = r?.ok && r.terminal ? r.state : '';
      const answer = kind === 'pr' ? state === 'merged' ? 'merged' : state === 'closed' ? 'closed without merging' : null
        : /^completed:(success|failure|cancelled|timed_out|neutral|skipped|action_required|stale)$/.test(state) ? state.slice(10) : null;
      const at = r?.ok ? answer === 'merged' ? r.eventAt : Date.parse(r.closedAt ?? '') : undefined;
      const read = { state: answer ?? '', revision: r?.ok ? r.fingerprint + ':' + (r.closedAt ?? r.eventAt ?? '') : '', ok: r?.ok === true, ...(Number.isFinite(at) ? { at } : {}) };
      results.set(kind + ':' + id, read);
      return read;
    };
    const active = [...waits].filter(([, w]) => !w.closed);
    // At most half of the pass and half of its outside reads: registered waits keep their turn.
    try {
      await this.derived.check(entries, new Set([...waits.values()].map((w) => `${w.key}|${w.kind}/${w.id}`)), (pr) => source('pr', pr), Math.floor(most / 2), Date.now() + 15_000, current);
    } catch { /* @silent-fallback-ok: the stores could not be read; registered waits are checked all the same and the next pass reads again */ }
    const collected = derivedResults(entries), told = derivedResults(entries, true);
    for (let i = 0; i < Math.min(active.length, most - results.size) && Date.now() < until && current(); i++) {
      const [id, w] = active[this.cursor++ % active.length];
      try {
        if (this.d.isOwnerPaused(w.key)) continue;
        const target = await this.target(w.key, w);
        if (!target || target.scope !== w.scope) continue;
        let result: string | null = target.result, revision = target.revision;
        if (w.kind === 'pr' || w.kind === 'ci-run') {
          ({ state: result, revision } = await source(w.kind, w.id));
        }
        if (!result || !current()) continue;
        // A letter with this order's result was already written: once it is out the wait closes without a second line.
        const inLetter = w.kind === 'order' && collected.has(`${w.key}|order/${w.id}`);
        if (inLetter && !told.has(`${w.key}|order/${w.id}`)) continue;
        const answer = JSON.stringify([revision ?? null, result]);
        const same = answer === w.previous;
        if (same && Date.now() - w.at < 86_400_000) continue;
        const line = same ? `There is no change for ${w.kind} ${w.id} since the last result (${result}).`
          : `The result for ${w.kind} ${w.id} is ${result}.`;
        const delivery = id + '/' + answer + (same ? '/unchanged/' + w.generation : '');
        const sent = target.told || inLetter || await this.ports.tell(w.key, delivery, line, current);
        if (sent && current()) this.save({ ...w, last: result, uncertain: sent === 'uncertain' }, true, answer);
      } catch { /* @silent-fallback-ok: unreadable evidence or no acceptance leaves the wait open for the next pass */ }
    }
  }
}
