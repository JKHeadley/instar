/** Real signed Team HTTP wiring under a provisioned single-host seal.
 * Device keys and runtime receipts are synthetic: no native model, sandbox or handset proof. */
import { afterEach, beforeAll, afterAll, describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { MultiMachineCoordinator } from '../../src/core/MultiMachineCoordinator.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SingleInstanceLock } from '../../src/core/SingleInstanceLock.js';
import { PairingSessionStore } from '../../src/core/PairingSessionStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { loadMachineSigner, identityKeyLookup } from '../../src/core/AppRecordSignatures.js';
import { MobileDeviceKeyLedger } from '../../src/core/MobileDeviceKeyLedger.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import { AppConversationService } from '../../src/core/AppConversationService.js';
import { ConversationRegistry } from '../../src/core/ConversationRegistry.js';
import { ConversationListPinStore } from '../../src/core/ConversationListPins.js';
import { createConversationBindAuth } from '../../src/core/conversationBindToken.js';
import { writeCodexMemoryPrivateJson } from '../../src/core/codexMemoryRuntime.js';
import { sealCodexSingleHostCustody, readCodexSingleHostCustodySnapshot, CODEX_SINGLE_HOST_SEAL } from '../../src/core/codexSingleHostCustody.js';
import { writeConfigAtomic } from '../../src/core/sessionPoolPairActivation.js';
import { MemoryPrivacy, audienceKey } from '../../src/users/MemoryPrivacy.js';
import { placeForEntry } from '../../src/users/TeamConfinement.js';
import { MobilePairingService, deviceAuthenticator } from '../../src/server/mobilePairingRoutes.js';
import { markApproverForTest } from '../../src/server/mobileApprover.js';
import { createTeamRouter } from '../../src/server/teamRoutes.js';
import { createMobileConversationRouter } from '../../src/server/mobileConversationRoutes.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { captureScopedAppReplyAuthority } from '../../src/server/scopedAppReplyAuthority.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import type { Session } from '../../src/core/types.js';

const HOST = 'sealed-team.example.dev';
const cleanup: Array<() => void | Promise<void>> = [];
beforeAll(() => { ProcessIntegrity.reset(); ProcessIntegrity.initialize('1.3.0', null); });
afterAll(() => ProcessIntegrity.reset());
afterEach(async () => { for (const close of cleanup.splice(0).reverse()) await close(); });

async function setup() {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'sealed-team-http-')));
  cleanup.push(() => SafeFsExecutor.safeRmSync(base,{recursive:true,force:true,operation:'codex-single-host-team.cleanup'}));
  const stateDir = path.join(base,'.instar'); fs.mkdirSync(stateDir,{mode:0o700});
  const manager = new MachineIdentityManager(stateDir,{detectFriendlyName:()=>'Synthetic host'});
  const identity = await manager.generateIdentity({name:'Synthetic host',role:'awake'});
  const config = {
    projectName:'sealed-team', projectDir:base,stateDir,port:0,authToken:'synthetic-owner-only',developmentAgent:true,
    sessions:{},scheduler:{},updates:{autoApply:false},threadline:{ownerName:'Owner'},
    memoryPrivacy:{enabled:true,codexSingleHostCustody:{provision:true,requestId:'sealed-team-fixture-request-1234'}},
    multiMachine:{enabled:false,autoFailover:false,sessionPool:{enabled:false}},
    mobilePairing:{multiRoute:{enabled:false}},
    tunnel:{enabled:true,type:'named',token:'synthetic-only',hostname:HOST},
  };
  fs.writeFileSync(path.join(stateDir,'config.json'),JSON.stringify(config),{mode:0o600});
  const lock = new SingleInstanceLock({stateDir,env:{}});
  expect((await lock.acquire()).acquired).toBe(true); cleanup.push(()=>lock.release());
  const authority = () => ({stateDir,config,instanceLock:lock});
  // Real fresh-state inventory: no prior canonical queue or scoped session is silently ignored.
  expect(fs.readdirSync(path.join(stateDir,'state')).some(name=>name.startsWith('pending-inbound'))).toBe(false);
  const admission = sealCodexSingleHostCustody(authority());
  const snapshot = () => readCodexSingleHostCustodySnapshot(authority());
  const coordinator = new MultiMachineCoordinator(new StateManager(stateDir),{
    stateDir,multiMachine:config.multiMachine as never,singleHostCustodySnapshot:snapshot,
  });
  cleanup.push(()=>coordinator.stop());
  expect(coordinator.start()).toBe('awake');
  expect(coordinator.enabled).toBe(false);
  expect(coordinator.identity?.machineId).toBe(identity.machineId);
  const signer = loadMachineSigner(stateDir)!;
  expect(signer.machineId()).toBe(admission.machineId);
  expect(signer.sign('synthetic signed Team initialization').sig).toBeTruthy();
  const pairing = new MobilePairingService({config,stateDir,selfMachineId:identity.machineId,
    holdsLease:()=>lock.revalidate()&&coordinator.role==='awake',
    teamGate:()=>snapshot()?'ok':'memory-privacy-required',
    ownerDM:async()=>1,telegramOwnerId:()=>777,
    tunnel:()=>({lifecycleState:{lastState:'active',activeProvider:'cloudflare-named'}}),
  } as never);
  cleanup.push(()=>pairing.stop()); pairing.nativeOn=true;
  pairing.keyLedger=new MobileDeviceKeyLedger({stateDir,signer,keyLookup:identityKeyLookup(stateDir)});
  const registry=new ConversationRegistry({stateDir,machineId:()=>identity.machineId,isRecordingEnabled:()=>true});
  const appService=new AppConversationService({stateDir,machineId:()=>identity.machineId,registry,
    requests:pairing.chatRequests()!,holdsLease:()=>lock.revalidate(),ownerName:()=> 'Owner',killSession:()=>true,dispatch:()=>null});
  cleanup.push(()=>registry.close());cleanup.push(()=>appService.stop());
  pairing.useAppConversationStore(appService.store);
  const privacy=new MemoryPrivacy({stateDir,instarRoot:base,agentId:'sealed-team',
    config:()=>({enabled:true,ownerUserId:'owner'}),users:()=>[
      {id:'owner',name:'Owner',channels:[],permissions:[]},{id:'member',name:'Member',channels:[],permissions:[]},
    ],reachable:()=>({})});
  privacy.observeSender('user:member');
  const running: Session[]=[];
  const bindAuth=createConversationBindAuth(stateDir);
  const eligible=(session:Session)=>{
    const fresh=snapshot();
    return !!fresh && fresh.machineId===coordinator.identity?.machineId
      && fresh.generation===session.memoryCustodyGeneration && lock.revalidate() && coordinator.role==='awake';
  };
  // These are synthetic HTTP liveness receipts, not proof of a native process or confinement.
  const sessionManager={listRunningSessions:()=>running,isSessionAlive:(name:string)=>running.some(s=>s.tmuxSession===name),
    getSession:(id:string)=>running.find(s=>s.id===id)??null,killSession:()=>true,captureOutput:()=>''};
  const ctx={config,startTime:new Date(),scheduler:null,meshSelfId:identity.machineId,mobilePairingService:pairing,
    sessionManager,state:{getJobState:()=>null,getSession:sessionManager.getSession,queryEvents:()=>[],listSessions:()=>running,get:()=>undefined},
    appConversations:appService,conversationRegistry:registry,conversationBindAuth:bindAuth,
    sentinel:{decideInboundDisposition:async()=>({disposition:'route-through',category:'normal'})},
  } as unknown as RouteContext;
  const app=express();
  app.use(express.json({verify:(req,_res,bytes)=>{(req as unknown as {rawBody:Buffer}).rawBody=bytes;}}));
  app.use(authMiddleware(()=>config.authToken,config.projectName,undefined,deviceAuthenticator(pairing),
    token=>privacy.sessionForToken(token),session=>privacy.noteSessionReply(session.sessionId),undefined,undefined,
    (token,original)=>captureScopedAppReplyAuthority({privacy,session:sessionManager.getSession,
      alive:sessionManager.isSessionAlive,eligible,pairing:()=>pairing,app:()=>appService},token,original)));
  app.use(createTeamRouter(pairing,{signer:()=>signer,applyConversationChange:async(_ref,commit)=>commit(),
    isSystemTopic:()=>false,isJobTopic:()=>false,ownerProfile:()=>({userId:'owner',several:false,links:{}}),
    logsDir:path.join(stateDir,'logs'),stateDir,conversationTitle:()=>null,
    restoreRefs:()=>({teamRefs:[],allRefs:()=>[]}),requireMemoryPrivacy:()=>privacy.enabled&&snapshot()!==null}));
  app.use(createRoutes(ctx));
  app.use(createMobileConversationRouter({config:config as never,pairing,service:appService,machineId:()=>identity.machineId,
    listPins:new ConversationListPinStore({stateDir}),telegramTopics:()=>[],
    sentinel:ctx.sentinel as never}));
  const phone=(person?:{userId:string;role:'team'})=>{
    const dev=makeDevice();const pending=pairing.devices.createPending({deviceName:'Synthetic HTTP device',label:null,publicKey:dev.publicKey,host:HOST,...person});
    if(!pending.ok)throw new Error('synthetic device setup refused');
    pairing.devices.applyConfirm(pending.device.id,{ok:true});
    pairing.keyLedger!.recordActivation(pairing.devices.get(pending.device.id)!,'telegram-dm',new Date(Date.now()-60000).toISOString());
    markApproverForTest(pairing,pending.device.id,makeDevice().publicKey);
    return {dev,id:pending.device.id};
  };
  let tick=0;
  const send=(p:ReturnType<typeof phone>,method:'GET'|'POST',url:string,body?:unknown)=>{
    const raw=body===undefined?undefined:Buffer.from(JSON.stringify(body)),time=String(Date.now()+tick++);
    const signature=p.dev.sign(canonicalString(p.id,HOST,method,url,time,raw));
    const response=(method==='GET'?request(app).get(url):request(app).post(url).set('Content-Type','application/json'))
      .set('X-Instar-Device',p.id).set('X-Instar-Device-Time',time).set('X-Instar-Device-Sig',signature);
    return raw?response.send(raw.toString()):response;
  };
  return {base,stateDir,config,authority,snapshot,admission,coordinator,manager,pairing,appService,registry,privacy,running,bindAuth,app,phone,send};
}

async function shared() {
  const f=await setup(),owner=f.phone();
  const key=crypto.randomUUID(),other=crypto.randomUUID();
  f.appService.applyCreate(owner.id,crypto.randomUUID(),key,'Shared fixture');
  f.appService.applyCreate(owner.id,crypto.randomUUID(),other,'Unshared secret fixture');
  const invited=await f.send(owner,'POST','/mobile/team/invites',{events:[
    {type:'team-on'},{type:'owner-pin',personKey:'owner'},
    {type:'person-add',personKey:'member',name:'Member',role:'member'},
    {type:'grant',personKey:'member',ref:key,access:'use'},
  ]});
  expect(invited.status).toBe(200);
  expect(f.pairing.teamStanding('member')).not.toBeNull();
  expect(f.pairing.teamMayDeliver('member',key)).toBe(true);
  const member=f.phone({userId:'member',role:'team'});
  const entry=f.pairing.teamLog()!.readConfined()!.find(e=>e.ref===key)!;
  const audience=f.privacy.audienceFor(placeForEntry(entry));
  const root=path.join(f.base,'synthetic-runtime'),work=path.join(root,'work'),home=path.join(root,'.settings','codex-memory-http-fixture');
  fs.mkdirSync(work,{recursive:true,mode:0o700});fs.mkdirSync(home,{recursive:true,mode:0o700});
  fs.writeFileSync(path.join(home,'config.toml'),'# synthetic HTTP runtime receipt only',{mode:0o600});
  const session={id:'synthetic-member-session',name:'Synthetic HTTP member',tmuxSession:'synthetic-member-session',status:'running',
    startedAt:new Date().toISOString(),framework:'codex-cli',memoryRuntime:'codex-rpc-v1',memoryScopeDir:work,
    memorySettingsPath:path.join(home,'config.toml'),memoryAudience:audienceKey(audience),
    memoryCustodyGeneration:f.admission.generation,memoryPlaceInput:{memoryPlaceKey:`app:${key}`}} as Session;
  f.running.push(session);
  writeCodexMemoryPrivateJson(path.join(home,'runtime-state.json'),{sessionId:session.id,runtimeId:'synthetic-runtime-id',threadId:'synthetic-thread-id',state:'ready',heartbeatAt:Date.now()},true);
  const alias=f.registry.appAliasFor(key)!;f.appService.channels.register(String(alias),session.tmuxSession);
  const token=f.privacy.issueSessionToken(session.id,audience,`app:${key}`),bind=f.bindAuth.mint(session.tmuxSession,[alias]);
  const post=()=>request(f.app).post('/app/session-reply').set('Authorization',`Bearer ${token}`)
    .set('X-Instar-Bind-Token',bind).set('X-Instar-DeliveryId',crypto.randomUUID()).send({conversationId:alias,text:'Synthetic shared reply.'});
  const replies=()=>f.appService.store.browseMessages(key,null,100).messages.filter(m=>m.role==='agent');
  return {...f,owner,member,key,other,session,post,replies};
}

describe('sealed single-host genuine signer and Team HTTP reachability',()=>{
  it('starts the actual coordinator locally, invites a member through signed HTTP and serves only the shared conversation',async()=>{
    const f=await shared();
    expect(f.snapshot()).toEqual(f.admission);
    expect((await f.send(f.member,'GET',`/mobile/chat/app/${f.key}/messages`)).status).toBe(200);
    expect((await f.send(f.member,'GET',`/mobile/chat/app/${f.other}/messages`)).status).toBe(404);
    expect((await f.post()).status).toBe(200);expect(f.replies()).toHaveLength(1);
    expect(f.snapshot()).toEqual(f.admission);
    expect(()=>sealCodexSingleHostCustody(f.authority())).toThrow();
  });

  it('refuses peer, pool and unknown registry transitions before their durable files change',async()=>{
    const f=await shared(),registryBefore=fs.readFileSync(f.manager.registryPath),configBefore=fs.readFileSync(path.join(f.stateDir,'config.json'));
    expect(()=>f.manager.storeRemoteIdentity({...f.manager.loadIdentity(),machineId:'m_'+'c'.repeat(32)})).toThrow();
    expect(()=>new PairingSessionStore(f.stateDir).save({code:'synthetic-only',createdAt:Date.now(),failedAttempts:0,maxAttempts:3,expiryMs:1000,consumed:false})).toThrow();
    const changed=structuredClone(f.config);changed.multiMachine.sessionPool.enabled=true;
    expect(()=>writeConfigAtomic(path.join(f.stateDir,'config.json'),changed)).toThrow();
    const registry=f.manager.loadRegistry() as unknown as Record<string,unknown>;registry.unknownAuthority=true;
    expect(()=>f.manager.saveRegistry(registry as never)).toThrow();
    expect(fs.readFileSync(f.manager.registryPath)).toEqual(registryBefore);
    expect(fs.readFileSync(path.join(f.stateDir,'config.json'))).toEqual(configBefore);
    expect(fs.existsSync(path.join(f.stateDir,'machine/pairing-session.json'))).toBe(false);
    expect((await f.post()).status).toBe(200);
  });

  it.each(['session-generation','configuration','seal-generation','instance-lock'] as const)('withdraws native HTTP reply authority after %s changes',async change=>{
    const f=await shared();expect((await f.post()).status).toBe(200);const before=f.replies().length;
    if(change==='session-generation')f.session.memoryCustodyGeneration='d'.repeat(64);
    else if(change==='configuration')f.config.multiMachine.autoFailover=true;
    else if(change==='instance-lock')f.authority().instanceLock.release();
    else{
      const file=path.join(f.stateDir,CODEX_SINGLE_HOST_SEAL),seal=JSON.parse(fs.readFileSync(file,'utf8'));
      seal.generation='e'.repeat(64);fs.writeFileSync(file,JSON.stringify(seal),{mode:0o600});
    }
    expect((await f.post()).status).toBe(403);expect(f.replies()).toHaveLength(before);
  });
});
