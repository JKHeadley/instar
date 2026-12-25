import fs from 'node:fs';
import path from 'node:path';
import {describe,it,expect} from 'vitest';
import {setupGraphRuntimeFixture as setup} from '../helpers/conversation-graph-runtime.js';
import {GraphCustodyPeerFrontier,GRAPH_CUSTODY_FRONTIER_DOMAIN,RETAINED_REUSE_MAX_MS} from '../../src/core/GraphCustodyPeerFrontier.js';
import {GraphCustodyBootstrapStore} from '../../src/core/GraphCustodyBootstrap.js';
import {canonicalHash,signGraphRecord,unsigned} from '../../src/core/GraphWitnessTypes.js';
function frontiers(f:Awaited<ReturnType<typeof setup>>){return f.managers.map((manager,index)=>new GraphCustodyPeerFrontier({stateDir:manager.baseDir,identity:manager,identities:f.options[index].identities,custodyAuthority:f.authorities[index],publication:new GraphCustodyBootstrapStore(manager.baseDir,'echo').publication(f.f.membership.members)!}));}
describe('actual owned peer-frontier retained authority',()=>{
 it('retains same-epoch conflicting role evidence after a later matching signed head',async()=>{
  const fixture=await setup({ownedCustodyHostIndex:0}),[local,peer]=frontiers(fixture),peerId=fixture.managers[1].loadIdentity().machineId;
  const challenge=local.beginProbe(peerId),snapshot=peer.signedSnapshot(challenge);snapshot.head.membershipHash=canonicalHash('different-same-epoch-role');snapshot.head.signature=signGraphRecord(GRAPH_CUSTODY_FRONTIER_DOMAIN,unsigned(snapshot.head),fixture.managers[1].loadSigningKey());
  local.observeHead(snapshot.head,challenge);expect(()=>local.observe(snapshot,challenge)).toThrow();
  const retry=local.beginProbe(peerId),matching=peer.signedSnapshot(retry);local.observeHead(matching.head,retry);local.observe(matching,retry);
  expect(()=>local.assertPrivateServing(fixture.f.membership)).toThrow('graph-peer-frontier-negative-debt');expect(()=>local.signedSnapshot('new-cold-peer-challenge')).toThrow('graph-peer-frontier-negative-debt');
 });
 it('latches an unknown loss intent without activating it and keeps that negative evidence after issuer revocation',async()=>{const fixture=await setup({ownedCustodyHostIndex:0}),[local,peer]=frontiers(fixture),peerId=fixture.managers[1].loadIdentity().machineId,challenge=local.beginProbe(peerId),snapshot=peer.signedSnapshot(challenge);snapshot.head.lossIntentHashes=[canonicalHash('unseen signed loss intent')];snapshot.head.signature=signGraphRecord(GRAPH_CUSTODY_FRONTIER_DOMAIN,unsigned(snapshot.head),fixture.managers[1].loadSigningKey());local.observeHead(snapshot.head,challenge);expect(()=>local.observe(snapshot,challenge)).toThrow('newer-negative-evidence');expect(fixture.authorities[0].currentMembership()).toEqual(fixture.f.membership);const retry=local.beginProbe(peerId),older=peer.signedSnapshot(retry);local.observeHead(older.head,retry);local.observe(older,retry);expect(()=>local.assertNoForeignNegativeEvidence()).toThrow('negative-debt');const reflected=local.signedSnapshot('reflect-negative-hash-only');expect(reflected.head.lossIntentHashes).toEqual(snapshot.head.lossIntentHashes);expect(reflected.head.membershipEpoch).toBe(fixture.f.membership.epoch);expect(fixture.authorities[0].currentMembership()).toEqual(fixture.f.membership);expect(()=>local.assertPrivateServing(fixture.f.membership)).toThrow('negative-debt');fixture.options[0].identities.revokeDurably(peerId,'test actual native revocation after observed negative');const [cold]=frontiers(fixture);expect(()=>cold.assertNoForeignNegativeEvidence()).toThrow('negative-debt');expect(()=>local.observeHead(older.head,retry)).toThrow('proof-invalid');});
 it('admits a cold physical ACK-only view without granting current role authority',async()=>{
  const fixture=await setup({ownedCustodyHostIndex:0}),{runtime,peer,f}=fixture;await runtime.refreshReadiness();await peer.refreshReadiness();const record=f.record('offline-retained');
  expect((await runtime.withSourceMutation(token=>runtime.submitPrepared({coreType:record.coreType,idempotencyKey:record.packet.idempotencyKey,requestHash:canonicalHash('offline-retained'),core:record.core,authorizationProof:record.authorizationProof,plaintextSource:Buffer.from('actual retained private body')},token))).state).toBe('committed');
  const [cold]=frontiers(fixture);expect(()=>cold.assertRoleFrontier(f.membership)).toThrow('graph-peer-frontier-cold-unverified');
  const snapshot=await cold.confirmLocalAcknowledgedSource(runtime.source,runtime.reader,runtime.droppedOriginRegistry);expect(snapshot.highestAcknowledgedSequence).toBe(1);
  expect(()=>cold.assertPrivateServing(f.membership)).not.toThrow();expect(()=>cold.assertRoleFrontier(f.membership)).toThrow('graph-peer-frontier-cold-unverified');
  const peerId=fixture.managers[1].loadIdentity().machineId;cold.noteUnverifiedPeer(peerId,'authorization-refused');expect(()=>cold.signedSnapshot('refusal-is-not-new-role-proof')).not.toThrow();expect(()=>cold.assertPrivateServing(f.membership)).toThrow('reachable-unverified');const [reopened,responding]=frontiers(fixture);await expect(reopened.confirmLocalAcknowledgedSource(runtime.source,runtime.reader,runtime.droppedOriginRegistry)).rejects.toThrow('reachable-unverified');const challenge=reopened.beginProbe(peerId),fresh=responding.signedSnapshot(challenge);reopened.observeHead(fresh.head,challenge);reopened.observe(fresh,challenge);expect(()=>reopened.assertNoForeignNegativeEvidence()).not.toThrow();await reopened.confirmLocalAcknowledgedSource(runtime.source,runtime.reader,runtime.droppedOriginRegistry);expect(()=>reopened.assertPrivateServing(f.membership)).not.toThrow();
  await runtime.localErasure.deny(record.packet.erasureIdentity);expect(()=>cold.retainedSnapshotFor(runtime.source,f.membership)).toThrow();
 });
 it('uses genuine live role authority after a later commit invalidates an older retained token',async()=>{
  const fixture=await setup({ownedCustodyHostIndex:0}),{runtime,peer,f}=fixture;await runtime.refreshReadiness();await peer.refreshReadiness();
  const commit=async(id:string)=>{const record=f.record(id);return runtime.withSourceMutation(token=>runtime.submitPrepared({coreType:record.coreType,idempotencyKey:record.packet.idempotencyKey,requestHash:canonicalHash(id),core:record.core,authorizationProof:record.authorizationProof,plaintextSource:Buffer.from('actual later body')},token));};
  expect((await commit('retained-before-live')).state).toBe('committed');const [local,remote]=frontiers(fixture),challenge=local.beginProbe(fixture.managers[1].loadIdentity().machineId),head=remote.signedSnapshot(challenge);local.observeHead(head.head,challenge);local.observe(head,challenge);
  const retained=await local.confirmLocalAcknowledgedSource(runtime.source,runtime.reader,runtime.droppedOriginRegistry);expect((await commit('retained-after-live')).state).toBe('committed');expect(()=>retained.assertCurrent(runtime.source,fixture.authorities[0],f.membership)).toThrow();
  expect(()=>local.assertPrivateServing(f.membership)).not.toThrow();expect(local.retainedSnapshotFor(runtime.source,f.membership)).toBeNull();
 });
 // Accept all round 4: while the graph is not ready the owner step re-ran this full history verification on
 // every save and every 10 s upkeep tick, holding saves past the page's limit. An unchanged store reuses it.
 it('reuses the retained history check while the store is unchanged and verifies again after a change',async()=>{
  const fixture=await setup({ownedCustodyHostIndex:0}),{runtime,peer,f}=fixture;await runtime.refreshReadiness();await peer.refreshReadiness();
  const commit=async(id:string)=>{const record=f.record(id);return runtime.withSourceMutation(token=>runtime.submitPrepared({coreType:record.coreType,idempotencyKey:record.packet.idempotencyKey,requestHash:canonicalHash(id),core:record.core,authorizationProof:record.authorizationProof,plaintextSource:Buffer.from('actual reuse body')},token));};
  expect((await commit('reuse-first')).state).toBe('committed');
  const [cold]=frontiers(fixture),source=runtime.source,verify=source.verifyLocalAcknowledgedSnapshot.bind(source);let calls=0;
  source.verifyLocalAcknowledgedSnapshot=(...args:Parameters<typeof verify>)=>{calls++;return verify(...args);};
  const first=await cold.confirmLocalAcknowledgedSource(source,runtime.reader,runtime.droppedOriginRegistry);
  const again=await cold.confirmLocalAcknowledgedSource(source,runtime.reader,runtime.droppedOriginRegistry);
  expect(again).toBe(first);expect(calls).toBe(1);
  // An unchanged result is still re-read from disk once it is older than the reuse limit.
  (cold as unknown as {retained:{verifiedAt:number}}).retained.verifiedAt=Date.now()-RETAINED_REUSE_MAX_MS-1;
  const aged=await cold.confirmLocalAcknowledgedSource(source,runtime.reader,runtime.droppedOriginRegistry);expect(calls).toBe(2);expect(aged.highestAcknowledgedSequence).toBe(1);
  expect((await commit('reuse-second')).state).toBe('committed');
  const after=await cold.confirmLocalAcknowledgedSource(source,runtime.reader,runtime.droppedOriginRegistry);
  expect(after).not.toBe(first);expect(calls).toBe(3);expect(after.highestAcknowledgedSequence).toBe(2);
  // A peer that refused us still blocks the reuse path exactly like the full check.
  cold.noteUnverifiedPeer(fixture.managers[1].loadIdentity().machineId,'authorization-refused');
  await expect(cold.confirmLocalAcknowledgedSource(source,runtime.reader,runtime.droppedOriginRegistry)).rejects.toThrow('reachable-unverified');expect(calls).toBe(3);
 });
 // While a machine keeps refusing, every check wrote the same refusal again with several forced writes (150 to 266
 // calls in five minutes on the live server).
 it('writes a repeated refusal once, and again after a change of reason, a lost file or a new start',async()=>{
  const fixture=await setup({ownedCustodyHostIndex:0}),[local]=frontiers(fixture),peerId=fixture.managers[1].loadIdentity().machineId;
  const find=(dir:string):string[]=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(row=>row.isDirectory()?find(path.join(dir,row.name)):row.name.startsWith('refusal-')?[path.join(dir,row.name)]:[]);
  local.noteUnverifiedPeer(peerId,'authorization-refused');const [file,...others]=find(local.stateRoot);expect(others).toEqual([]);
  const inode=()=>fs.statSync(file).ino,first=fs.readFileSync(file,'utf8'),firstInode=inode();
  for(let round=0;round<3;round++)local.noteUnverifiedPeer(peerId,'authorization-refused');
  expect(fs.readFileSync(file,'utf8')).toBe(first);expect(inode()).toBe(firstInode);
  expect(()=>local.assertPrivateServing(fixture.f.membership)).toThrow('reachable-unverified');
  local.noteUnverifiedPeer(peerId,'response-unverified');expect(JSON.parse(fs.readFileSync(file,'utf8')).reason).toBe('response-unverified');
  fs.renameSync(file,file+'.lost');local.noteUnverifiedPeer(peerId,'response-unverified');expect(JSON.parse(fs.readFileSync(file,'utf8')).reason).toBe('response-unverified');
  const before=inode(),[restarted]=frontiers(fixture);restarted.noteUnverifiedPeer(peerId,'response-unverified');expect(inode()).not.toBe(before);
 });
});
