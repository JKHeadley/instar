/**
 * What the owner sees of their chats while the shared conversation graph is not ready or rests, and where they may move
 * one: under one of their projects, or out of its place. The graph cannot answer then, so the list, the tree, the page of
 * a chat, the list of places and the check before the save come from the Chief of Staff tree, in the shape the graph
 * answers in. Read-only; the save stays the owner's own door.
 *
 * Every chat is asked for with the viewer's own right before it counts, is searched, is named or stands in a path. What
 * may not be shown answers like what does not exist. Null means: answer as before, there is nothing to say from here.
 */
import type {GraphOwnerChange} from '../core/ConversationGraphOwnerIntent.js';
import {type ConversationRef,type NodeRef} from '../core/conversationGraph.js';
import {ConversationGraphReadModel,type GraphViewer,type ReadResult,type TreeProject} from '../core/conversationGraphRead.js';
import {ownerTreeProjectMembership} from '../core/ownerTreeProjectMembership.js';
import {cosConversationRef} from '../core/workFrontDoorsGraph.js';
import {cosConversationKey} from './ConversationGroupProjectDrafts.js';

export interface ChatMoveTree {parents:ReadonlyMap<string,string|null>;projects:ReadonlySet<string>;root:string|null}
export interface ChatMovePlacesDeps {
 /** 'off' when this agent keeps no tree; null when it could not be read. */
 tree():ChatMoveTree|'off'|null;
 /** Every chat the owner's list shows on this machine; null when it could not be read. */
 chats():Array<{key:string;title:string|null;lastActivity:string|null}>|null;
 telegramChatId():string;
 /** The shared graph rests on this machine: this list is the whole answer then, and nothing is missing from it. */
 rests?():boolean;
 /** This machine holds a record of the shared graph that is not open yet: groups the owner made may be missing here. */
 holdsRecord?():boolean;
}
type Move=Extract<GraphOwnerChange,{kind:'set-primary-placement'}>;
type Answer={status:number;body:Record<string,unknown>};
interface Shown {key:string;ref:ConversationRef;title:string;at:string|null;listed:boolean}
const PAGE=50;

export class ChatMovePlaces {
 /** What the answer being built may show. Set by `whole` for one synchronous read. */
 private reading:{chats:Shown[];parents:Map<string,string|null>;projects:Set<string>;root:string|null}={chats:[],parents:new Map(),projects:new Set(),root:null};
 /** The graph's own read model over this list, so shapes, limits and pages are the ones the pages and apps know. */
 private readonly model=new ConversationGraphReadModel({
  readiness:()=>({ready:true}),certifiedEvents:()=>[],verify:()=>true,effortTitle:()=>null,now:()=>new Date(),
  replication:()=>({replicaLag:false,eventGap:false,evidenceMissing:false}),
  conversations:()=>this.reading.chats.map(chat=>({ref:chat.ref,conversationId:chat.ref.platform==='telegram'?chat.ref.topicId:chat.key.slice(chat.key.indexOf(':')+1),title:chat.title,lastActivity:chat.at})),
  treeProjectMembership:(refs,registryProjects)=>ownerTreeProjectMembership(refs,{version:'',complete:true,parents:this.reading.parents,confirmedProjects:this.reading.projects},registryProjects),
 },{rootConversation:()=>this.reading.root===null?null:this.refOf(this.reading.root)});
 constructor(private readonly deps:ChatMovePlacesDeps){}

 /** A chat by its key ("telegram:21"), for a page that knows only that. */
 refOf(param:string):ConversationRef|null{return cosConversationRef(param,this.deps.telegramChatId());}

 private read(viewer:GraphViewer):{tree:ChatMoveTree;shown:Map<string,Shown>}|'off'|null{
  const tree=this.deps.tree();if(!tree||tree==='off')return tree;
  const rows=this.deps.chats();if(!rows)return null;
  const shown=new Map<string,Shown>();
  for(const row of rows){
   const ref=cosConversationRef(row.key,this.deps.telegramChatId());
   if(ref&&viewer.mayView(ref))shown.set(row.key,{key:row.key,ref,title:row.title?.trim()||'Conversation',at:row.lastActivity,listed:true});
  }
  // A Telegram chat that only another machine lists still stands in the owner's tree: they can move it, but nothing goes under it.
  if(viewer.hasFullCorrectionScope?.()===true)for(const key of tree.parents.keys()){
   const ref=key.startsWith('telegram:')&&!shown.has(key)?cosConversationRef(key,this.deps.telegramChatId()):null;
   if(ref&&viewer.mayView(ref))shown.set(key,{key,ref,title:'Conversation',at:null,listed:false});
  }
  return{tree,shown};
 }
 private item(chat:Shown,tree:ChatMoveTree,shown:Map<string,Shown>){
  const path:Array<{ref:NodeRef;title:string}>=[],seen=new Set([chat.key]);
  // A chat above that may not be shown ends the path; nothing over it is named either.
  for(let at=tree.parents.get(chat.key)??null;at!==null&&!seen.has(at);at=tree.parents.get(at)??null){
   const above=shown.get(at);if(!above)break;
   seen.add(at);path.unshift({ref:above.ref,title:above.title});
  }
  return{ref:chat.ref,title:chat.title,kind:'conversation' as const,role:tree.projects.has(chat.key)?'front-door' as const:path.length?'worker' as const:'unassigned' as const,
   primaryPath:path,visibleChildCount:[...shown.keys()].filter(key=>tree.parents.get(key)===chat.key).length,digestVersion:null,sourceFreshness:chat.at};
 }
 private envelope(viewer:GraphViewer){
  const whole=this.deps.rests?.()===true;
  return{basis:'chief-of-staff-tree',revision:'chief-of-staff-tree',asOf:new Date().toISOString(),partial:!whole,partialReasons:whole?[]:[{reason:'graph-pending'}],replicationState:whole?'current':'pending',
   ...(!whole&&this.deps.holdsRecord?.()===true?{ownGroupsLoading:true}:{}),
   capabilities:{ownerCorrections:viewer.hasFullCorrectionScope?.()===true,ownerErasure:false}};
 }
 private page(chats:Shown[],cursor:string|null):{rows:Shown[];nextCursor:string|null}|null{
  const at=(chat:Shown)=>JSON.stringify([chat.title.toLowerCase(),chat.key]);
  const order=(a:string,b:string)=>a<b?-1:a>b?1:0;
  const sorted=chats.map(chat=>({chat,at:at(chat)})).sort((a,b)=>order(a.at,b.at));
  let after='';
  if(cursor){after=Buffer.from(cursor,'base64url').toString('utf8');if(!/^\[".*"\]$/s.test(after))return null;}
  const rest=sorted.filter(row=>row.at>after),rows=rest.slice(0,PAGE);
  return{rows:rows.map(row=>row.chat),nextCursor:rest.length>PAGE?Buffer.from(rows[PAGE-1].at).toString('base64url'):null};
 }
 private notFound():ReadResult{return{status:404,body:{code:'not-found'}};}
 private stale():ReadResult{return{status:409,body:{code:'cursor-stale',reason:'cursor-invalid'}};}

 /** One answer of the read model over what this viewer may see. A chat under one that may not be shown stands alone. */
 private whole(viewer:GraphViewer,listedOnly:boolean,projects:readonly TreeProject[],ask:(state:{tree:ChatMoveTree;shown:Map<string,Shown>})=>ReadResult):ReadResult|null{
  const state=this.read(viewer);if(!state||state==='off')return null;
  const {tree,shown}=state,above=(key:string)=>{const parent=tree.parents.get(key)??null;return parent!==null&&shown.has(parent)?parent:null;};
  this.reading={chats:[...shown.values()].filter(chat=>chat.listed||!listedOnly),parents:new Map([...shown.keys()].map(key=>[key,above(key)])),
   projects:new Set(projects.filter(project=>project.source!=='registry').map(project=>project.conversationKey)),root:tree.root};
  const answer=ask(state);
  return answer.status===200?{status:200,body:{...answer.body,...this.envelope(viewer)}}:answer;
 }
 /** The list: every chat with the projects above it, or only the groups that stand on their own. */
 roots(viewer:GraphViewer,q:{view:'overview'|'all';q:string|null;cursor:string|null}):ReadResult|null{
  return this.whole(viewer,true,[],({tree,shown})=>{
   const answer=this.model.roots(viewer,q);if(answer.status!==200)return answer;
   const items=(answer.body.items as Array<{ref:NodeRef}>).map(item=>{
    const chat=shown.get(cosConversationKey(item.ref as ConversationRef,this.deps.telegramChatId())??'');return chat?{...item,...this.item(chat,tree,shown)}:item;});
   return{status:200,body:{...answer.body,items}};
  });
 }
 /** The whole tree: the projects with their chats, and the chats in none. `projects` null: they could not be read. */
 tree(viewer:GraphViewer,q:{cursor:string|null;projects:TreeProject[]|null}):ReadResult|null{
  const known=q.projects??[];
  return this.whole(viewer,false,known,({shown})=>this.model.tree(viewer,{cursor:q.cursor,projects:q.projects&&known.filter(project=>shown.has(project.conversationKey))}));
 }
 /** One chat: its title, the projects above it, the chats in it, and whether it can be moved. */
 node(viewer:GraphViewer,ref:NodeRef,cursor:string|null):ReadResult|null{
  const state=this.read(viewer);if(!state||state==='off')return null;
  const key=cosConversationKey(ref as ConversationRef,this.deps.telegramChatId()),chat=key?state.shown.get(key):undefined;
  if(!key||!chat)return this.notFound();
  const {tree,shown}=state,page=this.page([...shown.values()].filter(row=>tree.parents.get(row.key)===key),cursor);if(!page)return this.stale();
  const node=this.item(chat,tree,shown),reason=this.refused(key,null,state);
  return{status:200,body:{...this.envelope(viewer),node,path:node.primaryPath,children:{items:page.rows.map(row=>this.item(row,tree,shown)),nextCursor:page.nextCursor},
   links:[],provenance:[],digest:null,
   ...(viewer.hasFullCorrectionScope?.()===true?{correction:{replacesPlacementEventIds:[],moveEligible:reason===null,...(reason?{reason}:{})}}:{})}};
 }
 /** The projects this chat can stand under, by title. */
 destinations(viewer:GraphViewer,ref:NodeRef,q:string|null,cursor:string|null):ReadResult|null{
  if(viewer.hasFullCorrectionScope?.()!==true)return null; // someone who may only look is offered no places
  const state=this.read(viewer);if(!state||state==='off')return null;
  const key=cosConversationKey(ref as ConversationRef,this.deps.telegramChatId());if(!key||!state.shown.has(key))return this.notFound();
  const needle=(q??'').trim().toLowerCase();
  const page=this.page([...state.shown.values()].filter(row=>this.refused(key,row.key,state)===null&&row.title.toLowerCase().includes(needle)),cursor);
  if(!page)return this.stale();
  return{status:200,body:{...this.envelope(viewer),items:page.rows.map(row=>this.item(row,state.tree,state.shown)),nextCursor:page.nextCursor}};
 }
 /** Why this chat cannot stand there, or null. `parent` null takes it out of its place. */
 private refused(chat:string,parent:string|null,{tree,shown}:{tree:ChatMoveTree;shown:Map<string,Shown>}):string|null{
  if(chat===tree.root)return'chief-of-staff-is-root';
  if(tree.projects.has(chat))return'is-project';
  if(parent===null)return null;
  if(!shown.get(parent)?.listed||!tree.projects.has(parent)||parent===tree.root)return'destination-unavailable';
  const seen=new Set<string>();
  for(let at:string|null=parent;at!==null&&!seen.has(at);at=tree.parents.get(at)??null){if(at===chat)return'would-create-cycle';seen.add(at);}
  return null;
 }
 private judge(viewer:GraphViewer,change:Move):{reason:string|null}|'hidden'|'off'|null{
  if(change.subject.kind!=='conversation'||change.parent?.kind==='effort')return'off'; // a group is the graph's own matter
  const state=this.read(viewer);if(!state||state==='off')return state;
  const key=(ref:NodeRef)=>cosConversationKey(ref as ConversationRef,this.deps.telegramChatId()),chat=key(change.subject),parent=change.parent&&key(change.parent);
  if(!chat||!state.shown.has(chat)||change.parent&&(!parent||!state.shown.has(parent)))return'hidden';
  return{reason:this.refused(chat,parent,state)};
 }
 preview(viewer:GraphViewer,change:Move):Answer|null{
  if(viewer.hasFullCorrectionScope?.()!==true)return null;
  const verdict=this.judge(viewer,change);if(!verdict||verdict==='off')return null;
  if(verdict==='hidden')return this.notFound();
  return{status:200,body:{subject:change.subject,parent:change.parent,replacesPlacementEventIds:change.replacesPlacementEventIds,eligible:verdict.reason===null,
   ...(verdict.reason?{reason:verdict.reason}:{}),revision:'chief-of-staff-tree'}};
 }
 /** Asked again right before a new move is saved: the check above may be old by now. Null when it may be saved. */
 refusal(viewer:GraphViewer,change:GraphOwnerChange):Answer|null{
  if(change.kind!=='set-primary-placement')return null;
  const verdict=this.judge(viewer,change),none={requestState:'not-recorded'};if(verdict==='off')return null;
  if(!verdict)return{status:503,body:{code:'conversation-graph-unavailable',...none}};
  if(verdict==='hidden')return{status:404,body:{code:'not-found',...none}};
  return verdict.reason?{status:409,body:{code:'move-ineligible',reason:verdict.reason,...none}}:null;
 }
 /** Whether the tree shows a saved move now. It is read once, for all the changes of one answer. */
 standing():(change:GraphOwnerChange|undefined)=>boolean{
  let tree:ReturnType<ChatMovePlacesDeps['tree']>|undefined;
  return change=>{
   if(change?.kind!=='set-primary-placement'||change.subject.kind!=='conversation'||change.parent?.kind==='effort')return false;
   tree=tree===undefined?this.deps.tree():tree;if(!tree||tree==='off')return false;
   const chat=cosConversationKey(change.subject,this.deps.telegramChatId()),parent=change.parent&&cosConversationKey(change.parent,this.deps.telegramChatId());
   return!!chat&&(!change.parent||!!parent)&&(tree.parents.get(chat)??null)===parent;
  };
 }
}
