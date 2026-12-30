// The planned-ACT (nonemptyAct) cases of this suite live in graph-native-planned-act.test.ts, split for lane time; shared setup is copied unchanged.
import {setupGraphDefaultNativePeers} from '../helpers/graph-default-planned-transition.js';
import {GraphCustodyPeerFrontier,GRAPH_CUSTODY_FRONTIER_DOMAIN} from '../../src/core/GraphCustodyPeerFrontier.js';
import type {OwnedGraphCustody} from '../../src/core/OwnedGraphCustody.js';
import {GraphWitnessClient} from '../../src/core/GraphWitnessClient.js';
import {ConversationGraphReplicationRuntime} from '../../src/server/ConversationGraphReplicationRuntime.js';
import {spawn} from 'node:child_process';
import Database from 'better-sqlite3';
import {MachineIdentityManager} from '../../src/core/MachineIdentity.js';
import {IdentityStore} from '../../src/core/IdentityStore.js';
import os from 'node:os';
import {ReplicatedPeerStreamReader} from '../../src/core/ReplicatedPeerStreamReader.js';
import {ReplicatedKindRegistry} from '../../src/core/ReplicatedRecordEnvelope.js';
import {DroppedOriginRegistry} from '../../src/core/RollbackUnmerge.js';
import {ConflictStore} from '../../src/core/ConflictStore.js';
import {HybridLogicalClock} from '../../src/core/HybridLogicalClock.js';
import {createGraphCustodyProfile} from '../../src/core/GraphCustodyProfile.js';
import {createGraphOwnerRecoveryEnvelope} from '../../src/core/GraphOwnerRecovery.js';
import {GRAPH_CUSTODY_INTENT_DOMAIN,GRAPH_CUSTODY_STAGE_DOMAIN,type GraphCustodyIntentHold,type GraphCustodyProfileHold,type GraphCustodyRetirementProof} from '../../src/core/GraphCustodyProfileAuthority.js';
import {buildGraphRecoverySourceManifest,type GraphSourceTransferStage} from '../../src/core/ConversationGraphReplicationTransfer.js';
import {rewrapGraphBundle} from '../../src/core/GraphWitnessCrypto.js';
import {unsigned,graphRewrapInventoryHash,GRAPH_SIGNATURE_DOMAINS as D,type GraphMembershipTransferReceipt,type GraphMembershipActivationCertificate} from '../../src/core/GraphWitnessTypes.js';
import type {GraphNativeTailClosure} from '../../src/core/ConversationGraphNativeTail.js';
import type {GraphCustodyActivationPin} from '../../src/core/GraphCustodyActivationPinTypes.js';
/** Actual enrolled native peers and registered resolver transport. The legacy
 * fixture's graph engines are closed/empty; default boot receives native deps only. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type {Server} from 'node:http';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {setupGraphRuntimeFixture,dirs as runtimeDirectories} from '../helpers/conversation-graph-runtime.js';
import {ConversationGraphDefault,GRAPH_OWNER_CONTROL_SECRET,GRAPH_CUSTODY_ROLE_SECRET,GRAPH_PEER_BEARER_SECRET} from '../../src/server/ConversationGraphDefault.js';
import {createConversationGraphDefaultSurface} from '../../src/server/ConversationGraphDefaultSurface.js';
import {SecretStore} from '../../src/core/SecretStore.js';
import {CoherenceJournal} from '../../src/core/CoherenceJournal.js';
import {SafeFsExecutor} from '../../src/core/SafeFsExecutor.js';
import {canonicalHash,canonicalJson,signGraphRecord} from '../../src/core/GraphWitnessTypes.js';
import {signGraphAuthorizationReceipt} from '../../src/core/ConversationGraphReplicationProof.js';
import {testEvidenceDir} from '../helpers/test-evidence-dir.js';
import {reconcileUntil} from '../helpers/reconcile-until.js';
const managers:ConversationGraphDefault[]=[],servers:Server[]=[],journals:CoherenceJournal[]=[];
// nonemptyAct wraps shared prototypes to log phases; each wrap is undone after its test so wrappers never stack or outlive it.
const prototypeRestores:Array<()=>void>=[];
afterEach(()=>{for(const restore of prototypeRestores.splice(0).reverse())restore();});
afterEach(async()=>{for(const server of servers.splice(0)){server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));}for(const manager of managers.splice(0))await manager.close();for(const journal of journals.splice(0))journal.close();},60_000);
/** The managers' 10-second background upkeep re-probes every peer (synchronizeFrontiers). Under a loaded
 * verify lane a test outlives 10 s, so a tick lands mid-test: it replaces the probe challenge a test set
 * by hand, or records the peer as reachable-unverified, and assertions about frontier state then see a
 * different, earlier refusal ('reachable-unverified' instead of 'negative-debt': main 22fa3f3f, 4 Dec
 * 2026; quarantined after 27-29 Nov). Every step here is driven explicitly, so upkeep never starts:
 * start() returns early while a timer handle is held, and close() clears it as usual. */
/** Wait until a manager's one-at-a-time lane is idle, so no sync started by an earlier step (a pin or a
 * peer message triggers one) is still in flight when a test sets frontier evidence by hand. */
async function settled(...defaults:ConversationGraphDefault[]):Promise<void>{for(const manager of defaults)await (manager as unknown as {serialized:(fn:()=>Promise<void>)=>Promise<void>}).serialized(async()=>{});}
function withoutBackgroundUpkeep(defaults:readonly ConversationGraphDefault[]):void{for(const manager of defaults){const held=setInterval(()=>{},2**30);clearInterval(held);(manager as unknown as {timer:NodeJS.Timeout|null}).timer=held;}}
async function fixture(genesisMembers?:()=>readonly string[]|undefined){const f=await setupGraphDefaultNativePeers({track:{managers,servers,journals},genesisMembers});withoutBackgroundUpkeep(f.defaults);return f;}
// Several cases take 10 to 30 s on CI; the push lane's 10 s default would cut them off.
const linuxCpuBound=process.platform==='linux'&&process.env.GRAPH_LINUX_CPU_BOUND_RUN!=='1';
const GRAPH_TEST_TIMEOUT_MS=180_000;
// A change can need more than one reconcile pass under load; each wait gets a quarter of the test's own timeout.
const RECONCILE_DEADLINE_MS=GRAPH_TEST_TIMEOUT_MS/4;
const untilCommitted=<T extends {state?:unknown}>(peers:readonly ConversationGraphDefault[],read:()=>Promise<T>)=>reconcileUntil({peers,read,target:'committed',deadlineMs:RECONCILE_DEADLINE_MS});
describe('owned default across actual registered native peers',{timeout:GRAPH_TEST_TIMEOUT_MS},()=>{
 it('blocks encoded raw signing through both actual peer and local custody dispatch after negative role evidence',async()=>{
  const f=await fixture(),[host,follower]=f.defaults;await host.ensureOwner({principalKey:'owner:echo',authenticationMethod:'owner-dashboard',requestId:'raw-custody-owner-visit',isCurrent:()=>true});await follower.ensureOwner({principalKey:'owner:echo',authenticationMethod:'owner-dashboard',requestId:'raw-custody-peer-visit',isCurrent:()=>true});
  const runtime=host.runtime!,peer=follower.runtime!,current=runtime.actuation(),hostId=runtime.machineId,path='/%761/%61gents/%65cho/%6cease',service=(host as unknown as {owned:OwnedGraphCustody}).owned.service,observe=vi.spyOn(service,'observeLease');
  expect((await peer.requestCustody(hostId,{method:'POST',path,body:current}) as {status:number}).status).toBe(200);expect(observe).toHaveBeenCalled();const count=observe.mock.calls.length;
  await settled(host,follower);
  const local=(host as unknown as {frontierValue:GraphCustodyPeerFrontier}).frontierValue,remote=(follower as unknown as {frontierValue:GraphCustodyPeerFrontier}).frontierValue,challenge=local.beginProbe(peer.machineId),snapshot=remote.signedSnapshot(challenge);snapshot.head.membershipHash=canonicalHash('conflicting-raw-role');snapshot.head.signature=signGraphRecord(GRAPH_CUSTODY_FRONTIER_DOMAIN,unsigned(snapshot.head),f.native.managers[1].loadSigningKey());local.observeHead(snapshot.head,challenge);
  await expect(peer.requestCustody(hostId,{method:'POST',path,body:current})).rejects.toThrow();await expect((runtime as unknown as {config:{witness:GraphWitnessClient}}).config.witness.observeLease(current.lease,current.originalLease)).rejects.toThrow('graph-peer-frontier-negative-debt');expect(observe.mock.calls.length).toBe(count);
  expect((await peer.requestCustody(hostId,{method:'GET',path:'/health'}) as {status:number}).status).toBe(200);observe.mockRestore();
 });

 it('rejects a signed but owner-unadmitted forward, then bootstraps from a follower owner with one root and commits via owned custody',async()=>{
  const f=await fixture(),[host,follower]=f.defaults,[hostIdentity,otherIdentity]=f.native.managers,raw={v:1 as const,agentId:'echo',sender:otherIdentity.loadIdentity().machineId,target:hostIdentity.loadIdentity().machineId,action:'admit',requestId:'forged-owner-forward',issuedAt:new Date().toISOString(),body:{admissionId:'no-live-owner-grant',principalKey:'owner:echo',authenticationMethod:'owner-dashboard',requestId:'forged-bootstrap-request'}};
  const rejected=await fetch(f.origins[0]+'/internal/conversation-graph-bootstrap/message',{method:'POST',headers:{authorization:'Bearer default-native-peer-bootstrap','content-type':'application/json'},body:canonicalJson({...raw,signature:signGraphRecord('graph-bootstrap-peer-request-v1',raw,otherIdentity.loadSigningKey())})});expect(rejected.status).toBe(403);expect(f.secrets[0].get(GRAPH_OWNER_CONTROL_SECRET)).toBeUndefined();
  const peer=await follower.ensureOwner({principalKey:'owner:echo',authenticationMethod:'owner-dashboard',requestId:'actual-follower-owner-visit',isCurrent:()=>true});expect(host.runtime).not.toBeNull();expect(await host.runtime!.refreshReadiness()).toBe(true);expect(await peer.refreshReadiness()).toBe(true);
  const membership=host.runtime!.installedMembership;expect(peer.installedMembership).toEqual(membership);expect(membership.custodyProfile?.hostMachineId).toBe(hostIdentity.loadIdentity().machineId);
  expect(f.secrets[0].get(GRAPH_OWNER_CONTROL_SECRET)).toBeDefined();expect(f.secrets[1].get(GRAPH_OWNER_CONTROL_SECRET)).toBeUndefined();expect(f.secrets[1].get(GRAPH_CUSTODY_ROLE_SECRET)).toBeUndefined();expect(f.secrets[1].get(GRAPH_PEER_BEARER_SECRET)).toBe(f.secrets[0].get(GRAPH_PEER_BEARER_SECRET));
  const runtime=host.runtime!,actuation=runtime.actuation(),eventId='default-owned-placement',operationKey='graph-event:'+eventId,core={schemaVersion:1,eventId,op:'set-primary-placement',subject:{kind:'conversation',platform:'telegram',chatId:'-1001',topicId:42},parent:null,relation:null,replacesPlacementEventIds:[],authority:'owner',principal:'owner:echo',receipt:{kind:'owner-proof',id:'default-owner-accepted-request'},machineId:runtime.machineId,createdAt:new Date().toISOString()},receipt=signGraphAuthorizationReceipt({v:1,agentId:'echo',eventId:operationKey,coreHash:canonicalHash(core),actorPrincipal:'owner:echo',authenticationMethod:'owner-dashboard',receiptId:core.receipt.id,membershipEpoch:membership.epoch,leaseEpoch:actuation.lease.leaseEpoch,idempotencyKey:'default-owned-placement-request',writerId:runtime.machineId,fencedLeaseHash:canonicalHash(actuation.originalLease),acceptedAt:core.createdAt},hostIdentity.loadSigningKey());
  const result=await runtime.withSourceMutation(token=>runtime.submitPrepared({coreType:'graph-event',idempotencyKey:receipt.idempotencyKey,requestHash:canonicalHash({ownerRequest:'placement'}),core,authorizationProof:{receipt,membership,...actuation},plaintextSource:Buffer.from('owner application source')},token));expect(result.state).toBe('committed');expect(peer.source.status(operationKey).state).toBe('committed');expect(runtime.source.allCommitProofDelivered(operationKey)).toBe(true);expect(peer.source.allCommitProofDelivered(operationKey)).toBe(true);
  expect(f.native.service.inventory('echo','z'.repeat(43)).manifest.entries).toHaveLength(0); // Legacy external fixture was never a dependency.
 });
 it('a machine whose shared record rests starts none when another machine asks it to',async()=>{
  const f=await fixture(),[host,follower]=f.defaults,owner={principalKey:'owner:echo',authenticationMethod:'owner-dashboard' as const,requestId:'visit-while-the-host-rests',isCurrent:()=>true};
  Object.assign((host as unknown as {options:object}).options,{sharedRecordRests:()=>true});expect(host.resting).toBe(true);
  const distribute=vi.spyOn(host as unknown as {distribute():Promise<void>},'distribute');
  await expect(follower.ensureOwner(owner)).rejects.toThrow();
  expect(distribute).not.toHaveBeenCalled();expect(f.secrets[0].get(GRAPH_OWNER_CONTROL_SECRET)).toBeUndefined();expect([host.runtime,follower.runtime]).toEqual([null,null]);
 });
 it('signs only the chosen machines at genesis, and the rest neither stop them nor start a graph of their own',async()=>{
  let chosen:readonly string[]|undefined;const f=await fixture(()=>chosen),ids=f.native.managers.map(manager=>manager.loadIdentity().machineId);
  const owner=(requestId:string)=>({principalKey:'owner:echo',authenticationMethod:'owner-dashboard' as const,requestId,isCurrent:()=>true});
  // A machine left out refuses to start a graph, and says why through the existing not-joined signal.
  chosen=[ids[1]];await expect(f.defaults[0].ensureOwner(owner('left-out-genesis'))).rejects.toThrow();expect(f.defaults[0].awaitingJoin).toBe(true);expect(f.defaults[0].runtime).toBeNull();
  // A chosen machine that is not actually paired is refused rather than silently dropped.
  chosen=[ids[0],ids[1],'m_not_paired'];await expect(f.defaults[0].ensureOwner(owner('unknown-genesis'))).rejects.toThrow();expect(f.defaults[0].runtime).toBeNull();
  const newcomerDir=fs.mkdtempSync(path.join(os.tmpdir(),'graph-left-out-')),newcomer=new MachineIdentityManager(newcomerDir);await newcomer.generateIdentity({role:'standby'});const identity=newcomer.loadIdentity();
  try{
   for(const options of f.native.options){const manager=new MachineIdentityManager(options.stateDir);new IdentityStore({stateDir:manager.baseDir}).apply({identity,scope:'remote',actor:'pairing-trust',path:'pair'});manager.registerMachine(identity,'standby');}
   chosen=[ids[0],ids[1]];
   for(let i=0;i<2;i++){f.apps[i].use(express.json({limit:'64kb'}));f.apps[i].use(createConversationGraphDefaultSurface({manager:f.defaults[i],stateDir:f.native.options[i].stateDir,readEnabled:true,correctionsEnabled:true,scope:f.native.options[i].scopeVerifier!,telegramChatId:'-1001',pairing:null,verifyDashboardOwner:token=>token==='actual-fixture-owner',dashboardPolicy:()=>({pin:'fixture-owner-policy',generation:'11111111-1111-4111-8111-111111111111'}),forceFileKey:true}));}
   const ownerHeaders={'X-Instar-Operator-Session':'actual-fixture-owner','content-type':'application/json'},requestId='chosen-genesis-create',response=await fetch(f.origins[1]+'/conversation-graph/changes',{method:'POST',headers:ownerHeaders,body:JSON.stringify({requestId,change:{kind:'create-effort',projectScope:['instar']}})}),first=await response.json();expect([200,202],JSON.stringify(first)).toContain(response.status);
   const status=await untilCommitted(f.defaults,async()=>(await fetch(f.origins[1]+'/conversation-graph/changes/'+requestId,{headers:ownerHeaders})).json());expect(status.state,JSON.stringify(status)).toBe('committed');
   expect(f.defaults[1].runtime!.installedMembership.members.map(member=>member.machineId).sort()).toEqual([...ids].sort());expect(f.defaults[1].unjoinedMachines()).toEqual([identity.machineId]);
   // After genesis the choice no longer matters: signed membership decides.
   chosen=undefined;expect(f.defaults[1].unjoinedMachines()).toEqual([identity.machineId]);expect(f.defaults[1].runtime!.installedMembership.members).toHaveLength(2);
  }finally{SafeFsExecutor.safeRmSync(newcomerDir,{recursive:true,force:true,operation:'tests/integration/graph-default-peers:left-out'});}
 });
 it('authenticates peers by machine signature, without sending or needing any API token',async()=>{
  const seen:Array<string|null>=[],actual=globalThis.fetch;vi.spyOn(globalThis,'fetch').mockImplementation(async(input,init)=>{if(String(input instanceof Request?input.url:input).includes('/internal/conversation-graph-bootstrap/'))seen.push(new Headers(init?.headers).get('authorization'));return actual(input,init);});
  try{
   const f=await fixture(),owner={principalKey:'owner:echo',authenticationMethod:'owner-dashboard' as const,requestId:'signature-only',isCurrent:()=>true};await f.defaults[0].ensureOwner(owner);await f.defaults[1].ensureOwner({...owner,requestId:'signature-only-2'});
   expect(seen.length).toBeGreaterThan(0);expect(seen.every(value=>value===null)).toBe(true);
   const forged=await actual(f.origins[0]+'/internal/conversation-graph-bootstrap/message',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({v:1,agentId:'echo',sender:f.native.managers[1].loadIdentity().machineId,target:f.native.managers[0].loadIdentity().machineId,action:'status',requestId:'forged-request',issuedAt:new Date().toISOString(),body:{},signature:'AAAA'})});
   expect(forged.status).toBe(403);
  }finally{vi.restoreAllMocks();}
 });
 it('never starts a second graph when two machines disagree about the chosen list',async()=>{
  let chosen:readonly string[]|undefined;const f=await fixture(()=>chosen),ids=f.native.managers.map(manager=>manager.loadIdentity().machineId),owner=(requestId:string)=>({principalKey:'owner:echo',authenticationMethod:'owner-dashboard' as const,requestId,isCurrent:()=>true});
  chosen=[ids[0]];const first=await f.defaults[0].ensureOwner(owner('first-root'));expect(first.installedMembership.members.map(member=>member.machineId)).toEqual([ids[0]]);
  chosen=[ids[1]];await expect(f.defaults[1].ensureOwner(owner('second-root'))).rejects.toThrow();expect(f.defaults[1].runtime).toBeNull();
  expect(fs.existsSync(path.join(f.native.options[1].stateDir,'conversation-graph','custody.sqlite'))).toBe(false);
 });
 it('keeps the signed members working when a new machine is paired after genesis, and does not wait on it',async()=>{
  const f=await fixture();for(let i=0;i<2;i++){f.apps[i].use(express.json({limit:'64kb'}));f.apps[i].use(createConversationGraphDefaultSurface({manager:f.defaults[i],stateDir:f.native.options[i].stateDir,readEnabled:true,correctionsEnabled:true,scope:f.native.options[i].scopeVerifier!,telegramChatId:'-1001',pairing:null,verifyDashboardOwner:token=>token==='actual-fixture-owner',dashboardPolicy:()=>({pin:'fixture-owner-policy',generation:'11111111-1111-4111-8111-111111111111'}),forceFileKey:true}));}
  const ownerHeaders={'X-Instar-Operator-Session':'actual-fixture-owner','content-type':'application/json'};
  const change=async(requestId:string)=>{const response=await fetch(f.origins[1]+'/conversation-graph/changes',{method:'POST',headers:ownerHeaders,body:JSON.stringify({requestId,change:{kind:'create-effort',projectScope:['instar']}})}),first=await response.json();expect([200,202],JSON.stringify(first)).toContain(response.status);return untilCommitted(f.defaults,async()=>(await fetch(f.origins[1]+'/conversation-graph/changes/'+requestId,{headers:ownerHeaders})).json());};
  const before=await change('before-new-machine-paired');expect(before.state,JSON.stringify(before)).toBe('committed');
  const newcomerDir=fs.mkdtempSync(path.join(os.tmpdir(),'graph-newcomer-')),newcomer=new MachineIdentityManager(newcomerDir);await newcomer.generateIdentity({role:'standby'});const identity=newcomer.loadIdentity();
  try{
   for(const options of f.native.options){const manager=new MachineIdentityManager(options.stateDir);new IdentityStore({stateDir:manager.baseDir}).apply({identity,scope:'remote',actor:'pairing-trust',path:'pair'});manager.registerMachine(identity,'standby');}
   const after=await change('after-new-machine-paired');expect(after.state,JSON.stringify(after)).toBe('committed');
   const roots=await fetch(f.origins[1]+'/conversation-graph/roots',{headers:ownerHeaders}),body=await roots.json();expect(roots.status,JSON.stringify(body)).toBe(200);expect(JSON.stringify(body)).toContain(after.effort.id);expect(f.defaults[1].runtime!.installedMembership.members.some(member=>member.machineId===identity.machineId)).toBe(false);
   for(const index of [0,1]){
    // A fresh process has no custody open yet, which is where a raw paired-list comparison would stop it.
    const prior=f.native.options[index],{configuration:_legacy,...nativeOnly}=prior,stateDir=prior.stateDir;await f.defaults[index].close();
    let reopened:ConversationGraphDefault;const journal=new CoherenceJournal({stateDir,machineId:prior.identity.loadIdentity().machineId,onReplicatedRecordsCommitted:(kind,entries)=>reopened?.runtime?.onJournalCommit(kind,entries)});journal.setReplicatedKindRegistry(prior.registry);journal.open();journals.push(journal);
    reopened=new ConversationGraphDefault({stateDir,agentId:'echo',instanceLock:prior.instanceLock,secrets:new SecretStore({stateDir,forceFileKey:true}),fleet:{...nativeOnly,journal}});withoutBackgroundUpkeep([reopened]);managers.push(reopened);
    const runtime=await reopened.restore();expect(runtime,'fresh start on machine '+index).not.toBeNull();expect(runtime!.installedMembership.members.some(member=>member.machineId===identity.machineId)).toBe(false);expect(reopened.unjoinedMachines()).toEqual([identity.machineId]);await reopened.close();
   }
  }finally{SafeFsExecutor.safeRmSync(newcomerDir,{recursive:true,force:true,operation:'tests/integration/graph-default-peers:newcomer'});}
 });
 it('commits a real follower-only owner HTTP correction with no owner visit on the native holder',async()=>{
  const f=await fixture();for(let i=0;i<2;i++){f.apps[i].use(express.json({limit:'64kb'}));f.apps[i].use(createConversationGraphDefaultSurface({manager:f.defaults[i],stateDir:f.native.options[i].stateDir,readEnabled:true,correctionsEnabled:true,scope:f.native.options[i].scopeVerifier!,telegramChatId:'-1001',pairing:null,verifyDashboardOwner:token=>token==='actual-fixture-owner',dashboardPolicy:()=>({pin:'fixture-owner-policy',generation:'11111111-1111-4111-8111-111111111111'}),forceFileKey:true}));}
  const ownerHeaders={'X-Instar-Operator-Session':'actual-fixture-owner','content-type':'application/json'},requestId='follower-owner-http-create';
  const response=await fetch(f.origins[1]+'/conversation-graph/changes',{method:'POST',headers:ownerHeaders,body:JSON.stringify({requestId,change:{kind:'create-effort',projectScope:['instar']}})}),first=await response.json();expect([200,202],JSON.stringify(first)).toContain(response.status);expect(f.defaults[0].runtime).not.toBeNull();expect(f.defaults[1].runtime).not.toBeNull();
  const status=await untilCommitted(f.defaults,async()=>(await fetch(f.origins[1]+'/conversation-graph/changes/'+requestId,{headers:ownerHeaders})).json());expect(status.state,JSON.stringify(status)).toBe('committed');expect(status.effort.kind).toBe('effort');
  const roots=await fetch(f.origins[1]+'/conversation-graph/roots',{headers:ownerHeaders}),body=await roots.json();expect(roots.status,JSON.stringify(body)).toBe(200);expect(JSON.stringify(body)).toContain(status.effort.id);
 });
 it('records and cancels profile-free local intents while a peer is asleep, then promotes the original create after all actual peers pin one genesis',async()=>{
  const f=await fixture(),manager=f.defaults[0],offline=f.listeners[1];servers.splice(servers.indexOf(offline),1);offline.closeAllConnections();await new Promise<void>(resolve=>offline.close(()=>resolve()));
  const scope=f.native.options[0].scopeVerifier!;f.apps[0].use(express.json({limit:'64kb'}));f.apps[0].use(createConversationGraphDefaultSurface({manager,stateDir:f.native.options[0].stateDir,readEnabled:true,correctionsEnabled:true,scope,telegramChatId:'-1001',pairing:null,verifyDashboardOwner:token=>token==='actual-fixture-owner',dashboardPolicy:()=>({pin:'fixture-owner-policy',generation:'11111111-1111-4111-8111-111111111111'}),forceFileKey:true}));
  const request=async(route:string,body?:unknown)=>{const response=await fetch(f.origins[0]+route,{method:body===undefined?'GET':'POST',headers:{'X-Instar-Operator-Session':'actual-fixture-owner',...(body===undefined?{}:{'content-type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});return{status:response.status,body:await response.json()};};
  const created=await request('/conversation-graph/changes',{requestId:'preprofile-create-effort',change:{kind:'create-effort',projectScope:['instar']}});expect(created.status,JSON.stringify(created.body)).toBe(202);expect(created.body.state).toBe('recorded-local');expect(created.body.localIntent.createdEffort.ref.kind).toBe('effort');expect(manager.runtime).toBeNull();expect(f.secrets[0].get(GRAPH_OWNER_CONTROL_SECRET)).toBeUndefined();expect(f.secrets[0].get(GRAPH_CUSTODY_ROLE_SECRET)).toBeUndefined();
  const directory=path.join(f.native.options[0].stateDir,'state','conversation-graph-intake','queued-owner-intents'),controls=fs.readdirSync(directory).filter(name=>name.endsWith('.control.json'));expect(controls).toHaveLength(1);const control=JSON.parse(fs.readFileSync(path.join(directory,controls[0]),'utf8'));expect(control.v).toBe(2);expect(control.membership).toBeUndefined();expect(control.sourceSequence).toBeUndefined();const originalControl=fs.readFileSync(path.join(directory,controls[0]),'utf8');
  const canceled=await request('/conversation-graph/changes',{requestId:'preprofile-cancel-effort',change:{kind:'create-effort',projectScope:[]}});expect(canceled.status).toBe(202);const cancellation=await request('/conversation-graph/changes/'+encodeURIComponent(canceled.body.operationKey)+'/cancel',{});expect(cancellation.body.state).toBe('canceled-local');expect(f.secrets[0].get(GRAPH_OWNER_CONTROL_SECRET)).toBeUndefined();
  const revived=f.apps[1].listen(0,'0.0.0.0');servers.push(revived);await new Promise<void>(resolve=>revived.once('listening',resolve));const prior=new URL(f.origins[1]);f.origins[1]=`http://${prior.hostname}:${(revived.address() as {port:number}).port}`;const registry=f.native.managers[0].loadRegistry(),peerId=f.native.managers[1].loadIdentity().machineId;registry.machines[peerId].endpoints=[{kind:'lan',url:f.origins[1]}];f.native.managers[0].saveRegistry(registry);
  const awakened=await request('/conversation-graph/roots');expect(awakened.status,JSON.stringify(awakened.body)).toBe(200);expect(manager.runtime).not.toBeNull();const peer=f.defaults[1].runtime;expect(peer).not.toBeNull();await peer!.refreshReadiness();
  const status={body:await untilCommitted([manager],async()=>(await request('/conversation-graph/changes/preprofile-create-effort')).body)};expect(status.body.state,JSON.stringify(status.body)).toBe('committed');expect(status.body.effort).toEqual(created.body.localIntent.createdEffort.ref);expect(fs.readFileSync(path.join(directory,controls[0]),'utf8')).toBe(originalControl);
  expect((await request('/conversation-graph/changes/preprofile-cancel-effort')).body.state).toBe('canceled-local');
 });

 it('serves actual acknowledged private memory as retained when the other installed machine is offline at cold restart',async()=>{
  const f=await fixture();for(let i=0;i<2;i++){f.apps[i].use(express.json({limit:'64kb'}));f.apps[i].use(createConversationGraphDefaultSurface({manager:f.defaults[i],stateDir:f.native.options[i].stateDir,readEnabled:true,correctionsEnabled:true,scope:f.native.options[i].scopeVerifier!,telegramChatId:'-1001',pairing:null,verifyDashboardOwner:token=>token==='actual-fixture-owner',dashboardPolicy:()=>({pin:'fixture-owner-policy',generation:'11111111-1111-4111-8111-111111111111'}),forceFileKey:true}));}
  const headers={'X-Instar-Operator-Session':'actual-fixture-owner','content-type':'application/json'},create=await fetch(f.origins[0]+'/conversation-graph/changes',{method:'POST',headers,body:JSON.stringify({requestId:'offline-ack-effort',change:{kind:'create-effort',projectScope:['instar']}})}),created=await create.json();expect([200,202],JSON.stringify(created)).toContain(create.status);const status=(requestId:string)=>untilCommitted(f.defaults,async()=>(await fetch(f.origins[0]+'/conversation-graph/changes/'+requestId,{headers})).json());const effort=(await status('offline-ack-effort')).effort;const name=await fetch(f.origins[0]+'/conversation-graph/changes',{method:'POST',headers,body:JSON.stringify({requestId:'offline-ack-title',change:{kind:'set-effort-title',effort,baseVersion:0,title:'offline-survivor-private-title'}})});expect([200,202]).toContain(name.status);await status('offline-ack-title');await f.defaults[1].runtime!.reconcilePending();
  for(const manager of f.defaults)await manager.close();for(const server of f.listeners){servers.splice(servers.indexOf(server),1);server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));}journals.forEach(journal=>journal.close());f.native.options[1].instanceLock.release();
  const cold=spawn(process.execPath,[path.join(process.cwd(),'tests/helpers/graph-owned-cold-read.mjs')],{stdio:['pipe','pipe','pipe']});let output='',diagnostic='';cold.stdout.on('data',part=>output+=part);cold.stderr.on('data',part=>diagnostic+=part);cold.stdin.end(JSON.stringify({stateDir:f.native.options[1].stateDir,retryPending:true}));const exit=await new Promise<number|null>(resolve=>cold.once('exit',resolve));expect(exit,diagnostic).toBe(0);const result=JSON.parse(output.trim().split('\n').at(-1)!);expect(result.status,JSON.stringify(result)).toBe(200);expect(JSON.stringify(result.body)).toContain('offline-survivor-private-title');expect(result.readiness.current).toBe(false);expect(result.readiness.retained).toBe(true);
 });
});
