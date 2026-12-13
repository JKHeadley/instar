/** Actual planned Default transition fixture. No synthetic ACT/pins/records.
 * Owner policy is the original explicit test-dashboard policy, not real pairing. */
import path from 'node:path';
import express from 'express';
import type {Server} from 'node:http';
import {expect,vi} from 'vitest';
import {setupGraphRuntimeFixture} from './conversation-graph-runtime.js';
import {holdFixtureSocketsOpen,closeFixtureServer} from './fixtureSockets.js';
import {reconcileUntil} from './reconcile-until.js';
import {ConversationGraphDefault,GRAPH_OWNER_CONTROL_SECRET} from '../../src/server/ConversationGraphDefault.js';
import {createConversationGraphDefaultSurface} from '../../src/server/ConversationGraphDefaultSurface.js';
import {SecretStore} from '../../src/core/SecretStore.js';
import {CoherenceJournal} from '../../src/core/CoherenceJournal.js';
import {SafeFsExecutor} from '../../src/core/SafeFsExecutor.js';
import {GraphCustodyBootstrapStore} from '../../src/core/GraphCustodyBootstrap.js';
import {createGraphCustodyProfile} from '../../src/core/GraphCustodyProfile.js';
import {createGraphOwnerRecoveryEnvelope} from '../../src/core/GraphOwnerRecovery.js';
import {GRAPH_CUSTODY_INTENT_DOMAIN,GRAPH_CUSTODY_STAGE_DOMAIN,type GraphCustodyIntentHold,type GraphCustodyProfileHold,type GraphCustodyRetirementProof} from '../../src/core/GraphCustodyProfileAuthority.js';
import {buildGraphRecoverySourceManifest,type GraphSourceTransferStage} from '../../src/core/ConversationGraphReplicationTransfer.js';
import {rewrapGraphBundle} from '../../src/core/GraphWitnessCrypto.js';
import {canonicalHash,signGraphRecord,unsigned,graphRewrapInventoryHash,GRAPH_SIGNATURE_DOMAINS as D,type GraphMembershipTransferReceipt,type GraphMembershipActivationCertificate} from '../../src/core/GraphWitnessTypes.js';
import type {GraphNativeTailClosure} from '../../src/core/ConversationGraphNativeTail.js';
import type {GraphCustodyActivationPin} from '../../src/core/GraphCustodyActivationPinTypes.js';
export async function setupGraphDefaultNativePeers({track,genesisMembers}:{track?:{managers:ConversationGraphDefault[];servers:Server[];journals:CoherenceJournal[]};genesisMembers?:()=>readonly string[]|undefined}={}){
 const managers=track?.managers??[],servers=track?.servers??[],journals=track?.journals??[];

 const native=await setupGraphRuntimeFixture();await native.runtime.close();await native.peer.close();const secrets:SecretStore[]=[],apps:express.Express[]=[],defaults:ConversationGraphDefault[]=[],origins:string[]=[],listeners:Server[]=[],fixtureJournals:CoherenceJournal[]=[];
 const host=new URL(native.managers[1].loadRegistry().machines[native.managers[0].loadIdentity().machineId].endpoints![0].url).hostname;
 for(let index=0;index<2;index++){
  const prior=native.options[index],stateDir=prior.stateDir;prior.journal.close();
  // Remove ONLY empty test graph stores opened by the reused native fixture.
  expect(native.service.inventory('echo','x'.repeat(43)).manifest.entries).toHaveLength(0);
  for(const name of ['conversation-graph-source','conversation-graph-intake','conversation-graph-transfer'])SafeFsExecutor.safeRmSync(path.join(stateDir,'state',name),{recursive:true,force:true,operation:'graph-default-peers-test:empty-fixture-storage'});
  let manager:ConversationGraphDefault;const journal=new CoherenceJournal({stateDir,machineId:prior.identity.loadIdentity().machineId,onReplicatedRecordsCommitted:(kind,entries)=>manager?.runtime?.onJournalCommit(kind,entries)});journal.setReplicatedKindRegistry(prior.registry);journal.open();journals.push(journal);fixtureJournals.push(journal);
  const vault=new SecretStore({stateDir,forceFileKey:true});secrets.push(vault);const {configuration:_legacy,...nativeOnly}=prior;
  manager=new ConversationGraphDefault({stateDir,agentId:'echo',instanceLock:prior.instanceLock,secrets:vault,genesisMembers,fleet:{...nativeOnly,journal}});managers.push(manager);defaults.push(manager);
  const app=express();app.use('/internal/conversation-graph-bootstrap',manager.admissionGuard(),express.json({limit:'256kb'}));app.use(manager.router);
  app.use('/internal/conversation-graph',(req,res,next)=>{const runtime=manager.runtime;if(!runtime)return void res.status(503).json({code:'graph-pending'});runtime.admissionGuard()(req,res,()=>express.json({limit:'4mb'})(req,res,()=>runtime.router(req,res,next)));});apps.push(app);
  const server=holdFixtureSocketsOpen(app.listen(0,'0.0.0.0'));servers.push(server);listeners.push(server);await new Promise<void>(resolve=>server.once('listening',resolve));origins.push(`http://${host}:${(server.address() as {port:number}).port}`);
 }
 for(let index=0;index<2;index++)for(let peer=0;peer<2;peer++)if(index!==peer){const registry=native.managers[index].loadRegistry(),id=native.managers[peer].loadIdentity().machineId;registry.machines[id].endpoints=[{kind:'lan',url:origins[peer]}];native.managers[index].saveRegistry(registry);}
 const cleanup=async()=>{for(const server of listeners)await closeFixtureServer(server);for(const manager of defaults)await manager.close();for(const journal of fixtureJournals)journal.close();};
 return{native,secrets,defaults,origins,apps,listeners,fixtureJournals,cleanup};
}

export async function setupGraphDefaultPlannedTransition({withAcknowledgedSource=true,skipReadinessForComponentProof=false,onPhase=()=>{}}:{withAcknowledgedSource?:boolean;skipReadinessForComponentProof?:boolean;onPhase?:(phase:string)=>void}={}){
 onPhase('native-fixture-start');const f=await setupGraphDefaultNativePeers();onPhase('native-fixture-ready');try{
 const surface=(index:number)=>createConversationGraphDefaultSurface({manager:f.defaults[index],stateDir:f.native.options[index].stateDir,readEnabled:true,correctionsEnabled:true,scope:f.native.options[index].scopeVerifier!,telegramChatId:'-1001',pairing:null,verifyDashboardOwner:token=>token==='actual-fixture-owner',dashboardPolicy:()=>({pin:'fixture-owner-policy',generation:'11111111-1111-4111-8111-111111111111'}),forceFileKey:true});
 for(let index=0;index<2;index++){f.apps[index].use(express.json({limit:'64kb'}));f.apps[index].use(surface(index));}
 const headers={'X-Instar-Operator-Session':'actual-fixture-owner','content-type':'application/json'},request=async(index:number,route:string,body?:unknown)=>{onPhase('http-start:'+route);const response=await fetch(f.origins[index]+route,{method:body===undefined?'GET':'POST',headers,...(body===undefined?{}:{body:JSON.stringify(body)})});const bodyResult=await response.json();onPhase('http-return:'+route);return{status:response.status,body:bodyResult};};
 // Under load one write can read recorded-local before the peers settle; reconcile until committed (bounded like the epoch wait below).
 const committed=(requestId:string)=>reconcileUntil({peers:f.defaults,read:async()=>(await request(0,'/conversation-graph/changes/'+requestId)).body,target:'committed',deadlineMs:60_000});
 let effort:unknown=null;if(withAcknowledgedSource){const created=await request(0,'/conversation-graph/changes',{requestId:'act-kept-effort',change:{kind:'create-effort',projectScope:['instar']}});expect([200,202],JSON.stringify(created.body)).toContain(created.status);effort=(await committed('act-kept-effort')).effort;const named=await request(0,'/conversation-graph/changes',{requestId:'act-kept-title',change:{kind:'set-effort-title',effort,baseVersion:0,title:'act-private-title-canary'}});expect([200,202],JSON.stringify(named.body)).toContain(named.status);await committed('act-kept-title');}else expect((await request(0,'/conversation-graph/roots')).status).toBe(200);
 const host=f.defaults[0],oldRuntime=host.runtime!,oldMembership=oldRuntime.installedMembership,current=oldRuntime.actuation(),identity=f.native.managers[0],control=f.secrets[0].get(GRAPH_OWNER_CONTROL_SECRET) as {privateKey:string},records=oldRuntime.source.recordsForRepair();if(withAcknowledgedSource)expect(records.length).toBeGreaterThanOrEqual(2);for(const record of records)expect(oldRuntime.source.allCommitProofDelivered(record.packet.eventId)).toBe(true);
 const apply=async(target:string,payload:Parameters<ConversationGraphDefault['applyCustodyTransition']>[1])=>{const kind=(payload as {kind?:string}).kind??'unknown';onPhase('transition-start:'+kind+':'+canonicalHash(target).slice(0,8));const value=await host.applyCustodyTransition(target,payload);onPhase('transition-return:'+kind+':'+canonicalHash(target).slice(0,8));return value;};
  const raw={...oldMembership,epoch:2,previousMembershipHash:canonicalHash(oldMembership)};delete raw.custodyProfile;const next={...raw,custodyProfile:createGraphCustodyProfile(raw,{mode:'owned-machine',witnessPublicKey:oldMembership.custodyProfile!.witnessPublicKey,hostMachineId:identity.loadIdentity().machineId},control.privateKey),signature:''};next.signature=signGraphRecord(D.membership,unsigned(next),control.privateKey);
  const envelope=createGraphOwnerRecoveryEnvelope(control.privateKey,next),intentRaw={v:1 as const,agentId:'echo',previousMembership:oldMembership,newMembership:next,ownerRecoveryHash:canonicalHash(envelope),issuedAt:new Date().toISOString()},intent={...intentRaw,signature:signGraphRecord(GRAPH_CUSTODY_INTENT_DOMAIN,intentRaw,control.privateKey)},negative=await Promise.all(f.native.managers.map(manager=>apply(manager.loadIdentity().machineId,{kind:'hold',intent,ownerRecoveryEnvelope:envelope,previous:current}))) as Array<{hold:GraphCustodyIntentHold;closedTail:GraphNativeTailClosure}>;
  expect(oldRuntime.readiness().current).toBe(false);const manifest=buildGraphRecoverySourceManifest(records,oldMembership),rewraps=records.map(record=>({eventId:record.packet.eventId,rewrap:rewrapGraphBundle(record.encryptedSourceBundle!,identity.loadIdentity().machineId,identity.loadEncryptionKey(),next,identity.loadIdentity().machineId,identity.loadSigningKey(),record.packet,new Date().toISOString())})),authRaw={v:1 as const,agentId:'echo',recoveryId:'default-nonempty-role-transition',previousMembershipHash:canonicalHash(oldMembership),newMembershipHash:canonicalHash(next),previousWitnessId:oldMembership.witnessId,newWitnessId:next.witnessId,fenceEpoch:current.lease.leaseEpoch,highestCertifiedSequence:manifest.highestCertifiedSequence,highestCertifiedCoreHash:manifest.highestCertifiedCoreHash,pendingOutcomes:[],sourceManifestHash:canonicalHash(manifest),rewrapInventoryHash:graphRewrapInventoryHash(rewraps.map(row=>({eventId:row.eventId,rewrapHash:canonicalHash(row.rewrap)}))),issuedAt:new Date().toISOString()},authorization={...authRaw,signature:signGraphRecord(D.recovery,authRaw,control.privateKey)},stageRaw={v:1 as const,agentId:'echo',revision:1,supersedesHash:null,holdIntent:intent,intentHolds:negative.map(row=>row.hold),closedTails:negative.map(row=>row.closedTail),authorization,previousMembership:oldMembership,newMembership:next,ownerRecoveryHash:canonicalHash(envelope),issuedAt:new Date().toISOString()},stage={...stageRaw,signature:signGraphRecord(GRAPH_CUSTODY_STAGE_DOMAIN,stageRaw,control.privateKey)};
  const bridgeRaw={...unsigned(current.lease),membershipEpoch:2},bridge={...bridgeRaw,signature:signGraphRecord(D.lease,bridgeRaw,identity.loadSigningKey())},sourceStage:GraphSourceTransferStage={authorization,previousMembership:oldMembership,newMembership:next,currentLease:bridge,originalCurrentLease:current.originalLease,manifest,records,revalidations:[],rewraps},staged=await Promise.all(f.native.managers.map(manager=>apply(manager.loadIdentity().machineId,{kind:'stage',stage,sourceStage,ownerRecoveryEnvelope:envelope}))) as Array<{hold:GraphCustodyProfileHold;transfer:GraphMembershipTransferReceipt}>,holds=staged.map(row=>row.hold),transfers=staged.map(row=>row.transfer),retirement=await apply(identity.loadIdentity().machineId,{kind:'retire',stage,holds,stateTransferReceipts:transfers}) as GraphCustodyRetirementProof,transition={stage,holds,retirement},result=await apply(identity.loadIdentity().machineId,{kind:'recover',transition,sourceStage,stateTransferReceipts:transfers}) as {activation:GraphMembershipActivationCertificate};
  const pins=await Promise.all(f.native.managers.map(manager=>apply(manager.loadIdentity().machineId,{kind:'pin',transition,activation:result.activation}))) as GraphCustodyActivationPin[];for(const index of [1,0])await apply(f.native.managers[index].loadIdentity().machineId,{kind:'activate',transition,activation:result.activation,pins});
 // Each default reopens its runtime on the new membership in the background after activation.
 await vi.waitFor(()=>{for(const manager of f.defaults)expect(manager.runtime?.installedMembership.epoch).toBe(2);},{timeout:60000,interval:50});

 if(!skipReadinessForComponentProof)for(const manager of f.defaults){onPhase('ensure-m2-start');await manager.ensureOwner({principalKey:'owner:echo',authenticationMethod:'owner-dashboard',requestId:'after-real-act',isCurrent:()=>true});expect(manager.runtime!.installedMembership.epoch).toBe(2);expect(await manager.runtime!.refreshReadiness()).toBe(true);onPhase('ensure-m2-return');}
 const publications=f.native.options.map(prior=>new GraphCustodyBootstrapStore(prior.stateDir,'echo').publication(oldMembership.members)!);expect(publications.every(Boolean)).toBe(true);
 return{...f,activation:result.activation,publications,oldMembership,newMembership:next,records,sourceStage,transition,pins,effort,request};
 }catch(error){await f.cleanup();throw error;}
}
