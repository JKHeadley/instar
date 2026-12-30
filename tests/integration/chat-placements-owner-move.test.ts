/** The owner's own move while the shared graph is not open: real surface, real sealed queue, real tree records. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import {expect,it,vi} from 'vitest';
import {ConversationGraphDefault} from '../../src/server/ConversationGraphDefault.js';
import {createConversationGraphDefaultSurface} from '../../src/server/ConversationGraphDefaultSurface.js';
import {SingleInstanceLock} from '../../src/core/SingleInstanceLock.js';
import {SecretStore} from '../../src/core/SecretStore.js';
import {ScopeVerifier} from '../../src/core/ScopeVerifier.js';
import {SafeFsExecutor} from '../../src/core/SafeFsExecutor.js';
import {MachineIdentityManager} from '../../src/core/MachineIdentity.js';
import {IdentityStore} from '../../src/core/IdentityStore.js';
import {ChatPlacements} from '../../src/core/ChatPlacements.js';
import {foldTreeState,type UnionEntry} from '../../src/core/ChiefOfStaffStore.js';
import type {NodeRef} from '../../src/core/conversationGraph.js';
import {ConversationGraphOwnerChanges} from '../../src/server/ConversationGraphOwnerChanges.js';
import {setupGraphRuntimeFixture} from '../helpers/conversation-graph-runtime.js';
import {ownerChoices,ownerPlacedInTree} from '../../src/server/chatPlacementServer.js';

// Multi-machine graph proof: takes longer than the push lane's 10 s default on slower Linux CI runners.
vi.setConfig({testTimeout:120_000});
function tree(){
 const records:UnionEntry[]=[],journal={full:false};let tick=Date.now();
 const placements=new ChatPlacements({enabled:()=>true,holdsLease:()=>true,root:()=>null,now:()=>Date.now(),loadComplete:()=>records,
  emit:(recordKey,build)=>{if(journal.full)return{outcome:'refused'};const hlc={physical:++tick,logical:0,node:'m_a'},data=build(hlc,'m_a')!;records.push({data:{...data,recordKey,hlc},origin:'m_a'});return{outcome:'emitted'};}});
 return{records,placements,journal};
}

it('shows an owner move in the Chief of Staff tree at once while the shared graph is not open, and puts it back on cancel',async()=>{
 const stateDir=fs.mkdtempSync(path.join(os.tmpdir(),'chat-owner-move-'));
 const otherDir=fs.mkdtempSync(path.join(os.tmpdir(),'chat-owner-other-'));
 const local=new MachineIdentityManager(stateDir),other=new MachineIdentityManager(otherDir);
 await local.generateIdentity();await other.generateIdentity();
 const remote=other.loadIdentity();new IdentityStore({stateDir}).apply({identity:remote,scope:'remote',actor:'pairing-trust',path:'pair'});local.registerMachine(remote,'standby');
 const lock=new SingleInstanceLock({stateDir});expect((await lock.acquire()).acquired).toBe(true);
 const manager=new ConversationGraphDefault({stateDir,agentId:'echo',instanceLock:lock,secrets:new SecretStore({stateDir,forceFileKey:true}),});
 const {records,placements,journal}=tree();
 try{
  const hidden={kind:'conversation',platform:'app',conversationKey:'0b9d7c52-6f0e-4b57-9a3c-2f1d8e4a7b60'};
  const mayPresent=(ref:NodeRef)=>!(ref.kind==='conversation'&&ref.platform==='app'&&ref.conversationKey===hidden.conversationKey);
  const app=express();app.use(express.json());
  app.use(createConversationGraphDefaultSurface({manager,stateDir,readEnabled:true,correctionsEnabled:true,
   scope:new ScopeVerifier({projectName:'instar',projectDir:stateDir}),telegramChatId:'-1001',pairing:null,
   verifyDashboardOwner:token=>token==='fixture-owner',dashboardPolicy:()=>({pin:'fixture-pin',generation:'11111111-1111-4111-8111-111111111111'}),forceFileKey:true,
   ownerPlaced:ownerPlacedInTree({placements:()=>placements,runtime:()=>manager.runtime,telegramChatId:()=>'-1001',mayPresent}),mayPresent}));
  // His move of a chat stands in the tree at once, although the graph cannot take it yet; a cancel puts it back.
  const chat={kind:'conversation',platform:'telegram',chatId:'-1001',topicId:21},project={...chat,topicId:42};
  const choices=()=>ownerChoices(manager.runtime,()=>manager.waitingOwnerQueue(),stateDir,'-1001');
  expect(await choices()).toEqual(new Set());
  const move=await request(app).post('/conversation-graph/changes').set('X-Instar-Operator-Session','fixture-owner')
   .send({requestId:'owner-moves-one-chat',change:{kind:'set-primary-placement',subject:chat,parent:project,replacesPlacementEventIds:[]}});
  expect([move.status,move.body.state]).toEqual([202,'recorded-local']);
  expect(foldTreeState(records).get('telegram:21')).toEqual({conversationKey:'telegram:21',parentConversationKey:'telegram:42'});
  expect(await choices()).toEqual(new Set(['telegram:21']));
  const again=new ConversationGraphDefault({stateDir,agentId:'echo',instanceLock:lock,secrets:new SecretStore({stateDir,forceFileKey:true})});
  try{expect(await ownerChoices(null,()=>again.waitingOwnerQueue(),stateDir,'-1001')).toEqual(new Set(['telegram:21']));}finally{await again.close();}
  expect(await ownerChoices(null,null,stateDir,'-1001')).toBeNull();
  const cancel=()=>request(app).post(`/conversation-graph/changes/${encodeURIComponent(move.body.operationKey)}/cancel`).set('X-Instar-Operator-Session','fixture-owner').send({});
  journal.full=true;expect((await cancel()).status).toBe(503);
  journal.full=false;const canceled=await cancel();
  expect(canceled.body.state).toBe('canceled-local');
  expect(foldTreeState(records).size).toBe(0);
  // A chat that is not shown to him is neither moved nor a place.
  const written=records.length;
  for(const [subject,parent] of [[hidden,project],[chat,hidden]])await request(app).post('/conversation-graph/changes').set('X-Instar-Operator-Session','fixture-owner')
   .send({requestId:'owner-moves-'+(subject===hidden?'hidden-chat':'under-hidden'),change:{kind:'set-primary-placement',subject,parent,replacesPlacementEventIds:[]}}).expect(404);
  expect(records).toHaveLength(written);
 }finally{
  await manager.close();lock.release();
  for(const directory of [stateDir,otherDir])SafeFsExecutor.safeRmSync(directory,{recursive:true,force:true,operation:'chat-placements-owner-move-test-cleanup'});
 }
});

it('returns the chat to its batch when the shared graph refuses a waiting move for good, and leaves it while the owner cannot be checked',async()=>{
 const actual=await setupGraphRuntimeFixture(),{runtime,peer}=actual,{records,placements,journal}=tree();
 placements.connect({ownerChoices:async()=>new Set(),machinesWithout:()=>[],registryProjects:()=>new Set(['telegram:42']),projectParents:()=>new Map(),mayShow:()=>true});
 await placements.place('garden',[{chat:'telegram:21',parent:'telegram:42',kind:'helper',basis:'content'}],false);
 const placed=[...foldTreeState(records).values()];
 let owner:'unavailable'|'changed'='unavailable';
 const ownerPlaced=ownerPlacedInTree({placements:()=>placements,runtime:()=>runtime,telegramChatId:()=>'-1001',mayPresent:()=>true});
 new ConversationGraphOwnerChanges({runtime,identity:actual.managers[0],membership:()=>actual.f.membership,dropped:actual.options[0].droppedOrigins,scope:actual.options[0].scopeVerifier,telegramChatId:'-1001',
  resolveViewer:()=>null,hasConversation:()=>true,headerVersion:()=>null,ownerPlaced,
  resolveQueuedOwner:async()=>owner==='unavailable'?{state:'unavailable'}:{state:'authorized',viewer:{principalKey:'owner',grantVersion:'a-newer-grant',mayView:()=>true}}});
 // The log says that a change is waiting only when one is.
 const said:string[]=[],warn=vi.spyOn(console,'warn').mockImplementation((line:unknown)=>{said.push(String(line));}),notReady=vi.spyOn(runtime,'isReady').mockReturnValue(false);
 const waiting=()=>said.filter(line=>line.includes('a saved change is still waiting'));
 await runtime.retryLocalOwnerIntents();expect(waiting()).toEqual([]);
 const chat={kind:'conversation' as const,platform:'telegram' as const,chatId:'-1001',topicId:21},change={kind:'set-primary-placement' as const,subject:chat,parent:{...chat,topicId:43},replacesPlacementEventIds:[]};
 const saved=await runtime.recordLocalOwnerIntent({idempotencyKey:'owner-moves-while-offline',requestId:'request-offline-02',principalKey:'owner',grantVersion:'the-grant-he-had',surface:'mobile',
  admission:{kind:'owner-device',deviceId:'device-owner',identity:{keyHash:'a'.repeat(64),userId:'owner-user',role:'owner'}},change},()=>true);
 await ownerPlaced(saved.idempotencyKey,change,saved.recordedAt);
 await runtime.retryLocalOwnerIntents();expect(waiting()).toEqual(['[conversation-graph] a saved change is still waiting: not-ready']);
 warn.mockRestore();notReady.mockRestore();
 expect(await runtime.refreshReadiness()).toBe(true);expect(await peer.refreshReadiness()).toBe(true);
 await expect(runtime.retryLocalOwnerIntents()).rejects.toThrow('graph-queued-owner-authority-unavailable');
 expect(foldTreeState(records).get('telegram:21')).toEqual({conversationKey:'telegram:21',parentConversationKey:'telegram:43'});
 expect((await runtime.localOwnerIntent(saved.idempotencyKey,'owner'))?.state).toBe('recorded-local');
 // While the tree cannot take the move back, the change is not closed: the next try does both.
 owner='changed';journal.full=true;await expect(runtime.retryLocalOwnerIntents()).rejects.toThrow('graph-queued-refusal-not-shown');
 expect((await runtime.localOwnerIntent(saved.idempotencyKey,'owner'))?.state).toBe('recorded-local');
 journal.full=false;await runtime.retryLocalOwnerIntents();
 expect(await runtime.localOwnerIntent(saved.idempotencyKey,'owner')).toMatchObject({state:'refused-local',refusalCode:'owner-revoked'});
 expect([...foldTreeState(records).values()]).toEqual(placed);
 // A group without a chat of its own: the chat leaves its old project at once, and a cancel brings it back.
 await ownerPlaced('owner-chose-a-group',{...change,parent:{kind:'effort',id:crypto.randomUUID()}},new Date().toISOString());
 expect(foldTreeState(records).get('telegram:21')).toEqual({conversationKey:'telegram:21',parentConversationKey:null});
 await ownerPlaced('owner-chose-a-group',null,'');
 expect([...foldTreeState(records).values()]).toEqual(placed);
});
