/** Owner-authenticated lazy composition; release gating remains outside storage. */
import crypto from 'node:crypto';
import {Router,type Request,type Response} from 'express';
import {verifiedEntityName} from '../messaging/shared/channelIdentity.js';
import {SecretStore} from '../core/SecretStore.js';
import {canonicalHash,exactFields} from '../core/GraphWitnessTypes.js';
import {parseGraphOwnerChange} from '../core/ConversationGraphOwnerIntent.js';
import type {GraphQueuedIntentView} from '../core/ConversationGraphQueuedIntent.js';
import {ConversationGraphOwnerGrantStore} from './ConversationGraphOwnerGrant.js';
import {createConversationGraphOwnerAdmission} from './ConversationGraphOwnerAdmission.js';
import type {GraphViewer} from '../core/conversationGraphRead.js';
import type {ConversationGraphDefault} from './ConversationGraphDefault.js';
import {createConversationGraphSurface,createConversationGraphOffRouter,surfaceTreeProjects,CONVERSATION_GRAPH_PATH} from './ConversationGraphSurface.js';
import {readTreeProjects} from './conversationGraphRoutes.js';
import {decodeRouteRef} from '../core/conversationGraph.js';
import {earlierMovePending,takeBackPlaced} from './ConversationGraphOwnerChanges.js';
import {OwnerPlacesAtRest,parseRemoveGroup} from './ownerPlacesAtRest.js';
import {holdsSealedChanges} from './chatPlacementServer.js';
import type {ChatPlacements} from '../core/ChatPlacements.js';
import {createConversationGraphViewerResolver} from './conversationGraphViewer.js';
import {ConversationGraphMemberLossSurface} from './ConversationGraphMemberLossSurface.js';
import type {ConversationGraphReplicationRuntime} from './ConversationGraphReplicationRuntime.js';
export function createConversationGraphDefaultSurface(options:Omit<Parameters<typeof createConversationGraphSurface>[0],'agentId'|'runtime'|'identity'> & {manager:ConversationGraphDefault;
 /** The project list, for the owner's own changes while the shared graph rests. */
 placements?():ChatPlacements|null;onRuntime?(runtime:ConversationGraphReplicationRuntime):void;readOwnerWaitMs?:number;writeOwnerWaitMs?:number}):Router{
 if(options.readEnabled!==true)return createConversationGraphOffRouter();const router=Router();
 const resolveViewer=createConversationGraphViewerResolver({...options,agentId:options.manager.agentId});let mounted:Router|null=null,mountedRuntime:ConversationGraphReplicationRuntime|null=null;
 const grants=options.dashboardPolicy?new ConversationGraphOwnerGrantStore({stateDir:options.stateDir,agentId:options.manager.agentId,secrets:new SecretStore({stateDir:options.stateDir,forceFileKey:options.forceFileKey}),dashboardPolicy:options.dashboardPolicy}):null;
 const memberLoss=grants&&options.correctionsEnabled===true?new ConversationGraphMemberLossSurface({manager:options.manager,stateDir:options.stateDir,forceFileKey:options.forceFileKey,grants,pairing:options.pairing??null,verifyDashboardOwner:options.verifyDashboardOwner??(()=>false),initializeDashboardPolicy:options.initializeDashboardPolicy}):null;
 let lastOpenFailure:string|null=null;
 // The owner step runs one request at a time and also carries the background upkeep (peer checks, a full
 // readiness pass while not ready). After a restart that queue could hold every Conversations read past the
 // page's 20 s limit for half an hour (accept-all round 3). A read only needs the graph that is already open,
 // so after a short wait it is answered from that graph; the owner step still finishes in the background.
 // A save waits longer (writeOwnerWaitMs) but not without limit: with a slow peer the upkeep pass held the owner step
 // 25-51 s at a time and every Accept all save queued behind it past the page's limit (accept-all round 4 part 4).
 // A save on the open graph needs no upkeep result: the router has already checked the owner and grant (the same
 // checks ensureOwner repeats), and a save while the graph is not ready is recorded and confirmed later.
 const readOwnerWaitMs=options.readOwnerWaitMs??1500,writeOwnerWaitMs=options.writeOwnerWaitMs??3000;let lastBusyRead:string|null=null;
 const ownerRuntime=async(req:Request,owning:Promise<ConversationGraphReplicationRuntime>):Promise<ConversationGraphReplicationRuntime>=>{
  const open=mountedRuntime;if(!mounted||!open||options.manager.runtime!==open)return owning;
  const write=req.method!=='GET',waitMs=write?writeOwnerWaitMs:readOwnerWaitMs;
  let timer:ReturnType<typeof setTimeout>|undefined;const waited=new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),waitMs);});
  try{const first=await Promise.race([owning,waited]);if(first)return first;}finally{clearTimeout(timer);}
  // The owner queue may have closed and replaced the runtime while this request waited (activation, member loss):
  // answer from the open graph only if it is still the current, mounted one; otherwise wait as before.
  if(options.manager.runtime!==open||mountedRuntime!==open)return owning;
  owning.catch(()=>{/* @silent-fallback-ok: the owner step reports its own failures (open-step and degradation logs); this request was already answered from the open graph. */});
  const step=options.manager.ownerStep,key=(write?'save:':'read:')+step;if(key!==lastBusyRead){lastBusyRead=key;console.warn(`[conversation-graph] answered a ${write?'save':'read'} without waiting: the owner step is busy with ${step}`);}
  return open;
 };
 const mount=(runtime:ConversationGraphReplicationRuntime)=>{
  if(mounted&&mountedRuntime===runtime)return;
  const identity=options.manager.identity;if(!identity)throw new Error('graph-default-identity-unavailable');
  mounted=createConversationGraphSurface({...options,agentId:options.manager.agentId,runtime,identity,...(options.history?{history:{...options.history,selfMachineId:runtime.machineId,agentId:options.manager.agentId}}:{})});mountedRuntime=runtime;options.onRuntime?.(runtime);
 };
 // Install actual queue/current-owner adapters on the native holder even when
 // only a follower receives HTTP visits. This does not issue any owner grant.
 options.manager.subscribeRuntime(mount);
 async function provisional(req:Request,res:Response,surface:'dashboard'|'mobile',owner:GraphViewer,isCurrent:()=>boolean,localReady:()=>void):Promise<boolean>{
  if(options.correctionsEnabled!==true||!grants)return false;
  const prefix=surface==='mobile'?'/mobile/conversation-graph':'/conversation-graph',path=req.path.slice(prefix.length),id=typeof req.body?.requestId==='string'?req.body.requestId:crypto.randomUUID(),rests=options.manager.resting,placements=rests&&options.chatPlaces?options.placements?.()??null:null;
  const sealed=()=>options.manager.enrolledSpool({principalKey:owner.principalKey,authenticationMethod:surface==='mobile'?'owner-device':'owner-dashboard',requestId:id,isCurrent});
  const key=(requestId:string)=>'owner-change:'+canonicalHash({principal:owner.principalKey,requestId});
  const machine=(machineId:string)=>{const row=options.manager.identity?.loadRegistry().machines[machineId];return{machineId,name:verifiedEntityName(machineId,row?.nickname??row?.name)||'Agent machine'};};
  const waiting=()=>Object.entries(options.manager.identity?.loadRegistry().machines??{}).filter(([id,row])=>row.status==='active'&&!row.revokedAt&&id!==options.manager.identity?.loadIdentity().machineId&&!options.manager.unjoinedMachines().includes(id)).map(([id])=>machine(id));
  const blockedBy=()=>{const holder=options.manager.writerOutsideGraph();return holder?{blockedBy:{reason:'writer-not-joined',machine:machine(holder)}}:{};};
  const places=options.chatPlaces,stands=places?.standing();
  const own=placements&&places?new OwnerPlacesAtRest({places,placements,owner,isCurrent,key,machine:machine(options.manager.identity?.loadIdentity().machineId??'')}):null;
  // At rest only a change saved before then needs the sealed files; lists and new changes do without them.
  const spool=own&&!(/^\/(pending$|changes\/)/.test(path)&&holdsSealedChanges(options.stateDir))?null:await sealed();
  if(!own&&isCurrent())localReady();
  const reply=(view:GraphQueuedIntentView)=>({wireVersion:2,requestId:view.requestId,operationKey:view.operationKey,state:view.state,recordedAt:view.recordedAt,custody:{kind:'recorded-here',machine:machine(view.recordedMachineId)},cancelEligible:view.cancelEligible,sync:{state:'unavailable'},waitingMachines:rests?[]:waiting(),...(rests?{rests:true}:{}),details:view.details,...(view.change&&view.mayServeDetails()&&view.visibleTo(ref=>owner.mayView(ref))?{localIntent:{v:1,change:view.change,...(view.createdEffort?{createdEffort:view.createdEffort}:{})}}:{}),...(view.refusalCode?{reason:view.refusalCode}:{}),...(view.state==='recorded-local'?{...(rests?{}:blockedBy()),...(stands?.(view.change)?{shownInProjects:true}:{})}:{})});
  let status=200,body:unknown;
  const chat=/^\/nodes\/([^/]+)(\/destinations)?$/.exec(path);
  const text=(value:unknown,max:number)=>value===undefined?null:typeof value==='string'&&value.length<=max?value:undefined;
  if(req.method==='GET'&&(path==='/roots'||path==='/tree')){
   const view=req.query.view??'overview',q=text(req.query.q,200),cursor=text(req.query.cursor,2048);
   if(path==='/roots'&&view!=='all'&&view!=='overview')return res.status(400).json({code:'invalid-view'}),true;
   if(q===undefined)return res.status(400).json({code:'invalid-query'}),true;
   if(cursor===undefined)return res.status(409).json({code:'cursor-stale',reason:'cursor-invalid'}),true;
   const answer=path==='/tree'?places?.tree(owner,{cursor,projects:readTreeProjects(surfaceTreeProjects(options))}):places?.roots(owner,{view:view==='all'?'all':'overview',q,cursor});if(!answer)return false;
   body=answer.body;status=answer.status;
  }else if(req.method==='GET'&&chat){
   const param=decodeURIComponent(chat[1]),ref=decodeRouteRef(param)??places?.refOf(param),q=text(req.query.q,200),cursor=text(req.query.cursor,2048);
   if(!places||!ref)return false;
   if(q===undefined||cursor===undefined)return res.status(400).json({code:'invalid-query'}),true;
   const answer=chat[2]?places.destinations(owner,ref,q,cursor):places.node(owner,ref,cursor);if(!answer)return false;
   body=answer.body;status=answer.status;
  }else if(req.method==='POST'&&path==='/preview'){
   const change=parseGraphOwnerChange(req.body);if(change?.kind!=='set-primary-placement')return res.status(400).json({code:'invalid-change'}),true;
   const answer=places?.preview(owner,change);if(!answer)return false;
   body=answer.body;status=answer.status;
  }else if(req.method==='POST'&&path==='/changes'){
   if(!exactFields(req.body,['requestId','change'])||typeof req.body.requestId!=='string'||!/^[A-Za-z0-9_.:-]{8,160}$/.test(req.body.requestId))return res.status(400).json({code:'invalid-change-request'}),true;
   const removal=own&&parseRemoveGroup(req.body.change),change=removal||parseGraphOwnerChange(req.body.change);if(!change)return res.status(400).json({code:'invalid-change'}),true;
   if(own||!spool||change.kind==='remove-effort'){const answer=await own?.save(req.body.requestId,change);if(!answer)return false;return isCurrent()?res.status(answer.status).json(answer.body):res.status(403).json({code:'hierarchy-owner-only'}),true;}
   const identity=options.manager.identity;if(!identity)throw new Error('graph-enrollment-unavailable');
   const admission=createConversationGraphOwnerAdmission({agentId:options.manager.agentId,machineId:identity.loadIdentity().machineId,pairing:options.pairing,grants,resolveViewer}).capture(req,surface,key(req.body.requestId));if(!admission||!isCurrent())return res.status(403).json({code:'hierarchy-owner-only'}),true;
   const refused=places&&!await spool.status(key(req.body.requestId),owner.principalKey)?places.refusal(owner,change):null;if(refused)return isCurrent()?res.status(refused.status).json(refused.body):res.status(403).json({code:'hierarchy-owner-only'}),true;
   let headerId:string|undefined;if(change.kind==='set-effort-title'){const effortId=change.effort.kind==='effort'?change.effort.id:null;const creation=(await spool.list(owner.principalKey)).find(item=>item.visibleTo(ref=>owner.mayView(ref))&&item.mayServeDetails()&&item.createdEffort?.ref.id===effortId);headerId=creation?.createdEffort?.headerId;if(!headerId)return res.status(503).json({code:'header-target-unverified'}),true;}
   let view:GraphQueuedIntentView;try{view=await spool.record({idempotencyKey:key(req.body.requestId),requestId:req.body.requestId,principalKey:owner.principalKey,grantVersion:canonicalHash(admission),admission,surface,change,...(headerId?{headerId}:{})},isCurrent);}catch(error){const earlier=earlierMovePending(error);if(!earlier)throw error;return isCurrent()?res.status(earlier.status).json(earlier.body):res.status(403).json({code:'hierarchy-owner-only'}),true;}if(!view.visibleTo(ref=>owner.mayView(ref)))return res.status(404).json({code:'unknown-request'}),true;if(view.state==='recorded-local')await options.ownerPlaced?.(view.idempotencyKey,change,view.recordedAt);body=reply(view);status=view.state==='recorded-local'?202:200;
  }else if(own&&req.method==='POST'&&path==='/undo'){
   if(!exactFields(req.body,['requestId','undoToken']))return res.status(400).json({code:'invalid-undo-request'}),true;
   const answer=await own.undo(req.body.requestId,req.body.undoToken);body=answer.body;status=answer.status;
  }else if(req.method==='GET'&&path==='/pending'){
   const offset=Number(req.query.offset??0);if(!Number.isSafeInteger(offset)||offset<0)return res.status(400).json({code:'invalid-pending-offset'}),true;
   // A sealed move that is taken back or that a newer one replaced in the list has nothing left to say or to cancel.
   const over=(item:GraphQueuedIntentView)=>{const saved=item.change?.kind==='set-primary-placement'?placements?.ownerSaved(item.idempotencyKey):null;return!!saved&&saved.chat!==null&&(saved.takenBack||!saved.current);};
   const items=(await spool?.list(owner.principalKey)??[]).filter(item=>item.visibleTo(ref=>owner.mayView(ref))&&(item.state==='recorded-local'||item.state==='refused-local')&&!over(item));body={items:items.slice(offset,offset+64).map(reply),total:items.length,nextOffset:offset+64<items.length?offset+64:null};
  }else if(req.method==='GET'&&/^\/changes\/[^/]+$/.test(path)){
   const requestId=decodeURIComponent(path.slice('/changes/'.length));if(!/^[A-Za-z0-9_.:-]{8,160}$/.test(requestId))return res.status(400).json({code:'invalid-request-id'}),true;
   const item=await spool?.status(key(requestId),owner.principalKey)??null,mine=item?null:own?.status(requestId);
   if(mine)return isCurrent()?res.status(mine.status).json(mine.body):res.status(403).json({code:'hierarchy-owner-only'}),true;
   if(!item||!item.visibleTo(ref=>owner.mayView(ref)))return res.status(404).json({code:'unknown-request'}),true;body=reply(item);status=item.state==='recorded-local'?202:200;
  }else if(req.method==='POST'&&/^\/changes\/[^/]+\/cancel$/.test(path)){
   if(!exactFields(req.body??{},[]))return res.status(400).json({code:'invalid-cancel-request'}),true;const operationKey=decodeURIComponent(path.slice('/changes/'.length,-'/cancel'.length));if(!operationKey.startsWith('queued:'))return false;if(!spool)return res.status(404).json({code:'unknown-request'}),true;const before=await spool.status(operationKey.slice('queued:'.length),owner.principalKey);if(!before||!before.visibleTo(ref=>owner.mayView(ref)))return res.status(404).json({code:'unknown-request'}),true;const canceled=await spool.finish(operationKey.slice('queued:'.length),owner.principalKey,{state:'canceled-local'},isCurrent);if(canceled.state==='canceled-local'&&!await takeBackPlaced(options.ownerPlaced,spool,canceled.idempotencyKey))return res.status(503).json({code:'conversation-graph-unavailable'}),true;body=reply(canceled);
  }else return false;
  if(!isCurrent())return res.status(403).json({code:'hierarchy-owner-only'}),true;res.status(status).json(body);return true;
 }
 router.use(async(req,res,next)=>{
  if(!CONVERSATION_GRAPH_PATH.test(req.path))return next();
  const surface=req.path.startsWith('/mobile/')?'mobile':'dashboard',owner=resolveViewer(req,surface);res.setHeader('Cache-Control','no-store');if(!owner)return void res.status(403).json({code:'hierarchy-owner-only'});
  const isCurrent=()=>{const current=resolveViewer(req,surface);return current!==null&&current.principalKey===owner.principalKey&&current.grantVersion===owner.grantVersion;};
  // A configured correction switch is not evidence that local sealing and
  // enrolled intake can actually open for this request.
  let recordLocal=false;
  try{
   if(surface==='dashboard')options.initializeDashboardPolicy?.();if(!isCurrent())return void res.status(403).json({code:'hierarchy-owner-only'});
   const runtime=await ownerRuntime(req,options.manager.ensureOwner({principalKey:owner.principalKey,authenticationMethod:surface==='mobile'?'owner-device':'owner-dashboard',requestId:crypto.randomUUID(),isCurrent}));
   if(!isCurrent())return void res.status(403).json({code:'hierarchy-owner-only'});const identity=options.manager.identity;if(!identity)throw new Error('graph-default-identity-unavailable');
   mount(runtime);
   if(memberLoss&&ConversationGraphMemberLossSurface.handles(req.path)&&await memberLoss.handle(req,res,surface))return;
   return mounted!(req,res,next);
  }catch(error){const reason=error instanceof Error&&/^[a-z0-9-]{1,96}$/.test(error.message)?error.message:'graph-owner-open-failed';if(reason!==lastOpenFailure){lastOpenFailure=reason;console.warn(`[conversation-graph] shared graph not open yet: ${reason}`);}if(!isCurrent())return void res.status(403).json({code:'hierarchy-owner-only'});try{if(await provisional(req,res,surface,owner,isCurrent,()=>{recordLocal=true;}))return;}catch{if(!isCurrent())return void res.status(403).json({code:'hierarchy-owner-only'});}res.status(503).json({code:'conversation-graph-pending',reason:'owned-custody-pending',capabilities:{recordLocal,canonical:false},...(options.manager.awaitingJoin?{awaitingJoin:true}:{})});}
 });return router;
}
