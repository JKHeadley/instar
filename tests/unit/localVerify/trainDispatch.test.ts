import { describe, expect, it } from 'vitest';
import { ordinaryTrainEntry, trainPeerReady, trainPolicy, validPair } from '../../../src/localVerify/trainDispatch.js';
import type { QueueEntry } from '../../../src/localVerify/LocalVerifyService.js';
import type { PeerHealth } from '../../../src/localVerify/peer.js';

describe('train placement', () => {
  it('requires a nominated machine and a separate prediction opt-in', () => {
    for (const train of [null, {}, {enabled: true}, {enabled: true, machineId: ' '}, {enabled: 1,machineId:'m'}])
      expect(trainPolicy({enabled:true,train})).toBeNull();
    expect(trainPolicy({train:{enabled:true,machineId:'m'}})).toEqual({machineId:'m',predict:false});
    expect(trainPolicy({enabled:false,train:{enabled:true,machineId:'m',predict:true}})?.predict).toBe(true);
  });
  it('keeps main, retries and active attempts out of ordinary placement', () => {
    const entry = {baseRefName:'main'} as QueueEntry;
    expect(ordinaryTrainEntry(entry)).toBe(true);
    for (const extra of [{kind:'main'}, {attempts:1}, {errorRetries:1}, {remoteAttempts:1}, {interruptions:1},
      {explicitRerun:true}, {resumeFirst:true}, {remote:{}}, {stack:{}}, {baseRefName:'release'}])
      expect(ordinaryTrainEntry({...entry,...extra} as QueueEntry)).toBe(false);
  });
  it('stops deferring on a stale heartbeat, skew, trial, fence or failed read', () => {
    const h: PeerHealth = {consecutiveFailures:0,openUntil:null,statusAt:1,
      status:{slotBusy:false,inFlight:null,verifierVersion:'v',policyHash:'p'}};
    expect(trainPeerReady(h,90001,'v','p')).toBe(true);
    for (const t of [0,90002]) expect(trainPeerReady(h,t,'v','p')).toBe(false);
    for (const extra of [{slotBusy:true},{enabled:false},{smallPeerTrial:{}},{policyHash:'x'},{verifierVersion:'x'}])
      expect(trainPeerReady({...h,status:{...h.status,...extra}} as PeerHealth,1,'v','p')).toBe(false);
    expect(trainPeerReady({...h,consecutiveFailures:1},1,'v','p')).toBe(false);
  });
  it('rejects a detached second step or changed child', () => {
    const [main,a,b,c,d,e,f] = [...'1234567'].map(ch=>ch.repeat(40));
    const cars = [{pr:1,headSha:a},{pr:2,headSha:b}];
    const prefix = [{...cars[0],tree:c,commit:d,baseSha:main},{...cars[1],tree:e,commit:f,baseSha:d}];
    const plan = {cars,prefix,leaseEpoch:1,leaseHolder:'m',mainSha:main,policyHash:'a'.repeat(64),verifierVersion:'v'};
    expect(validPair(plan,1,a,2,b,main)).toBe(true);
    expect(validPair(plan,1,a,2,c,main)).toBe(false);
    prefix[1].baseSha = main;
    expect(validPair(plan,1,a,2,b,main)).toBe(false);
  });
});
