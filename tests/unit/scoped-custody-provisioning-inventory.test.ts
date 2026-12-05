import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PendingInboundStore } from '../../src/core/PendingInboundStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('read-only prior scoped custody inventory',()=>{
  let root:string, store:PendingInboundStore;
  const bounds={maxPerSession:20,maxTotal:100,hardMaxTotal:100,maxPayloadBytes:4096};
  beforeEach(()=>{
    root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'scoped-provisioning-inventory-')));
    store=PendingInboundStore.open('fixture',root);
  });
  afterEach(()=>{
    store.close();
    SafeFsExecutor.safeRmSync(root,{recursive:true,force:true,operation:'tests/unit/scoped-custody-provisioning-inventory.test.ts'});
  });
  it('positively accepts an existing ordinary queue without opening a new queue or changing bytes',()=>{
    store.enqueue({sessionKey:'ordinary',messageId:'one',payload:'ordinary pending owner input',reason:'fixture',
      tenure:null,nowIso:new Date(1000).toISOString(),monoMs:null,bootSessionId:null},bounds);
    const before=fs.readFileSync(store.pathOnDisk());
    expect(PendingInboundStore.inspectScopedCustodyHistory(root)).toEqual({stateDir:root,scopedInputs:0,handoffIntents:0});
    expect(fs.readFileSync(store.pathOnDisk())).toEqual(before);
    expect(store.listNonTerminal().find(row=>row.message_id==='one')?.payload).toBe('ordinary pending owner input');
  });
  it('counts retained terminal native rows instead of treating a zero pending summary as virgin custody',()=>{
    const row=store.acceptScopedRuntime({platform:'app',conversationKey:'room',messageId:'old',body:'retained',
      submissionText:'retained',audienceKey:'person:sam',now:1000},bounds);
    const claim=store.claimScopedRecovery(row.seq,'local',1000,2000)!;
    expect(store.settleScopedRecovery(row.seq,claim,1001,{status:'lost',reason:'explicit loss fixture',nextReviewAt:3000})).toBe(true);
    expect(PendingInboundStore.inspectScopedCustodyHistory(root)).toEqual({stateDir:root,scopedInputs:1,handoffIntents:0});
    expect(store.getScopedRuntime(row.seq)?.body).toBe('retained');
  });
  it('counts retained handoff-intent receipts through the real claimed-input writer',()=>{
    const original=store.enqueue({sessionKey:'app:room',messageId:'original',payload:JSON.stringify({kind:'app-forward',seed:'fixture',
      event:{kind:'message',conversationKey:'room',messageId:'original',text:'retained'}}),reason:'fixture',
      tenure:null,nowIso:new Date(1000).toISOString(),monoMs:null,bootSessionId:null},bounds);
    if(original.result!=='queued')throw new Error('fixture enqueue failed');
    store.claim(original.seq,new Date(1000).toISOString());
    expect(store.writeScopedHandoffIntentIfClaimed(original.seq,'app:room','original',new Date(1000).toISOString())).toBe(true);
    expect(PendingInboundStore.inspectScopedCustodyHistory(root)).toEqual({stateDir:root,scopedInputs:0,handoffIntents:1});
  });
  it('refuses an orphan WAL instead of classifying its missing database as empty',()=>{
    const orphan=path.join(root,'state','pending-inbound.orphan.sqlite-wal');
    fs.writeFileSync(orphan,'unknown');
    expect(PendingInboundStore.inspectScopedCustodyHistory(root)).toBeNull();
  });
});
