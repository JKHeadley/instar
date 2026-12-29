/** The owner moves a chat while the shared graph cannot answer: places, check and second choice come from the projects. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import {expect,it,vi} from 'vitest';
import {ChatMovePlaces} from '../../src/server/chatMovePlaces.js';
import {ConversationGraphDefault} from '../../src/server/ConversationGraphDefault.js';
import {createConversationGraphDefaultSurface} from '../../src/server/ConversationGraphDefaultSurface.js';
import {createConversationGraphSurface} from '../../src/server/ConversationGraphSurface.js';
import {SingleInstanceLock} from '../../src/core/SingleInstanceLock.js';
import {SecretStore} from '../../src/core/SecretStore.js';
import {ScopeVerifier} from '../../src/core/ScopeVerifier.js';
import {SafeFsExecutor} from '../../src/core/SafeFsExecutor.js';
import {MachineIdentityManager} from '../../src/core/MachineIdentity.js';
import {IdentityStore} from '../../src/core/IdentityStore.js';
import {ChatPlacements} from '../../src/core/ChatPlacements.js';
import {GraphEarlierMovePending} from '../../src/core/ConversationGraphQueuedIntent.js';
import {foldTreeState,type UnionEntry} from '../../src/core/ChiefOfStaffStore.js';
import {encodeRouteRef,type NodeRef} from '../../src/core/conversationGraph.js';
import type {GraphOwnerChange} from '../../src/core/ConversationGraphOwnerIntent.js';
import {ownerPlacedInTree} from '../../src/server/chatPlacementServer.js';
import {setupGraphRuntimeFixture} from '../helpers/conversation-graph-runtime.js';

// Multi-machine graph proof: takes longer than the push lane's 10 s default on slower Linux CI runners.
vi.setConfig({testTimeout:120_000});
function tree(){
 const records:UnionEntry[]=[],journal={full:false};let tick=Date.now();
 const placements=new ChatPlacements({enabled:()=>true,holdsLease:()=>true,root:()=>null,now:()=>Date.now(),loadComplete:()=>records,
  emit:(recordKey,build)=>{if(journal.full)return{outcome:'refused'};const hlc={physical:++tick,logical:0,node:'m_a'},data=build(hlc,'m_a')!;records.push({data:{...data,recordKey,hlc},origin:'m_a'});return{outcome:'emitted'};}});
 return{records,placements,journal};
}

/** Two paired machines whose shared graph is not open. */
async function notOpen(){
 const stateDir=fs.mkdtempSync(path.join(os.tmpdir(),'chat-move-places-'));
 const otherDir=fs.mkdtempSync(path.join(os.tmpdir(),'chat-move-other-'));
 const local=new MachineIdentityManager(stateDir),other=new MachineIdentityManager(otherDir);
 await local.generateIdentity();await other.generateIdentity();
 const remote=other.loadIdentity();new IdentityStore({stateDir}).apply({identity:remote,scope:'remote',actor:'pairing-trust',path:'pair'});local.registerMachine(remote,'standby');
 const lock=new SingleInstanceLock({stateDir});expect((await lock.acquire()).acquired).toBe(true);
 const manager=new ConversationGraphDefault({stateDir,agentId:'echo',instanceLock:lock,secrets:new SecretStore({stateDir,forceFileKey:true}),});
 const close=async()=>{
  await manager.close();lock.release();
  for(const directory of [stateDir,otherDir])SafeFsExecutor.safeRmSync(directory,{recursive:true,force:true,operation:'chat-move-places-test-cleanup'});
 };
 const surface=(options:Pick<Parameters<typeof createConversationGraphDefaultSurface>[0],'mayPresent'|'ownerPlaced'|'chatPlaces'>)=>{
  const app=express();app.use(express.json());
  app.use(createConversationGraphDefaultSurface({manager,stateDir,readEnabled:true,correctionsEnabled:true,
   scope:new ScopeVerifier({projectName:'instar',projectDir:stateDir}),telegramChatId:'-1001',pairing:null,
   verifyDashboardOwner:token=>token==='fixture-owner',dashboardPolicy:()=>({pin:'fixture-pin',generation:'11111111-1111-4111-8111-111111111111'}),forceFileKey:true,...options}));
  return app;
 };
 return{manager,surface,close};
}

it('lets the owner pick a project, check the move and change it again while the shared graph is not open',async()=>{
 const {manager,surface,close}=await notOpen(),{records,placements,journal}=tree();
 const topic=(topicId:number)=>({kind:'conversation' as const,platform:'telegram' as const,chatId:'-1001',topicId}),hidden=new Set<number>([45]);
 const mayPresent=(ref:NodeRef)=>!(ref.kind==='conversation'&&ref.platform==='telegram'&&hidden.has(ref.topicId));
 const titles:Record<number,string>={9:'Front desk',21:'Seed list',42:'Garden',43:'Kitchen',44:'Garage',45:'Garden secrets'};
 let readable=true;
 const chatPlaces=new ChatMovePlaces({telegramChatId:()=>'-1001',chats:()=>Object.entries(titles).map(([id,title])=>({key:`telegram:${id}`,title,lastActivity:null})),
  tree:()=>readable?{parents:new Map([...foldTreeState(records)].map(([key,node])=>[key,node.parentConversationKey])),projects:new Set(['telegram:42','telegram:43','telegram:45']),root:'telegram:9'}:null});
 try{
  const app=surface({ownerPlaced:ownerPlacedInTree({placements:()=>placements,runtime:()=>manager.runtime,telegramChatId:()=>'-1001',mayPresent}),mayPresent,chatPlaces});
  const owner=(test:request.Test)=>test.set('X-Instar-Operator-Session','fixture-owner'),node='/conversation-graph/nodes/telegram:21';
  const change=(parent:number|null,subject=21)=>({kind:'set-primary-placement',subject:topic(subject),parent:parent===null?null:topic(parent),replacesPlacementEventIds:[]});
  const move=(requestId:string,parent:number|null,subject=21)=>owner(request(app).post('/conversation-graph/changes')).send({requestId,change:change(parent,subject)});
  const preview=(parent:number|null,subject=21)=>owner(request(app).post('/conversation-graph/preview')).send(change(parent,subject));
  // Only the owner: an agent's own token opens none of it.
  for(const test of [request(app).get(node),request(app).get(`${node}/destinations`),request(app).post('/conversation-graph/preview').send(change(42)),request(app).post('/conversation-graph/changes').send({requestId:'agent-moves-a-chat',change:change(42)})])
   expect((await test.set('Authorization','Bearer agent-token')).status).toBe(403);
  expect(records).toHaveLength(0);
  // The chat's page and the places: projects he may see, by title; a hidden one counts nowhere.
  const page=await owner(request(app).get(node));
  expect(page.status).toBe(200);
  expect(page.body).toMatchObject({basis:'chief-of-staff-tree',node:{ref:topic(21),title:'Seed list',role:'unassigned'},path:[],correction:{moveEligible:true,replacesPlacementEventIds:[]}});
  expect((await owner(request(app).get(`/conversation-graph/nodes/${encodeRouteRef(topic(21))}`))).body.node).toEqual(page.body.node);
  const offered=async(q='')=>(await owner(request(app).get(`${node}/destinations?q=${q}`))).body.items.map((item:{title:string})=>item.title);
  expect(await offered()).toEqual(['Garden','Kitchen']);expect(await offered('gard')).toEqual(['Garden']);
  await owner(request(app).get('/conversation-graph/nodes/telegram:45')).expect(404);
  expect([(await preview(42)).body.eligible,(await preview(44)).body.reason,(await preview(42,43)).body.reason,(await preview(42,9)).body.reason,(await preview(45)).status]).toEqual([true,'destination-unavailable','is-project','chief-of-staff-is-root',404]);
  // Saved, and only said to be in the list once the list has it.
  journal.full=true;expect((await move('first-choice-of-the-owner',42)).body).toMatchObject({state:'recorded-local'});
  expect((await owner(request(app).get('/conversation-graph/changes/first-choice-of-the-owner'))).body.shownInProjects).toBeUndefined();
  journal.full=false;const first=await move('first-choice-of-the-owner',42);
  expect(first.body).toMatchObject({state:'recorded-local',shownInProjects:true});
  expect((await owner(request(app).get(node))).body.path).toEqual([{ref:topic(42),title:'Garden'}]);
  // Checked again at the save: the place he had looked at is hidden by now, or the tree cannot be read.
  expect((await preview(43)).body.eligible).toBe(true);hidden.add(43);
  const late=await move('place-hidden-meanwhile',43);expect([late.status,late.body]).toEqual([404,{code:'not-found',requestState:'not-recorded'}]);
  hidden.delete(43);readable=false;
  const blind=await move('tree-not-readable-now',43);expect([blind.status,blind.body.requestState]).toEqual([503,'not-recorded']);
  readable=true;expect((await owner(request(app).get('/conversation-graph/pending'))).body.items.filter((item:{state:string})=>item.state==='recorded-local')).toHaveLength(1);
  // A second choice, out of every project, takes the first one's place; a replay or a cancel does not bring that back.
  expect((await move('second-choice-no-project',null)).body).toMatchObject({state:'recorded-local',shownInProjects:true});
  expect((await owner(request(app).get(node))).body.path).toEqual([]);
  expect((await move('first-choice-of-the-owner',42)).body.state).toBe('canceled-local');
  expect((await owner(request(app).get(node))).body.path).toEqual([]);
  const last=await move('third-choice-of-the-owner',43);expect((await owner(request(app).get(node))).body.path).toEqual([{ref:topic(43),title:'Kitchen'}]);
  expect((await owner(request(app).post(`/conversation-graph/changes/${encodeURIComponent(last.body.operationKey)}/cancel`)).send({})).body.state).toBe('canceled-local');
  expect((await owner(request(app).get(node))).body.path).toEqual([]);expect(foldTreeState(records).size).toBe(0);
 }finally{await close();}
});

it('answers a move from the projects only while the open graph is not ready, and only with the corrections switch',async()=>{
 const actual=await setupGraphRuntimeFixture({ownedCustodyHostIndex:0}),topic=(topicId:number)=>({kind:'conversation' as const,platform:'telegram' as const,chatId:'-1001',topicId});
 const parents=new Map<string,string|null>();let kitchenHidden=false;
 expect(await actual.runtime.refreshReadiness()).toBe(true);
 const chatPlaces=new ChatMovePlaces({telegramChatId:()=>'-1001',tree:()=>({parents,projects:new Set(['telegram:42','telegram:43','telegram:46']),root:null}),
  chats:()=>[[21,'Seed list'],[42,'Garden'],[43,'Kitchen']].map(([id,title])=>({key:`telegram:${id}`,title:String(title),lastActivity:null}))});
 const options={stateDir:actual.managers[0].baseDir,agentId:actual.f.membership.agentId,runtime:actual.runtime,identity:actual.managers[0],scope:actual.options[0].scopeVerifier!,
  telegramChatId:'-1001',pairing:null,readEnabled:true,verifyDashboardOwner:(token:string|undefined)=>token==='operator-proof',chatPlaces,
  dashboardPolicy:()=>({pin:'fixture-pin',generation:'11111111-1111-4111-8111-111111111111'}),forceFileKey:true,
  mayPresent:(ref:NodeRef)=>!(kitchenHidden&&ref.kind==='conversation'&&ref.platform==='telegram'&&ref.topicId===43),
  ownerPlaced:async(_key:string,change:GraphOwnerChange|null)=>{if(change?.kind==='set-primary-placement'&&change.subject.kind==='conversation'&&change.subject.platform==='telegram')parents.set(`telegram:${change.subject.topicId}`,change.parent?.kind==='conversation'&&change.parent.platform==='telegram'?`telegram:${change.parent.topicId}`:null);return true;}};
 const owner=(test:request.Test)=>test.set('X-Instar-Operator-Session','operator-proof'),node='/conversation-graph/nodes/telegram:21';
 const change=(parent:number|null,subject=21)=>({kind:'set-primary-placement',subject:topic(subject),parent:parent===null?null:topic(parent),replacesPlacementEventIds:[]});
 const off=express();off.use(express.json(),createConversationGraphSurface(options));
 expect((await owner(request(off).get(node))).status).not.toBe(200);
 const on=express();on.use(express.json(),createConversationGraphSurface({...options,correctionsEnabled:true}));
 expect((await request(on).get(node).set('Authorization','Bearer agent-token')).status).toBe(403);
 // Between two readiness passes the graph cannot write, but its pages are its own: the tree does not judge its moves.
 const passing=vi.spyOn(actual.runtime,'isReady').mockReturnValue(false);
 const between=await owner(request(on).post('/conversation-graph/preview')).send(change(43));passing.mockRestore();
 expect([between.status,between.body.eligible]).toEqual([503,undefined]);
 // A signed member is gone: the graph withholds its pages, and this machine can still record.
 const whole=actual.managers[0].loadRegistry(),short=structuredClone(whole);delete short.machines[actual.managers[1].loadIdentity().machineId];actual.managers[0].saveRegistry(short);
 expect(actual.runtime.isReady()).toBe(false);
 expect((await owner(request(on).get(`${node}/destinations`))).body.items.map((item:{title:string})=>item.title)).toEqual(['Garden','Kitchen']);
 expect((await owner(request(on).post('/conversation-graph/preview')).send(change(43))).body.eligible).toBe(true);
 kitchenHidden=true;
 const late=await owner(request(on).post('/conversation-graph/changes')).send({requestId:'surface-move-hidden',change:change(43)});
 expect([late.status,late.body.requestState]).toEqual([404,'not-recorded']);
 const first=await owner(request(on).post('/conversation-graph/changes')).send({requestId:'surface-move-first',change:change(42)});
 expect([first.status,first.body.state,first.body.shownInProjects]).toEqual([202,'recorded-local',true]);
 expect((await owner(request(on).get(node))).body).toMatchObject({basis:'chief-of-staff-tree',path:[{title:'Garden'}]});
 const second=await owner(request(on).post('/conversation-graph/changes')).send({requestId:'surface-move-second',change:change(null)});
 expect([second.status,second.body.shownInProjects]).toEqual([202,true]);
 expect((await owner(request(on).get('/conversation-graph/changes/surface-move-first'))).body.state).toBe('canceled-local');
 // The earlier move has left this machine: the next one is not saved, and the list stays.
 const before=new Map(parents);vi.spyOn(actual.runtime,'recordLocalOwnerIntent').mockRejectedValueOnce(new GraphEarlierMovePending('queued:surface-move-second'));
 const competing=await owner(request(on).post('/conversation-graph/changes')).send({requestId:'surface-move-third',change:change(42)});
 expect([competing.status,competing.body]).toEqual([409,{code:'subject-change-pending',operationKey:'queued:surface-move-second',requestState:'not-recorded'}]);expect(parents).toEqual(before);
 // A chat that only another machine lists stands in the tree: it can be moved, and it is no place for others.
 parents.set('telegram:44','telegram:42').set('telegram:46',null);const away='/conversation-graph/nodes/telegram:44',moved=(await owner(request(on).get(away))).body;
 expect([moved.node.title,moved.path.map((step:{title:string})=>step.title),moved.correction.moveEligible]).toEqual(['Conversation',['Garden'],true]);
 expect((await owner(request(on).get(`${node}/destinations`))).body.items.map((item:{title:string})=>item.title)).not.toContain('Conversation');
 expect((await owner(request(on).get('/conversation-graph/nodes/telegram:45'))).status).toBe(404);
 const under=await owner(request(on).post('/conversation-graph/changes')).send({requestId:'surface-move-under-away',change:change(46)});
 expect([under.status,under.body.reason,under.body.requestState]).toEqual([409,'destination-unavailable','not-recorded']);
 expect((await owner(request(on).get('/conversation-graph/changes/surface-move-under-away'))).status).toBe(404);
 const out=await owner(request(on).post('/conversation-graph/changes')).send({requestId:'surface-move-away-chat',change:change(null,44)});
 expect([out.status,out.body.shownInProjects,parents.get('telegram:44')]).toEqual([202,true,null]);
 // Once the graph is ready it answers itself.
 actual.managers[0].saveRegistry(whole);expect(await actual.runtime.refreshReadiness()).toBe(true);
 expect((await owner(request(on).get(node))).body.basis).toBeUndefined();
});
