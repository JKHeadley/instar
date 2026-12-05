/**
 * Boot sweep tests — spec §5.2/§5.3 + the §3.4 crash table: gate-expiry per
 * named reason, crash recovery rows 1-3, PIS veto (stop-scoped only),
 * quarantine + expired-quarantine deletion, pause-aware recovery.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  PendingInboundStore,
  resolvePendingInboundPath,
} from '../../src/core/PendingInboundStore.js';
import {
  runInboundQueueBootSweep,
  quarantineDirFor,
  type BootSweepDeps,
} from '../../src/core/inboundQueueBootSweep.js';
import type { LossItem } from '../../src/core/QueueDrainLoop.js';

let dir: string;
let nowMs: number;

function makeDeps(over: Partial<BootSweepDeps> = {}): BootSweepDeps & {
  losses: Array<{ items: LossItem[]; reason: string }>;
  pni: LossItem[][];
  attention: string[];
  pisRecords: Set<string>;
  pisCleared: string[];
} {
  const d = {
    stateDir: dir,
    agentId: 'echo',
    queueWillRun: { run: true } as BootSweepDeps['queueWillRun'],
    losses: [] as Array<{ items: LossItem[]; reason: string }>,
    pni: [] as LossItem[][],
    attention: [] as string[],
    pisRecords: new Set<string>(),
    pisCleared: [] as string[],
    hasPisRecord: (sk: string) => d.pisRecords.has(sk),
    clearPisRecord: (sk: string) => { d.pisCleared.push(sk); },
    reportLoss: (items: LossItem[], reason: string) => { d.losses.push({ items, reason }); },
    reportPossiblyNotInjected: (items: LossItem[]) => { d.pni.push(items); },
    raiseAttention: (title: string) => { d.attention.push(title); },
    log: () => {},
    nowMs: () => nowMs,
    ...over,
  };
  return d as ReturnType<typeof makeDeps>;
}

function seedStore(): PendingInboundStore {
  return PendingInboundStore.open('echo', dir);
}

function seedRow(store: PendingInboundStore, sessionKey: string, messageId: string): number {
  const out = store.enqueue(
    { sessionKey, messageId, payload: 'p', senderEnvelope: { firstName: 'J' }, topicMetadata: undefined, reason: 'r', tenure: 'mac-a#1', nowIso: new Date(nowMs).toISOString(), monoMs: 1, bootSessionId: 'old-boot' },
    { maxPerSession: 50, maxTotal: 500, hardMaxTotal: 1000, maxPayloadBytes: 65536 },
  );
  if (out.result !== 'queued') throw new Error('seed failed');
  return out.seq;
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iqbs-test-'));
  nowMs = Date.parse('2026-06-12T20:00:00Z');
});

afterEach(() => {
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'inbound-queue-boot-sweep.test.ts' });
});

describe('no store file', () => {
  it('is a no-op (file-existence keyed)', () => {
    const res = runInboundQueueBootSweep(makeDeps());
    expect(res.storePresent).toBe(false);
    expect(res.store).toBeNull();
  });
});

describe('gate-expiry (§5.3 — queue will not run this boot)', () => {
  for (const gate of ['feature-disabled', 'pool-dark', 'no-mesh-identity', 'dry-run'] as const) {
    it(`expires all non-terminal rows naming gate:${gate}`, () => {
      const store = seedStore();
      seedRow(store, 's1', 'm1');
      const claimed = seedRow(store, 's2', 'm2');
      store.claim(claimed, new Date(nowMs).toISOString());
      store.close();

      const deps = makeDeps({ queueWillRun: { run: false, gateReason: gate } });
      const res = runInboundQueueBootSweep(deps);
      expect(res.gateExpired).toBe(2);
      expect(res.store).toBeNull(); // closed — the drain never constructs
      expect(deps.losses[0].reason).toBe(`queue-dispatch-will-not-run:${gate}`);
      const reopened = seedStore();
      expect(reopened.listNonTerminal()).toHaveLength(0);
      expect(reopened.getRow(claimed)?.terminal_reason).toBe(`gate:${gate}`);
      reopened.close();
    });
  }
});

describe('gate-expiry of fold-held rows (context-budget-layered-summaries §9.3)', () => {
  it('rolls the holding fold back FIRST, once per fold, and names the fold in the loss', () => {
    const store = seedStore();
    const held = seedRow(store, '141133', 'm1');
    seedRow(store, '141133', 'm2');
    const plain = seedRow(store, 's2', 'm3');
    store.holdForFold('141133', 'fold1', new Date(nowMs).toISOString());
    store.close();

    const order: string[] = [];
    const deps = makeDeps({
      queueWillRun: { run: false, gateReason: 'feature-disabled' },
      onFoldRowsGateExpired: (ids) => {
        order.push(`rollback:${ids.join(',')}`);
        // the rows are still non-terminal when the rollback runs (same tick, before expiry)
        const peek = seedStore();
        order.push(`nonTerminal:${peek.listNonTerminal().length}`);
        peek.close();
      },
    });
    const res = runInboundQueueBootSweep(deps);
    expect(order).toEqual(['rollback:fold1', 'nonTerminal:3']);
    expect(res.gateExpired).toBe(3);
    const reasons = deps.losses[0].items.map((i) => i.reason);
    expect(reasons.filter((r) => r.includes('held by fold fold1'))).toHaveLength(2);
    const reopened = seedStore();
    expect(reopened.getRow(held)?.terminal_reason).toBe('gate:feature-disabled (held by fold fold1)');
    expect(reopened.getRow(plain)?.terminal_reason).toBe('gate:feature-disabled');
    reopened.close();
  });

  it('a throwing rollback is logged and the gate-expiry still completes', () => {
    const store = seedStore();
    seedRow(store, '141133', 'm1');
    store.holdForFold('141133', 'fold1', new Date(nowMs).toISOString());
    store.close();
    const logs: string[] = [];
    const deps = makeDeps({
      queueWillRun: { run: false, gateReason: 'pool-dark' },
      onFoldRowsGateExpired: () => { throw new Error('boom'); },
      log: (l: string) => { logs.push(l); },
    });
    expect(runInboundQueueBootSweep(deps).gateExpired).toBe(1);
    expect(logs.some((l) => l.includes('fold rollback for gate-expired rows failed: boom'))).toBe(true);
  });
});

describe('crash recovery (§3.4 crash table)', () => {
  it('row 1: claimed, no receipt → released to queued (redispatch)', () => {
    const store = seedStore();
    const seq = seedRow(store, 's', 'm');
    store.claim(seq, new Date(nowMs).toISOString());
    store.close();

    const deps = makeDeps();
    const res = runInboundQueueBootSweep(deps);
    expect(res.recoveredToQueued).toBe(1);
    expect(res.store!.getRow(seq)?.state).toBe('queued');
    res.store!.close();
  });

  it('row 2: claimed + receipt, no PIS → delivered_unconfirmed + "possibly not injected"', () => {
    const store = seedStore();
    const seq = seedRow(store, 's', 'm');
    store.claim(seq, new Date(nowMs).toISOString());
    store.writeReceiptIfClaimed(seq, 's', 'm', new Date(nowMs).toISOString());
    store.close();

    const deps = makeDeps();
    const res = runInboundQueueBootSweep(deps);
    expect(res.settledDelivered).toBe(1);
    expect(res.possiblyNotInjected).toBe(1);
    expect(deps.pni[0][0]).toMatchObject({ sessionKey: 's', reason: 'receipt-without-downstream-record' });
    const row = res.store!.getRow(seq)!;
    expect(row.state).toBe('delivered');
    expect(row.delivered_unconfirmed).toBe(1);
    res.store!.close();
  });

  it('row 3: claimed + receipt + PIS → delivered clean (PIS replays the inject)', () => {
    const store = seedStore();
    const seq = seedRow(store, 's', 'm');
    store.claim(seq, new Date(nowMs).toISOString());
    store.writeReceiptIfClaimed(seq, 's', 'm', new Date(nowMs).toISOString());
    store.close();

    const deps = makeDeps();
    deps.pisRecords.add('s');
    const res = runInboundQueueBootSweep(deps);
    expect(res.settledDelivered).toBe(1);
    expect(res.possiblyNotInjected).toBe(0);
    expect(res.store!.getRow(seq)?.delivered_unconfirmed).toBe(0);
    res.store!.close();
  });

  it('pause durably in effect: recovered claimed→queued rows are frozen; PIS records NOT vetoed', () => {
    const store = seedStore();
    const seq = seedRow(store, 's', 'm');
    store.claim(seq, new Date(nowMs).toISOString());
    store.setPaused(true, new Date(nowMs).toISOString());
    store.close();

    const deps = makeDeps();
    deps.pisRecords.add('some-other-session');
    const res = runInboundQueueBootSweep(deps);
    const row = res.store!.getRow(seq)!;
    expect(row.state).toBe('queued');
    expect(row.frozen_since).not.toBeNull();
    expect(deps.pisCleared).toHaveLength(0); // round-9: veto is stop-scoped ONLY
    res.store!.close();
  });

  it('PIS veto fires for operator-stop sessions only (round-9 pin)', () => {
    const store = seedStore();
    const stoppedSeq = seedRow(store, 's-stopped', 'm1');
    store.transition(stoppedSeq, 'queued', 'expired', { nowIso: new Date(nowMs).toISOString(), terminalReason: 'operator-stop' });
    seedRow(store, 's-live', 'm2');
    store.close();

    const deps = makeDeps();
    const res = runInboundQueueBootSweep(deps);
    expect(deps.pisCleared).toEqual(['s-stopped']);
    expect(res.pisVetoed).toBe(1);
    res.store!.close();
  });

  it('unflipped unreported receipts are reported once (window 6 boot detection)', () => {
    const store = seedStore();
    store.recordRemoteReceipt('s', 'm-remote', new Date(nowMs).toISOString());
    store.close();

    const deps = makeDeps();
    const res = runInboundQueueBootSweep(deps);
    expect(res.possiblyNotInjected).toBe(1);
    // Reported once: a second sweep reports nothing.
    res.store!.close();
    const deps2 = makeDeps();
    const res2 = runInboundQueueBootSweep(deps2);
    expect(res2.possiblyNotInjected).toBe(0);
    res2.store!.close();
  });
});

describe('quarantine (§5.3 fail-open)', () => {
  it('an unopenable store is quarantined with sidecars; boot proceeds; one attention item', () => {
    const storePath = resolvePendingInboundPath(dir, 'echo');
    fs.mkdirSync(path.dirname(storePath), { recursive: true });
    fs.writeFileSync(storePath, 'NOT A SQLITE FILE — corrupt');
    fs.writeFileSync(`${storePath}-wal`, 'wal');
    fs.writeFileSync(`${storePath}-shm`, 'shm');

    const deps = makeDeps();
    const res = runInboundQueueBootSweep(deps);
    expect(res.quarantined).toBe(true);
    expect(res.store).toBeNull();
    expect(deps.attention).toHaveLength(1);
    expect(fs.existsSync(storePath)).toBe(false);
    const qFiles = fs.readdirSync(quarantineDirFor(dir));
    expect(qFiles.length).toBe(3); // main + wal + shm moved
    for (const f of qFiles) {
      const mode = fs.statSync(path.join(quarantineDirFor(dir), f)).mode & 0o777;
      expect(mode).toBe(0o600);
    }
  });

  it('expired quarantines (>7d) are deleted on every boot — even gated-off', () => {
    const qDir = quarantineDirFor(dir);
    fs.mkdirSync(qDir, { recursive: true });
    const old = path.join(qDir, 'pending-inbound.echo.sqlite.old');
    fs.writeFileSync(old, 'x');
    const past = new Date(nowMs - 8 * 24 * 3600_000);
    fs.utimesSync(old, past, past);

    const deps = makeDeps({ queueWillRun: { run: false, gateReason: 'feature-disabled' } });
    const res = runInboundQueueBootSweep(deps);
    expect(res.expiredQuarantinesDeleted).toBe(1);
    expect(fs.existsSync(old)).toBe(false);
  });
});


describe('scoped handoff pre-effect intent crash boundary',()=>{
  it.each([true,false])('retains parent and vetoes generic delivery/replay when queue run=%s',(run)=>{
    const store=seedStore();
    const out=store.enqueue({sessionKey:'app:room-one',messageId:'original-message',payload:JSON.stringify({kind:'app-forward',seed:'fixture',
      event:{kind:'message',conversationKey:'room-one',messageId:'original-message',text:'original'}}),reason:'fixture',tenure:null,
      nowIso:new Date(nowMs).toISOString(),monoMs:null,bootSessionId:null},
      {maxPerSession:10,maxTotal:20,hardMaxTotal:20,maxPayloadBytes:65536});
    if(out.result!=='queued')throw new Error('fixture enqueue failed');
    store.claim(out.seq,new Date(nowMs).toISOString());
    expect(store.writeScopedHandoffIntentIfClaimed(out.seq,'app:room-one','original-message',new Date(nowMs).toISOString())).toBe(true);
    // Even an older generic receipt cannot bypass the typed scoped intent.
    store.writeReceiptIfClaimed(out.seq,'app:room-one','original-message',new Date(nowMs).toISOString());
    store.close();
    const deps=makeDeps({queueWillRun:run?{run:true}:{run:false,gateReason:'feature-disabled'}});
    const result=runInboundQueueBootSweep(deps);
    expect(result.settledDelivered).toBe(0);expect(result.gateExpired).toBe(0);expect(result.recoveredToQueued).toBe(0);
    expect(deps.pisCleared).toContain('app:room-one');
    expect(deps.pni.flat().some((item)=>item.messageId==='original-message')).toBe(true);
    const reopened=result.store??seedStore();
    expect(reopened.getRow(out.seq)).toMatchObject({state:'claimed'});
    expect(JSON.parse(reopened.getRow(out.seq)!.payload!).event.text).toBe('original');
    reopened.close();
  });
});
