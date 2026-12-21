import {createHash} from 'node:crypto';
import {canonicalJson} from '../core/appMediaTypes.js';
import {verifyMachineSignature,type MachineKeyLookup,type MachineSignature,type MachineSigner} from '../core/machineSignatureVerify.js';
import type {PairReservation} from './pairCredit.js';
import type {LocalVerifyRecord} from './record.js';

/** Separate coordinator proof, never accepted from a peer route. */
export type LocalExit = {
  attemptId:string; requestDigest:string; resultDigest:string|null;
  pgid:number; exitedAt:number; status:number|null; signal:string|null; groupEmpty:true;
  signature:MachineSignature;
};
export function localDigest(v:unknown):string {
  return createHash('sha256').update(JSON.stringify(v)).digest('hex');
}
function payload(r:PairReservation,exit:Omit<LocalExit,'signature'>):string {
  return 'instar-ordered-local-exit-v1\n'+canonicalJson(JSON.parse(JSON.stringify({
    activationId:r.activationId, opening:r.opening, parentAttemptId:r.parent.attemptId,
    child:r.child, plan:r.plan, exit,
  })));
}
export function signLocalExit(signer:MachineSigner,r:PairReservation,pgid:number,at:number,
  status:number|null,signal:string|null,record?:LocalVerifyRecord):LocalExit {
  const exit={attemptId:r.child.attemptId,requestDigest:r.child.requestDigest!,pgid,exitedAt:at,
    status,signal,groupEmpty:true as const,resultDigest:record ? localDigest(record):null};
  return {...exit,signature:signer.sign(payload(r,exit))};
}
export function localExitMatches(r:PairReservation,e:LocalExit,record?:LocalVerifyRecord):boolean {
  const c=r.child,d=c.dispatched;
  return c.kind==='local' && c.machineId===r.plan.leaseHolder && !!e.signature
    && e.signature.machineId===c.machineId && e.attemptId===c.attemptId && e.requestDigest===c.requestDigest
    && e.groupEmpty===true && Number.isSafeInteger(e.pgid) && e.pgid>1
    && Number.isSafeInteger(e.exitedAt) && e.exitedAt>=c.sentAt
    && (e.status===null || Number.isInteger(e.status)) && (e.signal===null || typeof e.signal==='string')
    && (record ? e.status===0 && e.signal===null && e.resultDigest===localDigest(record)
      && record.machineId===c.machineId && record.pr===d.pr && record.headSha===d.headSha
      && record.baseSha===d.baseSha && record.baseRefName==='main' && record.verifierVersion===d.verifierVersion
      && record.policyHash===d.policyHash && record.attempt?.id===c.attemptId
      && record.attempt.coordinatorMachineId===c.machineId && record.attempt.leaseEpoch===r.plan.leaseEpoch
      : e.resultDigest===null);
}
export function verifyLocalExit(lookup:MachineKeyLookup,r:PairReservation,e:LocalExit,now:number,record?:LocalVerifyRecord):boolean {
  if (!localExitMatches(r,e,record)) return false;
  const {signature,...body}=e;
  return verifyMachineSignature(lookup,signature,payload(r,body),now)==='ok';
}

export interface LocalReceipt {
  slot:'coordinator'; attemptId:string; requestDigest:string;
  resultDigest:string; signature:MachineSignature;
}

function receiptPayload(r:PairReservation,receipt:Omit<LocalReceipt,'signature'>):string {
  return 'instar-ordered-local-receipt-v1\n'+canonicalJson(JSON.parse(JSON.stringify({
    activationId:r.activationId,generation:r.generation,opening:r.opening,limits:r.orderedLimits,
    parentAttemptId:r.parent.attemptId,child:r.child,plan:r.plan,receipt,
  })));
}

export function signLocalReceipt(signer:MachineSigner,r:PairReservation,record:LocalVerifyRecord):LocalReceipt {
  const body={slot:'coordinator' as const,attemptId:r.child.attemptId,requestDigest:r.child.requestDigest!,
    resultDigest:localDigest(record)};
  return {...body,signature:signer.sign(receiptPayload(r,body))};
}

export function verifyLocalReceipt(lookup:MachineKeyLookup,r:PairReservation,receipt:LocalReceipt,
  now:number,record:LocalVerifyRecord):boolean {
  const {signature,...body}=receipt;
  return receipt.slot==='coordinator' && receipt.attemptId===r.child.attemptId
    && signature.machineId===r.child.machineId && receipt.requestDigest===r.child.requestDigest
    && receipt.resultDigest===localDigest(record)
    && verifyMachineSignature(lookup,signature,receiptPayload(r,body),now)==='ok';
}
