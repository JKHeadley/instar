/** Native RPC adapter over the existing canonical pending-inbound store.
 * It owns no timer, database or independent queue. Never-Silent calls runDue. */
import { randomUUID } from 'node:crypto';
import { scopedRuntimePreparationMayCreate } from './PendingInboundStore.js';
import type {
  PendingInboundStore, InboundQueueBounds, AcceptScopedRuntimeInput, ScopedRuntimeBinding,
  ScopedRuntimeRow, ScopedRuntimeEvent, ScopedRuntimeStatus, ScopedRuntimeClaim,
} from './PendingInboundStore.js';

export type { ScopedRuntimeRow, ScopedRuntimeBinding, ScopedRuntimeEvent } from './PendingInboundStore.js';
export interface ScopedRuntimeAuthority { machineId: string; epoch: number; generation?: string }
export interface ScopedRuntimeAdmissionContext { platform: string; conversationKey: string; audienceKey: string; ownerEpoch: number }
export interface ScopedRuntimeRecoveryResult {
  scanned: number; more: boolean;
  outcomes: Array<{ caseId: string; disposition: ScopedRuntimeStatus | 'continued' | 'notice-unavailable' }>;
}
export interface ScopedRuntimeSubmission {
  row: ScopedRuntimeRow; inputId: string; sessionId: string; runtimeId: string;
  custody: { sessionKey: string; messageId: string; sequence: number; audienceKey: string };
}
export interface ScopedRuntimeEvidence {
  events?: ScopedRuntimeEvent[];
  /** Only a durable explicit loss receipt may establish loss; absent files cannot. */
  confirmedLoss?: { receiptId: string; reason: string };
  confirmedRevocation?: { receiptId: string };
  processState?: 'live' | 'dead' | 'unknown';
}
export interface ScopedRuntimeCustodyDeps {
  store: PendingInboundStore; machineId: string;
  currentAuthority(row: ScopedRuntimeRow | ScopedRuntimeAdmissionContext): ScopedRuntimeAuthority | null;
  checkAudience(row: ScopedRuntimeRow): boolean;
  /** Optional authoritative revocation event; a missing grant/read failure is insufficient. */
  revocationReceipt?(row: ScopedRuntimeRow): string | null;
  /** Synchronous enqueue to the exact live private runtime after durable begin. */
  submitInitial(submission: ScopedRuntimeSubmission): boolean;
  /** For definitely never-submitted input only. Locate/prepare an EMPTY runtime;
   * never pass the body/bootstrap before beginScopedSubmission. */
  recoverKnownUnsubmitted?(row: ScopedRuntimeRow, options: { mayCreate: boolean }): Promise<{ sessionId: string; runtimeId: string } | null>;
  inspectNativeAndDeliveryEvidence(row: ScopedRuntimeRow): Promise<ScopedRuntimeEvidence>;
  sendExactNotice(row: ScopedRuntimeRow, disposition: { status: ScopedRuntimeStatus; reason: string; noticeId: string }): Promise<string | null>;
  /** Idempotently project a terminal result before canonical custody closes. */
  publishTerminal?(row: ScopedRuntimeRow, disposition: {status:ScopedRuntimeStatus;reason:string}, evidence: ScopedRuntimeEvidence): Promise<boolean>;
  /** Metadata-only ambiguity notice for an intent with no safe original-audience binding.
   * The implementation rechecks the exact current app conversation authority. */
  reportIntentAmbiguity?(input: {seq:number;platform:string;conversationKey:string;messageId:string;reason:string;noticeId:string;stillCurrent():boolean}): Promise<string|null>;
  bounds: InboundQueueBounds;
  now?: () => number; reviewMs?: number; claimMs?: number;
}
export interface AcceptAndSubmitScopedInput extends Omit<AcceptScopedRuntimeInput, 'now'> {
  sessionId: string; runtimeId: string; ownerEpoch: number;
}
export interface ScopedRuntimeCustodyReceipt {
  seq: number; inputId?: string; status: 'pending';
  custody: { kind: 'recorded-here'; machineId: string };
}
export function classifyScopedRuntimeCustody(row: ScopedRuntimeRow, evidence: ScopedRuntimeEvidence): { status: ScopedRuntimeStatus; reason: string } {
  const completedTurns=new Set(row.data.events.filter((e)=>e.kind==='completed' && e.turnId).map((e)=>e.turnId));
  if (row.data.events.some((e)=>e.kind==='reply-sent' && e.turnId && completedTurns.has(e.turnId))) {
    return { status: 'answered', reason: 'native-completed-and-verified-channel-delivery' };
  }
  if (evidence.confirmedLoss?.receiptId && evidence.confirmedLoss.reason) return { status: 'lost', reason: `loss-receipt:${evidence.confirmedLoss.receiptId}` };
  if (row.data.events.some((e) => ['reply-unknown', 'failed'].includes(e.kind))
    || row.data.binding && evidence.processState !== 'live') return { status: 'ambiguous', reason: 'submission-outcome-needs-reconciliation' };
  return { status: 'waiting', reason: row.data.binding ? 'awaiting-native-or-channel-outcome'
    : row.data.preparationStarted ? 'runtime-preparation-outcome-unknown-input-unsubmitted' : 'definitely-unsubmitted' };
}

export class ScopedRuntimeCustody {
  private readonly now: () => number;
  private readonly reviewMs: number;
  private readonly claimMs: number;
  private readonly scanCursors: Record<ScopedRuntimeRow['kind'],number>={'scoped-input':0,'handoff-intent':0};
  constructor(private readonly deps: ScopedRuntimeCustodyDeps) {
    this.now = deps.now ?? Date.now;
    this.reviewMs = deps.reviewMs ?? 15_000;
    this.claimMs = deps.claimMs ?? 60_000;
    if (!deps.machineId || !Number.isFinite(this.reviewMs) || this.reviewMs <= 0
      || !Number.isFinite(this.claimMs) || this.claimMs <= 0) throw new Error('scoped-custody-invalid-cadence');
  }
  private authority(row: ScopedRuntimeRow | ScopedRuntimeAdmissionContext): ScopedRuntimeAuthority | null {
    const authority = this.deps.currentAuthority(row);
    if (authority?.generation !== undefined && (!/^[a-f0-9]{64}$/.test(authority.generation)
      || 'data' in row && row.kind === 'scoped-input' && row.data.custodyGeneration !== authority.generation)) return null;
    return authority?.machineId === this.deps.machineId && Number.isSafeInteger(authority.epoch) && authority.epoch >= 0 ? authority : null;
  }
  /** Synchronous return transfers custody to FULL-sync PIS, not to a model turn. */
  acceptAndSubmit(input: AcceptAndSubmitScopedInput): ScopedRuntimeCustodyReceipt {
    const admission:ScopedRuntimeAdmissionContext={platform:input.platform,conversationKey:input.conversationKey,
      audienceKey:input.audienceKey,ownerEpoch:input.ownerEpoch};
    const authority = this.authority(admission);
    if (!authority || authority.epoch !== input.ownerEpoch) throw new Error('scoped-custody-authority-unavailable');
    const row = this.deps.store.acceptScopedRuntime({ ...input, now: this.now(),
      ...(authority.generation ? { custodyGeneration: authority.generation } : {}) }, this.deps.bounds);
    if (!this.deps.checkAudience(row)) throw new Error('scoped-custody-audience-refused');
    if (!row.data.binding) {
      const claim = this.deps.store.claimScopedRecovery(row.seq, this.deps.machineId, this.now(), this.now() + this.claimMs);
      if (claim) this.submit(row, claim, input.sessionId, input.runtimeId, authority);
    }
    const saved = this.deps.store.getScopedRuntime(row.seq)!;
    return { seq: saved.seq, ...(saved.data.binding ? { inputId: saved.data.binding.inputId } : {}),
      status: 'pending', custody: { kind: 'recorded-here', machineId: this.deps.machineId } };
  }
  private submit(row: ScopedRuntimeRow, claim: ScopedRuntimeClaim, sessionId: string, runtimeId: string, authority: ScopedRuntimeAuthority): void {
    const current = this.authority(row);
    if (!current || current.epoch !== authority.epoch || !this.deps.checkAudience(row)) return;
    const binding: ScopedRuntimeBinding = { inputId: randomUUID(), runtimeId, sessionId, audienceKey: row.data.audienceKey,
      ownerMachineId: authority.machineId, ownerEpoch: authority.epoch };
    const begun = this.deps.store.beginScopedSubmission(row.seq, claim, binding, this.now());
    if (!begun) return;
    let submitted = false;
    try {
      // A failed/throwing publication is conservatively ambiguous: publication
      // may have happened before the callback lost its acknowledgement.
      const currentAgain = this.authority(begun);
      if (currentAgain?.epoch === authority.epoch && this.deps.checkAudience(begun) && this.deps.store.ownsScopedRecoveryClaim(row.seq,claim,this.now())) {
        submitted = this.deps.submitInitial({ row: begun, inputId: binding.inputId, sessionId, runtimeId,
          custody: {sessionKey:row.sessionKey,messageId:row.messageId,sequence:row.seq,audienceKey:row.data.audienceKey} });
      }
    } catch { /* Canonical intake and durable started binding retain custody. */ }
    if (this.authority(begun)?.epoch !== authority.epoch) return;
    this.deps.store.settleScopedRecovery(row.seq,claim,this.now(),{status:submitted?'waiting':'ambiguous',
      reason:submitted?'published-awaiting-receipt':'publication-outcome-unknown',nextReviewAt:this.now()+this.reviewMs});
  }
  /** Bounded exact lookup for the app receipt. Never expose retained text,
   * sender, runtime credentials, or claim authority through this projection. */
  receiptFor(platform: string, conversationKey: string, messageId: string): {
    seq: number; status: 'pending' | 'answered'; custody: {kind:'recorded-here';machineId:string};
  } | null {
    const row=this.deps.store.findScopedRuntime(platform,conversationKey,messageId);
    return row ? {seq:row.seq,status:row.data.status==='answered'?'answered':'pending',
      custody:{kind:'recorded-here',machineId:this.deps.machineId}} : null;
  }
  summary(): ReturnType<PendingInboundStore['scopedCustodySummary']> { return this.deps.store.scopedCustodySummary(); }
  enabled(): boolean { return true; }
  classify(platform: string, conversationKey: string, messageId?: string): 'managed' | 'unmanaged' | 'unavailable' {
    try { return (messageId === undefined ? this.deps.store.hasScopedConversation(platform,conversationKey)
      : this.deps.store.hasScopedMessage(platform,conversationKey,messageId)) ? 'managed' : 'unmanaged'; }
    catch { return 'unavailable'; }
  }
  private duePage(kind: ScopedRuntimeRow['kind'], limit: number): ScopedRuntimeRow[] {
    let rows=this.deps.store.listScopedRecoveryDue(this.now(),limit,kind,this.scanCursors[kind]);
    if(rows.length===0 && this.scanCursors[kind]!==0) {
      this.scanCursors[kind]=0;
      rows=this.deps.store.listScopedRecoveryDue(this.now(),limit,kind,0);
    }
    if(rows.length) this.scanCursors[kind]=Math.max(...rows.map(row=>row.seq));
    return rows;
  }
  async runDue(options: { limit?: number; signal?: AbortSignal } = {}): Promise<ScopedRuntimeRecoveryResult> {
    const result: ScopedRuntimeRecoveryResult={scanned:0,more:false,outcomes:[]};
    // Independent bounded pages prevent either kind's held/ineligible backlog
    // from starving the other. `limit` is per kind (at most two pages/pass).
    const limit=options.limit ?? 20;
    const candidates=[...this.duePage('handoff-intent',limit),...this.duePage('scoped-input',limit)];
    const seen=new Set<number>();
    for (const candidate of candidates) {
      if(seen.has(candidate.seq)) continue;
      seen.add(candidate.seq);
      if(options.signal?.aborted) break;
      result.scanned++;
      const outcome=(disposition: ScopedRuntimeRecoveryResult['outcomes'][number]['disposition']) => result.outcomes.push({caseId:String(candidate.seq),disposition});
      const authority = this.authority(candidate);
      if (!authority) continue;
      const claim = this.deps.store.claimScopedRecovery(candidate.seq,this.deps.machineId,this.now(),this.now()+this.claimMs);
      if (!claim) continue;
      let row = this.deps.store.getScopedCustodyCase(candidate.seq)!;
      try {
        if(row.kind==='handoff-intent') {
          const stillCurrent=():boolean=>{
            try {
              const persisted=this.deps.store.getScopedHandoffIntent(row.seq);
              return !options.signal?.aborted && !!persisted
                && this.deps.store.ownsScopedRecoveryClaim(row.seq,claim,this.now())
                && this.authority(persisted)?.epoch===authority.epoch;
            } catch { /* @silent-fallback-ok: fixed warning and explicit refusal. */ console.warn('[memory-privacy] Could not revalidate the scoped inbound recovery claim'); return false; }
          };
          if(!stillCurrent()) continue;
          // A pre-effect intent proves potential execution, never safe replay.
          // Link an exact durable local child when available; otherwise expose
          // only metadata through the current authorized conversation route.
          const child=this.deps.store.findScopedRuntime(row.data.platform,row.data.conversationKey,row.messageId);
          if(child && stillCurrent()
            && this.deps.store.transferLegacyToScoped(row.seq,child.seq,this.deps.machineId,new Date(this.now()).toISOString())) {
            outcome('continued'); continue;
          }
          let noticeReceipt: string|null=null;
          if(!row.data.noticeReceipt && this.deps.reportIntentAmbiguity && stillCurrent()) {
            noticeReceipt=await this.deps.reportIntentAmbiguity({seq:row.seq,platform:row.data.platform,conversationKey:row.data.conversationKey,
              messageId:row.messageId,reason:'scoped-handoff-outcome-unknown',noticeId:`scoped-custody:${row.seq}:intent-ambiguous`,stillCurrent});
          }
          if(!stillCurrent()) continue;
          this.deps.store.settleScopedRecovery(row.seq,claim,this.now(),{status:'ambiguous',reason:'scoped-handoff-outcome-unknown',nextReviewAt:this.now()+this.reviewMs,noticeReceipt});
          outcome(noticeReceipt||row.data.noticeReceipt?'ambiguous':'notice-unavailable'); continue;
        }
        if (!this.deps.checkAudience(row)) {
          const revocation=this.deps.revocationReceipt?.(row);
          if(this.authority(row)?.epoch!==authority.epoch || !this.deps.store.ownsScopedRecoveryClaim(row.seq,claim,this.now())) continue;
          let status: ScopedRuntimeStatus=revocation?'permission-revoked':'waiting';
          let reason=revocation?`revocation-receipt:${revocation}`:'current-audience-unverified';
          if(revocation && this.deps.publishTerminal) {
            const published=await this.deps.publishTerminal(row,{status,reason},{confirmedRevocation:{receiptId:revocation}});
            if(this.authority(row)?.epoch!==authority.epoch || options.signal?.aborted || !this.deps.store.ownsScopedRecoveryClaim(row.seq,claim,this.now())) continue;
            if(!published) {status='waiting';reason='terminal-projection-pending';}
          }
          this.deps.store.settleScopedRecovery(row.seq,claim,this.now(),{status,reason,nextReviewAt:this.now()+this.reviewMs});
          outcome(status); continue;
        }
        if (!row.data.binding && this.deps.recoverKnownUnsubmitted) {
          const stillCurrent = (): boolean => !options.signal?.aborted
            && this.authority(row)?.epoch === authority.epoch && this.deps.checkAudience(row)
            && this.deps.store.ownsScopedRecoveryClaim(row.seq,claim,this.now());
          if (!stillCurrent()) continue;
          const mayCreate = scopedRuntimePreparationMayCreate(row.data);
          if (mayCreate) {
            const marked = this.deps.store.beginScopedRuntimePreparation(row.seq,claim,this.now());
            if (!marked) continue;
            row = marked;
          }
          if (!stillCurrent()) continue;
          let runtime: { sessionId: string; runtimeId: string } | null = null;
          try { runtime = await this.deps.recoverKnownUnsubmitted(row,{mayCreate}); }
          catch { /* One durable creation attempt is spent; retain intake and publish waiting metadata below. */ }
          if(options.signal?.aborted) break;
          if (!stillCurrent()) continue;
          if (runtime) { this.submit(row,claim,runtime.sessionId,runtime.runtimeId,authority); outcome('continued'); continue; }
        }
        const evidence = await this.deps.inspectNativeAndDeliveryEvidence(row);
        if (options.signal?.aborted || this.authority(row)?.epoch !== authority.epoch || !this.deps.checkAudience(row) || !this.deps.store.ownsScopedRecoveryClaim(row.seq,claim,this.now())) continue;
        for (const event of evidence.events ?? []) {
          if (!this.deps.store.recordScopedRuntimeEvent(row.seq,event)) throw new Error('scoped-custody-evidence-conflict');
        }
        row = this.deps.store.getScopedRuntime(row.seq)!;
        let disposition = classifyScopedRuntimeCustody(row,evidence);
        if(!this.deps.store.ownsScopedRecoveryClaim(row.seq,claim,this.now())) continue;
        if (['answered','lost','permission-revoked'].includes(disposition.status) && this.deps.publishTerminal) {
          const published=await this.deps.publishTerminal(row,disposition,evidence);
          if(options.signal?.aborted || this.authority(row)?.epoch!==authority.epoch || !this.deps.checkAudience(row) || !this.deps.store.ownsScopedRecoveryClaim(row.seq,claim,this.now())) continue;
          if(!published) disposition={status:'waiting',reason:'terminal-projection-pending'};
        }
        let noticeReceipt: string | null = null;
        if(!this.deps.store.ownsScopedRecoveryClaim(row.seq,claim,this.now())) continue;
        if (disposition.status !== 'answered' && (!row.data.noticeReceipt || row.data.noticeStatus !== disposition.status)) {
          noticeReceipt = await this.deps.sendExactNotice(row,{...disposition,noticeId:`scoped-custody:${row.seq}:${disposition.status}`});
        }
        if (options.signal?.aborted || this.authority(row)?.epoch !== authority.epoch || !this.deps.checkAudience(row) || !this.deps.store.ownsScopedRecoveryClaim(row.seq,claim,this.now())) continue;
        this.deps.store.settleScopedRecovery(row.seq,claim,this.now(),{...disposition,nextReviewAt:this.now()+this.reviewMs,noticeReceipt});
        outcome(disposition.status!=='answered' && !noticeReceipt && row.data.noticeStatus!==disposition.status ? 'notice-unavailable' : disposition.status);
      } catch {
        if (this.authority(row)?.epoch !== authority.epoch || !this.deps.store.ownsScopedRecoveryClaim(row.seq,claim,this.now())) continue;
        this.deps.store.settleScopedRecovery(row.seq,claim,this.now(),{status:row.kind==='handoff-intent'||row.data.binding?'ambiguous':'waiting',reason:'reconciliation-unavailable',nextReviewAt:this.now()+this.reviewMs});
        outcome(row.kind==='handoff-intent'||row.data.binding?'ambiguous':'waiting');
      }
    }
    result.more=this.deps.store.listScopedRecoveryDue(this.now(),1).length>0;
    return result;
  }
}
