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
import {foldChatGroups,foldTreeState,type UnionEntry} from '../../src/core/ChiefOfStaffStore.js';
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
async function notOpen(sharedRecordRests?:()=>boolean){
 const stateDir=fs.mkdtempSync(path.join(os.tmpdir(),'chat-move-places-'));
 const otherDir=fs.mkdtempSync(path.join(os.tmpdir(),'chat-move-other-'));
 const local=new MachineIdentityManager(stateDir),other=new MachineIdentityManager(otherDir);
 await local.generateIdentity();await other.generateIdentity();
 const remote=other.loadIdentity();new IdentityStore({stateDir}).apply({identity:remote,scope:'remote',actor:'pairing-trust',path:'pair'});local.registerMachine(remote,'standby');
 const lock=new SingleInstanceLock({stateDir});expect((await lock.acquire()).acquired).toBe(true);
 const manager=new ConversationGraphDefault({stateDir,agentId:'echo',instanceLock:lock,secrets:new SecretStore({stateDir,forceFileKey:true}),...(sharedRecordRests?{sharedRecordRests}:{})});
 const close=async()=>{
  await manager.close();lock.release();
  for(const directory of [stateDir,otherDir])SafeFsExecutor.safeRmSync(directory,{recursive:true,force:true,operation:'chat-move-places-test-cleanup'});
 };
 const surface=(options:Pick<Parameters<typeof createConversationGraphDefaultSurface>[0],'mayPresent'|'ownerPlaced'|'chatPlaces'|'registryProjects'>&{placements?():ChatPlacements|null})=>{
  const app=express();app.use(express.json());
  app.use(createConversationGraphDefaultSurface({manager,stateDir,readEnabled:true,correctionsEnabled:true,
   scope:new ScopeVerifier({projectName:'instar',projectDir:stateDir}),telegramChatId:'-1001',pairing:null,
   verifyDashboardOwner:token=>token==='fixture-owner',dashboardPolicy:()=>({pin:'fixture-pin',generation:'11111111-1111-4111-8111-111111111111'}),forceFileKey:true,...options}));
  return app;
 };
 return{manager,stateDir,surface,close};
}

it('shows the list and the tree from the projects while the shared graph is closed, without a hint of a hidden chat',async()=>{
 let rests=false,treeState:'read'|'off'|'unreadable'='read';const {manager,stateDir,surface,close}=await notOpen(()=>rests);
 const note='3f6b0c52-7a1d-4e5e-9a55-0d7c2b9e4f10',topic=(topicId:number)=>({kind:'conversation' as const,platform:'telegram' as const,chatId:'-1001',topicId});
 const chatRows:Array<[string,string|null,string|null]>=[['telegram:9','Front desk',null],['telegram:21','Seed list','2026-12-01T10:00:00.000Z'],['telegram:42','Garden',null],['telegram:44','Garage','2026-12-01T09:00:00.000Z'],
  ['telegram:45','Surprise party','2026-12-01T11:00:00.000Z'],['telegram:46','Cake order',null],[`app:${note}`,'Shopping',null]];
 // 46 stands under the hidden 45; 47 stands in the tree, but only another machine lists it.
 const parents=new Map<string,string|null>([['telegram:21','telegram:42'],['telegram:45','telegram:42'],['telegram:46','telegram:45'],['telegram:47','telegram:42']]);
 const chatPlaces=new ChatMovePlaces({telegramChatId:()=>'-1001',rests:()=>manager.resting,holdsRecord:()=>manager.holdsRecord,chats:()=>chatRows.map(([key,title,lastActivity])=>({key,title,lastActivity})),
  tree:()=>treeState==='off'?'off':treeState==='unreadable'?null:{parents,projects:new Set(['telegram:42','telegram:45']),root:'telegram:9'}});
 const project=(id:string,title:string,telegramTopicId:string)=>({id,title,kind:'project',status:'active',telegramTopicId});
 try{
  const app=surface({chatPlaces,mayPresent:ref=>!(ref.kind==='conversation'&&ref.platform==='telegram'&&ref.topicId===45),registryProjects:()=>[project('garden','Garden plan','42'),project('party','Party plan','45')]});
  const get=(route:string)=>request(app).get(`/conversation-graph${route}`).set('X-Instar-Operator-Session','fixture-owner');
  const titles=(rows:Array<{title:string}>)=>rows.map(row=>row.title).sort();
  for(const route of ['/roots','/tree'])expect((await request(app).get(`/conversation-graph${route}`).set('Authorization','Bearer agent-token')).status).toBe(403);

  const all=await get('/roots?view=all');expect(all.status).toBe(200);
  expect(all.body).toMatchObject({basis:'chief-of-staff-tree',partial:true,partialReasons:[{reason:'graph-pending'}],nextCursor:null,capabilities:{ownerCorrections:true}});
  expect(titles(all.body.items)).toEqual(['Cake order','Front desk','Garage','Garden','Seed list','Shopping']);
  expect(all.body.ownGroupsLoading).toBeUndefined();
  const row=(title:string)=>all.body.items.find((item:{title:string})=>item.title===title);
  expect(row('Seed list')).toMatchObject({ref:topic(21),role:'worker',primaryPath:[{ref:topic(42),title:'Garden'}],source:{platform:'telegram',conversationId:21},sourceFreshness:'2026-12-01T10:00:00.000Z'});
  expect(row('Shopping')).toMatchObject({role:'unassigned',primaryPath:[],source:{platform:'app',conversationId:note}});
  expect(row('Cake order').primaryPath).toEqual([]);expect(row('Garden').visibleChildCount).toBe(2);
  expect(titles((await get('/roots?view=all&q=gar')).body.items)).toEqual(['Garage','Garden']);
  const overview=await get('/roots');expect([overview.body.items,overview.body.root.title]).toEqual([[],'Front desk']);
  expect([(await get('/roots?view=other')).status,(await get(`/roots?q=${'x'.repeat(201)}`)).status,(await get('/roots?view=all&cursor=nonsense')).status,(await get('/tree?cursor=nonsense')).status]).toEqual([400,400,409,409]);

  const tree=await get('/tree');expect(tree.status).toBe(200);
  expect(tree.body).toMatchObject({partial:true,projects:'known',placementComplete:true,nextCursor:null,items:[],root:{title:'Front desk'},sections:{groups:[]}});
  expect(tree.body.sections.projects).toHaveLength(1);
  expect(tree.body.sections.projects[0]).toMatchObject({ref:topic(42),project:{title:'Garden plan',conversationKey:'telegram:42'},childrenComplete:true,descendantConversationCount:2});
  expect(titles(tree.body.sections.projects[0].children)).toEqual(['Conversation','Seed list']);
  expect(titles(tree.body.sections.ungrouped)).toEqual(['Cake order','Garage','Shopping']);
  for(const answer of [all,overview,tree])expect(JSON.stringify(answer.body)).not.toMatch(/Surprise|Party plan|"topicId":45\b|telegram:45/);

  // Set to rest, the same list is the whole answer; nothing is said to be missing from it.
  rests=true;
  expect((await get('/tree')).body).toMatchObject({partial:false,partialReasons:[],replicationState:'current',placementComplete:true});
  expect((await get('/nodes/telegram:21')).body).toMatchObject({partial:false,node:{title:'Seed list'}});
  // A group the owner makes meanwhile is kept, and the answer says that the record rests and names no machine it waits for.
  const make=await request(app).post('/conversation-graph/changes').set('X-Instar-Operator-Session','fixture-owner').send({requestId:'group-made-at-rest',change:{kind:'create-effort',projectScope:[]}});
  expect([make.status,make.body.state,make.body.rests,make.body.waitingMachines]).toEqual([202,'recorded-local',true,[]]);
  const queued=path.join(stateDir,'state','conversation-graph-intake','queued-owner-intents');expect(fs.readdirSync(queued).length).toBeGreaterThan(0);
  expect((await get('/pending')).body.items).toMatchObject([{requestId:'group-made-at-rest',state:'recorded-local',rests:true,localIntent:{change:{kind:'create-effort'}}}]);
  // A machine that holds a record goes on as before, and says that the owner's own groups are still to come.
  const source=path.join(stateDir,'state','conversation-graph-source');fs.mkdirSync(source,{recursive:true});fs.writeFileSync(path.join(source,'held'),'');
  expect((await get('/roots?view=all')).body).toMatchObject({partial:true,ownGroupsLoading:true});
  const held=(await get('/pending')).body.items[0];expect(held.rests).toBeUndefined();expect(held.waitingMachines).toHaveLength(1);
  // Without a project list there is nothing to answer from.
  for(const state of ['off','unreadable'] as const){treeState=state;for(const route of ['/roots?view=all','/tree'])expect((await get(route)).body.code).toBe('conversation-graph-pending');}
 }finally{await close();}
});

it('shows a group of chats as a group, by its own title, to one who may see two of them, until the owner puts a chat elsewhere',async()=>{
 const {surface,close}=await notOpen(()=>true),{records,placements}=tree(),note='app:5e0b7c41-9d2a-4f36-8b17-c3a4d5e6f708';
 const topic=(topicId:number)=>({kind:'conversation' as const,platform:'telegram' as const,chatId:'-1001',topicId}),hidden=new Set<string>(),projects=new Set(['telegram:42']);
 const keyOf=(ref:NodeRef)=>ref.kind!=='conversation'?'':ref.platform==='telegram'?`telegram:${ref.topicId}`:ref.platform==='app'?`app:${ref.conversationKey}`:'';
 placements.connect({ownerChoices:async()=>new Set(),machinesWithout:()=>[],registryProjects:()=>projects,projectParents:()=>new Map(),mayShow:()=>true});
 const chatPlaces=new ChatMovePlaces({telegramChatId:()=>'-1001',rests:()=>true,
  chats:()=>[['telegram:21','Tide table'],['telegram:42','Garden'],['telegram:44','Garage'],[note,null]].map(([key,title])=>({key:key!,title,lastActivity:null})),
  tree:()=>({parents:new Map([...foldTreeState(records)].map(([key,node])=>[key,node.parentConversationKey])),projects,root:null,groups:foldChatGroups(records)})});
 try{
  const app=surface({chatPlaces,mayPresent:ref=>!hidden.has(keyOf(ref)),ownerPlaced:ownerPlacedInTree({placements:()=>placements,runtime:()=>null,telegramChatId:()=>'-1001',mayPresent:()=>true}),
   registryProjects:()=>[{id:'garden',title:'Garden plan',kind:'project',status:'active',telegramTopicId:'42'}]});
  const owner=(test:request.Test)=>test.set('X-Instar-Operator-Session','fixture-owner'),get=async(route:string)=>(await owner(request(app).get(`/conversation-graph${route}`))).body;
  const made=await placements.makeGroup({title:'Harbour walk',chats:['telegram:21',note]});if(!made.ok)throw new Error(made.reason);
  const group={kind:'effort',id:made.id},members=[{ref:topic(21),title:'Tide table'},{ref:{kind:'conversation',platform:'app',conversationKey:note.slice(4)},title:'Conversation'}];
  const byTitle=(rows:Array<{title:string}>)=>[...rows].sort((a,b)=>b.title.localeCompare(a.title));

  const overview=await get('/roots');expect(overview.items).toHaveLength(1);
  expect(overview.items[0]).toMatchObject({ref:group,title:'Harbour walk',kind:'effort',visibleChildCount:2});
  const inGroup=(await get('/roots?view=all')).items.filter((item:{primaryPath:unknown[]})=>item.primaryPath.length);
  expect(byTitle(inGroup)).toMatchObject(members.map(member=>({...member,role:'worker',primaryPath:[{ref:group,title:'Harbour walk'}]})));
  const whole=await get('/tree');
  expect(whole).toMatchObject({partial:false,placementComplete:true,projects:'known',sections:{groups:[{ref:group,title:'Harbour walk',kind:'effort',childrenComplete:true}],projects:[{project:{title:'Garden plan'}}],ungrouped:[{title:'Garage'}]}});
  expect(whole.sections.groups[0].project).toBeUndefined();expect(byTitle(whole.sections.groups[0].children)).toMatchObject(members);
  const page=await get(`/nodes/${whole.sections.groups[0].routeRef}`);
  expect(page).toMatchObject({node:{ref:group,title:'Harbour walk'},path:[]});expect(page.correction).toMatchObject({moveEligible:false,headerVersion:0});expect(byTitle(page.children.items)).toMatchObject(members);
  expect((await get('/nodes/telegram:21')).path).toEqual([{ref:group,title:'Harbour walk'}]);

  // Whoever may see only one of the two gets no group, no title and no count.
  hidden.add(note);
  for(const route of ['/roots','/roots?view=all','/tree','/nodes/telegram:21'])expect(JSON.stringify(await get(route))).not.toMatch(/Harbour|effort/);
  expect((await owner(request(app).get(`/conversation-graph/nodes/${whole.sections.groups[0].routeRef}`))).status).toBe(404);
  hidden.clear();expect((await get('/roots')).items).toHaveLength(1);

  // The owner's own choice wins: the chat stands under the project, and one chat alone is no group.
  const change={kind:'set-primary-placement',subject:topic(21),parent:topic(42),replacesPlacementEventIds:[]};
  expect((await owner(request(app).post('/conversation-graph/changes')).send({requestId:'owner-moves-one-member',change})).body.shownInProjects).toBe(true);
  expect((await get('/tree')).sections).toMatchObject({groups:[],projects:[{children:[{title:'Tide table'}]}]});
 }finally{await close();}
});

/** A machine where the shared graph rests, with invented chats, two projects and the project list behind the owner's page. */
async function atRest(){
 const made=await notOpen(()=>true),{records,placements,journal}=tree(),hidden=new Set<string>(),projects=new Set(['telegram:42','telegram:43']);
 const keyOf=(ref:NodeRef)=>ref.kind!=='conversation'?'':ref.platform==='telegram'?`telegram:${ref.topicId}`:ref.platform==='app'?`app:${ref.conversationKey}`:'',mayPresent=(ref:NodeRef)=>!hidden.has(keyOf(ref));
 const titles:Record<number,string>={9:'Front desk',21:'Tide table',42:'Garden',43:'Kitchen',44:'Garage',46:'Hallway'};let readable=true;
 placements.connect({ownerChoices:async()=>new Set(),machinesWithout:()=>[],registryProjects:()=>projects,projectParents:()=>new Map(),mayShow:chat=>!hidden.has(chat)});
 const chatPlaces=new ChatMovePlaces({telegramChatId:()=>'-1001',rests:()=>made.manager.resting,chats:()=>Object.entries(titles).map(([id,title])=>({key:`telegram:${id}`,title,lastActivity:null})),
  tree:()=>readable?{parents:new Map([...foldTreeState(records)].map(([key,node])=>[key,node.parentConversationKey])),projects,root:'telegram:9',groups:foldChatGroups(records)}:null});
 const common={chatPlaces,mayPresent,registryProjects:()=>[['garden','Garden','42'],['kitchen','Kitchen','43']].map(([id,title,telegramTopicId])=>({id,title,kind:'project',status:'active',telegramTopicId})),ownerPlaced:ownerPlacedInTree({placements:()=>placements,runtime:()=>null,telegramChatId:()=>'-1001',mayPresent:()=>true})};
 // `before`: as saves went until now, into a sealed file. `app`: straight into the project list.
 const before=made.surface(common),app=made.surface({...common,placements:()=>placements});
 const owner=(test:request.Test)=>test.set('X-Instar-Operator-Session','fixture-owner'),topic=(topicId:number)=>({kind:'conversation' as const,platform:'telegram' as const,chatId:'-1001',topicId});
 const get=async(route:string)=>(await owner(request(app).get(`/conversation-graph${route}`))).body,post=(route:string,body:object,to=app)=>owner(request(to).post(`/conversation-graph${route}`)).send(body);
 const change=(subject:number,parent:NodeRef|null)=>({kind:'set-primary-placement',subject:topic(subject),parent,replacesPlacementEventIds:[]});
 const move=(requestId:string,subject:number,parent:NodeRef|null,to=app)=>post('/changes',{requestId,change:change(subject,parent)},to);
 const path21=async()=>(await get('/nodes/telegram:21')).path.map((step:{title:string})=>step.title);
 const sealed=()=>{try{return fs.readdirSync(path.join(made.stateDir,'state','conversation-graph-intake','queued-owner-intents')).length;}catch{return 0;}};
 return{...made,app,before,records,placements,journal,hidden,projects,topic,get,post,change,move,path21,sealed,unreadable:(value:boolean)=>{readable=!value;}};
}

it('writes the owner move straight into the project list while the shared record rests, and Undo brings the exact earlier place back',async()=>{
 const f=await atRest(),{app,placements,records,topic,get,post,move,path21}=f;
 try{
  await placements.place('garden',[{chat:'telegram:21',parent:'telegram:42',kind:'project',basis:'content'}],false);
  const garden=topic(42),kitchen=topic(43),earlier=structuredClone([...foldTreeState(records).values()]),written=records.length;
  // Only the owner: an agent's own token opens none of it.
  for(const [route,body] of [['/changes',{requestId:'agent-moves-a-chat',change:f.change(21,kitchen)}],['/undo',{requestId:'agent-takes-it-back',undoToken:'owner-moves-tides'}]] as const)
   expect((await request(app).post(`/conversation-graph${route}`).set('Authorization','Bearer agent-token').send(body)).status).toBe(403);
  const first=await move('owner-moves-tides',21,kitchen);
  expect([first.status,first.body]).toMatchObject([200,{requestId:'owner-moves-tides',state:'committed',rests:true,waitingMachines:[],shownInProjects:true,undoToken:expect.any(String)}]);
  expect([await path21(),f.sealed(),(await get('/pending')).items]).toEqual([['Kitchen'],0,[]]);
  // Sent twice it is saved once; the same request for another place is refused.
  expect([(await move('owner-moves-tides',21,kitchen)).body.state,records.length]).toEqual(['committed',written+1]);
  expect((await move('owner-moves-tides',21,garden)).body).toEqual({code:'idempotency-conflict',requestState:'not-recorded'});
  expect((await get('/changes/owner-moves-tides')).state).toBe('committed');
  const back=await post('/undo',{requestId:'owner-takes-it-back',undoToken:first.body.undoToken});
  expect([back.status,back.body.state,back.body.requestId,back.body.undoToken]).toEqual([200,'committed','owner-takes-it-back',undefined]);
  expect([await path21(),[...foldTreeState(records).values()]]).toEqual([['Garden'],earlier]);
  expect((await get('/changes/owner-moves-tides')).state).toBe('canceled');
  // Something newer changed the place: the older move is not taken back over it.
  const older=await move('owner-moves-again',21,kitchen);expect((await move('owner-takes-it-out',21,null)).body.state).toBe('committed');
  const late=await post('/undo',{requestId:'owner-undoes-too-late',undoToken:older.body.undoToken});
  expect([late.status,late.body]).toEqual([409,{code:'undo-unavailable',requestState:'not-recorded'}]);expect(await path21()).toEqual([]);
  // Asked again at the save: a place or chat that is hidden by now, a list that cannot be read or written.
  f.hidden.add('telegram:43');expect([(await move('place-hidden-by-now',21,kitchen)).status,(await get('/changes/place-hidden-by-now')).code]).toEqual([404,'unknown-request']);
  f.hidden.clear();f.hidden.add('telegram:21');
  expect([(await move('chat-hidden-by-now',21,kitchen)).status,(await get('/changes/owner-takes-it-out')).code,(await post('/undo',{requestId:'undo-of-hidden-chat',undoToken:'owner-takes-it-out'})).status]).toEqual([404,'unknown-request',409]);
  f.hidden.clear();f.unreadable(true);expect((await move('list-not-readable',21,kitchen)).body.requestState).toBe('not-recorded');f.unreadable(false);
  f.journal.full=true;expect((await move('list-not-writable',21,kitchen)).body).toEqual({code:'conversation-graph-unavailable',requestState:'not-recorded'});f.journal.full=false;
  expect([(await move('list-not-writable',21,kitchen)).body.state,await path21()]).toEqual(['committed',['Kitchen']]);
  expect([(await move('project-stays-itself',42,kitchen)).body.reason,(await post('/undo',{requestId:'malformed-undo'})).status]).toEqual(['is-project',400]);
 }finally{await f.close();}
});

it('shows the owner a group they make at once, still empty, and takes chats into it and out of it',async()=>{
 const f=await atRest(),{placements,topic,get,post,move,path21}=f;
 try{
  const make=await post('/changes',{requestId:'owner-makes-a-group',change:{kind:'create-effort',projectScope:[]}});
  expect([make.status,make.body.state,make.body.effort?.kind,f.sealed()]).toEqual([200,'committed','effort',0]);
  const group=make.body.effort as NodeRef,page=`/nodes/${encodeRouteRef(group)}`,groups=async()=>(await get('/tree')).sections.groups.map((row:{title:string;visibleChildCount:number})=>[row.title,row.visibleChildCount]);
  expect((await post('/changes',{requestId:'owner-makes-a-group',change:{kind:'create-effort',projectScope:[]}})).body.effort).toEqual(group);
  expect(await groups()).toEqual([['New group',0]]);expect((await get('/roots')).items).toMatchObject([{ref:group,title:'New group',visibleChildCount:0}]);
  const fresh=await get(page);expect(fresh).toMatchObject({node:{title:'New group'},children:{items:[]},correction:{moveEligible:false,headerVersion:0}});
  const name={kind:'set-effort-title',effort:group,baseVersion:fresh.correction.headerVersion,title:'Boat trip'};
  expect((await post('/changes',{requestId:'owner-names-the-group',change:name})).body.state).toBe('committed');expect(await groups()).toEqual([['Boat trip',0]]);
  // It is offered as a place; one chat in it is shown, and it can be taken out again.
  expect((await get('/nodes/telegram:21/destinations')).items.map((item:{title:string;kind:string})=>[item.title,item.kind])).toEqual([['Boat trip','effort'],['Garden','conversation'],['Kitchen','conversation']]);
  expect((await post('/preview',f.change(21,group))).body.eligible).toBe(true);
  expect((await move('owner-fills-the-group',21,group)).body).toMatchObject({state:'committed',shownInProjects:true});
  expect([await path21(),await groups()]).toEqual([['Boat trip'],[['Boat trip',1]]]);
  const out=await move('owner-empties-the-group',21,null);expect([await path21(),await groups()]).toEqual([[],[['Boat trip',0]]]);
  await post('/undo',{requestId:'back-into-the-group',undoToken:out.body.undoToken});expect(await path21()).toEqual(['Boat trip']);
  // A project stays a project, and a group nobody made is not there.
  expect([(await move('project-into-a-group',42,group)).body.reason,(await move('group-nobody-made',44,{kind:'effort',id:'0d5f0f2e-6b1c-4a77-9f63-2f4f6a1b7c80'})).status]).toEqual(['is-project',404]);
  // A group made of a place holds its chats under that chat: another can join, the chat itself cannot leave.
  const place=await placements.makeGroup({title:'Old garage',place:'telegram:44'});if(!place.ok)throw new Error(place.reason);
  await placements.place('garage',[{chat:'telegram:47',parent:'telegram:44',kind:'helper',basis:'content'}],false);
  const garage:NodeRef={kind:'effort',id:place.id};expect((await move('into-the-place-group',46,garage)).body.state).toBe('committed');
  expect((await get('/tree')).sections.groups.find((row:{title:string})=>row.title==='Old garage').visibleChildCount).toBe(3);
  expect([(await move('place-leaves-its-group',44,null)).body.reason,(await move('place-into-other-group',44,group)).body.reason]).toEqual(['holds-group','holds-group']);
  // Is that chat a project again, the project is shown and the group waits.
  f.projects.add('telegram:44');expect(await groups()).toEqual([['Boat trip',1]]);f.projects.delete('telegram:44');
  // A hidden chat in the group leaves no trace; whoever may not see the place sees nothing of its group.
  f.hidden.add('telegram:21');expect(await groups()).toEqual(expect.arrayContaining([['Boat trip',0]]));
  f.hidden.add('telegram:44');expect(JSON.stringify([await get('/tree'),await get('/nodes/telegram:46/destinations')])).not.toMatch(/Old garage|Tide table/);
  expect((await move('into-a-hidden-group',46,garage)).status).toBe(404);
 }finally{await f.close();}
});

it('shows a title the agent wrote, with a chat the owner put in, only while two chats are seen or none is hidden; the owner title stands',async()=>{
 const f=await atRest(),{placements,hidden,get,post,move}=f,elsewhere='app:5e0b7c41-9d2a-4f36-8b17-c3a4d5e6f708';
 try{
  // One of its chats is in no list of this machine: not to be shown here, but hidden from nobody.
  const made=await placements.makeGroup({title:'Harbour walk',chats:['telegram:44','telegram:46',elsewhere]});if(!made.ok)throw new Error(made.reason);
  const group:NodeRef={kind:'effort',id:made.id},page=`/nodes/${encodeRouteRef(group)}`,named=()=>placements.groups()!.map(row=>row.title);
  const groups=async()=>(await get('/tree')).sections.groups.map((row:{title:string;visibleChildCount:number})=>[row.title,row.visibleChildCount]);
  expect((await move('owner-adds-a-chat',21,group)).body.state).toBe('committed');expect(await groups()).toEqual([['Harbour walk',3]]);
  await move('owner-takes-one-out',44,null);expect(await groups()).toEqual([['Harbour walk',2]]);
  hidden.add('telegram:46');for(const route of ['/roots','/roots?view=all','/tree','/nodes/telegram:21','/nodes/telegram:44/destinations'])expect(JSON.stringify(await get(route))).not.toMatch(/Harbour|effort/);
  expect((await request(f.app).get(`/conversation-graph${page}`).set('X-Instar-Operator-Session','fixture-owner')).status).toBe(404);hidden.clear();
  await move('owner-takes-another-out',46,null);expect([await groups(),named()]).toEqual([[['Harbour walk',1]],['Harbour walk']]);
  // A chat of the agent's list that stands under a project by now is not in the group; hidden, it still keeps the title back.
  f.projects.add(elsewhere);hidden.add(elsewhere);expect([await groups(),named()]).toEqual([[],['']]);f.projects.delete(elsewhere);hidden.clear();
  hidden.add('telegram:21');expect([await groups(),named()]).toEqual([[],['']]);hidden.clear();
  const title={kind:'set-effort-title',effort:group,baseVersion:(await get(page)).correction.headerVersion,title:'Boat trip'};
  expect((await post('/changes',{requestId:'owner-names-it',change:title})).body.state).toBe('committed');
  hidden.add('telegram:21');expect([await groups(),named()]).toEqual([[['Boat trip',0]],['Boat trip']]);
 }finally{await f.close();}
});

it('says where the chats of a group will be, removes the group for the owner only, and Undo brings it back',async()=>{
 const f=await atRest(),{app,placements,hidden,topic,get,post,move}=f;
 try{
  const list=await placements.makeGroup({title:'Harbour walk',chats:['telegram:44','telegram:46']}),place=await placements.makeGroup({title:'Tides',place:'telegram:21'});if(!list.ok||!place.ok)throw new Error('no group');
  await placements.place('tides',[{chat:'telegram:47',parent:'telegram:21',kind:'helper',basis:'content'},{chat:'telegram:48',parent:'telegram:47',kind:'helper',basis:'content'}],false);
  const walk:NodeRef={kind:'effort',id:list.id},tides:NodeRef={kind:'effort',id:place.id},page=(ref:NodeRef)=>get(`/nodes/${encodeRouteRef(ref)}`),leaves=async(ref:NodeRef)=>(await page(ref)).correction.removal?.chats;
  const groups=async()=>(await get('/tree')).sections.groups.map((row:{title:string;visibleChildCount:number})=>[row.title,row.visibleChildCount]).sort();
  const remove=(requestId:string,effort:NodeRef)=>post('/changes',{requestId,change:{kind:'remove-effort',effort}});
  // Named before the tap, from this viewer's own list; a hidden chat is not counted and not hinted at.
  expect([await leaves(walk),await leaves(tides)]).toEqual([[{under:null,count:2}],[{under:null,count:1},{under:'Tide table',count:2}]]);
  hidden.add('telegram:48');expect(await leaves(tides)).toEqual([{under:null,count:1},{under:'Tide table',count:1}]);hidden.clear();
  // Only the owner; a chat, a project, a group nobody made and one that is hidden answer like nothing.
  expect((await request(app).post('/conversation-graph/changes').set('Authorization','Bearer agent-token').send({requestId:'agent-removes-it',change:{kind:'remove-effort',effort:walk}})).status).toBe(403);
  expect((await remove('owner-removes-a-project',topic(42))).status).toBe(400);
  const nobody=await remove('group-nobody-made',{kind:'effort',id:'0d5f0f2e-6b1c-4a77-9f63-2f4f6a1b7c80'});hidden.add('telegram:44');
  const unseen=await remove('group-not-seen',walk);expect([unseen.status,unseen.body]).toEqual([404,nobody.body]);hidden.clear();
  f.projects.add('telegram:21');expect((await remove('group-that-is-a-project',tides)).status).toBe(404);f.projects.delete('telegram:21');
  // Gone at once, saved once; its chats stay where they are.
  const before=await groups(),written=f.records.length,gone=await remove('owner-removes-it',walk);
  expect([gone.status,gone.body.state,gone.body.undoToken,gone.body.effort]).toEqual([200,'committed','owner-removes-it',undefined]);
  expect([(await remove('owner-removes-it',walk)).body.state,(await get('/changes/owner-removes-it')).state,f.records.length]).toEqual(['committed','committed',written+1]);
  expect((await remove('owner-removes-it',tides)).body.code).toBe('idempotency-conflict');
  expect([await groups(),(await get('/nodes/telegram:44')).path]).toEqual([[['Tides',3]],[]]);
  expect((await post('/undo',{requestId:'owner-wants-it-back',undoToken:'owner-removes-it'})).body.state).toBe('committed');
  expect([await groups(),(await get('/changes/owner-removes-it')).state]).toEqual([before,'canceled']);
  // Not over something newer: one of its chats stands in another group by now.
  await remove('owner-removes-it-again',walk);expect((await placements.makeGroup({title:'Errands',chats:['telegram:44','telegram:50']})).ok).toBe(true);
  const late=await post('/undo',{requestId:'owner-undoes-too-late',undoToken:'owner-removes-it-again'});expect([late.status,late.body.code]).toEqual([409,'undo-unavailable']);
  expect((await move('chats-go-on-moving',46,topic(42))).body.state).toBe('committed');
  // Where the shared record does not rest, there is no such change: nothing is saved.
  const sealed=f.sealed(),refused=await post('/changes',{requestId:'before-the-rest',change:{kind:'remove-effort',effort:tides}},f.before);expect([refused.status,f.sealed()]).toEqual([400,sealed]);
 }finally{await f.close();}
});

it('keeps a move that was saved as a sealed file before: it stands, can be taken back, and is not made twice',async()=>{
 const f=await atRest(),{topic,get,post,move,path21,before,records}=f;
 try{
  expect((await move('sealed-before-the-change',21,topic(42),before)).body.state).toBe('recorded-local');expect(f.sealed()).toBeGreaterThan(0);
  expect(await path21()).toEqual(['Garden']);
  const listed=async()=>(await get('/pending')).items as Array<{requestId:string;operationKey:string;shownInProjects?:boolean}>;
  expect(await listed()).toMatchObject([{requestId:'sealed-before-the-change',shownInProjects:true}]);
  const written=records.length;expect([(await move('sealed-before-the-change',21,topic(42))).body.state,records.length]).toEqual(['committed',written]);
  // A newer move replaces it; the old one is then neither listed nor in the way, and is back once the newer is undone.
  const newer=await move('newer-than-the-sealed',21,topic(43));expect([await path21(),await listed()]).toEqual([['Kitchen'],[]]);
  await post('/undo',{requestId:'back-to-the-sealed',undoToken:newer.body.undoToken});expect([await path21(),(await listed()).length]).toEqual([['Garden'],1]);
  const cancel=await post(`/changes/${encodeURIComponent((await listed())[0].operationKey)}/cancel`,{});
  expect([cancel.body.state,await path21(),await listed()]).toEqual(['canceled-local',[],[]]);
 }finally{await f.close();}
});

it('shows a group also where this machine lists none of its chats, and never one whose place may not be seen',()=>{
 const hidden=new Set<number>(),group=(id:string,title:string,chats:string[]|null,place:string|null)=>({id:`${id}a1c9e52-3b4d-4f6a-8c0e-1d2f3a4b5c6d`,title,chats,place});
 const chatPlaces=new ChatMovePlaces({telegramChatId:()=>'-1001',rests:()=>true,chats:()=>[{key:'telegram:44',title:'Garage',lastActivity:null}],
  tree:()=>({parents:new Map([['telegram:71','telegram:70'],['telegram:72','telegram:70']]),projects:new Set(),root:null,groups:[group('7','Harbour walk',['telegram:61','telegram:62'],null),group('8','Old garden',null,'telegram:70')]})});
 const viewer={principalKey:'owner:echo',grantVersion:'g1',mayView:(ref:NodeRef)=>!(ref.kind==='conversation'&&ref.platform==='telegram'&&hidden.has(ref.topicId)),hasFullCorrectionScope:()=>true};
 type Row={title:string;visibleChildCount:number};
 const read=()=>[chatPlaces.roots(viewer,{view:'overview',q:null,cursor:null})!.body.items,(chatPlaces.tree(viewer,{cursor:null,projects:[]})!.body.sections as {groups:Row[]}).groups]
  .map(rows=>(rows as Row[]).map(row=>[row.title,row.visibleChildCount]).sort());
 const walk=['Harbour walk',2],garden=['Old garden',3];
 expect(read()).toEqual([[walk,garden],[walk,garden]]);
 hidden.add(72);expect(read()).toEqual([[walk,['Old garden',2]],[walk,['Old garden',2]]]);
 // Two chats under the place may be seen, the place itself not: no group and no title.
 hidden.clear();hidden.add(70);expect(read()).toEqual([[walk],[walk]]);
 for(const answer of [chatPlaces.roots(viewer,{view:'all',q:null,cursor:null}),chatPlaces.tree(viewer,{cursor:null,projects:[]})])expect(JSON.stringify(answer)).not.toContain('Old garden');
});

it('reads a long list page by page without losing or repeating a chat',()=>{
 const chatPlaces=new ChatMovePlaces({telegramChatId:()=>'-1001',tree:()=>({parents:new Map(),projects:new Set(),root:null}),
  chats:()=>Array.from({length:120},(_,n)=>({key:`telegram:${n+100}`,title:`Chat ${n+100}`,lastActivity:null}))});
 const viewer={principalKey:'owner:echo',grantVersion:'g1',mayView:()=>true,hasFullCorrectionScope:()=>true},seen:string[]=[];
 let cursor:string|null=null,pages=0;
 do{
  const answer=chatPlaces.roots(viewer,{view:'all',q:null,cursor})!;expect(answer.status).toBe(200);
  const body=answer.body as {items:Array<{title:string}>;nextCursor:string|null};
  seen.push(...body.items.map(item=>item.title));cursor=body.nextCursor;pages++;
 }while(cursor&&pages<10);
 expect([pages,seen.length,new Set(seen).size]).toEqual([3,120,120]);
});

it('rests only when it is set to and this machine holds no record: then nothing opens the graph or asks for it',async()=>{
 let rests=false;const {manager,stateDir,close}=await notOpen(()=>rests),source=path.join(stateDir,'state','conversation-graph-source');
 const inside=manager as unknown as {native:unknown;publication():unknown;recovery(value:unknown):unknown;pin(...args:unknown[]):unknown;compose(value:unknown):Promise<void>};
 const publication=vi.spyOn(inside,'publication').mockReturnValue(null),pin=vi.spyOn(inside,'pin').mockImplementation(()=>{throw new Error('opened');});
 vi.spyOn(inside,'recovery').mockReturnValue(null);
 const owner={principalKey:'owner:echo',authenticationMethod:'owner-dashboard' as const,requestId:'resting-fixture-request',isCurrent:()=>true},native=inside.native;
 try{
  // As always: the owner step is tried, and fails here because the second machine keeps the graph closed.
  expect(manager.resting).toBe(false);await expect(manager.ensureOwner(owner)).rejects.toThrow('graph-default-native-fleet-unavailable');
  rests=true;
  expect(manager.resting).toBe(true);await expect(manager.ensureOwner(owner)).rejects.toThrow('graph-record-resting');
  fs.mkdirSync(source,{recursive:true});expect(manager.resting).toBe(true);
  inside.native={};vi.useFakeTimers({toFake:['setInterval','clearInterval']});manager.start();
  publication.mockClear();await vi.advanceTimersByTimeAsync(30_000);expect(publication).not.toHaveBeenCalled();
  await inside.compose({});expect(pin).not.toHaveBeenCalled();
  // A record on this machine wins over the setting.
  fs.writeFileSync(path.join(source,'held-record.json'),'{}');expect(manager.resting).toBe(false);
  await vi.advanceTimersByTimeAsync(10_000);expect(publication).toHaveBeenCalled();
  await expect(inside.compose({})).rejects.toThrow('opened');
 }finally{vi.useRealTimers();inside.native=native;vi.restoreAllMocks();await close();}
});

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
 for(const route of ['roots?view=all','tree'])expect((await owner(request(on).get(`/conversation-graph/${route}`))).body).toMatchObject({basis:'chief-of-staff-tree',partial:true});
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
 expect((await owner(request(on).get(node))).body.basis).toBeUndefined(); // it holds no chat 21, and says so itself
 for(const route of ['/conversation-graph/roots?view=all','/conversation-graph/tree']){const own=await owner(request(on).get(route));expect([own.status,own.body.basis]).toEqual([200,undefined]);}
});
