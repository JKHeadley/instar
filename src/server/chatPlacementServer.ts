/** What the Chief of Staff tree needs from the running server to place chats: the owner's own choices, and which machines cannot read a placement yet. */
import fs from 'node:fs';
import path from 'node:path';
import {nodeKey,reduceGraph,validateGraphEvent,validateNodeRef,type ConversationRef,type GraphEvent,type NodeRef} from '../core/conversationGraph.js';
import {graphOperationKey} from '../core/GraphWitnessTypes.js';
import type {ChatPlacements} from '../core/ChatPlacements.js';
import type {ConversationGraphQueuedIntentSpool} from '../core/ConversationGraphQueuedIntent.js';
import type {MachineCapacity} from '../core/types.js';
import type {OwnerPlaced} from './ConversationGraphOwnerChanges.js';
import type {ConversationGraphReplicationRuntime} from './ConversationGraphReplicationRuntime.js';
import {cosConversationKey} from './ConversationGroupProjectDrafts.js';

type Runtime=ConversationGraphReplicationRuntime;
type OwnerQueue=Pick<ConversationGraphQueuedIntentSpool,'pendingPage'>;

/**
 * Every chat the owner has a choice for, as a Chief of Staff key: a place or a removal the shared graph holds, certified
 * or not, and each change of his that is saved here and waits. The graph does not have to be ready. Null when any of it
 * could not be read, so that nothing is placed over a choice nobody could see.
 */
export async function ownerChoices(runtime:Runtime|null,queue:(()=>Promise<OwnerQueue>)|null,stateDir:string,telegramChatId:string):Promise<ReadonlySet<string>|null>{
 try{
  const out=new Set<string>(),add=(raw:unknown)=>{const ref=validateNodeRef(raw);const key=ref?.kind==='conversation'?cosConversationKey(ref,telegramChatId):null;if(key)out.add(key);};
  // A graph that holds events but is not open cannot be asked.
  if(!runtime&&!empty(stateDir,'conversation-graph-source'))return null;
  for(const record of runtime?[...runtime.source.recordsForRepair(),...await runtime.source.controlIntents(),...await runtime.intake.reservations()]:[]){
   if(record.coreType!=='graph-event')continue;
   const event=validateGraphEvent(record.core);
   if(!event)return null;
   if(event.op==='set-primary-placement'&&event.authority!=='import')add(event.subject);
   else if(event.op==='set-front-door')add(event.frontDoor);
  }
  if(!runtime&&empty(stateDir,SEALED))return out;
  const waiting:OwnerQueue|undefined=runtime?.intake.ownerQueue??await queue?.();
  if(!waiting)return null;
  for(let cursor:string|null=null,page=0;page<1000;page++){
   const read:Awaited<ReturnType<OwnerQueue['pendingPage']>>=await waiting.pendingPage(cursor);
   for(const {change} of read.intents){const c=change as {subject?:unknown;conversation?:unknown};add(c.subject);add(c.conversation);}
   if(read.nextCursor===null)return out;
   cursor=read.nextCursor;
  }
  return null;
 }catch{return null;} // @silent-fallback-ok: the caller refuses the batch with owner-changes-unreadable
}

/** Changes of the owner that this machine keeps as sealed files, from before they were written straight into the list. */
export function holdsSealedChanges(stateDir:string):boolean{return!empty(stateDir,SEALED);}

const SEALED=path.join('conversation-graph-intake','queued-owner-intents');
function empty(stateDir:string,name:string):boolean{
 try{return fs.readdirSync(path.join(stateDir,'state',name)).length===0;}
 catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return true;throw error;}
}

/** The machines that answer now and run a version without placements. They are named in the answer and hold nothing:
 *  an older version keeps the whole record, and every reader folds the records again after its update. */
export function machinesWithoutPlacements(capacities:Capacities,selfId:string|null):string[]|null{
 return machinesWithout('chatPlacements',capacities,selfId);
}

/** The machines that answer now and would drop the link of "this message answers that one", and then call the message unproven. */
export function machinesWithoutQuotedReplies(capacities:Capacities,selfId:string|null):string[]|null{
 return machinesWithout('quotedReplies',capacities,selfId);
}

type Capacities=readonly Pick<MachineCapacity,'machineId'|'online'|'nickname'|'seamlessnessFlags'>[]|null;
function machinesWithout(ability:'chatPlacements'|'quotedReplies',capacities:Capacities,selfId:string|null):string[]|null{
 if(!capacities)return selfId?null:[];
 return capacities.filter(c=>c.machineId!==selfId&&c.online&&c.seamlessnessFlags?.[ability]!==true).map(c=>c.nickname||c.machineId);
}

/** The conversation a group opens with, when the graph can say it. */
function frontDoor(runtime:Runtime|null,effort:NodeRef):ConversationRef|null{
 if(!runtime?.isReady())return null;
 const {records}=runtime.projection(),byId=new Map(records.map(r=>[r.packet.eventId,r]));
 const events=records.filter(r=>r.coreType==='graph-event').map(r=>validateGraphEvent(r.core)).filter((e):e is GraphEvent=>e!==null);
 const graph=reduceGraph(events,{verify:event=>{const record=byId.get(graphOperationKey('graph-event',event.eventId));return !!record&&runtime.source.verifyHistoricalRecord(record);}});
 return graph.frontDoorOf.get(nodeKey(effort))??null;
}

/** The owner's saved move, written into the tree at once. His change itself is saved already; false when the tree does not say the same yet. */
export function ownerPlacedInTree(deps:{placements():ChatPlacements|null;runtime():Runtime|null;telegramChatId():string;mayPresent(ref:NodeRef):boolean}):OwnerPlaced{
 return async(key,change,madeAt)=>{
  try{
   const placements=deps.placements();if(!placements)return true;
   let ok=true;
   if(change===null)ok=await placements.ownerCanceled(key);
   else if(change.kind==='set-primary-placement'&&change.subject.kind==='conversation'){
    const chat=cosConversationKey(change.subject,deps.telegramChatId());if(!chat)return true;
    const door=change.parent===null?null:change.parent.kind==='conversation'?change.parent:frontDoor(deps.runtime(),change.parent);
    // A group without a conversation of its own, or with one that is not shown, cannot be named in the tree. The chat then
    // stands under nothing there: the project he took it out of must not look like his new choice. The shared graph shows the group.
    const parent=door&&deps.mayPresent(door)?cosConversationKey(door,deps.telegramChatId()):null;
    ok=await placements.ownerMoved(chat,parent,key,madeAt);
   }
   if(!ok)console.warn('[chat-placements] an owner move is saved, but the Chief of Staff tree could not take it yet');
   return ok;
  }catch(error){console.warn(`[chat-placements] an owner move did not reach the Chief of Staff tree: ${error instanceof Error?error.message:String(error)}`);return false;} // @silent-fallback-ok: logged, and false makes a refusal wait and a cancel answer 503
 };
}
