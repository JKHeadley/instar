import {readConversationGraphOwnerPolicy} from '../../src/core/ConversationGraphOwnerPolicy.js';
/** Actual AgentServer composition with two durable graph members and witness
 * HTTP. The phone uses the real verifier/ledger. Session dispatch is stubbed;
 * no physical device, public witness deployment or production enablement proof. */
import {describe,it,expect,vi} from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import request from 'supertest';
import {AgentServer} from '../../src/server/AgentServer.js';
import {LiveConfig} from '../../src/config/LiveConfig.js';
import {MachineIdentityManager} from '../../src/core/MachineIdentity.js';
import {SingleInstanceLock} from '../../src/core/SingleInstanceLock.js';
import {SecretStore} from '../../src/core/SecretStore.js';
import {ScopeVerifier} from '../../src/core/ScopeVerifier.js';
import {SafeFsExecutor} from '../../src/core/SafeFsExecutor.js';
import {ConversationGraphDefault} from '../../src/server/ConversationGraphDefault.js';
import {StateManager} from '../../src/core/StateManager.js';
import {InitiativeTracker} from '../../src/core/InitiativeTracker.js';
import {IdentityStore} from '../../src/core/IdentityStore.js';
import {ChiefOfStaffLoop,CHIEF_OF_STAFF_LOOP_DEFAULTS} from '../../src/core/ChiefOfStaffLoop.js';
import type {UnionEntry} from '../../src/core/ChiefOfStaffStore.js';
import type {InstarConfig} from '../../src/core/types.js';
import {canonicalString} from '../../src/core/MobileDeviceKeys.js';
import {encodeRouteRef} from '../../src/core/conversationGraph.js';
import {createMockSessionManager} from '../helpers/setup.js';
import {makeDevice} from '../helpers/mobileDevice.js';
import {setupGraphRuntimeFixture,witnesses} from '../helpers/conversation-graph-runtime.js';
import {testEvidenceDir} from '../helpers/test-evidence-dir.js';
// Multi-machine graph proof: takes longer than the push lane's 10 s default on slower Linux CI runners.
vi.setConfig({testTimeout:120_000});

const HOST='graph-alive.example.dev';
describe('Conversations production AgentServer composition',()=>{
 it('boots the actual standalone default from a real PIN visit and accepts a signed phone without an injected graph runtime',async()=>{
  const stateDir=fs.mkdtempSync(path.join(os.tmpdir(),'graph-default-agent-alive-'));
  const identity=new MachineIdentityManager(stateDir);expect(identity.hasIdentity()).toBe(false);
  const lock=new SingleInstanceLock({stateDir});expect((await lock.acquire()).acquired).toBe(true);
  const scope=new ScopeVerifier({projectName:'instar',projectDir:stateDir});
  const manager=new ConversationGraphDefault({stateDir,agentId:'echo',instanceLock:lock,scopeVerifier:scope,telegramChatId:'-1001',
   secrets:new SecretStore({stateDir,forceFileKey:true}),});
  let ensureFailure:unknown;const actualEnsure=manager.ensureOwner.bind(manager),ensureTrace=vi.spyOn(manager,'ensureOwner').mockImplementation(async input=>{try{return await actualEnsure(input);}catch(error){const message=(error as Error).message;const graphPaths=[stateDir,path.join(stateDir,'state'),path.join(stateDir,'local')].flatMap(dir=>fs.existsSync(dir)?fs.readdirSync(dir).filter(name=>name.startsWith('conversation-graph')).map(name=>path.relative(stateDir,path.join(dir,name))):[]);let policyValid=false;try{policyValid=readConversationGraphOwnerPolicy({stateDir,forceFileKey:true})!==null;}catch{/* diagnostic only */}ensureFailure={code:/^[a-z0-9-]{1,160}$/.test(message)?message:(error as Error).name,graphPaths,policyValid,registryCount:Object.keys(identity.loadRegistry().machines).length,machineDirs:['machine','machines'].map(name=>({name,entries:fs.existsSync(path.join(stateDir,name))?fs.readdirSync(path.join(stateDir,name)):[]}))};throw error;}});
  const config={projectName:'echo',projectDir:stateDir,stateDir,port:0,authToken:'standalone-server-fixture-token',dashboardPin:'654321',developmentAgent:true,
   sessions:{claudePath:'/usr/bin/echo',maxSessions:1,defaultMaxDurationMinutes:30,protectedSessions:[],monitorIntervalMs:5000},
   scheduler:{enabled:false,jobsFile:'',maxParallelJobs:1},messaging:[],updates:{},threadline:{ownerName:'Owner'},
   secrets:{forceFileKey:true},mobilePairing:{multiRoute:{enabled:false}},tunnel:{enabled:true,type:'named',token:'x',hostname:HOST},
   multiMachine:{enabled:false,conversationGraph:{readEnabled:true,correctionsEnabled:true}},
  } as unknown as InstarConfig;
  fs.writeFileSync(path.join(stateDir,'config.json'),JSON.stringify(config));
  const server=new AgentServer({config,sessionManager:createMockSessionManager(),state:new StateManager(stateDir),initiativeTracker:new InitiativeTracker(stateDir),
   coordinator:{enabled:false,managers:{identityManager:identity}} as never,coherenceGate:scope,conversationGraphDefault:manager,
   tunnel:{lifecycleState:{lastState:'active',activeProvider:'cloudflare-named'},url:`https://${HOST}`,on:()=>undefined} as never});
  try{
   const app=server.getApp();expect(manager.runtime).toBeNull();
   const unlocked=await request(app).post('/dashboard/unlock').send({pin:'654321'});expect(unlocked.status).toBe(200);
   const roots=await request(app).get('/conversation-graph/roots').set('Authorization','Bearer standalone-server-fixture-token')
    .set('X-Instar-AgentId','echo').set('X-Instar-Operator-Session',unlocked.body.operatorSessionToken);
   expect(roots.status,JSON.stringify({body:roots.body,ensureFailure})).toBe(200);
   expect(manager.runtime?.installedMembership.members).toHaveLength(1);expect(manager.runtime?.installedMembership.custodyProfile?.mode).toBe('owned-machine');
   expect(server.appConversations?.deps.machineId()).toBe(identity.loadIdentity().machineId);
   expect(server.mobilePairing?.keyLedger).toBeTruthy();
   const phone=makeDevice(),pairing=server.mobilePairing!;
   const pending=pairing.devices.createPending({deviceName:'Standalone synthetic phone',label:null,publicKey:phone.publicKey,host:HOST});
   if(!pending.ok)throw new Error('standalone-phone-fixture-failed');
   pairing.keyLedger!.recordActivation(pending.device,'dashboard-pin',new Date().toISOString());expect(pairing.devices.applyConfirm(pending.device.id,{ok:true})).toBeTruthy();
   const route='/mobile/conversation-graph/changes',body={requestId:'standalone-phone-create',change:{kind:'create-effort',projectScope:[]}},time=String(Date.now());
   const created=await request(app).post(route).send(body).set('X-Instar-Device',pending.device.id).set('X-Instar-Device-Time',time)
    .set('X-Instar-Device-Sig',phone.sign(canonicalString(pending.device.id,HOST,'POST',route,time,Buffer.from(JSON.stringify(body)))));
   expect(created.status,JSON.stringify(created.body)).toBe(200);expect(created.body.state).toBe('committed');
   expect(manager.runtime!.source.status(created.body.eventId).state).toBe('committed');
   let tick=0;const signedRead=()=>{const target='/mobile/conversation-graph/roots?view=all',time=String(Date.now()+tick++);return request(app).get(target).set('X-Instar-Device',pending.device.id).set('X-Instar-Device-Time',time).set('X-Instar-Device-Sig',phone.sign(canonicalString(pending.device.id,HOST,'GET',target,time,undefined)));};
   const read=await signedRead();expect(read.status).toBe(200);expect(read.body.items.some((item:{ref:unknown})=>JSON.stringify(item.ref)===JSON.stringify(created.body.effort))).toBe(true);
   pairing.keyLedger!.recordRevocation(pairing.devices.get(pending.device.id)!,new Date().toISOString());pairing.devices.revoke(pending.device.id);
   expect((await signedRead()).status).toBe(401);
  }finally{
   ensureTrace.mockRestore();await server.stop();await manager.close();lock.release();
   SafeFsExecutor.safeRmSync(stateDir,{recursive:true,force:true,operation:'graph-default-agent-alive-cleanup'});
  }
 });
 it('lets the owner move a chat under a project from the running server while the second machine keeps the graph closed',async()=>{
  const stateDir=fs.mkdtempSync(path.join(os.tmpdir(),'graph-move-alive-')),otherDir=fs.mkdtempSync(path.join(os.tmpdir(),'graph-move-other-'));
  const identity=new MachineIdentityManager(stateDir),other=new MachineIdentityManager(otherDir);await identity.generateIdentity();await other.generateIdentity();
  new IdentityStore({stateDir}).apply({identity:other.loadIdentity(),scope:'remote',actor:'pairing-trust',path:'pair'});identity.registerMachine(other.loadIdentity(),'standby');
  const lock=new SingleInstanceLock({stateDir});expect((await lock.acquire()).acquired).toBe(true);
  let rests=false;const manager=new ConversationGraphDefault({stateDir,agentId:'echo',instanceLock:lock,telegramChatId:'-1001',secrets:new SecretStore({stateDir,forceFileKey:true}),sharedRecordRests:()=>rests});
  const config={projectName:'echo',projectDir:stateDir,stateDir,port:0,authToken:'move-alive-token',dashboardPin:'654321',developmentAgent:true,
   sessions:{claudePath:'/usr/bin/echo',maxSessions:1,defaultMaxDurationMinutes:30,protectedSessions:[],monitorIntervalMs:5000},
   scheduler:{enabled:false,jobsFile:'',maxParallelJobs:1},messaging:[{type:'telegram',enabled:true,config:{chatId:'-1001'}}],updates:{},threadline:{ownerName:'Owner'},
   secrets:{forceFileKey:true},mobilePairing:{multiRoute:{enabled:false}},tunnel:{enabled:true,type:'named',token:'x',hostname:HOST},
   multiMachine:{enabled:false,conversationGraph:{readEnabled:true,correctionsEnabled:true}},
  } as unknown as InstarConfig;
  fs.writeFileSync(path.join(stateDir,'config.json'),JSON.stringify(config));
  const records:UnionEntry[]=[];let tick=Date.now();
  const loop=new ChiefOfStaffLoop({now:()=>Date.now(),machineId:'m_a',enabled:()=>true,holdsLease:()=>true,config:()=>CHIEF_OF_STAFF_LOOP_DEFAULTS,
   journal:{emit:(recordKey,build)=>{const hlc={physical:++tick,logical:0,node:'m_a'},data=build(hlc,'m_a');if(!data)return{outcome:'refused'};records.push({data:{...data,recordKey,hlc},origin:'m_a'});return{outcome:'emitted'};},loadUnion:()=>records,loadUnionComplete:()=>records},
   verifyRenewal:()=>true,gather:async()=>{throw new Error('not exercised here');},judge:async()=>null,
   protocol:{claim:async()=>({outcome:'rejected',reason:'e2e'}),standDown:()=>false,settleOpenIntent:async()=>undefined,operatorLeaseLive:()=>false} as never,
   mirrorInitiativeStatus:()=>{},sendNote:async()=>{},sendImmediate:async()=>{},statusUrl:()=>'http://localhost/chief-of-staff',localHour:()=>8});
  const tracker=new InitiativeTracker(stateDir);
  await tracker.create({id:'garden',title:'Garden plan',kind:'project',description:'Fixture',phases:[{id:'first',name:'First'}],telegramTopicId:'42'});
  const server=new AgentServer({config,sessionManager:createMockSessionManager(),state:new StateManager(stateDir),initiativeTracker:tracker,chiefOfStaffLoop:loop,
   telegram:{getAllTopicMappings:()=>[{topicId:21,topicName:'Seed list'},{topicId:42,topicName:'Garden'},{topicId:44,topicName:'Garage'},{topicId:46,topicName:'Hallway'}],getTopicHistory:()=>[]} as never,
   coordinator:{enabled:false,managers:{identityManager:identity}} as never,conversationGraphDefault:manager,
   tunnel:{lifecycleState:{lastState:'active',activeProvider:'cloudflare-named'},url:`https://${HOST}`,on:()=>undefined} as never});
  try{
   const app=server.getApp(),unlocked=await request(app).post('/dashboard/unlock').send({pin:'654321'});
   const agent=(test:request.Test)=>test.set('Authorization','Bearer move-alive-token').set('X-Instar-AgentId','echo'),owner=(test:request.Test)=>agent(test).set('X-Instar-Operator-Session',unlocked.body.operatorSessionToken);
   const node='/conversation-graph/nodes/telegram:21',chat={kind:'conversation',platform:'telegram',chatId:'-1001',topicId:21};
   const list=await owner(request(app).get('/conversation-graph/roots?view=all'));
   expect(list.status,JSON.stringify(list.body)).toBe(200);expect(list.body.items.map((item:{title:string})=>item.title).sort()).toEqual(['Garage','Garden','Hallway','Seed list']);
   expect((await agent(request(app).get(node))).status).toBe(403);
   const places=await owner(request(app).get(`${node}/destinations`));
   expect(places.status,JSON.stringify(places.body)).toBe(200);expect(places.body.items.map((item:{title:string})=>item.title)).toEqual(['Garden']);
   const change={kind:'set-primary-placement',subject:chat,parent:places.body.items[0].ref,replacesPlacementEventIds:[]};
   expect((await owner(request(app).post('/conversation-graph/preview')).send(change)).body.eligible).toBe(true);
   const saved=await owner(request(app).post('/conversation-graph/changes')).send({requestId:'owner-moves-seed-list',change});
   expect([saved.status,saved.body.state,saved.body.shownInProjects]).toEqual([202,'recorded-local',true]);
   expect(loop.tree().get('telegram:21')?.parentConversationKey).toBe('telegram:42');
   expect((await owner(request(app).get(node))).body).toMatchObject({node:{title:'Seed list'},path:[{title:'Garden'}],correction:{moveEligible:true}});
   for(const resting of [false,true]){
    rests=resting;const tree=await owner(request(app).get('/conversation-graph/tree'));expect(tree.status,JSON.stringify(tree.body)).toBe(200);
    expect(tree.body).toMatchObject({partial:!resting,placementComplete:true,sections:{groups:[],projects:[{project:{title:'Garden plan'},children:[{title:'Seed list'}]}]}});
    expect(tree.body.sections.ungrouped.map((item:{title:string})=>item.title).sort()).toEqual(['Garage','Hallway']);
   }
   // At rest the running server writes the owner's own changes straight into the list: undone, moved, and a group made.
   const save=(route:string,body:object)=>owner(request(app).post(`/conversation-graph${route}`)).send(body),out=await save('/changes',{requestId:'owner-takes-seed-list-out',change:{...change,parent:null}});
   expect([out.status,out.body.state],JSON.stringify(out.body)).toEqual([200,'committed']);expect(loop.tree().get('telegram:21')?.parentConversationKey).toBeNull();
   expect((await agent(request(app).post('/conversation-graph/undo')).send({requestId:'agent-undoes-the-owner',undoToken:out.body.undoToken})).status).toBe(403);
   expect((await save('/undo',{requestId:'owner-undoes-the-move',undoToken:out.body.undoToken})).body.state).toBe('committed');expect(loop.tree().get('telegram:21')?.parentConversationKey).toBe('telegram:42');
   const own=await save('/changes',{requestId:'owner-makes-a-group',change:{kind:'create-effort',projectScope:[]}});expect(own.body.effort?.kind,JSON.stringify(own.body)).toBe('effort');
   expect((await save('/changes',{requestId:'owner-names-a-group',change:{kind:'set-effort-title',effort:own.body.effort,baseVersion:0,title:'Paint jobs'}})).status).toBe(200);
   expect((await owner(request(app).get('/conversation-graph/tree'))).body.sections.groups).toMatchObject([{title:'Paint jobs',visibleChildCount:0}]);
   // The agent makes a group of the two chats in no project; the owner sees it as a group, and the agent can take it back.
   const groups=(body:Record<string,unknown>)=>agent(request(app).post('/chief-of-staff/groups')).send(body);
   expect((await request(app).post('/chief-of-staff/groups').send({title:'House jobs',chats:['telegram:44','telegram:46']})).status).toBe(401);
   expect((await groups({title:'House jobs',chats:['telegram:44']})).status).toBe(400);
   expect((await groups({title:'House jobs',chats:['telegram:44','telegram:21']})).body).toEqual({ok:false,reason:'chats-refused',chats:[{chat:'telegram:21',reason:'in-a-project'}]});
   const made=await groups({title:'House jobs',chats:['telegram:44','telegram:46']});expect(made.status,JSON.stringify(made.body)).toBe(200);
   expect((await agent(request(app).get('/chief-of-staff/groups'))).body.groups).toEqual(expect.arrayContaining([{id:made.body.id,title:'House jobs',chats:['telegram:44','telegram:46'],place:null},{id:own.body.effort.id,title:'Paint jobs',chats:[],place:null,owner:true}]));
   expect((await owner(request(app).get('/conversation-graph/tree'))).body).toMatchObject({placementComplete:true,sections:{ungrouped:[],groups:expect.arrayContaining([expect.objectContaining({title:'House jobs',kind:'effort',visibleChildCount:2})])}});
   expect((await groups({id:made.body.id,remove:true})).status).toBe(200);expect((await groups({id:made.body.id,remove:true})).status).toBe(404);
   expect((await owner(request(app).get('/conversation-graph/tree'))).body.sections.groups.map((group:{title:string})=>group.title)).toEqual(['Paint jobs']);
   // The owner deletes their group on the running server and takes that back.
   const titles=async()=>(await owner(request(app).get('/conversation-graph/tree'))).body.sections.groups.map((group:{title:string})=>group.title),gone=await save('/changes',{requestId:'owner-deletes-a-group',change:{kind:'remove-effort',effort:own.body.effort}});
   expect([gone.status,gone.body.state],JSON.stringify(gone.body)).toEqual([200,'committed']);expect(await titles()).toEqual([]);
   expect((await save('/undo',{requestId:'owner-undoes-the-delete',undoToken:gone.body.undoToken})).body.state).toBe('committed');expect(await titles()).toEqual(['Paint jobs']);
   // A group of the agent that the owner deleted is refused at first, and made when the agent says why.
   const jobs={title:'House jobs',chats:['telegram:44','telegram:46']},second=await groups(jobs);expect((await save('/changes',{requestId:'owner-deletes-another',change:{kind:'remove-effort',effort:{kind:'effort',id:second.body.id}}})).body.state).toBe('committed');
   expect((await groups(jobs)).body).toEqual({ok:false,reason:'chats-refused',chats:jobs.chats.map(chat=>({chat,reason:'owner-decided'}))});expect((await groups({...jobs,why:'again'})).status).toBe(400);
   expect((await groups({...jobs,why:'The owner asked for it again.'})).status).toBe(200);expect((await titles()).sort()).toEqual(['House jobs','Paint jobs']);
  }finally{
   await server.stop();await manager.close();lock.release();
   for(const directory of [stateDir,otherDir])SafeFsExecutor.safeRmSync(directory,{recursive:true,force:true,operation:'graph-move-alive-cleanup'});
  }
 });
 it('uses actual PIN owner proof and device signature for a certified read and change',async()=>{
  const actual=await setupGraphRuntimeFixture({ownedCustodyHostIndex:0});
  const stateDir=actual.managers[0].baseDir;
  for(const dir of ['state/sessions','state/jobs','logs'])fs.mkdirSync(path.join(stateDir,dir),{recursive:true});
  const config={projectName:'echo',projectDir:stateDir,stateDir,port:0,authToken:'graph-alive-token',dashboardPin:'654321',developmentAgent:true,
   sessions:{claudePath:'/usr/bin/echo',maxSessions:1,defaultMaxDurationMinutes:30,protectedSessions:[],monitorIntervalMs:5000},
   scheduler:{enabled:false,jobsFile:'',maxParallelJobs:1},messaging:[],updates:{},threadline:{ownerName:'Owner'},
   mobilePairing:{multiRoute:{enabled:false}},tunnel:{enabled:true,type:'named',token:'x',hostname:HOST},
   multiMachine:{enabled:false,conversationGraph:{...actual.options[0].configuration,storage:{enabled:true},readEnabled:true,correctionsEnabled:true}},
  } as unknown as InstarConfig;
  fs.writeFileSync(path.join(stateDir,'config.json'),JSON.stringify(config));
  const liveConfig=new LiveConfig(stateDir);
  const sessionManager=createMockSessionManager();
  const server=new AgentServer({config,sessionManager,state:new StateManager(stateDir),initiativeTracker:new InitiativeTracker(stateDir),
   coordinator:{enabled:false,managers:{identityManager:actual.managers[0]}} as never,
   coherenceGate:actual.options[0].scopeVerifier,conversationGraphReplicationRuntime:actual.runtime,
   tunnel:{lifecycleState:{lastState:'active',activeProvider:'cloudflare-named'},url:`https://${HOST}`,on:()=>undefined} as never});
  try{
   const app=server.getApp();
   const auth=(test:request.Test)=>test.set('Authorization','Bearer graph-alive-token').set('X-Instar-AgentId','echo');
   const unlocked=await request(app).post('/dashboard/unlock').send({pin:'654321'});
   expect(unlocked.status).toBe(200);
   const proof=unlocked.body.operatorSessionToken;expect(proof).toBeTypeOf('string');
   expect((await auth(request(app).get('/conversation-graph/roots'))).status).toBe(403);
   expect(await actual.runtime.refreshReadiness()).toBe(true);
   const created=await auth(request(app).post('/conversation-graph/changes')).set('X-Instar-Operator-Session',proof)
    .send({requestId:'alive-effort-0001',change:{kind:'create-effort',projectScope:[]}});
   expect(created.body).toMatchObject({state:'committed'});expect(created.status).toBe(200);
   expect(server.mobilePairing?.nativeOn).toBe(true);expect(server.mobilePairing?.keyLedger).toBeTruthy();
   const phone=makeDevice();const pending=server.mobilePairing!.devices.createPending({deviceName:'Graph proof phone',label:null,publicKey:phone.publicKey,host:HOST});
   if(!pending.ok)throw new Error('phone-pairing-failed');
   // Seed the same durable ledger-before-registry approval ordering used by
   // the pairing route. The pairing UI itself is not exercised by this test.
   server.mobilePairing!.keyLedger!.recordActivation(pending.device,'dashboard-pin',new Date().toISOString());
   expect(server.mobilePairing!.devices.applyConfirm(pending.device.id,{ok:true})).toBeTruthy();
   const route='/mobile/conversation-graph/roots?view=all';let tick=0;
   const signed=(path=route)=>{const time=String(Date.now()+tick++);return request(app).get(path).set('X-Instar-Device',pending.device.id)
    .set('X-Instar-Device-Time',time).set('X-Instar-Device-Sig',phone.sign(canonicalString(pending.device.id,HOST,'GET',path,time,undefined)));};
   const read=await signed();expect(read.status).toBe(200);expect(read.body.items.some((row:{ref:{kind:string}})=>row.ref.kind==='effort')).toBe(true);
   const detail=await signed(`/mobile/conversation-graph/nodes/${encodeRouteRef(created.body.effort)}`);
   expect(detail.status).toBe(200);expect(detail.body.node.ref).toEqual(created.body.effort);
   expect(detail.body.correction.replacesPlacementEventIds).toEqual([]);
   const status=await signed('/mobile/conversation-graph/changes/alive-effort-0001');
   expect(status.status).toBe(200);expect(status.body.state).toBe('committed');
   const postPath='/mobile/conversation-graph/changes';
   const post=async(body:Record<string,unknown>,target=postPath)=>{const time=String(Date.now()+tick++);return request(app).post(target).send(body)
    .set('X-Instar-Device',pending.device.id).set('X-Instar-Device-Time',time)
    .set('X-Instar-Device-Sig',phone.sign(canonicalString(pending.device.id,HOST,'POST',target,time,Buffer.from(JSON.stringify(body)))));};
   const phoneCommitted=await post({requestId:'alive-phone-0001',change:{kind:'create-effort',projectScope:[]}});
   expect(phoneCommitted.body).toMatchObject({requestId:'alive-phone-0001',state:'committed'});expect(phoneCommitted.status).toBe(200);
   const phoneEffort=phoneCommitted.body.effort;
   const named=await post({requestId:'alive-phone-name-0001',change:{kind:'set-effort-title',effort:phoneEffort,baseVersion:0,title:'Signed phone synthetic name'}});
   expect(named.status).toBe(200);expect(named.body.state).toBe('committed');
   const namedRead=await signed(`/mobile/conversation-graph/nodes/${encodeRouteRef(phoneEffort)}`);
   expect(namedRead.status).toBe(200);expect(namedRead.body.node.title).toBe('Signed phone synthetic name');
   const move={kind:'set-primary-placement',subject:phoneEffort,parent:created.body.effort,replacesPlacementEventIds:[]};
   const preview=await post(move,'/mobile/conversation-graph/preview');
   expect(preview.status).toBe(200);expect(preview.body.eligible).toBe(true);
   const moved=await post({requestId:'alive-phone-move-0001',change:move});
   expect(moved.status).toBe(200);expect(moved.body.state).toBe('committed');expect(moved.body.undoToken).toBeTypeOf('string');
   const undone=await post({requestId:'alive-phone-undo-0001',undoToken:moved.body.undoToken},'/mobile/conversation-graph/undo');
   expect(undone.status).toBe(200);expect(undone.body.state).toBe('committed');
   const forgotten=await post({requestId:'alive-phone-forget-0001',effort:phoneEffort},'/mobile/conversation-graph/forget-header');
   expect(forgotten.status).toBe(202);expect(forgotten.body.localHidden).toBe(true);expect(forgotten.body.fleetComplete).toBe(false);
   const hiddenName=await signed(`/mobile/conversation-graph/nodes/${encodeRouteRef(phoneEffort)}`);
   expect(hiddenName.status).toBe(200);expect(hiddenName.text).not.toContain('Signed phone synthetic name');
   // Stop the actual custody store while leaving the real phone verifier and
   // peer HTTP servers in place. Accept only a sealed local intent, not a
   // substitute Source receipt or a fabricated canonical tree.
   actual.service.close();witnesses.splice(witnesses.indexOf(actual.service),1);
   const body={requestId:'alive-offline-0001',change:{kind:'create-effort',projectScope:[]}};
   const before=actual.runtime.source.recordsForRepair().length;
   const offline=await post(body);
   expect(offline.status).toBe(202);expect(offline.body.state).toBe('recorded-local');
   expect(offline.body.custody.kind).toBe('recorded-here');
   expect(actual.runtime.source.recordsForRepair()).toHaveLength(before);
   const local=await signed('/mobile/conversation-graph/changes/alive-offline-0001');
   expect(local.status).toBe(202);expect(local.body.operationKey).toBe(offline.body.operationKey);
   const pendingPage=await signed('/mobile/conversation-graph/pending?offset=0');
   expect(pendingPage.status).toBe(200);
   expect(pendingPage.body.items.some((item:{operationKey:string})=>item.operationKey===offline.body.operationKey)).toBe(true);
   expect(pendingPage.body.nextOffset).toBeNull();
   server.mobilePairing!.devices.revoke(pending.device.id);
   expect((await signed()).status).toBe(401);
   expect((await signed('/mobile/conversation-graph/changes/alive-offline-0001')).status).toBe(401);
   liveConfig.set('dashboardPin','111222');
   expect((await auth(request(app).get('/conversation-graph/roots')).set('X-Instar-Operator-Session',proof)).status).toBe(403);
   // Returning to the same PIN must not revive proof from its retired policy.
   liveConfig.set('dashboardPin','654321');
   expect((await auth(request(app).get('/conversation-graph/roots')).set('X-Instar-Operator-Session',proof)).status).toBe(403);
   const sources=['src/server/ConversationGraphOwnerChanges.ts','src/server/ConversationGraphSurface.ts',
    'src/server/ConversationGraphOwnerAdmission.ts','src/server/ConversationGraphReplicationRuntime.ts'];
   const sourceHashes=Object.fromEntries(sources.map(file=>[file,crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')]));
   const out=testEvidenceDir();fs.mkdirSync(out,{recursive:true});
   fs.writeFileSync(path.join(out,'native-owned-local-wire-capture-with-phone-corrections.json'),JSON.stringify({
    kind:'actual-agent-server-synthetic-signed-phone-capture',uncommittedSources:true,
    runtime:'injected-two-member-owned-runtime; fixture-seeded-device-approval; not-default-bootstrap-or-pairing-UI-or-physical-device-proof',sourceHashesAtCapture:sourceHashes,capturedAt:new Date().toISOString(),
    roots:read.body,node:detail.body,committed:created.body,phoneCommitted:phoneCommitted.body,named:named.body,preview:preview.body,moved:moved.body,undone:undone.body,forgotten:forgotten.body,recordedLocal:offline.body,localStatus:local.body,pending:pendingPage.body,
   },null,2));
  }finally{await server.stop();}
 });
 it('answers every graph route with 503 conversation-graph-off when Conversations is configured off, after auth',async()=>{
  const stateDir=fs.mkdtempSync(path.join(os.tmpdir(),'graph-off-agent-'));
  const identity=new MachineIdentityManager(stateDir);
  const config={projectName:'echo',projectDir:stateDir,stateDir,port:0,authToken:'graph-off-token',dashboardPin:'654321',developmentAgent:true,
   sessions:{claudePath:'/usr/bin/echo',maxSessions:1,defaultMaxDurationMinutes:30,protectedSessions:[],monitorIntervalMs:5000},
   scheduler:{enabled:false,jobsFile:'',maxParallelJobs:1},messaging:[],updates:{},threadline:{ownerName:'Owner'},
   secrets:{forceFileKey:true},mobilePairing:{multiRoute:{enabled:false}},tunnel:{enabled:true,type:'named',token:'x',hostname:HOST},
   multiMachine:{enabled:false},
  } as unknown as InstarConfig;
  fs.writeFileSync(path.join(stateDir,'config.json'),JSON.stringify(config));
  const server=new AgentServer({config,sessionManager:createMockSessionManager(),state:new StateManager(stateDir),initiativeTracker:new InitiativeTracker(stateDir),
   coordinator:{enabled:false,managers:{identityManager:identity}} as never,
   tunnel:{lifecycleState:{lastState:'active',activeProvider:'cloudflare-named'},url:`https://${HOST}`,on:()=>undefined} as never});
  try{
   const app=server.getApp();
   // Unauthenticated requests are still refused by the auth middleware first.
   expect((await request(app).get('/conversation-graph/roots')).status).toBe(401);
   expect((await request(app).get('/mobile/conversation-graph/roots')).status).toBe(401);
   const auth=(test:request.Test)=>test.set('Authorization','Bearer graph-off-token').set('X-Instar-AgentId','echo');
   const ref=encodeRouteRef({kind:'conversation',platform:'app',conversationKey:'7a1c8a3e-1b2c-4d5e-9f90-1234567890ab'});
   for(const response of [await auth(request(app).get('/conversation-graph/roots')),await auth(request(app).get(`/conversation-graph/nodes/${ref}`)),
    await auth(request(app).get(`/conversation-graph/nodes/${ref}/messages`)),await auth(request(app).post('/conversation-graph/changes')).send({}),
    await auth(request(app).get('/mobile/conversation-graph/roots'))]){
    expect(response.status,JSON.stringify(response.body)).toBe(503);expect(response.body).toEqual({code:'conversation-graph-off'});
    expect(response.headers['content-type']).toMatch(/json/);
   }
   // A signed owner phone reaches the same answer through the device route allowlist.
   const pairing=server.mobilePairing!;expect(pairing).toBeTruthy();
   {
    const phone=makeDevice(),pending=pairing.devices.createPending({deviceName:'Graph off phone',label:null,publicKey:phone.publicKey,host:HOST});
    if(!pending.ok)throw new Error('graph-off-phone-fixture-failed');
    pairing.keyLedger?.recordActivation(pending.device,'dashboard-pin',new Date().toISOString());expect(pairing.devices.applyConfirm(pending.device.id,{ok:true})).toBeTruthy();
    const target='/mobile/conversation-graph/roots?view=all',time=String(Date.now());
    const signed=await request(app).get(target).set('X-Instar-Device',pending.device.id).set('X-Instar-Device-Time',time)
     .set('X-Instar-Device-Sig',phone.sign(canonicalString(pending.device.id,HOST,'GET',target,time,undefined)));
    expect(signed.status,JSON.stringify(signed.body)).toBe(503);expect(signed.body).toEqual({code:'conversation-graph-off'});
   }
   // The fallback answers only what nothing else handles: a graph route added to the app after
   // construction is reached (behind auth), and the fallback still answers the rest.
   app.get('/conversation-graph/member-loss/status',(_req,res)=>{res.status(200).json({code:'later-route'});});
   expect((await request(app).get('/conversation-graph/member-loss/status')).status).toBe(401);
   expect((await auth(request(app).get('/conversation-graph/member-loss/status'))).body).toEqual({code:'later-route'});
   expect((await auth(request(app).get('/conversation-graph/roots'))).body).toEqual({code:'conversation-graph-off'});
  }finally{
   await server.stop();SafeFsExecutor.safeRmSync(stateDir,{recursive:true,force:true,operation:'graph-off-agent-cleanup'});
  }
 });
});
