import { orderedActivationCurrent } from './orderedActivation.js';
import { localExitMatches, type LocalExit, type LocalReceipt } from './orderedLocal.js';
import { soloEvidence } from './orderedRolling.js';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { dispatchedAtEpoch, type PeerResult, type RemoteMarker } from './peer.js';
import type { LocalVerifyRecord } from './record.js';
import type { MachineSignature } from '../core/machineSignatureVerify.js';
import { validPair, validOrdered } from './trainDispatch.js';
import type { TrainPlan } from './trainPrefix.js';
import { orderedTiming } from './orderedTiming.js';
import { pairTiming } from './pairTiming.js';

export interface OrderedTrial {
  recoveryOnly?: true;
  localHelper?: boolean;
  repeatable?: true;
  remoteHelperId?: string;
  activationId?: string;
  activationDigest?: string;
  machineId?: string;
  maxOpenings: number;
  maxElapsedMs: number;
}

export interface PairBinding {
  coordinator: string;
  machineId: string;
  leaseEpoch: number;
  policyHash: string;
  verifierVersion: string;
}

export interface PairPermission extends PairBinding {
  predecessors?: 1 | 2 | 3;
  orderedPeerId?: string;
  activationId: string;
  generation: number;
  enabled: boolean;
  repairs: number[];
}

export interface PairReservation {
  orderedLimits?: OrderedTrial;
  predecessors?: 1 | 2 | 3;
  orderedPeerId?: string;
  activationId: string;
  generation: number;
  opening: number;
  reservedAt: number;
  parent: RemoteMarker;
  child: RemoteMarker & {kind?:'local'};
  plan: TrainPlan;
}

type Signed = Extract<PeerResult, { state:'done' }>;
type Identity = { activationId:string; opening:number; parentAttemptId:string; childAttemptId:string };
export interface PairOutcome extends Identity {
  idleMs?: number;
  idleObservedAt?: number;
  repeat?: ReturnType<typeof soloEvidence>;
  repeatAttempts?: string[];
  repeatMarker?: { attemptId: string; base: string; machineId: string; from: string };
  fast?: Array<{marker:RemoteMarker; proof?:Signed; observedAt?:number}>;
  parentObservedAt?: number;
  childObservedAt?: number;
  sendArmed?: boolean;
  childNotSent?: true;
  parent?: LocalVerifyRecord;
  child?: LocalVerifyRecord;
  parentProof?: Signed;
  childProof?: Signed;
  localReceipt?: LocalReceipt;
  localExit?: LocalExit;
  checkedAt?:number;
  creditClaimedAt?:number;
  disposition?: 'credited' | 'fallback' | 'ordinary-complete' | 'obsolete';
  elapsedMs?: number;
  stopped?: string;
}

// The service verifies both signatures with its live pinned-key lookup. Keep
// the two identities distinct even if a peer rotates keys after dispatch.
function signerHash(proof: Signed | undefined): string | undefined {
  const sig = (proof?.raw ?? proof)?.sig as Partial<MachineSignature> | undefined;
  if (sig && sig.machineId === proof?.record.machineId && typeof sig.sig === 'string' && sig.sig &&
      typeof sig.signerKeyHash === 'string' && sig.signerKeyHash) return sig.signerKeyHash;
}

const identity = (r:PairReservation):Identity => ({
  activationId:r.activationId, opening:r.opening,
  parentAttemptId:r.parent.attemptId, childAttemptId:r.child.attemptId,
});

function sync(file:string):void {
  const fd = fs.openSync(file,'r');
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}

function read<T>(file:string):T {
  return JSON.parse(fs.readFileSync(file,'utf8')) as T;
}

function exists(file:string):boolean {
  try { fs.lstatSync(file); return true; }
  catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw err;
  }
}

/** This directory is provisioned once by the installation owner. Its absence
 * at boot leaves ordinary placement untouched. Never manufacture a fresh grant. */
export class PairCredit {
  readonly active:boolean;
  readonly ordered:boolean = false;
  private readonly predecessor?: PairCredit;
  readonly dir:string;
  private broken = false;
  private rows: PairReservation[] = [];
  private outcomes = new Map<number,PairOutcome>();
  private lastReason?:string;
  // Coalesce both the audit and alarm for each reserved attempt.
  private readonly reconciliationNotices = new Set<string>();
  private readonly newSpends = new WeakSet<PairReservation>();

  constructor(root:string, private readonly audit:(e:Record<string,unknown>)=>void,
    private readonly now:()=>number = Date.now, private readonly limits?:OrderedTrial) {
    this.dir = path.join(root,'pair-credit');
    this.active = true;
    try {
      if (limits !== undefined) {
        this.ordered=true;
        if (!Number.isSafeInteger(limits.maxOpenings) || limits.maxOpenings<1 || (!limits.repeatable && limits.maxOpenings>4)
            || (limits.repeatable && (!limits.activationId || !limits.activationDigest || !limits.machineId))
            || (limits.remoteHelperId!==undefined && (!limits.repeatable || limits.localHelper!==false || !limits.remoteHelperId))
            || (limits.activationId!==undefined && ((!limits.localHelper && !limits.remoteHelperId) || typeof limits.activationId!=='string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(limits.activationId)))
            || !Number.isSafeInteger(limits.maxElapsedMs) || limits.maxElapsedMs<1)
          throw Error('explicit positive ordered limits required');
        this.limits = Object.freeze({...limits});
        this.dir = path.join(root,'ordered-credit');
        this.predecessor = new PairCredit(root,audit,now);
        if (this.predecessor.unreadable || this.predecessor.rows.some(r => !this.predecessor!.settled(r)))
          throw Error('unsettled predecessor journal');
      }
      if (!exists(this.dir)) {
        if (!this.ordered) this.active = false;
        return;
      }
      // The private ordered experiment never inherits the pair allowance.
      const openings = this.ordered ? fs.readdirSync(this.dir)
        .filter(name=>/^(reservation|outcome|claim)-/.test(name))
        .map(name=>Number(/^(?:reservation|outcome|claim)-([1-9][0-9]*)\.json$/.exec(name)?.[1])) : [1,2,3];
      for (const n of [...new Set(openings)].sort((a,b)=>a-b)) {
        if (!Number.isSafeInteger(n) || n>this.limit()) throw Error('invalid ordered journal');
        if (!exists(this.file('reservation',n))) {
          if (exists(this.file('outcome',n)) || exists(this.file('claim',n))) throw Error('orphan outcome');
          continue;
        }
        const row = read<PairReservation>(this.file('reservation',n));
        if (row.opening !== n || !this.valid(row)) throw Error('invalid reservation');
        this.rows.push(row);
        const file = this.file('outcome',n);
        if (!exists(file)) throw Error('missing outcome for spent reservation');
        const o = read<PairOutcome>(file);
        if (!Object.entries(identity(row)).every(([k,v]) => o[k as keyof Identity] === v)
          || (o.sendArmed!==true && o.sendArmed!==false && o.childNotSent!==true)
          || (o.sendArmed===false && (o.childNotSent || o.disposition || o.parentProof || o.childProof))
          || (o.childNotSent && (o.sendArmed || !o.disposition || o.disposition==='credited'))
          || (o.sendArmed !== true && !!o.childProof) || (!!o.parent !== !!o.parentProof)
          || (o.parent && !this.bound(row.parent,o.parentProof,o.parent))
          || (this.localHelper ? o.childProof!==undefined || (o.localExit
            ? (!o.sendArmed || !localExitMatches(row,o.localExit,o.child) || o.childObservedAt!==o.localExit.exitedAt)
            : !!o.childObservedAt || o.disposition==='credited')
            : o.localExit!==undefined || (!!o.child !== !!o.childProof) || (o.child && !this.bound(row.child,o.childProof,o.child)))) throw Error('invalid outcome');
        if (o.localReceipt || (this.localHelper && o.child)) {
          if (!this.localHelper || !o.sendArmed || !o.localReceipt || !o.child
              || o.localReceipt.attemptId!==row.child.attemptId || o.localReceipt.requestDigest!==row.child.requestDigest
              || (o.localExit && o.localReceipt.resultDigest!==o.localExit.resultDigest)) throw Error('invalid local receipt');
        }
        if (this.requiresClaim && (!Number.isSafeInteger(o.checkedAt) || o.checkedAt!<row.reservedAt))
          throw Error('invalid ordered observation clock');
        if (o.creditClaimedAt!==undefined && (!this.requiresClaim ||
            (this.localHelper ? !o.localExit || !o.localReceipt : !o.childProof || !o.parentProof) ||
            o.child?.outcome!=='success' || !Number.isSafeInteger(o.creditClaimedAt) || o.creditClaimedAt<(o.childObservedAt ?? Infinity)
            || o.creditClaimedAt<(o.parentObservedAt ?? Infinity)
            || o.creditClaimedAt>o.checkedAt! || o.creditClaimedAt-row.parent.sentAt>=this.limits!.maxElapsedMs))
          throw Error('invalid credit consumption');
        if (this.requiresClaim && o.disposition==='credited' && !o.creditClaimedAt) throw Error('unclaimed credit');
        if (this.limits?.repeatable && o.creditClaimedAt!==undefined &&
            ((this.remoteHelper && signerHash(o.parentProof)===signerHash(o.childProof)) ||
            !isDeepStrictEqual(read(this.file('claim',n)),{...identity(row),creditClaimedAt:o.creditClaimedAt})))
          throw Error('invalid ordered claim');
        if (o.idleMs!==undefined && (!this.ordered || !Number.isSafeInteger(o.idleMs)
            || o.idleMs<0 || !Number.isSafeInteger(o.idleObservedAt))) throw Error('invalid idle observations');
        if (o.fast && (!this.ordered || !Array.isArray(o.fast) || !this.validFast(row,o))) throw Error('invalid rolling reservation');
        if (o.repeatAttempts || o.repeatMarker || o.repeat) {
          const ids = o.repeatAttempts ?? [];
          if (!this.ordered || !Array.isArray(ids) || new Set(ids).size !== ids.length ||
              ids.some(id => typeof id !== 'string' || !id || this.forAttempt(id)) ||
              o.child?.outcome !== 'failure' || ids.at(-1) !== o.repeatMarker?.attemptId ||
              (o.repeatMarker && o.repeatMarker.from !== row.child.attemptId) ||
              (o.repeat && (o.disposition !== 'ordinary-complete' || o.repeat.speculative.attemptId !== row.child.attemptId)))
            throw Error('invalid ordered repeat');
        }
        this.outcomes.set(n,o);
        // Only the explicit synced pre-send image proves transport was never armed.
        if (o.sendArmed===false) {
          if (!this.update(row,{sendArmed:undefined,childNotSent:true,disposition:'fallback',stopped:'child-not-sent'})) return;
          this.event(row,'fallback',row.child,'restart-before-arm');
        } else if (o.sendArmed) {
          // Persist revocation before any later restoration can revive the
          // old claim. A fallback does not imply terminal or exit evidence.
          if (this.requiresClaim && !o.disposition && o.creditClaimedAt===undefined && !this.continuing(row)
              && !this.finish(row,'fallback','restart-without-current-grant')) throw Error('retirement failed');
          if (!o.childProof && !o.localExit)
            this.event(row,'reconciliation-needed',row.child,'armed-without-terminal');
        }
      }
    } catch { this.fault(); }
  }

  private file(type:string, opening:number):string {
    return path.join(this.dir,type+'-'+opening+'.json');
  }

  get localHelper():boolean { return this.ordered && this.limits?.localHelper===true; }

  get remoteHelperId():string|undefined { return this.limits?.remoteHelperId; }
  get remoteHelper():boolean { return this.ordered && !!this.limits?.remoteHelperId; }
  private get requiresClaim():boolean { return this.localHelper || this.remoteHelper; }

  private limit():number { return this.limits?.maxOpenings ?? 3; }

  private valid(r:PairReservation):boolean {
    const { parent:a, child:b, plan:p } = r;
    const limits = this.limits && { ...this.limits };
    if (limits) delete limits.recoveryOnly;
    return this.rows.length < this.limit() && isDeepStrictEqual(limits,r.orderedLimits) && r.opening === this.rows.length+1
      && !!r.activationId && Number.isSafeInteger(r.generation)
      && a.state === 'accepted' && b.state === 'sending'
      && a.attemptId !== b.attemptId
      && (!this.limits?.repeatable || (
        r.activationId===this.limits.activationId && a.machineId===this.limits.machineId
        && r.predecessors===(this.remoteHelper ? 1 : 3)
        && (!this.remoteHelper || this.limits.remoteHelperId===b.machineId)
        && Number.isSafeInteger(r.reservedAt) && a.sentAt<=b.sentAt && b.sentAt<=r.reservedAt
        && !this.rows.some(row => this.outcome(row).repeatAttempts?.some(id=>id===a.attemptId || id===b.attemptId))
        && (!this.latest || (this.settled(this.latest) && a.sentAt>=this.outcome(this.latest).checkedAt!))))
      && (a.slotId === undefined ? this.requiresClaim : (a.slotId === 0 || a.slotId === 1)
        && !(this.requiresClaim && this.limits?.activationId !== undefined))
      && (this.localHelper ? b.kind==='local' && b.machineId===p.leaseHolder && r.orderedPeerId===b.machineId
        && (!this.limits?.machineId || a.machineId===this.limits.machineId)
        && !!a.endpointDigest && b.endpointDigest===undefined && b.slotId===undefined && a.machineId!==b.machineId
        && (this.limits?.activationId===undefined || this.limits.activationId===r.activationId)
        : b.kind===undefined)
      && (this.localHelper || (this.ordered
        ? a.machineId !== b.machineId && b.machineId === r.orderedPeerId
          && (this.remoteHelper ? b.slotId === undefined : b.slotId === 0 || b.slotId === 1)
          && !!a.endpointDigest && !!b.endpointDigest && a.endpointDigest !== b.endpointDigest
          && b.machineId !== p.leaseHolder && a.machineId !== p.leaseHolder
        : r.orderedPeerId===undefined && a.machineId === b.machineId && a.slotId !== undefined && b.slotId === 1-a.slotId))
      && [a,b].every(m => /^[a-f0-9]{64}$/.test(m.requestDigest ?? '')
        && !!m.attemptId && !this.forAttempt(m.attemptId) && dispatchedAtEpoch(m, p.leaseEpoch)
        && m.dispatched.verifierVersion === p.verifierVersion && m.dispatched.policyHash === p.policyHash)
      && (!this.ordered || r.predecessors===p.cars.length-1)
      && (this.ordered ? validOrdered : validPair)(p,a.dispatched.pr,a.dispatched.headSha,b.dispatched.pr,b.dispatched.headSha,a.dispatched.baseSha)
      && isDeepStrictEqual(b.dispatched.stackPin?.train,p)
      && b.dispatched.baseSha === a.dispatched.headSha;
  }

  private bound(m:RemoteMarker, proof:Signed|undefined, record:LocalVerifyRecord):boolean {
    return !!proof && proof.state === 'done' && proof.slotId === m.slotId
      && (!this.remoteHelper || (!!signerHash(proof) && proof.raw?.slotId===undefined
        && (!proof.raw || isDeepStrictEqual(proof.raw.record,record))))
      && (proof.raw ?? proof).requestDigest === m.requestDigest
      && isDeepStrictEqual(proof.record,record) && record.attempt?.id === m.attemptId
      && record.machineId === m.machineId && record.headSha === m.dispatched.headSha
      && record.pr === m.dispatched.pr && record.baseSha === m.dispatched.baseSha;
  }

  private block(reason:string):null {
    if (this.lastReason !== reason) this.audit({event:'pair-credit-blocked',reason,atMs:this.now()});
    this.lastReason = reason;
    return null;
  }
  private fault():null {
    this.broken = true;
    return this.block('journal-unavailable');
  }
  status() {
    const r=this.latest;
    const o=r && this.outcome(r);
    return { ...(this.ordered ? {mode:'ordered' as const} : {}),
      ...(this.limits?.activationId ? { activationId: this.limits.activationId } : {}),
      spent:this.rows.length, blocked:this.broken ? 'journal-unavailable' : this.lastReason ?? o?.stopped ?? (r && !this.settled(r) ? 'unsettled' : null),
      disposition:o?.disposition ?? null, elapsedMs:o?.elapsedMs ?? null };
  }

  recheck(verify:(p:Signed,m:RemoteMarker)=>boolean,local?:(r:PairReservation)=>boolean):boolean {
    return !this.broken && this.rows.every(r=>{
      const o=this.outcome(r);
      return (o.fast ?? []).every(f=>!!f.proof && verify(f.proof,f.marker))
        && !!o.parentProof && verify(o.parentProof,r.parent)
        && (r.child.kind==='local' ? !!o.localExit && local?.(r)===true : !!o.childProof && verify(o.childProof,r.child));
    });
  }

  /** A restored attempt awaiting a definitive answer owns its reservation
   * even if the ordinary queue dropped an entry during a failed refresh. */
  uncertain(pr:number):boolean {
    if (this.broken) return true;
    return this.rows.some(r=>{
      const o=this.outcome(r);
      return o.fast?.some(f=>f.marker.dispatched.pr===pr && !f.proof)
        || (r.parent.dispatched.pr===pr && !o.parentProof)
        || (r.child.dispatched.pr===pr && !!o.sendArmed && !o.childProof && !o.localExit);
    });
  }

  forHead(pr:number,head:string):PairReservation|undefined {
    return [...this.rows].reverse().find(r=>r.child.dispatched.pr===pr && r.child.dispatched.headSha===head);
  }

  fencePublication(): void { this.fault(); }

  get unreadable():boolean { return this.broken; }
  get latest():PairReservation|undefined { return this.rows[this.rows.length-1]; }
  forAttempt(id:string|undefined):PairReservation|undefined {
    return this.rows.find(r => r.parent.attemptId===id || r.child.attemptId===id || this.outcome(r).fast?.some(f=>f.marker.attemptId===id)) ?? this.predecessor?.forAttempt(id);
  }
  outcome(r:PairReservation):Readonly<PairOutcome> {
    if (this.predecessor && !this.rows.includes(r)) return this.predecessor.outcome(r);
    return this.outcomes.get(r.opening) ?? identity(r);
  }

  private timing(r:PairReservation,o:Readonly<PairOutcome>) {
    if (!this.ordered) return pairTiming(o.parent,o.child);
    let last = o.parentObservedAt;
    for (const f of o.fast ?? []) {
      if (!f.proof || f.observedAt === undefined) return { state: 'pending' as const };
      if (last === undefined || f.observedAt <= last || f.observedAt <= f.marker.sentAt)
        return { state: 'stop' as const, reason: 'invalid-rolling-time', elapsedMs: undefined };
      last = f.observedAt;
    }
    return orderedTiming(o.parent,o.child,r.parent.sentAt,last,o.childObservedAt,this.limits!.maxElapsedMs);
  }

  private exclusive(p:PairPermission,first?:number):boolean {
    if (!orderedActivationCurrent(this.dir,this.limits,p,this.now(),first)) return false;
    if (!this.ordered) return p.orderedPeerId===undefined;
    if (![1,2,3].includes(p.predecessors ?? 0) || typeof p.orderedPeerId!=='string' || !/^[A-Za-z0-9_-]{1,100}$/.test(p.orderedPeerId)
        || p.orderedPeerId===p.machineId || p.machineId===p.coordinator || this.localHelper!==(p.orderedPeerId===p.coordinator)
        || (this.limits?.machineId!==undefined && this.limits.machineId!==p.machineId)
        || (this.limits?.activationId!==undefined && this.limits.activationId!==p.activationId)) return false;
    const other=this.predecessor!;
    if (!other.active) return !exists(other.dir);
    const off=read<PairPermission>(path.join(other.dir,'permission.json'));
    return off.enabled===false && Array.isArray(off.repairs) && !off.repairs.length
      && off.activationId!==p.activationId && !other.rows.some(r=>r.activationId===p.activationId)
      && !exists(other.file('reservation',other.rows.length+1));
  }

  private settled(r:PairReservation):boolean {
    const o = this.outcome(r);
    const timing = this.timing(r,o);
    return !(o.fast ?? []).some(f=>!f.proof) && !o.stopped && timing.state==='ok' && o.elapsedMs === timing.elapsedMs
      && (o.disposition === 'credited' || o.disposition === 'ordinary-complete' || o.disposition === 'obsolete');
  }

  permit(binding:PairBinding):PairPermission|null {
    if (!this.active || this.broken) return null;
    try {
      const p = read<PairPermission>(path.join(this.dir,'permission.json'));
      if (!p || p.enabled!==true || !this.exclusive(p) || !Array.isArray(p.repairs) || p.repairs.length
        || typeof p.activationId!=='string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(p.activationId)
        || !Number.isSafeInteger(p.generation) || p.generation < 1
        || !Object.entries(binding).every(([k,v]) => p[k as keyof PairBinding]===v)
        || this.rows.some(r => r.orderedPeerId!==p.orderedPeerId || r.activationId!==p.activationId || r.generation>p.generation
          || r.plan.leaseEpoch!==p.leaseEpoch || r.plan.leaseHolder!==p.coordinator
          || r.parent.machineId!==p.machineId || r.plan.policyHash!==p.policyHash
          || r.plan.verifierVersion!==p.verifierVersion)) return this.block('permission-or-repair');
      if (!this.rows.every(r => this.settled(r))) return this.block('unsettled-or-stopped');
      if (this.rows.length>=this.limit()) return this.block('spent');
      this.lastReason=undefined;
      return p;
    } catch { return this.block('permission-unreadable'); }
  }

  private unchanged(p:PairPermission,first?:number):boolean {
    try { return this.exclusive(p,first) && isDeepStrictEqual(p,read(path.join(this.dir,'permission.json'))); }
    catch { return false; } // @silent-fallback-ok: an unreadable permission forbids a new send
  }

  event(r:PairReservation, event:string, m:RemoteMarker, reason?:string):void {
    if (event === 'reconciliation-needed') {
      const key = m.attemptId + ':' + reason;
      if (this.reconciliationNotices.has(key)) return;
      this.reconciliationNotices.add(key);
    }
    this.audit({event:'pair-credit-'+event,...(r.orderedPeerId ? {orderedPeerId:r.orderedPeerId}:{}),...identity(r),atMs:this.now(),pr:m.dispatched.pr,
      headSha:m.dispatched.headSha,attemptId:m.attemptId,reason,elapsedMs:this.outcome(r).elapsedMs});
  }

  reserve(p:PairPermission, plan:TrainPlan, parent:RemoteMarker, child:PairReservation['child']):PairReservation|null {
    if (!this.active || this.broken || !this.unchanged(p,parent.sentAt) || !this.rows.every(r=>this.settled(r))) return null;
    if (this.limits?.repeatable && !isDeepStrictEqual(p,this.permit({coordinator:p.coordinator,machineId:p.machineId,
      leaseEpoch:p.leaseEpoch,verifierVersion:p.verifierVersion,policyHash:p.policyHash}))) return null;
    const r:PairReservation = structuredClone({activationId:p.activationId,generation:p.generation,
      ...(this.ordered ? {orderedPeerId:p.orderedPeerId,predecessors:p.predecessors,orderedLimits:this.limits} : {}),opening:this.rows.length+1,reservedAt:this.now(),plan,parent,child});
    if (!this.valid(r) || p.enabled!==true || p.repairs.length || p.coordinator!==plan.leaseHolder
        || p.machineId!==parent.machineId || p.policyHash!==plan.policyHash
        || p.verifierVersion!==plan.verifierVersion || p.leaseEpoch!==plan.leaseEpoch) return null;
    try {
      const file=this.file('reservation',r.opening);
      fs.writeFileSync(file,JSON.stringify(r),{flag:'wx',mode:0o600}); /* state-registry: local-verify-pair-credit */ /* state-registry: local-verify-ordered-credit */
      sync(file);
      sync(this.dir);
      this.rows.push(r);
      if (!this.update(r,{sendArmed:false})) return null;
      this.newSpends.add(r);
      this.event(r,'reserved',child);
      return r;
    } catch { return this.fault(); }
  }

  private update(r:PairReservation, fields:Partial<PairOutcome>):boolean {
    if (this.broken || !this.rows.includes(r) || this.forAttempt(r.child.attemptId)!==r) return false;
    const next = {...this.outcome(r),...fields};
    if (this.requiresClaim) {
      const at=this.now();
      if (!Number.isSafeInteger(at) || at<(next.checkedAt ?? r.reservedAt)) next.stopped ??= 'ordered-clock-uncertain';
      else next.checkedAt=at;
    }
    const t=this.timing(r,next);
    if (t.state!=='pending') next.elapsedMs=t.elapsedMs;
    if (t.state==='stop') next.stopped ??= t.reason;
    const file=this.file('outcome',r.opening);
    try {
      SafeFsExecutor.atomicWriteJsonSync(file,next,{operation:'local-verify:pair-credit',mode:0o600}); /* state-registry: local-verify-pair-credit */ /* state-registry: local-verify-ordered-credit */
      sync(file);
      sync(this.dir);
      this.outcomes.set(r.opening,next);
      return true;
    } catch { this.fault(); return false; }
  }

  /** Called after the durable queue marker, immediately before client.run. */
  arm(r:PairReservation,p:PairPermission | undefined):boolean {
    if (!this.newSpends.delete(r) || r!==this.latest || this.outcome(r).sendArmed) return false;
    if (p && p.activationId===r.activationId && p.generation===r.generation && this.unchanged(p,r.parent.sentAt)
        && this.update(r,{sendArmed:true}) && this.unchanged(p,r.parent.sentAt)
        && (!this.requiresClaim || !!this.continuing(r))) return true;
    // Only the caller holding this process's exclusive, unconsumed send right
    // can attest this. A restored armed row must await the actual peer result.
    if (this.update(r,{sendArmed:undefined,childNotSent:true,disposition:'fallback',stopped:'child-not-sent'}))
      this.event(r,'fallback',r.child,'child-not-sent');
    return false;
  }

  // Count only successive observed intervals, never a crash, a sampling
  // interruption or a period when another job could have occupied the slot.
  private idleSample?: {row:PairReservation;at:number};
  observeNoWork(r:PairReservation | undefined,maxInterval:number):void {
    const prev=this.idleSample;
    this.idleSample=undefined;
    if (!this.ordered || !r || r!==this.latest || this.broken) return;
    const o=this.outcome(r);
    if (o.disposition || o.childProof || o.localExit || !o.sendArmed) return;
    const at=this.now();
    const delta=prev?.row===r ? at-prev.at : 0;
    if (delta===0 && prev?.row===r) { this.idleSample=prev; return; }
    const elapsed=delta>0 && delta<=maxInterval ? delta : 0;
    if (this.update(r,{idleMs:(o.idleMs ?? 0)+elapsed,idleObservedAt:at})) {
      this.idleSample={row:r,at};
      this.audit({event:'ordered-idle',...identity(r),atMs:at,intervalMs:elapsed,reason:'no-eligible-work'});
    }
  }

  private validFast(r:PairReservation,o:PairOutcome):boolean {
    const used=new Set([r.parent.attemptId,r.child.attemptId]);
    return (o.fast ?? []).length<=r.plan.cars.length-2 && (o.fast ?? []).every((f,i)=>{
      const m=f.marker, c=r.plan.cars[i+1];
      if (used.has(m.attemptId) || m.machineId!==r.parent.machineId || !dispatchedAtEpoch(m, r.plan.leaseEpoch)
          || m.endpointDigest!==r.parent.endpointDigest || !m.attemptId || m.dispatched.stackPin
          || !/^[a-f0-9]{64}$/.test(m.requestDigest ?? '') || (r.parent.slotId===undefined ? !this.localHelper || m.slotId!==undefined : m.slotId!==0 && m.slotId!==1)
          || m.dispatched.pr!==c.pr || m.dispatched.headSha!==c.headSha
          || m.dispatched.verifierVersion!==r.plan.verifierVersion || m.dispatched.policyHash!==r.plan.policyHash
          || (i>0 && !o.fast![i-1].proof)) return false;
      used.add(m.attemptId);
      return f.proof ? this.bound(m,f.proof,f.proof.record) && Number.isSafeInteger(f.observedAt) : f.observedAt===undefined;
    });
  }

  observeClock(r:PairReservation):boolean {
    if (!this.requiresClaim || !this.continuing(r)) return false;
    return this.update(r,{}) && !!this.continuing(r);
  }

  continuing(r:PairReservation,allowCredited=false):PairPermission|null {
    if (!this.ordered || this.broken || r!==this.latest) return null;
    try {
      const p=read<PairPermission>(path.join(this.dir,'permission.json'));
      return p.enabled===true && p.activationId===r.activationId && p.generation===r.generation
        && p.predecessors===r.predecessors && p.orderedPeerId===r.orderedPeerId && p.machineId===r.parent.machineId
        && p.coordinator===r.plan.leaseHolder && p.leaseEpoch===r.plan.leaseEpoch && p.verifierVersion===r.plan.verifierVersion
        && p.policyHash===r.plan.policyHash && this.exclusive(p,r.parent.sentAt) && Array.isArray(p.repairs) && !p.repairs.length
        && (!this.requiresClaim || (this.now()>=(this.outcome(r).checkedAt ?? r.reservedAt)
          && this.now()-r.parent.sentAt<this.limits!.maxElapsedMs))
        && (!this.outcome(r).disposition || (allowCredited && this.outcome(r).disposition==='credited'))
        && !this.outcome(r).stopped ? p : null;
    } catch { return null; } // @silent-fallback-ok: no ordered advance on missing permission
  }

  armFast(r:PairReservation,m:RemoteMarker):boolean {
    const o=this.outcome(r);
    const fast=[...(o.fast ?? []),{marker:structuredClone(m)}];
    if (!this.continuing(r) || this.forAttempt(m.attemptId) || !o.parentProof || !o.sendArmed
        || !this.validFast(r,{...o,fast}) || !this.update(r,{fast})) return false;
    if (this.continuing(r)) return true;
    // This process has not called the client. Roll back only this unsent
    // ordinary marker and permanently retire the speculative result.
    this.update(r,{fast:o.fast,disposition:'fallback'});
    this.event(r,'fallback',m,'priority-before-fast-send');
    return false;
  }

  localResult(r:PairReservation,receipt:LocalReceipt,record:LocalVerifyRecord):boolean {
    const prior=this.outcome(r);
    if (!this.localHelper || !prior.sendArmed || prior.localExit || prior.localReceipt
      || receipt.attemptId!==r.child.attemptId || receipt.requestDigest!==r.child.requestDigest) return false;
    return this.update(r,{localReceipt:structuredClone(receipt),child:structuredClone(record)});
  }

  localTerminal(r:PairReservation,exit:LocalExit,record?:LocalVerifyRecord):boolean {
    const prior=this.outcome(r);
    if (!this.localHelper || !prior.sendArmed || prior.localExit || !isDeepStrictEqual(prior.child,record)
        || (record && prior.localReceipt?.resultDigest!==exit.resultDigest) || !localExitMatches(r,exit,record)) return false;
    if (!this.update(r,{localExit:structuredClone(exit),childObservedAt:exit.exitedAt,
      ...(record ? {child:structuredClone(record)} : {disposition:'fallback' as const,stopped:'missing-local-result'})})) return false;
    this.event(r,'terminal',r.child,record?.outcome ?? 'missing-local-result');
    return true;
  }

  terminal(r:PairReservation,m:RemoteMarker,result:Signed):boolean {
    if (r.child.kind==='local' && r.child.attemptId===m.attemptId) return false;
    const list=this.outcome(r).fast;
    const step=list?.find(f=>f.marker.attemptId===m.attemptId);
    if (list && step) {
      if (!this.bound(step.marker,result,result.record)) return false;
      if (step.proof) return isDeepStrictEqual(step.proof.record,result.record);
      if (!this.update(r,{fast:list.map(f=>f===step?{...f,proof:structuredClone(result),observedAt:this.now()}:f)})) return false;
      this.event(r,'terminal',m,result.record.outcome);
      return true;
    }
    const parent=r.parent.attemptId===m.attemptId;
    if (!this.bound(parent?r.parent:r.child,result,result.record) || (!parent && !this.outcome(r).sendArmed)) return false;
    const prior=this.outcome(r);
    const existing=parent?prior.parent:prior.child;
    if (existing) return isDeepStrictEqual(existing,result.record);
    const proof=structuredClone(result);
    const observed=this.ordered ? this.now() : undefined;
    if (!this.update(r,parent
      ? {parent:proof.record,parentProof:proof,...(this.ordered ? {parentObservedAt:observed}: {})}
      : {child:proof.record,childProof:proof,...(this.ordered ? {childObservedAt:observed}: {})})) return false;
    this.event(r,'terminal',m,result.record.outcome);
    return true;
  }
  // The write-ahead claim is consumed only by its creator. On restart a
  // matching journaled success can close it, but it cannot publish again.
  claimLocal(r:PairReservation):boolean {
    return this.localHelper && this.claimOrdered(r);
  }

  claimOrdered(r:PairReservation):boolean {
    const o=this.outcome(r);
    if (!this.requiresClaim || o.creditClaimedAt!==undefined ||
        (this.localHelper ? !o.localExit || !o.localReceipt : !o.childProof || !o.parentProof)
        || o.child?.outcome!=='success' || o.parent?.outcome!=='success'
        || (o.fast?.length ?? 0)!==r.plan.cars.length-2 || o.fast?.some(f=>f.proof?.record.outcome!=='success')
        || !this.continuing(r)) return false;
    if (this.remoteHelper && signerHash(o.parentProof)===signerHash(o.childProof)) return false;
    const creditClaimedAt=this.now();
    if (!Number.isSafeInteger(creditClaimedAt) || creditClaimedAt<(o.checkedAt ?? r.reservedAt)
        || creditClaimedAt-r.parent.sentAt>=this.limits!.maxElapsedMs) return false;
    if (this.limits?.repeatable) {
      // A second coordinator with a stale in-memory outcome must lose too.
      // If interrupted before the outcome update, this right stays spent.
      try {
        const file=this.file('claim',r.opening);
        fs.writeFileSync(file,JSON.stringify({...identity(r),creditClaimedAt}),{flag:'wx',mode:0o600}); /* state-registry: local-verify-ordered-credit */
        sync(file);
        sync(this.dir);
      } catch { return false; } // @silent-fallback-ok: unavailable or already spent, never publish
    }
    return this.update(r,{creditClaimedAt}) && !!this.continuing(r);
  }

  finish(r:PairReservation,disposition:NonNullable<PairOutcome['disposition']>,reason:string):boolean {
    const current=this.outcome(r);
    if (current.disposition===disposition) return true;
    if (disposition==='credited' && this.requiresClaim && (current.creditClaimedAt===undefined ||
        (this.localHelper ? !current.localExit || !current.localReceipt : !current.childProof || !current.parentProof))) return false;
    if (disposition==='credited' && this.ordered && ((current.fast?.length ?? 0)!==r.plan.cars.length-2
        || current.fast?.some(f=>f.proof?.record.outcome!=='success'))) return false;
    if (disposition==='credited' && (current.disposition || current.child?.outcome!=='success'
        || current.parent?.outcome!=='success')) return false;
    if (disposition==='obsolete' && (!current.parentProof || (!current.childProof && !current.localExit))) return false;
    if (disposition==='fallback' && current.disposition) return false;
    if ((disposition==='ordinary-complete' || disposition==='obsolete') && current.disposition!=='fallback') return false;
    if (!this.update(r,{disposition})) return false;
    this.event(r,disposition==='fallback'?'fallback':'disposition',r.child,reason);
    return true;
  }
  armRepeat(r: PairReservation, m: RemoteMarker): boolean {
    const o = this.outcome(r);
    if (!r.orderedPeerId || o.disposition !== 'fallback' || o.child?.outcome !== 'failure') return true;
    if (!m.attemptId || this.forAttempt(m.attemptId) || m.dispatched.stackPin || o.repeat ||
        this.rows.some(row => this.outcome(row).repeatAttempts?.includes(m.attemptId)) ||
        m.dispatched.pr !== r.child.dispatched.pr || m.dispatched.headSha !== r.child.dispatched.headSha) return false;
    // Ordinary transport retries are reconciled by the ordinary queue. Only
    // its current marker can contribute a matched terminal receipt.
    return this.update(r, { repeatAttempts: [...(o.repeatAttempts ?? []), m.attemptId], repeatMarker: { attemptId: m.attemptId, base: m.dispatched.baseSha,
      machineId: m.machineId, from: r.child.attemptId } });
  }

  completeRepeat(r: PairReservation, record: LocalVerifyRecord): boolean {
    const o = this.outcome(r);
    if (!r.orderedPeerId || o.child?.outcome !== 'failure') return this.finish(r,'ordinary-complete',record.outcome);
    if (o.disposition !== 'fallback') return false;
    const repeat = soloEvidence(r.plan, o.child, record);
    const m = o.repeatMarker;
    if (!m || m.from !== repeat.speculative.attemptId || m.attemptId !== repeat.solo.attemptId ||
        m.machineId !== record.machineId || m.base !== record.baseSha) repeat.category = 'unknown';
    if (!this.update(r, { repeat, disposition: 'ordinary-complete' })) return false;
    this.event(r, 'disposition', r.child, repeat.category);
    return true;
  }
}
