/**
 * What the owner sees of their chats while the shared conversation graph is not ready or rests, and where they may move
 * one: under one of their projects, out of its place, and at rest also into a group. The graph cannot answer then, so the list, the tree, the page of
 * a chat, the list of places and the check before the save come from the Chief of Staff tree, in the shape the graph
 * answers in. Read-only; the save stays the owner's own door.
 *
 * Every chat is asked for with the viewer's own right before it counts, is searched, is named or stands in a path. What
 * may not be shown answers like what does not exist. Null means: answer as before, there is nothing to say from here.
 */
import type {GraphOwnerChange} from '../core/ConversationGraphOwnerIntent.js';
import {chatGroupMembers,type ChatGroup,type ChatTree} from '../core/ChiefOfStaffStore.js';
import {type ConversationRef,type EffortRef,type GraphEvent,type NodeRef} from '../core/conversationGraph.js';
import {ConversationGraphReadModel,type GraphViewer,type ReadResult,type TreeProject} from '../core/conversationGraphRead.js';
import {ownerTreeProjectMembership} from '../core/ownerTreeProjectMembership.js';
import {cosConversationRef} from '../core/workFrontDoorsGraph.js';
import {cosConversationKey} from './ConversationGroupProjectDrafts.js';

export interface ChatMoveTree extends ChatTree {groups?:readonly ChatGroup[]}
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
/** A group as this viewer sees it: with the chats they may see, at least two of them unless it is the owner's own. */
interface ShownGroup {key:string;ref:EffortRef;title:string;chats:string[];place:string|null}
interface Reading {tree:ChatMoveTree;shown:Map<string,Shown>;groups:Map<string,ShownGroup>;groupOf:Map<string,ShownGroup>}
/** Where the owner wants a chat, in the list's own terms. */
export interface PlaceInList {chat:string;parent:string|null;group:string|null}
const PAGE=50;
/** The groups in the graph's own terms, for its read model. They are read from this machine's list and nowhere saved. */
function groupEvents(groups:Iterable<ShownGroup>,refOf:(key:string)=>ConversationRef|undefined):GraphEvent[]{
 const base=(eventId:string)=>({schemaVersion:1 as const,eventId,principal:'chat-group',machineId:'chat-group',createdAt:'1970-01-01T00:00:00.000Z'});
 return[...groups].flatMap((group):GraphEvent[]=>[
  {...base(`group-${group.ref.id}`),op:'create-effort',subject:group.ref,authority:'owner',receipt:{kind:'owner-proof',id:group.ref.id},projectScope:[],headerId:group.ref.id},
  ...group.chats.flatMap((key):GraphEvent[]=>{const subject=refOf(key);return subject?[{...base(`group-${group.ref.id}-${key}`),op:'set-primary-placement',subject,parent:group.ref,relation:'coordinates',
   authority:'import',receipt:{kind:'import-record',id:group.ref.id},replacesPlacementEventIds:[]}]:[];})]);
}

export class ChatMovePlaces {
 /** What the answer being built may show. Set by `whole` for one synchronous read. */
 private reading:{chats:Shown[];parents:Map<string,string|null>;projects:Set<string>;root:string|null;groups:Map<string,ShownGroup>;events:GraphEvent[]}={chats:[],parents:new Map(),projects:new Set(),root:null,groups:new Map(),events:[]};
 /** The graph's own read model over this list, so shapes, limits and pages are the ones the pages and apps know. */
 private readonly model=new ConversationGraphReadModel({
  readiness:()=>({ready:true}),certifiedEvents:()=>this.reading.events,verify:()=>true,effortTitle:effort=>this.reading.groups.get(effort.id)?.title??null,now:()=>new Date(),
  replication:()=>({replicaLag:false,eventGap:false,evidenceMissing:false}),
  conversations:()=>this.reading.chats.map(chat=>({ref:chat.ref,conversationId:chat.ref.platform==='telegram'?chat.ref.topicId:chat.key.slice(chat.key.indexOf(':')+1),title:chat.title,lastActivity:chat.at})),
  treeProjectMembership:(refs,registryProjects)=>ownerTreeProjectMembership(refs,{version:'',complete:true,parents:this.reading.parents,confirmedProjects:this.reading.projects},registryProjects),
 },{rootConversation:()=>this.reading.root===null?null:this.refOf(this.reading.root)});
 constructor(private readonly deps:ChatMovePlacesDeps){}

 /** A chat by its key ("telegram:21"), for a page that knows only that. */
 refOf(param:string):ConversationRef|null{return cosConversationRef(param,this.deps.telegramChatId());}

 private read(viewer:GraphViewer):Reading|'off'|null{
  const tree=this.deps.tree();if(!tree||tree==='off')return tree;
  const rows=this.deps.chats();if(!rows)return null;
  const shown=new Map<string,Shown>();
  for(const row of rows){
   const ref=cosConversationRef(row.key,this.deps.telegramChatId());
   if(ref&&viewer.mayView(ref))shown.set(row.key,{key:row.key,ref,title:row.title?.trim()||'Conversation',at:row.lastActivity,listed:true});
  }
  // A Telegram chat that only another machine lists still stands in the owner's tree or in a group: they can move it, but nothing goes under it.
  if(viewer.hasFullCorrectionScope?.()===true)for(const key of [...tree.parents.keys(),...(tree.groups??[]).flatMap(group=>[...group.chats??[],...group.place===null?[]:[group.place]])]){
   const ref=key.startsWith('telegram:')&&!shown.has(key)?cosConversationRef(key,this.deps.telegramChatId()):null;
   if(ref&&viewer.mayView(ref))shown.set(key,{key,ref,title:'Conversation',at:null,listed:false});
  }
  const groups=new Map<string,ShownGroup>(),groupOf=new Map<string,ShownGroup>();
  for(const group of tree.groups??[]){
   // The title may be that of its place, so the place is asked for as well.
   const place=group.place===null?null:this.refOf(group.place);if(group.place!==null&&(!place||!viewer.mayView(place)))continue;
   const members=chatGroupMembers(group,tree),chats=members.filter(key=>shown.has(key)&&!groupOf.has(key)),ref:EffortRef={kind:'effort',id:group.id};
   // Fewer than two: the owner's own title stands, an agent's only if no chat in it is hidden (one not listed here is not hidden).
   const stands=()=>group.ownTitle||group.owner&&(group.chats??members).every(key=>{const member=this.refOf(key);return!!member&&viewer.mayView(member);});
   // A place that is a project now holds nothing: the project is shown and its group waits, the owner's too.
   if(!(chats.length>1||(place===null||chats.length)&&stands())||!viewer.mayView(ref))continue;
   const seen={key:`group:${group.id}`,ref,title:group.title,chats,place:group.place};groups.set(group.id,seen);for(const key of chats)groupOf.set(key,seen);
  }
  return{tree,shown,groups,groupOf};
 }
 /** The chats above this one, from the top. */
 private above(chat:Shown,{tree,shown}:Reading){
  const path:Array<{ref:NodeRef;title:string}>=[],seen=new Set([chat.key]);
  // A chat above that may not be shown ends the path; nothing over it is named either.
  for(let at=tree.parents.get(chat.key)??null;at!==null&&!seen.has(at);at=tree.parents.get(at)??null){
   const above=shown.get(at);if(!above)break;
   seen.add(at);path.unshift({ref:above.ref,title:above.title});
  }
  return path;
 }
 /** Where the chats of a group are found once it is removed: under which chat, or (null) on their own. Only chats this viewer sees count. */
 private leaves(group:ShownGroup,state:Reading):{chats:Array<{under:string|null;count:number}>}{
  const under=new Map<string|null,number>(),place=group.place===null?undefined:state.shown.get(group.place);
  for(const key of group.chats){
   const path=this.above(state.shown.get(key)!,state),title=(path.find(step=>step.ref===place?.ref)??path.at(-1))?.title??null;
   under.set(title,(under.get(title)??0)+1);
  }
  return{chats:[...under].map(([title,count])=>({under:title,count}))};
 }
 private item(chat:Shown,state:Reading){
  const {tree,shown,groupOf}=state,path=this.above(chat,state);
  const group=groupOf.get(chat.key);if(group)path.splice(0,path.length,{ref:group.ref,title:group.title});
  return{ref:chat.ref,title:chat.title,kind:'conversation' as const,role:tree.projects.has(chat.key)?'front-door' as const:path.length?'worker' as const:'unassigned' as const,
   primaryPath:path,visibleChildCount:[...shown.keys()].filter(key=>tree.parents.get(key)===chat.key).length,digestVersion:null,sourceFreshness:chat.at};
 }
 private groupItem(group:ShownGroup){return{ref:group.ref,title:group.title,kind:'effort' as const,role:'effort' as const,primaryPath:[],visibleChildCount:group.chats.length,digestVersion:null,sourceFreshness:null,metadata:{}};}
 private envelope(viewer:GraphViewer){
  const whole=this.deps.rests?.()===true;
  return{basis:'chief-of-staff-tree',revision:'chief-of-staff-tree',asOf:new Date().toISOString(),partial:!whole,partialReasons:whole?[]:[{reason:'graph-pending'}],replicationState:whole?'current':'pending',
   ...(!whole&&this.deps.holdsRecord?.()===true?{ownGroupsLoading:true}:{}),
   capabilities:{ownerCorrections:viewer.hasFullCorrectionScope?.()===true,ownerErasure:false}};
 }
 private page<T extends {key:string;title:string}>(chats:T[],cursor:string|null):{rows:T[];nextCursor:string|null}|null{
  const at=(chat:T)=>JSON.stringify([chat.title.toLowerCase(),chat.key]);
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
 private whole(viewer:GraphViewer,listedOnly:boolean,projects:readonly TreeProject[],ask:(state:Reading)=>ReadResult):ReadResult|null{
  const state=this.read(viewer);if(!state||state==='off')return null;
  const {tree,shown,groups,groupOf}=state,above=(key:string)=>{const parent=tree.parents.get(key)??null;return parent!==null&&shown.has(parent)?parent:null;};
  this.reading={chats:[...shown.values()].filter(chat=>chat.listed||!listedOnly||groupOf.has(chat.key)),parents:new Map([...shown.keys()].map(key=>[key,above(key)])),
   projects:new Set(projects.filter(project=>project.source!=='registry').map(project=>project.conversationKey)),root:tree.root,
   groups,events:groupEvents(groups.values(),key=>shown.get(key)?.ref)};
  const answer=ask(state);
  return answer.status===200?{status:200,body:{...answer.body,...this.envelope(viewer)}}:answer;
 }
 /** The list: every chat with the projects above it, or only the groups that stand on their own. */
 roots(viewer:GraphViewer,q:{view:'overview'|'all';q:string|null;cursor:string|null}):ReadResult|null{
  return this.whole(viewer,true,[],state=>{
   const answer=this.model.roots(viewer,q);if(answer.status!==200)return answer;
   const items=(answer.body.items as Array<{ref:NodeRef}>).map(item=>{
    const chat=state.shown.get(cosConversationKey(item.ref as ConversationRef,this.deps.telegramChatId())??'');return chat?{...item,...this.item(chat,state)}:item;});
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
  if(ref.kind==='effort'){
   return this.whole(viewer,false,[],state=>{
    const answer=this.model.node(viewer,ref,{cursor}),group=state.groups.get(ref.id);
    // At rest the owner can give a group another name or remove it. Nothing else of it changes, so there is one version of it.
    return answer.status===200&&group&&this.takesGroups(viewer)?{status:200,body:{...answer.body,correction:{replacesPlacementEventIds:[],moveEligible:false,headerVersion:0,headerForgotten:false,removal:this.leaves(group,state)}}}:answer;
   });
  }
  const state=this.read(viewer);if(!state||state==='off')return null;
  const key=cosConversationKey(ref as ConversationRef,this.deps.telegramChatId()),chat=key?state.shown.get(key):undefined;
  if(!key||!chat)return this.notFound();
  const {tree,shown}=state,page=this.page([...shown.values()].filter(row=>tree.parents.get(row.key)===key),cursor);if(!page)return this.stale();
  const node=this.item(chat,state),reason=this.refused(key,null,state);
  return{status:200,body:{...this.envelope(viewer),node,path:node.primaryPath,children:{items:page.rows.map(row=>this.item(row,state)),nextCursor:page.nextCursor},
   links:[],provenance:[],digest:null,
   ...(viewer.hasFullCorrectionScope?.()===true?{correction:{replacesPlacementEventIds:[],moveEligible:reason===null,...(reason?{reason}:{})}}:{})}};
 }
 /** At rest the owner's save writes straight into this list, which knows the groups; before that a group is the graph's own matter. */
 private takesGroups(viewer:GraphViewer):boolean{return this.deps.rests?.()===true&&viewer.hasFullCorrectionScope?.()===true;}
 /** The projects this chat can stand under, and at rest the groups, by title. */
 destinations(viewer:GraphViewer,ref:NodeRef,q:string|null,cursor:string|null):ReadResult|null{
  if(viewer.hasFullCorrectionScope?.()!==true)return null; // someone who may only look is offered no places
  const state=this.read(viewer);if(!state||state==='off')return null;
  const key=cosConversationKey(ref as ConversationRef,this.deps.telegramChatId());if(!key||!state.shown.has(key))return this.notFound();
  const needle=(q??'').trim().toLowerCase();
  const groups=this.takesGroups(viewer)&&this.intoGroup(key,state)===null?[...state.groups.values()]:[];
  const page=this.page<Shown|ShownGroup>([...[...state.shown.values()].filter(row=>this.refused(key,row.key,state)===null),...groups].filter(row=>row.title.toLowerCase().includes(needle)),cursor);
  if(!page)return this.stale();
  return{status:200,body:{...this.envelope(viewer),items:page.rows.map(row=>'chats' in row?this.groupItem(row):this.item(row,state)),nextCursor:page.nextCursor}};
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
 /** Why this chat cannot go into a group or out of every place, or null. The chat a group is made of holds it together. */
 private intoGroup(chat:string,state:Reading):string|null{return this.refused(chat,null,state)??([...state.groups.values()].some(group=>group.place===chat)?'holds-group':null);}
 /** The chat and the place a move names, for the save; null when they cannot be named in this list. */
 placeOf(change:Move):PlaceInList|null{
  const key=(ref:NodeRef)=>cosConversationKey(ref as ConversationRef,this.deps.telegramChatId()),{parent}=change;
  const chat=change.subject.kind==='conversation'?key(change.subject):null,under=parent?.kind==='conversation'?key(parent):null;
  return chat&&(parent?.kind!=='conversation'||under)?{chat,parent:under,group:parent?.kind==='effort'?parent.id:null}:null;
 }
 private judge(viewer:GraphViewer,change:Move):{reason:string|null}|'hidden'|'off'|null{
  const rests=this.takesGroups(viewer);
  if(change.subject.kind!=='conversation'||change.parent?.kind==='effort'&&!rests)return'off'; // a group is the graph's own matter
  const state=this.read(viewer);if(!state||state==='off')return state;
  const to=this.placeOf(change);
  if(!to||!state.shown.has(to.chat)||to.parent!==null&&!state.shown.has(to.parent)||to.group!==null&&!state.groups.has(to.group))return'hidden';
  return{reason:rests&&to.parent===null?this.intoGroup(to.chat,state):this.refused(to.chat,to.parent,state)};
 }
 /** May this viewer see the group now? Null when the list could not be read. */
 showsGroup(viewer:GraphViewer,id:string):boolean|null{const state=this.read(viewer);return!state||state==='off'?null:state.groups.has(id);}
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
