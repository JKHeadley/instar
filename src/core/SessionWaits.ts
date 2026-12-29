import { ORDER_ID_RE } from '../orders/orderModel.js';
import type { OrderService } from '../orders/OrderService.js';
import type { Commitment } from '../monitoring/CommitmentTracker.js';
import type { MomentumWaitCheckServiceDeps } from './MomentumWaitCheckService.js';
import type { MomentumUnionEntry } from './ProjectMomentumFold.js';
import { buildMomentumRecordData, momentumRecordKey, PROJECT_MOMENTUM_STORE_KEY } from './ProjectMomentumRecords.js';

interface Target { kind: 'pr' | 'ci-run' | 'order' | 'commitment'; id: string }
interface Wait extends Target { key: string; scope: string; generation: number; previous?: string; at: number; last?: string; uncertain?: boolean }
interface Ports {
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
  constructor(private d: MomentumWaitCheckServiceDeps, private ports: Ports) {}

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
      if (!c || c.order || c.boundTuple || (c.sourceConversationKey && c.sourceConversationKey !== key)) return;
      const owner = c.topicId && c.topicId > 0 ? 'telegram:' + c.topicId : c.sourceVerified ? c.sourceConversationKey : null;
      if (owner !== key) return;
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
    const results = new Map<string, { state: string; revision: string }>();
    const until = Date.now() + 30_000;
    const active = [...waits].filter(([, w]) => !w.closed);
    for (let i = 0; i < Math.min(active.length, this.d.maxSourcesPerPass ?? 50) && Date.now() < until && current(); i++) {
      const [id, w] = active[this.cursor++ % active.length];
      try {
        if (this.d.isOwnerPaused(w.key)) continue;
        const target = await this.target(w.key, w);
        if (!target || target.scope !== w.scope) continue;
        let result: string | null = target.result, revision = target.revision;
        if (w.kind === 'pr' || w.kind === 'ci-run') {
          const source = w.kind + ':' + w.id;
          if (!results.has(source)) {
            const r = await this.d.deterministicReaders[w.kind]?.(w.id);
            const state = r?.ok && r.terminal ? r.state : '';
            const answer = w.kind === 'pr' ? state === 'merged' ? 'merged' : state === 'closed' ? 'closed without merging' : null
              : /^completed:(success|failure|cancelled|timed_out|neutral|skipped|action_required|stale)$/.test(state) ? state.slice(10) : null;
            results.set(source, { state: answer ?? '', revision: r?.ok ? r.fingerprint + ':' + (r.closedAt ?? r.eventAt ?? '') : '' });
          }
          ({ state: result, revision } = results.get(source)!);
        }
        if (!result || !current()) continue;
        const answer = JSON.stringify([revision ?? null, result]);
        const same = answer === w.previous;
        if (same && Date.now() - w.at < 86_400_000) continue;
        const line = same ? `There is no change for ${w.kind} ${w.id} since the last result (${result}).`
          : `The result for ${w.kind} ${w.id} is ${result}.`;
        const delivery = id + '/' + answer + (same ? '/unchanged/' + w.generation : '');
        const sent = target.told || await this.ports.tell(w.key, delivery, line, current);
        if (sent && current()) this.save({ ...w, last: result, uncertain: sent === 'uncertain' }, true, answer);
      } catch { /* @silent-fallback-ok: unreadable evidence or no acceptance leaves the wait open for the next pass */ }
    }
  }
}
