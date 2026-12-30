/** Default-off production composition. Enabling this surface is a release
 * action after increment-A acceptance; readiness is still checked per read.
 * Storage initialization alone never mounts a public graph route. */
import {Router, type Request, type Response, type NextFunction} from 'express';
import {SecretStore} from '../core/SecretStore.js';
import type {MachineIdentityManager} from '../core/MachineIdentity.js';
import type {ScopeVerifier} from '../core/ScopeVerifier.js';
import {nodeKey,decodeRouteRef,validateNodeRef,type ProjectionItem} from '../core/conversationGraph.js';
import {ConversationGraphReadModel} from '../core/conversationGraphRead.js';
import type {MobilePairingService} from './mobilePairingRoutes.js';
import type {ConversationGraphReplicationRuntime} from './ConversationGraphReplicationRuntime.js';
import {ConversationGraphHeaderCustody} from './ConversationGraphHeaderCustody.js';
import {ConversationGraphRuntimeReadSource} from './ConversationGraphReadSource.js';
import {ConversationGraphOwnerChanges} from './ConversationGraphOwnerChanges.js';
import {createConversationGraphViewerResolver} from './conversationGraphViewer.js';
import {createConversationGraphOwnerAdmission} from './ConversationGraphOwnerAdmission.js';
import {ConversationGraphOwnerGrantStore} from './ConversationGraphOwnerGrant.js';
import type {ConversationGraphOwnerPolicySnapshot} from '../core/ConversationGraphOwnerPolicy.js';
import {createConversationGraphRouter} from './conversationGraphRoutes.js';
import {mergeTreeProjects,registryTreeProjects,treeProjects} from '../core/workFrontDoorsGraph.js';
import type {ChatMovePlaces} from './chatMovePlaces.js';
import type {OwnerPlaced} from './ConversationGraphOwnerChanges.js';
import {createConversationGraphChangeRouter} from './conversationGraphChangeRoutes.js';
import {createConversationGraphHistoryRoutes,type ConversationGraphHistoryDeps} from './conversationGraphHistoryRoutes.js';
import {createConversationGraphSuggestionRouter} from './conversationGraphSuggestionRoutes.js';
import {ConversationGraphSuggestionService} from './ConversationGraphSuggestionService.js';
import {createConversationGroupProjectRouter,groupProjectConfirmPort} from './conversationGroupProjectRoutes.js';
import type {GroupProjectConfirmHolder,GroupProjectConfirmDeps} from './ConversationGroupProjectDrafts.js';
import type {IntelligenceProvider} from '../core/types.js';
import type {ConversationRef} from '../core/conversationGraph.js';

/** The one answer every graph route gives while Conversations is configured
 * off here: 503 `conversation-graph-off`, the code the history route already
 * uses for not-ready, so the dashboard says it is not switched on rather than
 * reading Express's HTML 404 as an unavailable conversation. Mounted after the
 * auth middleware, so an unauthenticated request is still refused first.
 *
 * It is a fallback only: it answers a graph request that nothing else handles.
 * AgentServer mounts it last, just before the error handler, and it steps aside
 * (next()) for any non-error layer added to the same app after it, so a graph
 * route registered later is never shadowed. */
export const CONVERSATION_GRAPH_PATH=/^\/(?:mobile\/)?conversation-graph(?:\/|$)/;
export function createConversationGraphOffRouter():Router{
 const router=Router();
 router.all(CONVERSATION_GRAPH_PATH,(req,res,next)=>{
  if(laterLayerMayHandle(req,router))return next();
  res.setHeader('Cache-Control','no-store');res.status(503).json({code:'conversation-graph-off'});
 });
 return router;
}

/** Express 4 app stack layer, as far as this check reads it. */
type AppLayer={handle:unknown;route?:{_handles_method?(method:string):boolean};match(path:string):boolean};
/** True when a non-error layer registered after `self` in the request's app
 * matches this request: a route for this path and method, or a middleware or
 * router mounted on a matching path. A later pathless middleware matches every
 * path, so it also makes the fallback step aside. Error handlers (four
 * arguments) do not count. An unreadable stack counts as nothing later. */
function laterLayerMayHandle(req:import('express').Request,self:Router):boolean{
 const stack=(req.app as unknown as {_router?:{stack?:AppLayer[]}})._router?.stack;
 if(!Array.isArray(stack))return false;
 const at=stack.findIndex(layer=>layer.handle===self);if(at<0)return false;
 // The path as this app's own stack matches it: no absolute-form origin, no query,
 // and without the prefix this app is mounted under when it is a sub-app.
 const full=req.originalUrl.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i,'').split('?')[0]||'/';
 const mount=req.app.path();
 const pathname=mount&&full.startsWith(mount)?full.slice(mount.length)||'/':full;
 for(const layer of stack.slice(at+1)){
  if(typeof layer.handle==='function'&&(layer.handle as (...args:unknown[])=>unknown).length===4)continue;
  if(!layer.match(pathname))continue;
  if(layer.route&&!(layer.route._handles_method?.(req.method)??true))continue;
  return true;
 }
 return false;
}

/** The phone tree's projects: the same Chief of Staff projects the suggestions offer (work-front-doors §3.1), and after
 * them those in the projects registry (an active project bound to a Telegram topic). Undefined when neither is kept here. */
export function surfaceTreeProjects(options:Pick<Parameters<typeof createConversationGraphSurface>[0],'suggestions'|'registryProjects'|'telegramChatId'|'chiefOfStaffTopicId'>){
 const suggestedProjects=options.suggestions?.projects,registryProjects=options.registryProjects;
 return suggestedProjects||registryProjects?()=>mergeTreeProjects<import('../core/conversationGraphRead.js').TreeProject>(
  suggestedProjects?treeProjects(suggestedProjects()):[],
  registryProjects?registryTreeProjects(registryProjects(),options.telegramChatId??'',options.chiefOfStaffTopicId?.()??null):[]):undefined;
}

export function createConversationGraphSurface(options:{
 stateDir:string;agentId:string;runtime:ConversationGraphReplicationRuntime;
 readEnabled?:boolean;correctionsEnabled?:boolean;identity:MachineIdentityManager;
 ownerPlaced?:OwnerPlaced;
 /** Where a chat can be moved while the graph is not ready (docs/specs/chief-of-staff-topic.md §1.4). Served only with owner corrections. */
 chatPlaces?:ChatMovePlaces;
 scope:ScopeVerifier|null;telegramChatId:string;pairing:MobilePairingService|null;
 verifyDashboardOwner(token:string|undefined):boolean;
 dashboardLook?(req:Request):{token:string;isCurrent():boolean}|null;
 treeProjectMembership?:import('../core/conversationGraphRead.js').GraphReadSource['treeProjectMembership'];
 /** Projects-registry rows for the phone tree (read-only, no Chief of Staff tracking); throwing makes projects unknown. */
 registryProjects?:()=>readonly import('../core/workFrontDoorsGraph.js').RegistryProjectRow[];
 mayPresent?(ref:import('../core/conversationGraph.js').NodeRef):boolean;
 /** Live operator policy; absence preserves the older admitted-only adapter. */
 dashboardPolicy?:()=>ConversationGraphOwnerPolicySnapshot|null;initializeDashboardPolicy?:()=>void;forceFileKey?:boolean;
 history?:Pick<ConversationGraphHistoryDeps,'selfMachineId'|'localBaseUrl'|'peers'|'authToken'|'agentId'|'peerHostAllowlist'|'recordRopeResult'>;
 /** The Chief of Staff Telegram topic: the root of the owner's Overview (conversation-graph-suggestions §2). */
 chiefOfStaffTopicId?:()=>number|null;
 /** The suggestion step (§3). Mounted only with owner corrections, since Accept needs them. */
 /** Work-front-doors stage 2b: open cards' conversations and their projects' conversations (proposed placement). */
 cardPlacements?:()=>Array<{card:ConversationRef;project:ConversationRef}>;
 suggestions?:{intelligence:IntelligenceProvider|null;evidence(ref:ConversationRef):{project:string|null;text:string};projects?:()=>import('./ConversationGraphSuggestionService.js').ProjectSuggestionSource[];decisions?:import('../core/ConversationGraphSuggestionDecisions.js').SuggestionDecisionStore|null};
 /** "Make this group a project" (conversation-groups-phone §3): the Chief of Staff's bound goals (null = off or unreadable), its bind, and the holder the phone confirm route reads. */
 groupProjects?:{chiefOfStaffOn():boolean;boundProjects():Map<string,import('./ConversationGroupProjectDrafts.js').BoundProjectContent>|null;bindProject:GroupProjectConfirmDeps['bindProject'];confirmHolder:GroupProjectConfirmHolder};
}):Router{
 if(options.readEnabled!==true)return createConversationGraphOffRouter();
 const router=Router();
 const runtime=options.runtime;
 const resolveViewer=createConversationGraphViewerResolver(options);
 const custody=new ConversationGraphHeaderCustody(options.stateDir,runtime);
 const corrections=options.correctionsEnabled===true&&options.scope!==null;
 const localIntents=corrections&&typeof options.dashboardPolicy==='function';
 const source=new ConversationGraphRuntimeReadSource(runtime,custody,{correctionsEnabled:corrections,erasureEnabled:corrections,localIntentsEnabled:localIntents,treeProjectMembership:options.treeProjectMembership,...(options.cardPlacements?{cardPlacements:options.cardPlacements}:{})});
 const rootConversation=():ConversationRef|null=>{
  const topicId=options.chiefOfStaffTopicId?.()??null;
  return topicId!==null&&Number.isSafeInteger(topicId)&&topicId>1&&options.telegramChatId
   ?{kind:'conversation',platform:'telegram',chatId:options.telegramChatId,topicId}:null;
 };
 const model=new ConversationGraphReadModel(source,{rootConversation});
 const projects=surfaceTreeProjects(options);
 router.use(createConversationGraphRouter({model,resolveViewer,...(corrections&&options.chatPlaces?{chatPlaces:options.chatPlaces}:{}),...(projects?{projects}:{})}));
 if(options.history)router.use(createConversationGraphHistoryRoutes({...options.history,
  // The same private-serving gate as the owner's read view that showed this conversation (readView), not
  // the 60 s write-readiness proof: history is a read (conversation-graph-suggestions follow-up, 2026-11-17).
  ready:()=>runtime.privateReadsServable(),verifyOwner:req=>resolveViewer(req,'dashboard')!==null,
  resolveSource:(routeRef,req)=>{
   const viewer=resolveViewer(req,'dashboard'),ref=decodeRouteRef(routeRef);if(!viewer||!ref||ref.kind!=='conversation')return null;
   const result=model.node(viewer,ref,{});if(result.status!==200)return null;
   const node=result.body.node as ProjectionItem|undefined;
   return node?.source??null;
  }}));
 if(corrections){
  const ownerAdmission=localIntents?createConversationGraphOwnerAdmission({agentId:options.agentId,machineId:runtime.machineId,
   pairing:options.pairing,resolveViewer,initializeDashboardPolicy:options.initializeDashboardPolicy,
   grants:new ConversationGraphOwnerGrantStore({stateDir:options.stateDir,agentId:options.agentId,
    secrets:new SecretStore({stateDir:options.stateDir,forceFileKey:options.forceFileKey}),dashboardPolicy:options.dashboardPolicy!}),
   remoteCurrent:async intent=>{
    const current=await runtime.recordedOwnerIntentCurrent(intent);
    return current===null?{state:'unavailable'}:current?{state:'authorized',viewer:{principalKey:intent.principalKey,
     grantVersion:intent.grantVersion,mayView:ref=>validateNodeRef(ref)!==null}}:{state:'refused'};
   }}):null;
  if(ownerAdmission)runtime.setRecordedOwnerIntentAuthority(intent=>ownerAdmission.currentRecordedIntent(intent));
  const changes=new ConversationGraphOwnerChanges({runtime,identity:options.identity,membership:()=>runtime.installedMembership,
   dropped:runtime.droppedOriginRegistry,scope:options.scope!,telegramChatId:options.telegramChatId,resolveViewer,
   hasConversation:ref=>runtime.inventory().conversations.some(row=>nodeKey(row.ref)===nodeKey(ref)),
   isRootConversation:ref=>model.isRootConversation(ref),
   headerVersion:headerId=>{custody.synchronize();return custody.get(headerId);},
   ...(options.ownerPlaced?{ownerPlaced:options.ownerPlaced}:{}),...(options.chatPlaces?{chatPlaces:options.chatPlaces}:{}),
   ...(ownerAdmission?{captureOwnerIntent:ownerAdmission.capture,resolveQueuedOwner:ownerAdmission.resolve}:{})});
  router.use(createConversationGraphChangeRouter({changes,resolveViewer}));
  if(options.suggestions)router.use(createConversationGraphSuggestionRouter({model,resolveViewer,changes,
   service:new ConversationGraphSuggestionService({stateDir:options.stateDir,intelligence:options.suggestions.intelligence,evidence:options.suggestions.evidence,...(options.suggestions.projects?{projects:options.suggestions.projects}:{}),...(options.suggestions.decisions?{decisions:options.suggestions.decisions}:{})})}));
  if(options.groupProjects){const groupProjects=options.groupProjects,evidence=options.suggestions?.evidence;
   const projectDeps={model,resolveViewer,telegramChatId:options.telegramChatId,boundProjects:()=>groupProjects.boundProjects(),chiefOfStaffOn:()=>groupProjects.chiefOfStaffOn(),
    evidence:(ref:ConversationRef)=>evidence?evidence(ref).text:''};
   router.use(createConversationGroupProjectRouter(projectDeps));
   // The phone confirm (mobilePermissionsRoutes) runs outside this surface; it reads the group through this port.
   groupProjects.confirmHolder.off=false;
   groupProjects.confirmHolder.confirm=groupProjectConfirmPort(projectDeps,input=>groupProjects.bindProject(input));}
 }else if(options.groupProjects){
  // Owner changes are off here: the confirm answers a lasting refusal, never "try again".
  options.groupProjects.confirmHolder.confirm=null;options.groupProjects.confirmHolder.off=true;
 }
 router.use((error:unknown,_req:Request,res:Response,next:NextFunction)=>{
  if(error instanceof Error&&error.message==='work-card-visibility-unavailable'){res.status(503).json({code:'work-card-visibility-unavailable'});return;}
  next(error);
 });
 return router;
}
