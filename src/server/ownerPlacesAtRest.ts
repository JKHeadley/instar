/**
 * The owner's own Move, Undo, New group and removal of a group while the shared conversation graph rests: written straight into the project
 * list (ChatPlacements), where every list reads them at once. Nothing here opens, seals or waits for the graph.
 *
 * The answers have the graph's shape. The caller has already resolved the owner; `may` asks for the same right again
 * right before the write, and so do the places. What may not be seen answers like what does not exist.
 */
import {NEW_GROUP_TITLE,type ChatPlacements,type OwnerSave,type OwnerSaved} from '../core/ChatPlacements.js';
import type {GraphOwnerChange} from '../core/ConversationGraphOwnerIntent.js';
import {exactFields} from '../core/GraphWitnessTypes.js';
import {validateNodeRef} from '../core/conversationGraph.js';
import type {GraphViewer} from '../core/conversationGraphRead.js';
import type {ChatMovePlaces} from './chatMovePlaces.js';

export interface OwnerPlacesAtRestDeps {
 places:ChatMovePlaces;placements:ChatPlacements;owner:GraphViewer;isCurrent():boolean;machine:{machineId:string;name:string};
 /** The id of the owner's change behind a request, the same for the same request. It carries who made it. */
 key(requestId:string):string;
}
/** The owner removes a group. The shared graph has no such change, so this is read here only and never sealed. */
export type RemoveGroup={kind:'remove-effort';effort:{kind:'effort';id:string}};
export function parseRemoveGroup(raw:unknown):RemoveGroup|null{
 const value=raw as RemoveGroup|null|undefined;if(value?.kind!=='remove-effort'||!exactFields(value,['kind','effort']))return null;
 const effort=validateNodeRef(value.effort);return effort?.kind==='effort'?{kind:'remove-effort',effort:{kind:'effort',id:effort.id}}:null;
}
type Answer={status:number;body:Record<string,unknown>};
const REQUEST=/^[A-Za-z0-9_.:-]{8,160}$/,none={requestState:'not-recorded'};
const refused=(status:number,code:string,extra:Record<string,unknown>={}):Answer=>({status,body:{code,...extra,...none}});
const outcome=(result:Exclude<OwnerSave,'saved'>):Answer=>result==='not-allowed'?refused(409,'move-ineligible'):result==='changed'?refused(409,'undo-unavailable'):refused(503,'conversation-graph-unavailable');

export class OwnerPlacesAtRest {
 constructor(private readonly deps:OwnerPlacesAtRestDeps){}
 private may=():boolean=>this.deps.isCurrent()&&this.deps.owner.hasFullCorrectionScope?.()===true;
 private reply(requestId:string,saved:OwnerSaved|null):Answer{
  const removal=saved?.chat===null&&saved.title===null,undoable=!!saved&&(saved.chat!==null||removal),back=undoable&&saved.takenBack;
  return{status:200,body:{wireVersion:2,requestId,operationKey:`placed:${this.deps.key(requestId)}`,state:back?'canceled':'committed',rests:true,custody:{kind:'recorded-here',machine:this.deps.machine},
   sync:{state:'ready'},waitingMachines:[],cancelEligible:false,
   ...(saved?.chat===null&&!removal?{effort:{kind:'effort',id:saved.group},headerId:saved.group}:{}),
   ...(undoable&&saved.current?{...(removal?{}:{shownInProjects:true}),undoToken:requestId}:{})}};
 }
 /** Null: this list holds no such change, or none this viewer may see. */
 status(requestId:string):Answer|null{
  const {placements,places,owner,key}=this.deps,saved=placements.ownerSaved(key(requestId));
  if(saved===null)return refused(503,'conversation-graph-unavailable');
  if(!saved)return null;
  // A removed group is shown to nobody. The answer says only what this owner's own request said.
  if(saved.chat===null&&saved.title===null)return this.reply(requestId,saved);
  const ref=saved.chat===null?null:places.refOf(saved.chat);
  return(ref?owner.mayView(ref):saved.chat===null&&places.showsGroup(owner,saved.group)===true)?this.reply(requestId,saved):null;
 }
 async save(requestId:string,change:GraphOwnerChange|RemoveGroup):Promise<Answer>{
  const {placements,places,owner,key}=this.deps,intent=key(requestId);
  const before=placements.ownerSaved(intent);
  if(before)return this.same(before,change)?this.status(requestId)??refused(404,'not-found'):refused(409,'idempotency-conflict');
  if(change.kind==='set-front-door')return refused(409,'front-door-ineligible');
  let result:OwnerSave;
  if(change.kind==='set-primary-placement'){
   const why=places.refusal(owner,change),to=places.placeOf(change);if(why)return why;
   if(!to)return refused(404,'not-found');
   result=await placements.ownerPlaces(to.chat,{parent:to.parent,group:to.group},intent,()=>this.may()&&places.refusal(owner,change)===null);
  }else{
   const id=change.kind!=='create-effort'&&change.effort.kind==='effort'?change.effort.id:null,title=change.kind==='set-effort-title'?change.title:change.kind==='create-effort'?NEW_GROUP_TITLE:null;
   if(change.kind==='create-effort'&&change.projectScope.length)return refused(409,'project-scope-conflict'); // a group here belongs to no project
   const seen=id===null||places.showsGroup(owner,id);if(!seen)return seen===null?refused(503,'conversation-graph-unavailable'):refused(404,'not-found');
   result=await placements.ownerGroup(id,title,intent,()=>this.may()&&(id===null||places.showsGroup(owner,id)===true));
  }
  if(!this.may())return{status:403,body:{code:'hierarchy-owner-only'}};
  return result==='saved'?this.status(requestId)??refused(503,'conversation-graph-unavailable'):outcome(result);
 }
 /** The same request again must ask for the same thing. */
 private same(saved:OwnerSaved,change:GraphOwnerChange|RemoveGroup):boolean{
  if(change.kind==='remove-effort')return saved.chat===null&&saved.title===null&&saved.group===change.effort.id;
  if(saved.chat===null)return change.kind==='create-effort'?saved.title===NEW_GROUP_TITLE:change.kind==='set-effort-title'&&change.effort.kind==='effort'&&change.effort.id===saved.group&&change.title===saved.title;
  const to=change.kind==='set-primary-placement'?this.deps.places.placeOf(change):null;
  return!!to&&to.chat===saved.chat&&to.group===saved.group&&(to.group!==null||to.parent===saved.parent);
 }
 /** `token` is the request of the move itself: its id is made with who asks, so nobody takes back what another made. */
 async undo(requestId:unknown,token:unknown):Promise<Answer>{
  if(typeof requestId!=='string'||!REQUEST.test(requestId))return refused(400,'invalid-request-id');
  if(typeof token!=='string'||!REQUEST.test(token))return refused(409,'undo-unavailable');
  const {placements,places,owner,key}=this.deps,intent=key(token),saved=placements.ownerSaved(intent);
  if(saved===null)return refused(503,'conversation-graph-unavailable');
  const ref=saved&&saved.chat!==null?places.refOf(saved.chat):null,sees=()=>ref?owner.mayView(ref):saved?.chat===null&&saved.title===null;
  if(!sees())return refused(409,'undo-unavailable');
  const result=await placements.ownerUndoes(intent,()=>this.may()&&sees());
  if(!this.may())return{status:403,body:{code:'hierarchy-owner-only'}};
  return result==='saved'?this.reply(requestId,null):outcome(result);
 }
}
