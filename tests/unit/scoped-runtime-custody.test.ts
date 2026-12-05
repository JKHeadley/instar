import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PendingInboundStore, scopedRuntimePreparationMayCreate, type ScopedRuntimeEvent, type ScopedRuntimeRow } from '../../src/core/PendingInboundStore.js';
import { ScopedRuntimeCustody, type ScopedRuntimeCustodyDeps, type ScopedRuntimeSubmission } from '../../src/core/ScopedRuntimeCustody.js';
import { runInboundQueueBootSweep } from '../../src/core/inboundQueueBootSweep.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const bounds={maxPerSession:4,maxTotal:16,hardMaxTotal:16,maxPayloadBytes:256*1024};
describe('scoped native runtime custody in the canonical pending-inbound store',()=>{
  let root:string,store:PendingInboundStore,now:number,epoch:number,allowed:boolean;
  let deps:ScopedRuntimeCustodyDeps,adapter:ScopedRuntimeCustody;
  const input=()=>({platform:'app',conversationKey:'room-one',messageId:'original-message',body:'My original words',
    submissionText:'Shaped current audience bootstrap',audienceKey:'person:sam',senderEnvelope:{personKey:'sam'},
    sessionId:'session-one',runtimeId:'runtime-one',ownerEpoch:epoch});
  const get=(seq:number)=>store.getScopedRuntime(seq)!;
  const event=(row:ScopedRuntimeRow,kind:ScopedRuntimeEvent['kind'],extra:Partial<ScopedRuntimeEvent>={}):ScopedRuntimeEvent=>({
    id:`${row.seq}:${kind}`,kind,inputId:row.data.binding!.inputId,runtimeId:row.data.binding!.runtimeId,
    sessionId:row.data.binding!.sessionId,audienceKey:row.data.audienceKey,at:now,...extra,
  });
  beforeEach(()=>{
    root=fs.mkdtempSync(path.join(os.tmpdir(),'scoped-custody-test-'));store=PendingInboundStore.open('fixture',root);
    now=100000;epoch=1;allowed=true;
    deps={store,machineId:'machine-one',now:()=>now,bounds,reviewMs:1000,claimMs:5000,
      currentAuthority:()=>({machineId:'machine-one',epoch}),checkAudience:()=>allowed,
      submitInitial:vi.fn(()=>true),inspectNativeAndDeliveryEvidence:vi.fn(async()=>({processState:'live' as const})),
      sendExactNotice:vi.fn(async()=> 'notice-receipt')};
    adapter=new ScopedRuntimeCustody(deps);
  });
  afterEach(()=>{store.close();SafeFsExecutor.safeRmSync(root,{recursive:true,force:true,operation:'tests/unit/scoped-runtime-custody.test.ts'});});

  it('commits canonical identity/body and a started binding before synchronous private publication',()=>{
    deps.submitInitial=vi.fn((submission:ScopedRuntimeSubmission)=>{
      const saved=get(submission.row.seq);
      expect(saved.messageId).toBe('original-message');expect(saved.body).toBe('My original words');
      expect(saved.data.submissionText).toBe('Shaped current audience bootstrap');
      expect(saved.data.binding?.inputId).toBe(submission.inputId);
      expect(submission.custody.sequence).toBe(saved.seq);expect(submission.custody.messageId).toBe(saved.messageId);
      return true;
    });
    const receipt=adapter.acceptAndSubmit(input());
    expect(receipt).toMatchObject({status:'pending',custody:{kind:'recorded-here',machineId:'machine-one'}});
    expect(deps.submitInitial).toHaveBeenCalledOnce();
    expect(adapter.acceptAndSubmit({...input(),sessionId:'new-session',runtimeId:'new-runtime'}).seq).toBe(receipt.seq);
    expect(deps.submitInitial).toHaveBeenCalledOnce();
  });
  it('captures the sealed generation at intake and refuses a later generation before recovery',async()=>{
    let generation='a'.repeat(64);
    deps.currentAuthority=()=>({machineId:'machine-one',epoch,generation});
    const accepted=adapter.acceptAndSubmit(input());
    expect(get(accepted.seq).data.custodyGeneration).toBe(generation);
    generation='b'.repeat(64);
    vi.mocked(deps.submitInitial).mockClear();
    await adapter.runDue();
    expect(deps.submitInitial).not.toHaveBeenCalled();
    expect(deps.inspectNativeAndDeliveryEvidence).not.toHaveBeenCalled();
    expect(get(accepted.seq).data.custodyGeneration).toBe('a'.repeat(64));
    expect(()=>adapter.acceptAndSubmit(input())).toThrow('scoped-custody-identity-conflict');
  });
  it('does not submit when the sealed generation changes during empty-runtime preparation',async()=>{
    let generation='a'.repeat(64);
    deps.currentAuthority=()=>({machineId:'machine-one',epoch,generation});
    const row=store.acceptScopedRuntime({...input(),custodyGeneration:generation,now},bounds);
    deps.recoverKnownUnsubmitted=vi.fn(async()=>{
      generation='b'.repeat(64);
      return {sessionId:'later-session',runtimeId:'later-runtime'};
    });
    await adapter.runDue();
    expect(deps.recoverKnownUnsubmitted).toHaveBeenCalledOnce();
    expect(deps.submitInitial).not.toHaveBeenCalled();
    expect(get(row.seq).data.binding).toBeNull();
    expect(get(row.seq).body).toBe(input().body);
  });
  it('looks up only the exact original platform/conversation/message and projects no private body or authority',()=>{
    const accepted=adapter.acceptAndSubmit(input());
    expect(store.findScopedRuntime('app','room-one','original-message')?.seq).toBe(accepted.seq);
    expect(adapter.receiptFor('app','room-one','original-message')).toEqual({seq:accepted.seq,status:'pending',custody:{kind:'recorded-here',machineId:'machine-one'}});
    for(const tuple of [['telegram','room-one','original-message'],['app','another-room','original-message'],['app','room-one','another-message']]) {
      expect(adapter.receiptFor(tuple[0],tuple[1],tuple[2])).toBeNull();
    }
    const projected=JSON.stringify(adapter.receiptFor('app','room-one','original-message'));
    expect(projected).not.toContain('My original words');expect(projected).not.toContain('Shaped current audience bootstrap');
    expect(projected).not.toContain('runtime-one');expect(projected).not.toContain('senderEnvelope');
  });
  it('retains an empty canonical media-message text separately from its nonempty shaped submission',()=>{
    const receipt=adapter.acceptAndSubmit({...input(),messageId:'media-only',body:'',submissionText:'A shared image was attached.'});
    expect(get(receipt.seq).body).toBe('');expect(get(receipt.seq).data.submissionText).toBe('A shared image was attached.');
    expect(deps.submitInitial).toHaveBeenCalledOnce();
  });
  it('never exposes scoped custody to legacy dispatch, TTL, eviction, transition or pruning',()=>{
    const receipt=adapter.acceptAndSubmit(input());
    expect(store.selectEligibleHeads(new Date(now+999999999).toISOString(),100)).toEqual([]);
    expect(store.listTtlExpired(new Date(now+999999999).toISOString(),1)).toEqual([]);
    expect(store.listNonTerminal()).toEqual([]);
    expect(store.getRow(receipt.seq)).toBeNull();
    expect(store.claim(receipt.seq,new Date(now).toISOString())).toBeNull();
    expect(store.transition(receipt.seq,'queued','dropped-overflow',{nowIso:new Date(now).toISOString()})).toBe(false);
    expect(get(receipt.seq).body).toBe('My original words');
  });
  it('retains a publication failure as ambiguous and never automatically redrives it',async()=>{
    deps.submitInitial=vi.fn(()=>{throw new Error('ack lost after publication');});
    const receipt=adapter.acceptAndSubmit(input());
    expect(get(receipt.seq).data.status).toBe('ambiguous');
    deps.recoverKnownUnsubmitted=vi.fn(async()=>({sessionId:'new-session',runtimeId:'new-runtime'}));
    now+=1001;await adapter.runDue();
    expect(deps.recoverKnownUnsubmitted).not.toHaveBeenCalled();expect(deps.submitInitial).toHaveBeenCalledOnce();
    expect(get(receipt.seq).data.binding?.runtimeId).toBe('runtime-one');
  });
  it('recovers definitely unsubmitted canonical input only under a new live claim',async()=>{
    const row=store.acceptScopedRuntime({...input(),now},bounds);
    deps.recoverKnownUnsubmitted=vi.fn(async()=>({sessionId:'new-session',runtimeId:'new-runtime'}));
    const result=await adapter.runDue();
    expect(result.outcomes).toEqual([{caseId:String(row.seq),disposition:'continued'}]);
    expect(get(row.seq).data.binding?.runtimeId).toBe('new-runtime');
    expect(deps.submitInitial).toHaveBeenCalledOnce();
  });
  it('uses the actual one-use creation predicate and refuses spent or unknown marker values',()=>{
    expect(scopedRuntimePreparationMayCreate({binding:null})).toBe(true);
    expect(scopedRuntimePreparationMayCreate({binding:null,preparationStarted:true})).toBe(false);
    expect(scopedRuntimePreparationMayCreate({binding:null,preparationStarted:false as never})).toBe(false);
    expect(scopedRuntimePreparationMayCreate({binding:{} as never})).toBe(false);
  });
  it('durably spends one automatic creation before a fault and retains input through repeated passes and restart',async()=>{
    const row=store.acceptScopedRuntime({...input(),now},bounds);
    let creates=0;
    deps.recoverKnownUnsubmitted=vi.fn(async(current:ScopedRuntimeRow,{mayCreate}:{mayCreate:boolean})=>{
      expect(get(current.seq).data.preparationStarted).toBe(true);
      if(mayCreate)creates++;
      throw new Error('permanent runtime preparation failure');
    });
    for(let pass=0;pass<3;pass++) {await adapter.runDue();now+=1001;}
    store.close();store=PendingInboundStore.open('fixture',root);deps.store=store;adapter=new ScopedRuntimeCustody(deps);
    for(let pass=0;pass<3;pass++) {await adapter.runDue();now+=1001;}
    expect(creates).toBe(1);expect(deps.recoverKnownUnsubmitted).toHaveBeenCalledTimes(6);
    expect(vi.mocked(deps.recoverKnownUnsubmitted!).mock.calls.map(call=>call[1].mayCreate)).toEqual([true,false,false,false,false,false]);
    expect(get(row.seq)).toMatchObject({body:'My original words',data:{preparationStarted:true,binding:null,status:'waiting',
      reason:'runtime-preparation-outcome-unknown-input-unsubmitted',noticeReceipt:'notice-receipt'}});
    expect(deps.submitInitial).not.toHaveBeenCalled();expect(deps.sendExactNotice).toHaveBeenCalledOnce();
  });
  it('reattaches a later existing runtime once without spending another creation after restart',async()=>{
    const row=store.acceptScopedRuntime({...input(),now},bounds);let creates=0,existing=false;
    deps.recoverKnownUnsubmitted=vi.fn(async(_row:ScopedRuntimeRow,{mayCreate}:{mayCreate:boolean})=>{
      if(mayCreate) {creates++;throw new Error('creation outcome unavailable');}
      return existing?{sessionId:'existing-session',runtimeId:'existing-runtime'}:null;
    });
    await adapter.runDue();now+=1001;
    store.close();store=PendingInboundStore.open('fixture',root);deps.store=store;adapter=new ScopedRuntimeCustody(deps);
    await adapter.runDue();now+=1001;existing=true;await adapter.runDue();now+=1001;await adapter.runDue();
    expect(creates).toBe(1);expect(deps.submitInitial).toHaveBeenCalledOnce();
    expect(get(row.seq).data.binding).toMatchObject({sessionId:'existing-session',runtimeId:'existing-runtime'});
    expect(vi.mocked(deps.recoverKnownUnsubmitted!).mock.calls.map(call=>call[1].mayCreate)).toEqual([true,false,false]);
  });
  it('cannot authorize creation with a stale claim and rechecks ownership after the durable marker',async()=>{
    const row=store.acceptScopedRuntime({...input(),now},bounds);
    const claim=store.claimScopedRecovery(row.seq,'machine-one',now,now+1)!;
    expect(store.beginScopedRuntimePreparation(row.seq,{...claim,generation:claim.generation+1},now)).toBeNull();
    now+=2;
    expect(store.beginScopedRuntimePreparation(row.seq,claim,now)).toBeNull();
    const actual=store.beginScopedRuntimePreparation.bind(store);
    const begin=vi.spyOn(store,'beginScopedRuntimePreparation').mockImplementation((...args)=>{
      const saved=actual(...args);epoch++;return saved;
    });
    deps.recoverKnownUnsubmitted=vi.fn(async()=>({sessionId:'should-not-run',runtimeId:'should-not-run'}));
    await adapter.runDue();
    expect(get(row.seq).data.preparationStarted).toBe(true);
    expect(deps.recoverKnownUnsubmitted).not.toHaveBeenCalled();expect(deps.submitInitial).not.toHaveBeenCalled();
    expect(get(row.seq).body).toBe('My original words');begin.mockRestore();
  });
  it('atomically transfers only the exact local app source into scoped custody without calling it delivered',()=>{
    const source=store.enqueue({sessionKey:'app:room-one',messageId:'original-message',payload:JSON.stringify({kind:'app-forward',seed:'fixture',event:{kind:'message',conversationKey:'room-one',messageId:'original-message',text:'My original words'}}),reason:'fixture',
      tenure:null,nowIso:new Date(now).toISOString(),monoMs:null,bootSessionId:null},bounds);
    if(source.result!=='queued')throw new Error('fixture did not enqueue');
    expect(store.claim(source.seq,new Date(now).toISOString())).not.toBeNull();
    expect(store.transition(source.seq,'claimed','scoped-transferred',{nowIso:new Date(now).toISOString()})).toBe(false);
    const child=adapter.acceptAndSubmit(input());
    expect(store.transferLegacyToScoped(source.seq,child.seq,'foreign-machine',new Date(now).toISOString())).toBe(false);
    expect(JSON.parse(store.getRow(source.seq)!.payload!).event.text).toBe('My original words');
    expect(store.transferLegacyToScoped(source.seq,child.seq,'machine-one',new Date(now).toISOString())).toBe(true);
    expect(store.getRow(source.seq)).toMatchObject({state:'scoped-transferred',terminal_reason:`scoped-custody:${child.seq}`,payload:null});
    expect(get(child.seq).body).toBe('My original words');
    expect(store.counts().delivered24h).toBe(0);
    expect(store.transferLegacyToScoped(source.seq,child.seq,'machine-one',new Date(now).toISOString())).toBe(true);
  });
  it('records a pre-effect scoped intent separately from injection and never authorizes a duplicate handoff',()=>{
    const source=store.enqueue({sessionKey:'app:room-one',messageId:'original-message',payload:JSON.stringify({kind:'app-forward',seed:'fixture',
      event:{kind:'message',conversationKey:'room-one',messageId:'original-message',text:'My original words'}}),reason:'fixture',
      tenure:null,nowIso:new Date(now).toISOString(),monoMs:null,bootSessionId:null},bounds);
    if(source.result!=='queued')throw new Error('fixture did not enqueue');
    expect(store.writeScopedHandoffIntentIfClaimed(source.seq,'app:room-one','original-message',new Date(now).toISOString())).toBe(false);
    store.claim(source.seq,new Date(now).toISOString());
    expect(store.writeScopedHandoffIntentIfClaimed(source.seq,'app:room-one','original-message',new Date(now).toISOString())).toBe(true);
    expect(store.hasReceipt('app:room-one','original-message','scoped-intent')).toBe(true);
    expect(store.hasReceipt('app:room-one','original-message')).toBe(false);
    expect(store.writeScopedHandoffIntentIfClaimed(source.seq,'app:room-one','original-message',new Date(now).toISOString())).toBe(false);
    expect(JSON.parse(store.getRow(source.seq)!.payload!).event.text).toBe('My original words');
  });
  it.each(['wrong-conversation','wrong-message','unclaimed','unbound-child','unknown-child','wrong-body'])('retains parent custody when transfer identity is invalid: %s',(fault)=>{
    const source=store.enqueue({sessionKey:fault==='wrong-conversation'?'app:another-room':'app:room-one',
      messageId:fault==='wrong-message'?'another-message':'original-message',payload:JSON.stringify({kind:'app-forward',seed:'fixture',event:{kind:'message',conversationKey:'room-one',messageId:'original-message',text:fault==='wrong-body'?'changed source':'My original words'}}),reason:'fixture',
      tenure:null,nowIso:new Date(now).toISOString(),monoMs:null,bootSessionId:null},bounds);
    if(source.result!=='queued')throw new Error('fixture did not enqueue');
    if(fault!=='unclaimed')store.claim(source.seq,new Date(now).toISOString());
    const child=fault==='unbound-child'?store.acceptScopedRuntime({...input(),now},bounds):get(adapter.acceptAndSubmit(input()).seq);
    expect(store.transferLegacyToScoped(source.seq,fault==='unknown-child'?999999:child.seq,'machine-one',new Date(now).toISOString())).toBe(false);
    expect(JSON.parse(store.getRow(source.seq)!.payload!).event.text).toBe(fault==='wrong-body'?'changed source':'My original words');
  });
  it('operates intent-only ambiguity on the existing cadence without exposing or replaying its body',async()=>{
    const source=store.enqueue({sessionKey:'app:room-one',messageId:'original-message',payload:JSON.stringify({kind:'app-forward',seed:'fixture',
      event:{kind:'message',conversationKey:'room-one',messageId:'original-message',text:'My original words'}}),reason:'fixture',
      tenure:null,nowIso:new Date(now).toISOString(),monoMs:null,bootSessionId:null},bounds);
    if(source.result!=='queued')throw new Error('fixture did not enqueue');
    store.claim(source.seq,new Date(now).toISOString());store.writeScopedHandoffIntentIfClaimed(source.seq,'app:room-one','original-message',new Date(now).toISOString());
    expect(adapter.classify('app','room-one')).toBe('managed');
    expect(adapter.classify('app','room-one','original-message')).toBe('managed');
    expect(adapter.classify('app','room-one','another-original')).toBe('unmanaged');
    expect(store.transition(source.seq,'claimed','expired',{nowIso:new Date(now).toISOString(),terminalReason:'generic-ttl'})).toBe(false);
    const unknown=store.getScopedHandoffIntent(source.seq)!;
    expect(unknown).toMatchObject({kind:'handoff-intent',body:'',senderEnvelope:null,data:{submissionText:'',status:'ambiguous',binding:null}});
    deps.recoverKnownUnsubmitted=vi.fn(async()=>({sessionId:'unsafe',runtimeId:'unsafe'}));
    deps.reportIntentAmbiguity=vi.fn(async(metadata)=>{
      expect(JSON.stringify(metadata)).not.toContain('My original words');expect(metadata.messageId).toBe('original-message');return 'intent-notice-receipt';
    });
    const result=await adapter.runDue();expect(result.outcomes).toContainEqual({caseId:String(source.seq),disposition:'ambiguous'});
    expect(deps.submitInitial).not.toHaveBeenCalled();expect(deps.recoverKnownUnsubmitted).not.toHaveBeenCalled();
    expect(deps.inspectNativeAndDeliveryEvidence).not.toHaveBeenCalled();
    expect(store.getScopedHandoffIntent(source.seq)!.data).toMatchObject({status:'ambiguous',noticeReceipt:'intent-notice-receipt',nextReviewAt:now+1000});
    now+=1001;await adapter.runDue();expect(deps.reportIntentAmbiguity).toHaveBeenCalledOnce();
    const summary=adapter.summary();expect(summary).toMatchObject({pending:1,scopedInputs:0,handoffIntents:1,oldestAt:100000});
    expect(summary.cases[0]).toMatchObject({caseId:String(source.seq),kind:'handoff-intent',status:'ambiguous'});
    expect(JSON.stringify(summary)).not.toContain('My original words');expect(JSON.stringify(summary)).not.toContain('senderEnvelope');
    expect(JSON.parse(store.getRow(source.seq)!.payload!).event.text).toBe('My original words');
  });
  it('structurally refuses to submit an intent-only case even with a valid recovery claim',()=>{
    const source=store.enqueue({sessionKey:'app:room-one',messageId:'original-message',payload:JSON.stringify({kind:'app-forward',seed:'fixture',
      event:{kind:'message',conversationKey:'room-one',messageId:'original-message',text:'My original words'}}),reason:'fixture',
      tenure:null,nowIso:new Date(now).toISOString(),monoMs:null,bootSessionId:null},bounds);
    if(source.result!=='queued')throw new Error('fixture did not enqueue');
    store.claim(source.seq,new Date(now).toISOString());store.writeScopedHandoffIntentIfClaimed(source.seq,'app:room-one','original-message',new Date(now).toISOString());
    const claim=store.claimScopedRecovery(source.seq,'machine-one',now,now+1000)!;
    expect(store.beginScopedSubmission(source.seq,claim,{inputId:'input',runtimeId:'runtime',sessionId:'session',audienceKey:'unknown-scoped-intent',ownerMachineId:'machine-one',ownerEpoch:1},now)).toBeNull();
  });
  it('links an intent-only parent only to its verified exact local canonical child, without resubmission',async()=>{
    const source=store.enqueue({sessionKey:'app:room-one',messageId:'original-message',payload:JSON.stringify({kind:'app-forward',seed:'fixture',
      event:{kind:'message',conversationKey:'room-one',messageId:'original-message',text:'My original words'}}),reason:'fixture',
      tenure:null,nowIso:new Date(now).toISOString(),monoMs:null,bootSessionId:null},bounds);
    if(source.result!=='queued')throw new Error('fixture did not enqueue');
    store.claim(source.seq,new Date(now).toISOString());store.writeScopedHandoffIntentIfClaimed(source.seq,'app:room-one','original-message',new Date(now).toISOString());
    const child=adapter.acceptAndSubmit(input());
    await adapter.runDue();expect(store.getRow(source.seq)?.terminal_reason).toBe(`scoped-custody:${child.seq}`);
    expect(store.getScopedHandoffIntent(source.seq)).toBeNull();expect(deps.submitInitial).toHaveBeenCalledOnce();
  });
  it('requires exact immutable input/runtime/audience and turn bindings for evidence',()=>{
    const {seq}=adapter.acceptAndSubmit(input());const row=get(seq);
    expect(store.recordScopedRuntimeEvent(seq,event(row,'accepted',{turnId:'one'}))).toBe(true);
    expect(store.recordScopedRuntimeEvent(seq,event(row,'completed',{turnId:'two'}))).toBe(false);
    expect(store.recordScopedRuntimeEvent(seq,event(row,'completed',{runtimeId:'foreign'}))).toBe(false);
    expect(store.recordScopedRuntimeEvent(seq,event(row,'completed',{audienceKey:'owner'}))).toBe(false);
    expect(get(seq).data.events).toHaveLength(1);
  });
  it('does not mistake an active-turn reply association for proof the canonical input completed',async()=>{
    const {seq}=adapter.acceptAndSubmit(input());const row=get(seq);
    deps.inspectNativeAndDeliveryEvidence=vi.fn(async()=>({processState:'live' as const,events:[event(row,'reply-sent',{turnId:'one'})]}));
    now+=1001;await adapter.runDue();expect(get(seq).data.status).toBe('waiting');
  });
  it('native completion alone remains pending; exact sent-channel evidence closes it',async()=>{
    const {seq}=adapter.acceptAndSubmit(input());let row=get(seq);
    deps.inspectNativeAndDeliveryEvidence=vi.fn(async()=>({processState:'live' as const,events:[event(row,'completed',{turnId:'one'})]}));
    now+=1001;await adapter.runDue();expect(get(seq).data.status).toBe('waiting');
    row=get(seq);deps.inspectNativeAndDeliveryEvidence=vi.fn(async()=>({processState:'dead' as const,events:[event(row,'reply-sent',{turnId:'one'})]}));
    now+=1001;await adapter.runDue();expect(get(seq).data.status).toBe('answered');
    expect(adapter.receiptFor('app','room-one','original-message')?.status).toBe('answered');
    expect(store.listScopedRecoveryDue(now+99999)).toEqual([]);
    store.confirmPruneReceipts(new Date(now+999999999).toISOString());
    store.pruneTerminal(new Date(now+999999999).toISOString());
    expect(adapter.classify('app','room-one','original-message')).toBe('managed');
    expect(adapter.classify('app','room-one')).toBe('unmanaged');
    expect(adapter.classify('app','room-one','future-ordinary-message')).toBe('unmanaged');
  });
  it('keeps completed input due until its idempotent app terminal projection succeeds, without replaying',async()=>{
    const {seq}=adapter.acceptAndSubmit(input());const row=get(seq);
    const events=[event(row,'completed',{turnId:'one'}),event(row,'reply-sent',{turnId:'one'})];
    deps.inspectNativeAndDeliveryEvidence=vi.fn(async()=>({processState:'live' as const,events}));
    deps.publishTerminal=vi.fn(async()=>false);
    now+=1001;await adapter.runDue();
    expect(get(seq).data.status).toBe('waiting');expect(get(seq).data.reason).toBe('terminal-projection-pending');
    now+=1001;deps.publishTerminal=vi.fn(async()=>true);await adapter.runDue();
    expect(get(seq).data.status).toBe('answered');expect(deps.submitInitial).toHaveBeenCalledOnce();
    expect(store.listScopedRecoveryDue(now+99999)).toEqual([]);
  });
  it('does not infer lost or revoked from unavailable process/permission evidence',async()=>{
    const {seq}=adapter.acceptAndSubmit(input());allowed=false;
    now+=1001;await adapter.runDue();expect(get(seq).data.status).toBe('waiting');
    expect(deps.sendExactNotice).not.toHaveBeenCalled();
    allowed=true;deps.inspectNativeAndDeliveryEvidence=vi.fn(async()=>({processState:'unknown' as const}));
    now+=1001;await adapter.runDue();expect(get(seq).data.status).toBe('ambiguous');
  });
  it('fences stale recovery claims and a changed owner epoch before submission',()=>{
    const row=store.acceptScopedRuntime({...input(),now},bounds);
    const first=store.claimScopedRecovery(row.seq,'one',now,now+10)!;
    now+=11;const next=store.claimScopedRecovery(row.seq,'two',now,now+100)!;
    expect(next.generation).toBe(first.generation+1);
    expect(store.settleScopedRecovery(row.seq,first,now,{status:'lost',reason:'stale',nextReviewAt:now})).toBe(false);
    epoch=2;expect(()=>adapter.acceptAndSubmit({...input(),ownerEpoch:1})).toThrow('authority-unavailable');
    expect(deps.submitInitial).not.toHaveBeenCalled();
  });
  it('rechecks the recovery claim after awaited evidence before any notice or terminal projection',async()=>{
    const {seq}=adapter.acceptAndSubmit(input());
    deps.inspectNativeAndDeliveryEvidence=vi.fn(async()=>{
      now+=5001;store.claimScopedRecovery(seq,'other-server',now,now+5000);
      return {processState:'dead' as const};
    });
    deps.publishTerminal=vi.fn(async()=>true);
    now+=1001;await adapter.runDue();
    expect(deps.sendExactNotice).not.toHaveBeenCalled();expect(deps.publishTerminal).not.toHaveBeenCalled();
    expect(get(seq).data.claim?.owner).toBe('other-server');
  });
  it('survives reopen and does not re-submit begun work on the next recovery cadence',async()=>{
    const {seq}=adapter.acceptAndSubmit(input());store.close();store=PendingInboundStore.open('fixture',root);deps.store=store;
    adapter=new ScopedRuntimeCustody(deps);now+=1001;
    await adapter.runDue();expect(get(seq).messageId).toBe('original-message');expect(deps.submitInitial).toHaveBeenCalledOnce();
  });
  it('reports bounded progress and preserves exact notice receipts across ticks',async()=>{
    const {seq}=adapter.acceptAndSubmit(input());now+=1001;
    const first=await adapter.runDue({limit:1});expect(first.scanned).toBe(1);
    expect(get(seq).data.noticeReceipt).toBe('notice-receipt');
    now+=1001;await adapter.runDue({limit:1});expect(deps.sendExactNotice).toHaveBeenCalledOnce();
    const controller=new AbortController();controller.abort();expect((await adapter.runDue({signal:controller.signal})).scanned).toBe(0);
  });
  it('refuses a changed canonical identity and backpressures without evicting accepted custody',()=>{
    const {seq}=adapter.acceptAndSubmit(input());
    expect(()=>adapter.acceptAndSubmit({...input(),body:'replacement text'})).toThrow('identity-conflict');
    for(let i=1;i<4;i++)adapter.acceptAndSubmit({...input(),messageId:`m-${i}`});
    expect(()=>adapter.acceptAndSubmit({...input(),messageId:'overflow'})).toThrow('backpressure');
    expect(get(seq).body).toBe('My original words');
  });
  it('keeps intent-only custody, original fences and boot no-replay across ordinary receipt and parent retention',()=>{
    const source=store.enqueue({sessionKey:'app:room-one',messageId:'original-message',payload:JSON.stringify({kind:'app-forward',seed:'fixture',
      event:{kind:'message',conversationKey:'room-one',messageId:'original-message',text:'My original words'}}),reason:'fixture',
      tenure:null,nowIso:new Date(now).toISOString(),monoMs:null,bootSessionId:null},bounds);
    if(source.result!=='queued')throw new Error('fixture did not enqueue');
    store.claim(source.seq,new Date(now).toISOString());
    store.writeScopedHandoffIntentIfClaimed(source.seq,'app:room-one','original-message',new Date(now).toISOString());
    const cutoff=new Date(now+86400000).toISOString();
    expect(store.listPrunableReceipts(cutoff)).toEqual({silent:0,needsReport:[]});
    expect(store.confirmPruneReceipts(cutoff)).toBe(0);
    store.deleteReceipt('app:room-one','original-message','scoped-intent');
    expect(store.hasScopedMessage('app','room-one','original-message')).toBe(true);
    // Unknown live outcomes must not become terminal transport success.
    expect(store.transition(source.seq,'claimed','delivered',{nowIso:new Date(now).toISOString(),deliveredUnconfirmed:true})).toBe(false);
    expect(store.pruneTerminal(cutoff)).toBe(0);
    store.close();
    const clear=vi.fn();
    const sweep=runInboundQueueBootSweep({stateDir:root,agentId:'fixture',queueWillRun:{run:true},
      hasPisRecord:()=>true,clearPisRecord:clear,reportLoss:vi.fn(),reportPossiblyNotInjected:vi.fn(),
      raiseAttention:vi.fn(),log:vi.fn(),nowMs:()=>now+86400001});
    expect(sweep.settledDelivered).toBe(0);expect(sweep.recoveredToQueued).toBe(0);
    expect(clear).toHaveBeenCalledWith('app:room-one');sweep.store?.close();
    store=PendingInboundStore.open('fixture',root);deps.store=store;adapter=new ScopedRuntimeCustody(deps);
    expect(adapter.classify('app','room-one')).toBe('managed');
    expect(store.hasScopedMessage('app','room-one','original-message')).toBe(true);
    expect(JSON.parse(store.getRow(source.seq)!.payload!).event.text).toBe('My original words');
    expect(store.listScopedRecoveryDue(now+86400001).map((row)=>row.seq)).toContain(source.seq);
    expect(deps.submitInitial).not.toHaveBeenCalled();
  });
  it('keeps a historical terminal intent fence and metadata-only recovery even after retention and reopen',()=>{
    const payload=JSON.stringify({kind:'app-forward',seed:'fixture',event:{kind:'message',conversationKey:'room-one',messageId:'original-message',text:'My original words'}});
    const source=store.enqueue({sessionKey:'app:room-one',messageId:'original-message',payload,reason:'historical-fixture',
      tenure:null,nowIso:new Date(now).toISOString(),monoMs:null,bootSessionId:null},bounds);
    if(source.result!=='queued')throw new Error('fixture did not enqueue');
    const claimed=store.claim(source.seq,new Date(now).toISOString())!;
    store.transition(source.seq,'claimed','delivered',{nowIso:new Date(now).toISOString(),deliveredUnconfirmed:true});
    // Reproduce an older writer's terminal+intent shape through its public
    // method seam, without importing a raw database handle into this test.
    const read=vi.spyOn(store,'getRow').mockReturnValue(claimed);
    try { expect(store.writeScopedHandoffIntentIfClaimed(source.seq,'app:room-one','original-message',new Date(now).toISOString())).toBe(true); }
    finally { read.mockRestore(); }
    const cutoff=new Date(now+86400000).toISOString();
    store.confirmPruneReceipts(cutoff);store.pruneTerminal(cutoff);store.close();
    store=PendingInboundStore.open('fixture',root);deps.store=store;adapter=new ScopedRuntimeCustody(deps);
    expect(store.hasScopedMessage('app','room-one','original-message')).toBe(true);
    expect(adapter.classify('app','room-one')).toBe('managed');
    expect(store.getScopedHandoffIntent(source.seq)).toMatchObject({kind:'handoff-intent',body:'',senderEnvelope:null});
    expect(adapter.summary().handoffIntents).toBe(1);
  });
  it('ends intent only after a positive ordinary non-scoped completion and preserves normal retention',()=>{
    const source=store.enqueue({sessionKey:'app:room-one',messageId:'original-message',payload:JSON.stringify({kind:'app-forward',seed:'fixture',
      event:{kind:'message',conversationKey:'room-one',messageId:'original-message',text:'My original words'}}),reason:'fixture',
      tenure:null,nowIso:new Date(now).toISOString(),monoMs:null,bootSessionId:null},bounds);
    if(source.result!=='queued')throw new Error('fixture did not enqueue');
    store.claim(source.seq,new Date(now).toISOString());store.writeScopedHandoffIntentIfClaimed(source.seq,'app:room-one','original-message',new Date(now).toISOString());
    expect(store.confirmNonScopedHandoffIfClaimed(source.seq,'app:another-room','original-message',new Date(now).toISOString())).toBe(false);
    expect(store.confirmNonScopedHandoffIfClaimed(source.seq,'app:room-one','original-message',new Date(now).toISOString())).toBe(true);
    expect(store.hasReceipt('app:room-one','original-message','scoped-intent')).toBe(false);
    expect(store.getReceipt('app:room-one','original-message','injection')?.injected).toBe(1);
    expect(store.transition(source.seq,'claimed','delivered',{nowIso:new Date(now).toISOString()})).toBe(true);
    expect(adapter.classify('app','room-one')).toBe('unmanaged');
    const cutoff=new Date(now+86400000).toISOString();
    expect(store.pruneTerminal(cutoff)).toBe(1);expect(store.confirmPruneReceipts(cutoff)).toBe(1);
  });
  it('never consumes an intent as ordinary completion when a canonical scoped child exists',()=>{
    const source=store.enqueue({sessionKey:'app:room-one',messageId:'original-message',payload:JSON.stringify({kind:'app-forward',seed:'fixture',
      event:{kind:'message',conversationKey:'room-one',messageId:'original-message',text:'My original words'}}),reason:'fixture',
      tenure:null,nowIso:new Date(now).toISOString(),monoMs:null,bootSessionId:null},bounds);
    if(source.result!=='queued')throw new Error('fixture did not enqueue');
    store.claim(source.seq,new Date(now).toISOString());store.writeScopedHandoffIntentIfClaimed(source.seq,'app:room-one','original-message',new Date(now).toISOString());
    adapter.acceptAndSubmit(input());
    expect(store.confirmNonScopedHandoffIfClaimed(source.seq,'app:room-one','original-message',new Date(now).toISOString())).toBe(false);
    expect(store.hasReceipt('app:room-one','original-message','scoped-intent')).toBe(true);
  });

});
