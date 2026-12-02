/** Codex adapter for existing PIS custody and the existing Never-Silent cadence. */
import fs from 'node:fs';
import path from 'node:path';
import { PendingInboundStore, type ScopedRuntimeRow, type ScopedRuntimeEvent } from '../core/PendingInboundStore.js';
import { ScopedRuntimeCustody, type ScopedRuntimeAuthority } from '../core/ScopedRuntimeCustody.js';
import { codexMemoryRuntimeHomeForSession } from '../core/SessionManager.js';
import { codexMemoryRuntimeReady, enqueueCodexMemoryInput, readCodexMemoryInputEvents, readCodexMemoryPrivateJson } from '../core/codexMemoryRuntime.js';
import type { Session } from '../core/types.js';

export interface ScopedRuntimeCustodyWiringInput {
  stateDir: string; agentId: string; machineId: string;
  enabled(): boolean;
  authority(platform: string, conversationKey: string): ScopedRuntimeAuthority | null;
  /** Metadata-only recovery follows the ordinary exact conversation owner,
   * independently of native Codex admission or privacy feature flags. */
  intentAuthority?(platform: string, conversationKey: string): ScopedRuntimeAuthority | null;
  audience(platform: string, conversationKey: string): string | null;
  sessionById(id: string): Session | null;
  prepareEmptyRuntime(row: ScopedRuntimeRow, options: { mayCreate: boolean }): Promise<Session | null>;
  sendNotice(row: ScopedRuntimeRow, words: string, noticeId: string): Promise<string | null>;
  sendIntentNotice(platform: string, key: string, noticeId: string, stillCurrent: () => boolean): Promise<string | null>;
  publishTerminal(row: ScopedRuntimeRow, status: string, receiptId: string): Promise<boolean>;
}

export function wireScopedRuntimeCustody(input: ScopedRuntimeCustodyWiringInput) {
  const store = PendingInboundStore.open(input.agentId, input.stateDir);
  const readRuntime = (session: Session | null) => {
    const homeDir = codexMemoryRuntimeHomeForSession(session);
    if (!session || !homeDir || !codexMemoryRuntimeReady({homeDir,sessionId:session.id})) return null;
    const state = readCodexMemoryPrivateJson(path.join(homeDir,'runtime-state.json'),8192) as {runtimeId?:unknown};
    return typeof state.runtimeId === 'string' ? {homeDir,sessionId:session.id,runtimeId:state.runtimeId} : null;
  };
  const custody = new ScopedRuntimeCustody({
    store, machineId:input.machineId,
    currentAuthority:(context) => {
      if ('kind' in context && context.kind==='handoff-intent') {
        // Only an actual retained PIS intent can select this authority. Never
        // trust a caller-supplied row shape or its embedded conversation key.
        const persisted=store.getScopedHandoffIntent(context.seq);
        return persisted ? input.intentAuthority?.(persisted.data.platform,persisted.data.conversationKey) ?? null : null;
      }
      if (!input.enabled()) return null;
      const key = 'data' in context ? context.data : context;
      return input.authority(key.platform,key.conversationKey);
    },
    checkAudience:(row) => input.enabled() && input.audience(row.data.platform,row.data.conversationKey) === row.data.audienceKey,
    bounds:{maxPerSession:100,maxTotal:1000,hardMaxTotal:1000,maxPayloadBytes:256*1024},
    submitInitial:({row,inputId,sessionId,runtimeId,custody:binding}) => {
      const session=input.sessionById(sessionId), native=readRuntime(session);
      if (!native || native.runtimeId!==runtimeId || session?.memoryAudience!==row.data.audienceKey
        || row.data.custodyGeneration !== undefined && session.memoryCustodyGeneration !== row.data.custodyGeneration) return false;
      enqueueCodexMemoryInput({homeDir:native.homeDir,sessionId,text:row.data.submissionText,inputId,custody:binding});
      return true;
    },
    recoverKnownUnsubmitted:async(row,options) => {
      const native=readRuntime(await input.prepareEmptyRuntime(row,options));
      return native ? {sessionId:native.sessionId,runtimeId:native.runtimeId} : null;
    },
    inspectNativeAndDeliveryEvidence:async(row) => {
      const binding=row.data.binding;
      if (!binding) return {processState:'unknown' as const};
      const session=input.sessionById(binding.sessionId), homeDir=codexMemoryRuntimeHomeForSession(session);
      if (!session || !homeDir) return {processState:'unknown' as const};
      const expected={sessionKey:row.sessionKey,messageId:row.messageId,sequence:row.seq,audienceKey:row.data.audienceKey};
      const native=readCodexMemoryInputEvents({homeDir,sessionId:binding.sessionId,inputId:binding.inputId,custody:expected});
      if (native.state==='unknown') return {processState:'unknown' as const};
      const events:ScopedRuntimeEvent[]=[];
      if (native.state==='observed') {
        for (const [kind,event] of Object.entries(native.events)) {
          if (!event || !['submitted','accepted','completed','failed'].includes(kind)) continue;
          if(event.runtimeId!==binding.runtimeId) throw new Error('scoped-native-runtime-binding-mismatch');
          events.push({id:`native:${binding.inputId}:${kind}`,kind:kind as ScopedRuntimeEvent['kind'],
            inputId:binding.inputId,runtimeId:binding.runtimeId,sessionId:binding.sessionId,audienceKey:binding.audienceKey,
            ...(event.turnId?{turnId:event.turnId}:{}),at:event.recordedAt});
        }
      }
      // Broker events attest delivery during the bound active turn. They do
      // not assert semantic authorship of text or replace native completion.
      const replies=path.join(homeDir,'reply-events');
      let names:string[]=[];
      try { names=fs.readdirSync(replies); }
      catch(error) { if((error as NodeJS.ErrnoException).code!=='ENOENT') throw error; }
      for(const name of names) {
        if(!name.startsWith(`${binding.inputId}.`) || !name.endsWith('.json')) continue;
        const event=readCodexMemoryPrivateJson(path.join(replies,name),16384) as Record<string,unknown>;
        if(event.inputId!==binding.inputId || event.sessionId!==binding.sessionId || event.runtimeId!==binding.runtimeId
          || JSON.stringify(event.custody)!==JSON.stringify(expected) || !['sent','refused','unknown'].includes(String(event.status))
          || typeof event.deliveryId!=='string' || typeof event.recordedAt!=='number' || typeof event.turnId!=='string') throw new Error('scoped-reply-binding-mismatch');
        events.push({id:`reply:${event.deliveryId}`,kind:`reply-${event.status}` as ScopedRuntimeEvent['kind'],
          inputId:binding.inputId,runtimeId:binding.runtimeId,sessionId:binding.sessionId,audienceKey:binding.audienceKey,
          turnId:event.turnId,at:event.recordedAt});
      }
      const live=session.status==='running' && readRuntime(session)?.runtimeId===binding.runtimeId;
      return {events,processState:live?'live' as const:'dead' as const};
    },
    sendExactNotice:async(row,disposition) => {
      if(Date.now()-row.acceptedAt<120_000) return null;
      const words=disposition.status==='ambiguous'
        ? 'Your message is recorded on this machine, but its delivery outcome is unknown. It will not be resent automatically. No resolution is confirmed; please keep this pending message for follow-up.'
        : 'Your message is recorded on this machine and is still waiting for a safe reply. It has not been marked delivered.';
      return input.sendNotice(row,words,disposition.noticeId);
    },
    publishTerminal:async(row,disposition) => input.publishTerminal(row,disposition.status,`scoped-custody:${row.seq}:${disposition.status}`),
    reportIntentAmbiguity:async(item)=>item.stillCurrent()
      ? input.sendIntentNotice(item.platform,item.conversationKey,item.noticeId,item.stillCurrent) : null,
  });
  return {custody,store,close:()=>store.close()};
}
