/** Real PIS + filesystem adapter wiring. Native and channel receipts below
 * are synthetic fixtures; this suite makes no OS, Codex, auth or live-delivery claim. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { wireScopedRuntimeCustody, type ScopedRuntimeCustodyWiringInput } from '../../src/server/scopedRuntimeCustodyWiring.js';
import { readCodexMemoryInputEvents, readCodexMemoryPrivateJson, recordCodexMemoryCompletion,
  writeCodexMemoryPrivateJson } from '../../src/core/codexMemoryRuntime.js';
import type { ScopedRuntimeRow } from '../../src/core/PendingInboundStore.js';
import type { Session } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { buildNeverSilent, type NeverSilentWiringInput } from '../../src/monitoring/neverSilent/neverSilentWiring.js';
import type { CodexMemoryNativeReply } from '../../src/core/codexMemoryReplyBroker.js';

describe('production scoped custody adapter over PIS and private runtime artifacts', () => {
  let root: string, homeDir: string, scopeDir: string, runtimeId: string;
  let session: Session, input: ScopedRuntimeCustodyWiringInput;
  let wired: ReturnType<typeof wireScopedRuntimeCustody>;
  let enabled: boolean, audience: string, epoch: number;
  const original = () => ({ platform: 'app', conversationKey: 'room-one', messageId: 'original-message',
    body: 'Original message before audience shaping.', submissionText: '[app:room-one] Current audience prompt.',
    audienceKey: 'person:sam', senderEnvelope: { personKey: 'sam' }, sessionId: session.id, runtimeId, ownerEpoch: epoch });
  const rowFor = (seq: number) => wired.store.getScopedRuntime(seq)!;
  const custodyFor = (row: ScopedRuntimeRow) => ({ sessionKey: row.sessionKey, messageId: row.messageId,
    sequence: row.seq, audienceKey: row.data.audienceKey });
  const privateDirectory = (name: string) => {
    const directory = path.join(homeDir, name); fs.mkdirSync(directory, { recursive: true, mode: 0o700 }); return directory;
  };
  const ready = (extra: Record<string, unknown> = {}) => writeCodexMemoryPrivateJson(path.join(homeDir, 'runtime-state.json'), {
    sessionId: session.id, runtimeId, threadId: 'synthetic-thread', state: 'ready', heartbeatAt: Date.now(), ...extra,
  }, true);
  const due = () => { vi.setSystemTime(Date.now() + 15_001); ready(); };
  function nativeEvent(row: ScopedRuntimeRow, status: 'submitted' | 'accepted' | 'completed', extra: Record<string, unknown> = {}) {
    const binding = row.data.binding!;
    writeCodexMemoryPrivateJson(path.join(privateDirectory('receipts'), `${binding.inputId}.${status}.json`), {
      id: binding.inputId, sessionId: binding.sessionId, runtimeId: binding.runtimeId,
      threadId: 'synthetic-thread', turnId: status === 'submitted' ? null : 'synthetic-turn', status,
      recordedAt: Date.now(), custody: custodyFor(row), ...extra,
    }, false);
  }
  function replyEvent(row: ScopedRuntimeRow, extra: Record<string, unknown> = {}) {
    const binding = row.data.binding!, deliveryId = randomUUID();
    // Shape emitted by publishReplyEvent in codexMemoryReplyBroker.ts, with
    // its exact active input binding and custody tuple (not an HTTP status).
    const event = { inputId: binding.inputId, sessionId: binding.sessionId, runtimeId: binding.runtimeId,
      turnId: 'synthetic-turn', custody: custodyFor(row), deliveryId, status: 'sent',
      textHash: createHash('sha256').update('Synthetic channel reply').digest('hex'),
      operationId: 'synthetic-operation-123', recordedAt: Date.now(), ...extra };
    writeCodexMemoryPrivateJson(path.join(privateDirectory('reply-events'), `${binding.inputId}.${deliveryId}.json`), event, false);
    return event;
  }
  function seedIntent(messageId='intent-message',conversationKey='room-one') {
    const out=wired.store.enqueue({sessionKey:`app:${conversationKey}`,messageId,payload:JSON.stringify({kind:'app-forward',seed:'synthetic-intent',
      event:{kind:'message',conversationKey,messageId,text:'Private original intent body'}}),reason:'synthetic-intent',
      tenure:null,nowIso:new Date().toISOString(),monoMs:null,bootSessionId:null},
      {maxPerSession:10,maxTotal:20,hardMaxTotal:20,maxPayloadBytes:256*1024});
    if(out.result!=='queued')throw new Error('synthetic intent admission failed');
    wired.store.claim(out.seq,new Date().toISOString());
    expect(wired.store.writeScopedHandoffIntentIfClaimed(out.seq,`app:${conversationKey}`,messageId,new Date().toISOString())).toBe(true);
    return out.seq;
  }
  beforeEach(() => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-02T12:00:00Z'));
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scoped-custody-wiring-')));
    scopeDir = path.join(root, 'sessions', 'work');
    homeDir = path.join(root, 'sessions', '.settings', 'codex-memory-synthetic');
    fs.mkdirSync(scopeDir, { recursive: true, mode: 0o700 });
    fs.mkdirSync(homeDir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(homeDir, 'config.toml'), '# synthetic; no credentials or native process', { mode: 0o600 });
    runtimeId = 'synthetic-runtime'; enabled = true; audience = 'person:sam'; epoch = 3;
    session = { id: 'synthetic-session', name: 'synthetic', tmuxSession: 'synthetic-tmux', status: 'running',
      startedAt: new Date().toISOString(), framework: 'codex-cli', memoryRuntime: 'codex-rpc-v1',
      memoryScopeDir: scopeDir, memorySettingsPath: path.join(homeDir, 'config.toml'), memoryAudience: audience };
    ready();
    input = {
      stateDir: path.join(root, '.instar'), agentId: 'synthetic-agent', machineId: 'synthetic-machine',
      enabled: () => enabled, authority: () => ({ machineId: 'synthetic-machine', epoch }), audience: () => audience,
      sessionById: (id) => id === session.id ? session : null,
      prepareEmptyRuntime: vi.fn(async () => session),
      sendNotice: vi.fn(async () => 'synthetic-notice-receipt'), sendIntentNotice: vi.fn(async () => 'synthetic-intent-notice'),
      publishTerminal: vi.fn(async () => true),
    };
    wired = wireScopedRuntimeCustody(input);
  });
  afterEach(() => {
    wired?.close(); vi.useRealTimers(); vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/scoped-runtime-custody-wiring.cleanup' });
  });

  it('commits canonical original identity/body and publishes exactly its bound shaped native input', () => {
    const accepted = wired.custody.acceptAndSubmit(original()); const row = rowFor(accepted.seq);
    expect(row.body).toBe(original().body);
    expect(row.messageId).toBe(original().messageId);
    expect(row.senderEnvelope).toEqual(original().senderEnvelope);
    expect(row.data.submissionText).toBe(original().submissionText);
    expect(row.data.binding).toMatchObject({ inputId: accepted.inputId, sessionId: session.id, runtimeId,
      ownerMachineId: 'synthetic-machine', ownerEpoch: epoch, audienceKey: audience });
    const files = fs.readdirSync(path.join(homeDir, 'inbound'));
    expect(files).toEqual([`${accepted.inputId}.json`]);
    expect(readCodexMemoryPrivateJson(path.join(homeDir, 'inbound', files[0]))).toMatchObject({
      id: accepted.inputId, sessionId: session.id, runtimeId, text: original().submissionText, custody: custodyFor(row),
    });
    expect(wired.store.selectEligibleHeads(new Date(Date.now() + 86_400_000).toISOString(), 100)).toEqual([]);
    expect(wired.custody.receiptFor('app', 'room-one', original().messageId)).toEqual({ seq: accepted.seq,
      status: 'pending', custody: { kind: 'recorded-here', machineId: 'synthetic-machine' } });
  });

  it('forwards the durable one-use creation budget across restart and later attaches an existing ready runtime', async () => {
    const row=wired.store.acceptScopedRuntime({...original(),now:Date.now()},
      {maxPerSession:100,maxTotal:1000,hardMaxTotal:1000,maxPayloadBytes:256*1024});
    let existing=false,creates=0;
    input.prepareEmptyRuntime=vi.fn(async(current:ScopedRuntimeRow,{mayCreate}:{mayCreate:boolean})=>{
      expect(rowFor(current.seq).data.preparationStarted).toBe(true);
      if(mayCreate) {creates++;throw new Error('synthetic preparation failed');}
      return existing?session:null;
    });
    await wired.custody.runDue();due();
    wired.close();wired=wireScopedRuntimeCustody(input);
    await wired.custody.runDue();due();existing=true;
    await wired.custody.runDue();due();await wired.custody.runDue();
    expect(creates).toBe(1);
    expect(vi.mocked(input.prepareEmptyRuntime).mock.calls.map(call=>call[1].mayCreate)).toEqual([true,false,false]);
    expect(rowFor(row.seq).data.binding).toMatchObject({sessionId:session.id,runtimeId});
    expect(fs.readdirSync(path.join(homeDir,'inbound'))).toHaveLength(1);
  });

  it('reopens the same canonical case after adapter restart without resubmitting into a replacement runtime', () => {
    const accepted = wired.custody.acceptAndSubmit(original()); const firstBinding = rowFor(accepted.seq).data.binding;
    wired.close(); wired = wireScopedRuntimeCustody(input);
    runtimeId = 'replacement-runtime'; ready();
    const again = wired.custody.acceptAndSubmit({ ...original(), submissionText: 'A later caller cannot replace the original shaped input.' });
    expect(again.seq).toBe(accepted.seq); expect(again.inputId).toBe(accepted.inputId);
    expect(rowFor(accepted.seq).data.binding).toEqual(firstBinding);
    expect(rowFor(accepted.seq).data.submissionText).toBe('[app:room-one] Current audience prompt.');
    expect(fs.readdirSync(path.join(homeDir, 'inbound'))).toEqual([`${accepted.inputId}.json`]);
    const queued = readCodexMemoryPrivateJson(path.join(homeDir, 'inbound', `${accepted.inputId}.json`)) as Record<string, unknown>;
    expect(queued.runtimeId).toBe('synthetic-runtime');
    expect(() => wired.custody.acceptAndSubmit({ ...original(), body: 'Changed original body' })).toThrow('scoped-custody-identity-conflict');
  });

  it('retains a prepared-only final across interruption and restart without treating it as attempted, answered or safe to resubmit', async () => {
    const { seq } = wired.custody.acceptAndSubmit(original());
    const row = rowFor(seq), binding = row.data.binding!;
    nativeEvent(row, 'submitted'); nativeEvent(row, 'accepted');
    // Synthetic artifact matching prepareNativeReply's exact private record,
    // namespace and reservation. This does not execute the broker, HTTP, Codex
    // or account auth; real broker preparation is a separate Linux test.
    const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
    const destination = { path: '/app/session-reply', conversationId: 17, agentId: 'synthetic-agent' };
    const reply: CodexMemoryNativeReply = {
      inputId: binding.inputId, sessionId: binding.sessionId, runtimeId: binding.runtimeId,
      threadId: 'synthetic-thread', turnId: 'synthetic-turn', itemId: 'synthetic-final-item',
      custody: custodyFor(row), text: 'The original prepared final must survive this interruption.',
    };
    const ledgerRoot = path.join(input.stateDir, 'state', 'codex-memory-deliveries');
    const ledger = path.join(ledgerRoot, `native-replies-${digest([
      row.data.audienceKey, destination.path, destination.agentId, destination.conversationId,
    ])}`);
    fs.mkdirSync(ledger, { recursive: true, mode: 0o700 });
    const reservation = digest([row.sessionKey, row.messageId, row.seq, row.data.audienceKey]);
    const preparedFile = path.join(ledger, `${reservation}.prepared.json`);
    writeCodexMemoryPrivateJson(preparedFile, {
      reply, bindingHash: digest(reply), deliveryId: randomUUID(), destination, preparedAt: Date.now(),
    }, false);
    const retainedBytes = fs.readFileSync(preparedFile);
    recordCodexMemoryCompletion({ inputId: binding.inputId, inputDir: path.join(homeDir, 'inbound'),
      receiptDir: privateDirectory('receipts'), sessionId: binding.sessionId, runtimeId: binding.runtimeId,
      threadId: 'synthetic-thread', turnId: 'synthetic-turn', custody: custodyFor(row) });
    expect(fs.readdirSync(path.join(homeDir, 'inbound'))).toEqual([]);
    expect(readCodexMemoryInputEvents({ homeDir, sessionId: session.id, inputId: binding.inputId,
      custody: custodyFor(row) })).toMatchObject({ state: 'observed', events: { completed: { status: 'completed' } } });

    session.status = 'completed';
    wired.close(); wired = wireScopedRuntimeCustody(input);
    due(); await wired.custody.runDue();
    expect(rowFor(seq).data.status).toBe('ambiguous');
    expect(wired.custody.receiptFor('app', 'room-one', original().messageId)?.status).toBe('pending');
    expect(rowFor(seq).body).toBe(original().body);
    expect(rowFor(seq).data.binding).toEqual(binding);
    expect(rowFor(seq).data.events.some((event) => event.kind === 'completed')).toBe(true);
    expect(rowFor(seq).data.events.some((event) => event.kind === 'reply-sent')).toBe(false);
    expect(fs.readFileSync(preparedFile)).toEqual(retainedBytes);
    expect(readCodexMemoryPrivateJson(preparedFile)).toMatchObject({ reply: { text: reply.text }, destination });
    expect(fs.readdirSync(ledger)).toEqual([`${reservation}.prepared.json`]);
    expect(fs.existsSync(path.join(homeDir, 'reply-events'))).toBe(false);
    expect(input.prepareEmptyRuntime).not.toHaveBeenCalled();
    expect(input.publishTerminal).not.toHaveBeenCalled();
    // A later operated pass still has no authority to regenerate the retired
    // original input or turn retained preparation into a channel receipt.
    due(); await wired.custody.runDue();
    expect(fs.readdirSync(path.join(homeDir, 'inbound'))).toEqual([]);
    expect(rowFor(seq).data.binding).toEqual(binding);
    expect(fs.readFileSync(preparedFile)).toEqual(retainedBytes);
    expect(input.prepareEmptyRuntime).not.toHaveBeenCalled();
    expect(input.publishTerminal).not.toHaveBeenCalled();
  });

  it('projects terminal answered only after matching native completion and broker-shaped sent evidence', async () => {
    const accepted = wired.custody.acceptAndSubmit(original()); const row = rowFor(accepted.seq), binding = row.data.binding!;
    nativeEvent(row, 'submitted'); nativeEvent(row, 'accepted');
    recordCodexMemoryCompletion({ inputId: binding.inputId, inputDir: path.join(homeDir, 'inbound'),
      receiptDir: privateDirectory('receipts'), sessionId: session.id, runtimeId, threadId: 'synthetic-thread',
      turnId: 'synthetic-turn', custody: custodyFor(row) });
    replyEvent(row);
    input.publishTerminal = vi.fn(async (pending, status, receiptId) => {
      // The external projection is invoked while canonical custody is still
      // open, and is bound to the original case rather than the native UUID.
      expect(rowFor(pending.seq).data.status).not.toBe('answered');
      expect(pending.messageId).toBe(original().messageId);
      expect(status).toBe('answered'); expect(receiptId).toBe(`scoped-custody:${row.seq}:answered`);
      return true;
    });
    due(); const result = await wired.custody.runDue({ limit: 16, signal: new AbortController().signal });
    expect(result.outcomes).toEqual([{ caseId: String(row.seq), disposition: 'answered' }]);
    expect(input.publishTerminal).toHaveBeenCalledTimes(1);
    expect(rowFor(row.seq).data.status).toBe('answered');
    expect(rowFor(row.seq).data.events.map((event) => event.kind)).toEqual(['submitted', 'accepted', 'completed', 'reply-sent']);
    expect(wired.store.listScopedRecoveryDue(Date.now() + 86_400_000)).toEqual([]);
    expect(wired.custody.receiptFor('app', 'room-one', original().messageId)?.status).toBe('answered');
    expect(input.prepareEmptyRuntime).not.toHaveBeenCalled(); expect(input.sendNotice).not.toHaveBeenCalled();
  });

  it.each(['native-completion', 'reply-sent'] as const)('holds custody when only %s exists', async (evidence) => {
    const { seq } = wired.custody.acceptAndSubmit(original()); const row = rowFor(seq);
    if (evidence === 'native-completion') nativeEvent(row, 'completed'); else replyEvent(row);
    due(); await wired.custody.runDue();
    expect(rowFor(seq).data.status).toBe('waiting');
    expect(input.publishTerminal).not.toHaveBeenCalled();
    expect(wired.custody.receiptFor('app', 'room-one', original().messageId)?.status).toBe('pending');
    expect(fs.readdirSync(path.join(homeDir, 'inbound'))).toEqual([`${row.data.binding!.inputId}.json`]);
  });

  it.each(['native-runtime', 'native-custody', 'reply-custody', 'reply-turn'] as const)('retains mismatched %s evidence for reconciliation instead of answering or replaying', async (mismatch) => {
    const { seq } = wired.custody.acceptAndSubmit(original()); const row = rowFor(seq);
    nativeEvent(row, 'completed', mismatch === 'native-runtime' ? { runtimeId: 'foreign-runtime' }
      : mismatch === 'native-custody' ? { custody: { ...custodyFor(row), audienceKey: 'person:another' } } : {});
    replyEvent(row, mismatch === 'reply-custody' ? { custody: { ...custodyFor(row), messageId: 'foreign-message' } }
      : mismatch === 'reply-turn' ? { turnId: 'different-turn' } : {});
    due(); await wired.custody.runDue();
    expect(rowFor(seq).data.status).toBe('ambiguous');
    expect(input.publishTerminal).not.toHaveBeenCalled(); expect(input.prepareEmptyRuntime).not.toHaveBeenCalled();
    expect(rowFor(seq).body).toBe(original().body);
    expect(fs.readdirSync(path.join(homeDir, 'inbound'))).toEqual([`${row.data.binding!.inputId}.json`]);
    expect(wired.custody.receiptFor('app', 'room-one', original().messageId)?.status).toBe('pending');
  });

  it('retains custody until the terminal projection acknowledges its exact receipt', async () => {
    const { seq } = wired.custody.acceptAndSubmit(original()); const row = rowFor(seq);
    nativeEvent(row, 'completed'); replyEvent(row);
    input.publishTerminal = vi.fn(async () => false);
    due(); await wired.custody.runDue();
    expect(rowFor(seq).data.status).toBe('waiting');
    expect(rowFor(seq).data.reason).toBe('terminal-projection-pending');
    input.publishTerminal = vi.fn(async () => true);
    due(); await wired.custody.runDue();
    expect(rowFor(seq).data.status).toBe('answered');
    expect(input.prepareEmptyRuntime).not.toHaveBeenCalled();
  });

  it('does not admit or publish when the current owner authority is unavailable', () => {
    input.authority = () => null;
    expect(() => wired.custody.acceptAndSubmit(original())).toThrow('scoped-custody-authority-unavailable');
    expect(wired.store.findScopedRuntime('app', 'room-one', original().messageId)).toBeNull();
    expect(fs.existsSync(path.join(homeDir, 'inbound'))).toBe(false);
  });

  it('keeps accepted custody pending when permission cannot be freshly verified, without inventing revocation', async () => {
    const { seq } = wired.custody.acceptAndSubmit(original()); audience = 'person:another';
    due(); await wired.custody.runDue();
    expect(rowFor(seq).data.status).toBe('waiting');
    expect(rowFor(seq).data.reason).toBe('current-audience-unverified');
    expect(input.publishTerminal).not.toHaveBeenCalled(); expect(input.prepareEmptyRuntime).not.toHaveBeenCalled();
    expect(readCodexMemoryInputEvents({ homeDir, sessionId: session.id, inputId: rowFor(seq).data.binding!.inputId }).state).toBe('missing');
  });
  it.each(['privacy-off','native-topology-unavailable'] as const)('operates future ordinary intents after an empty boot with %s and never uses native capabilities',async(mode)=>{
    enabled=mode!=='privacy-off';
    input.authority=vi.fn(()=>null);
    input.intentAuthority=vi.fn(()=>({machineId:'synthetic-machine',epoch}));
    input.sessionById=vi.fn(()=>session);
    expect(wired.custody.enabled()).toBe(true);expect(wired.custody.summary().pending).toBe(0);
    const seq=seedIntent();
    let effects=0;
    input.sendIntentNotice=vi.fn(async(platform,key,id,stillCurrent)=>{
      expect(platform).toBe('app');expect(key).toBe('room-one');expect(id).toContain(String(seq));
      if(!stillCurrent())return null;effects++;return 'ordinary-intent-notice';
    });
    const result=await wired.custody.runDue();
    expect(result.outcomes).toContainEqual({caseId:String(seq),disposition:'ambiguous'});
    expect(effects).toBe(1);expect(wired.store.getScopedHandoffIntent(seq)?.data.noticeReceipt).toBe('ordinary-intent-notice');
    expect(input.authority).not.toHaveBeenCalled();expect(input.prepareEmptyRuntime).not.toHaveBeenCalled();
    expect(input.sessionById).not.toHaveBeenCalled();expect(input.sendNotice).not.toHaveBeenCalled();expect(input.publishTerminal).not.toHaveBeenCalled();
    expect(fs.existsSync(path.join(homeDir,'inbound'))).toBe(false);
  });
  it.each(['revoked','standby'] as const)('makes no intent effects when ordinary ownership is %s',async(mode)=>{
    enabled=false;const seq=seedIntent();
    input.intentAuthority=vi.fn(()=>mode==='revoked'?null:{machineId:'another-machine',epoch});
    await wired.custody.runDue();
    expect(input.sendIntentNotice).not.toHaveBeenCalled();expect(input.prepareEmptyRuntime).not.toHaveBeenCalled();
    expect(wired.store.getScopedHandoffIntent(seq)?.data.noticeReceipt).toBeNull();
    expect(wired.store.getScopedHandoffIntent(seq)?.data.claim).toBeNull();
  });
  it('fences the metadata append and settlement when the ordinary owner changes inside the notice callback',async()=>{
    enabled=false;const seq=seedIntent();
    input.intentAuthority=()=>({machineId:'synthetic-machine',epoch});
    let effects=0;
    input.sendIntentNotice=vi.fn(async(_platform,_key,_id,stillCurrent)=>{
      expect(stillCurrent()).toBe(true);epoch++;
      expect(stillCurrent()).toBe(false);
      if(!stillCurrent())return null;effects++;return 'must-not-exist';
    });
    await wired.custody.runDue();expect(effects).toBe(0);
    expect(wired.store.getScopedHandoffIntent(seq)?.data.noticeReceipt).toBeNull();
    expect(input.publishTerminal).not.toHaveBeenCalled();expect(input.prepareEmptyRuntime).not.toHaveBeenCalled();
  });
  it('fences the metadata append when a different recovery worker takes an expired claim',async()=>{
    enabled=false;const seq=seedIntent();input.intentAuthority=()=>({machineId:'synthetic-machine',epoch});
    let effects=0;
    input.sendIntentNotice=vi.fn(async(_platform,_key,_id,stillCurrent)=>{
      expect(stillCurrent()).toBe(true);vi.setSystemTime(Date.now()+60_001);
      expect(wired.store.claimScopedRecovery(seq,'another-worker',Date.now(),Date.now()+60_000)).not.toBeNull();
      expect(stillCurrent()).toBe(false);
      if(!stillCurrent())return null;effects++;return 'must-not-exist';
    });
    await wired.custody.runDue();expect(effects).toBe(0);
    expect(wired.store.getScopedHandoffIntent(seq)?.data.claim?.owner).toBe('another-worker');
    expect(wired.store.getScopedHandoffIntent(seq)?.data.noticeReceipt).toBeNull();
  });
  it('refuses forged admission kind/data instead of selecting the ordinary intent authority',()=>{
    enabled=false;const seq=seedIntent();
    input.intentAuthority=vi.fn(()=>({machineId:'synthetic-machine',epoch}));
    const forged={...original(),kind:'handoff-intent' as const,seq,data:{platform:'app',conversationKey:'room-one'}};
    expect(()=>wired.custody.acceptAndSubmit(forged)).toThrow('scoped-custody-authority-unavailable');
    expect(input.intentAuthority).not.toHaveBeenCalled();
    expect(wired.store.findScopedRuntime('app','room-one',original().messageId)).toBeNull();
    expect(input.prepareEmptyRuntime).not.toHaveBeenCalled();expect(input.publishTerminal).not.toHaveBeenCalled();
    expect(fs.existsSync(path.join(homeDir,'inbound'))).toBe(false);
  });
  it('takes the intent conversation only from the reloaded persisted row',async()=>{
    enabled=false;const seq=seedIntent();const persisted=wired.store.getScopedHandoffIntent(seq)!;
    input.intentAuthority=vi.fn(()=>({machineId:'synthetic-machine',epoch}));
    const dueRows=wired.store.listScopedRecoveryDue.bind(wired.store);
    const inventory=vi.spyOn(wired.store,'listScopedRecoveryDue').mockImplementation((now,limit)=>{
      return dueRows(now,limit).map(row=>row.seq===seq?{...row,data:{...row.data,conversationKey:'forged-other-room'}}:row);
    });
    input.sendIntentNotice=vi.fn(async(platform,key,_id,stillCurrent)=>{
      expect(platform).toBe('app');expect(key).toBe(persisted.data.conversationKey);return stillCurrent()?'intent-notice':null;
    });
    try { await wired.custody.runDue(); }
    finally {inventory.mockRestore();}
    expect(input.intentAuthority).toHaveBeenCalled();
    for(const call of vi.mocked(input.intentAuthority).mock.calls)expect(call).toEqual(['app','room-one']);
    expect(wired.store.getScopedHandoffIntent(seq)?.data.noticeReceipt).toBe('intent-notice');
  });

  it('does not starve new ordinary intents behind a full older ineligible native page',async()=>{
    enabled=false;const limit=4;
    input.authority=vi.fn(()=>null);input.intentAuthority=()=>({machineId:'synthetic-machine',epoch});
    for(let i=0;i<limit;i++) {
      wired.store.acceptScopedRuntime({platform:'app',conversationKey:`older-native-${i}`,messageId:`older-message-${i}`,
        body:'Retained native input',submissionText:'Retained native shaped input',audienceKey:'person:sam',now:Date.now()-30_000-i},
        {maxPerSession:100,maxTotal:1000,hardMaxTotal:1000,maxPayloadBytes:256*1024});
    }
    const seq=seedIntent();
    input.sendIntentNotice=vi.fn(async(_platform,_key,_id,stillCurrent)=>stillCurrent()?'fair-intent-notice':null);
    const pass=await wired.custody.runDue({limit});
    expect(pass.scanned).toBeLessThanOrEqual(2*limit);
    expect(pass.outcomes).toContainEqual({caseId:String(seq),disposition:'ambiguous'});
    expect(wired.store.getScopedHandoffIntent(seq)?.data.noticeReceipt).toBe('fair-intent-notice');
    expect(input.prepareEmptyRuntime).not.toHaveBeenCalled();expect(input.sendNotice).not.toHaveBeenCalled();
    expect(input.publishTerminal).not.toHaveBeenCalled();expect(fs.existsSync(path.join(homeDir,'inbound'))).toBe(false);
  });
  it('also reserves a native page when an older ordinary-intent page cannot be owned here',async()=>{
    const limit=3;input.intentAuthority=()=>null;
    for(let i=0;i<limit;i++)seedIntent(`older-intent-${i}`);
    const accepted=wired.custody.acceptAndSubmit(original());
    nativeEvent(rowFor(accepted.seq),'completed');replyEvent(rowFor(accepted.seq));
    due();
    const pass=await wired.custody.runDue({limit});
    expect(pass.scanned).toBeLessThanOrEqual(2*limit);
    expect(pass.outcomes).toContainEqual({caseId:String(accepted.seq),disposition:'answered'});
    expect(rowFor(accepted.seq).data.status).toBe('answered');
    expect(input.sendIntentNotice).not.toHaveBeenCalled();
  });

  it('advances bounded same-kind scan cursors past a full foreign page to a later local intent',async()=>{
    enabled=false;const limit=3;
    for(let i=0;i<limit;i++)seedIntent(`foreign-intent-${i}`,`foreign-room-${i}`);
    const local=seedIntent('later-local-intent');
    input.intentAuthority=(_platform,key)=>key.startsWith('foreign-')?{machineId:'another-machine',epoch}:{machineId:'synthetic-machine',epoch};
    await wired.custody.runDue({limit});expect(input.sendIntentNotice).not.toHaveBeenCalled();
    const second=await wired.custody.runDue({limit});
    expect(second.scanned).toBeLessThanOrEqual(2*limit);
    expect(second.outcomes).toContainEqual({caseId:String(local),disposition:'ambiguous'});
    expect(input.sendIntentNotice).toHaveBeenCalledOnce();
    expect(wired.store.getScopedHandoffIntent(local)?.data.noticeReceipt).toBe('synthetic-intent-notice');
    expect(input.prepareEmptyRuntime).not.toHaveBeenCalled();expect(input.publishTerminal).not.toHaveBeenCalled();
  });
  it('uses the real existing Never-Silent boot and periodic cadence for intents created after privacy-off empty boot',async()=>{
    enabled=false;input.authority=()=>null;input.intentAuthority=()=>({machineId:'synthetic-machine',epoch});
    const empty=wired.custody.summary();expect(empty.pending).toBe(0);
    const cadenceInput:NeverSilentWiringInput={
      stateDir:input.stateDir,logsDir:path.join(root,'cadence-logs'),
      config:()=>({enabled:false,judge:false,actions:false,frameworkFallback:false,confidenceFloor:0.8,noticeAfterMs:1000}),
      scopedCustody:wired.custody,sessionForTelegramTopic:()=>null,sessionForSlackChannel:()=>null,sessionFacts:()=>null,
      isProtected:()=>false,capturePane:()=>null,poolAccounts:()=>[],loginCheck:()=>null,
      observeLoginExpired:async()=>{},repairStarted:()=>false,swap:async()=>({swapped:false}),
      profileFor:()=>null,writeFramework:async()=>false,respawnTopic:async()=>false,
      readJevKey:()=>null,refereeFor:()=>null,sendTelegramNotice:async()=>null,sendSlackNotice:async()=>null,now:()=>Date.now(),
    };
    input.sendIntentNotice=vi.fn(async(_platform,_key,_id,stillCurrent)=>stillCurrent()?'real-cadence-notice':null);
    const cadence=buildNeverSilent(cadenceInput);cadence.start();
    try {
      await vi.advanceTimersByTimeAsync(5000);expect(input.sendIntentNotice).not.toHaveBeenCalled();
      const first=seedIntent('after-initial-tick');
      await vi.advanceTimersByTimeAsync(10000);
      expect(wired.store.getScopedHandoffIntent(first)?.data.noticeReceipt).toBe('real-cadence-notice');
      const second=seedIntent('after-periodic-tick');
      await vi.advanceTimersByTimeAsync(15000);
      expect(wired.store.getScopedHandoffIntent(second)?.data.noticeReceipt).toBe('real-cadence-notice');
      expect(input.sendIntentNotice).toHaveBeenCalledTimes(2);
      expect(input.prepareEmptyRuntime).not.toHaveBeenCalled();expect(input.sendNotice).not.toHaveBeenCalled();expect(input.publishTerminal).not.toHaveBeenCalled();
      expect(fs.existsSync(path.join(homeDir,'inbound'))).toBe(false);
    } finally {cadence.stop();}
  });

});
