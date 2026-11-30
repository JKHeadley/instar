/**
 * Project Momentum runtime wiring (docs/specs/project-momentum-registry-additions.md §4.2, §5).
 *
 * Builds and starts the wait-check service (S3) and the judge (S4) on Momentum's own LlmQueue and
 * fenced spend ledger. It lives here rather than inline in server.ts so the server's boot function
 * stays within the compiler's control-flow analysis limit. Called only when the feature is on
 * (the union reader exists only then); every service also re-reads `projectMomentum.enabled` live.
 */
import type { InstarConfig, IntelligenceProvider } from '../core/types.js';
import type { MomentumUnionRead } from '../core/ProjectMomentumUnion.js';
import { projectMomentumEnabled, s12GateOpen as s12GateOpenFor, s12bGateOpen as s12bGateOpenFor, s10GateOpen as s10GateOpenFor, PROJECT_MOMENTUM_S12_CAPABILITY, PROJECT_MOMENTUM_S12B_CAPABILITY, PROJECT_MOMENTUM_S10_CAPABILITY } from '../core/ProjectMomentumRecords.js';
import { buildBoundedContext, buildStructuredSha256Identity } from '../core/JudgmentProvenanceLog.js';
import { DP_MOMENTUM_WAIT_CHECK, DP_MOMENTUM_WAIT_JUDGMENT, DP_MOMENTUM_DONE_JUDGMENT, DP_MOMENTUM_PRIORITY_SUGGESTION } from '../data/provenanceCoverage.js';

export interface ProjectMomentumRuntimeDeps {
  config: InstarConfig;
  liveConfig: { get<T>(path: string, fallback: T): T };
  holdsLease: () => boolean;
  cosLoop: () => { isOwnerPaused(key: string): boolean } | null | undefined;
  localVerify: () => import('../localVerify/LocalVerifyService.js').LocalVerifyService | null | undefined;
  subscriptionPool: import('../core/SubscriptionPool.js').SubscriptionPool;
  commitmentTracker: import('../monitoring/CommitmentTracker.js').CommitmentTracker;
  topicMemory: import('../memory/TopicMemory.js').TopicMemory | undefined;
  intelligence: IntelligenceProvider | undefined;
  emitter: import('../core/ReplicatedRecordEmitter.js').ReplicatedRecordEmitter | undefined;
  selfMachineId: string;
  /** Session ownership (SessionOwnershipRegistry.ownerOf): who owns a topic or conversation now. */
  ownerOf: (sessionKey: string) => string | null;
  runningSessions: () => Array<{ id?: string; tmuxSession: string; telegramTopicId?: number; cwd?: string; framework?: string; startedAt: string }>;
  /** The session manager's work-state read for a tmux session (SessionManager.checkSessionWorkState). */
  sessionWorkState?: (tmuxSession: string) => Promise<'working' | 'idle' | 'indeterminate'>;
  /** Native Stop hook events (HookEventReceiver). */
  subscribeStop: ((cb: (payload: Record<string, unknown>) => void) => void) | null;
  /** The Chief of Staff attempt path (ChiefOfStaffActionProtocol.claim), or null when it isn't running. */
  cosClaim: ((input: { conversationKey: string; action: 'restart-inject'; payload: { text: string; momentumWakeId?: string; momentumEpisodeKey?: string } }) => Promise<{ outcome: string; reason?: string }>) | null;
  /** The transcript checkpoint source, when transcript replication is on (stop-record references). */
  checkpointSource: () => { state(sessionId: string): { seq: number; toOffset: number } | null } | null;
  /** The Work Board runtime (S8's one daily owner card), or null when the board is off. */
  workBoard?: () => { svc: import('../core/WorkBoardService.js').WorkBoardService } | null;
  /** Codex turn-end capture: the newest rollout for a conversation since a session start (default: a read-only lookup). */
  codexRolloutFor?: (conversationId: string, sinceMs: number, tmuxSession?: string) => string | null;
  /**
   * The S12 version gate (docs/specs/project-momentum-s12-states.md, Version gate): true only while every pool machine
   * advertises `stateSync.projectMomentumS12`. Re-read before every write of an S12 record type. Absent: closed.
   */
  s12GateOpen?: () => boolean;
  /**
   * Project Momentum S12b (docs/specs/project-momentum-s12-states.md §0, §2, §3): the inventory readers, the
   * role-resolved Chief of Staff recipient, the agent-message sender and the wake admission. Absent: S12b is not built
   * (S12a behaviour exactly). Every part acts only while `projectMomentum.enabled` is on and the version gate is open.
   */
  s12b?: import('./projectMomentumS12bWiring.js').S12bRuntimeDeps;
  /**
   * The S12b version gate: every pool machine advertises `stateSync.projectMomentumS12b` (an S12a build advertises only
   * `projectMomentumS12` and refuses S12b's shapes). Every S12b write and behaviour needs it as well as the S12 gate;
   * closed, the agent behaves exactly as the S12a build. Absent: closed.
   */
  s12bGateOpen?: () => boolean;
  /**
   * Project Momentum S10 (docs/specs/project-momentum-s10-continuation.md): the version gate (every pool machine
   * advertises `stateSync.projectMomentumS10`) and the server handles the S10 runtime reads the session layer through.
   * Absent handles: S10 is not built (S12b behaviour exactly). Absent gate: closed.
   */
  s10GateOpen?: () => boolean;
  s10Server?: Omit<import('./projectMomentumS10Runtime.js').S10RuntimeDeps, 'stateDir' | 'machineId' | 'enabled' | 'gateOpen' | 'holdsLease' | 'union' | 'write' | 'runningSessions' | 'sessionWorkState' | 'readSources' | 'linkedSourceIds' | 'cos' | 'config' | 'tickOne' | 'queuePending'>;
}

/** The Chief of Staff loop's S12 entry points, read through the loose `cosLoop()` handle. */
type CosS12 = {
  recordLinkedProgress?: (k: string, c: { changeKey: string; firstObservedAt: string }) => { outcome: string };
  progressActivity?: (k: string) => Array<{ at: number; ids: string[]; truncated: boolean }> | null;
  markDirty?: (k: string) => void;
  noteFromMomentum?: (k: string, text: string) => void;
  isOwnerPaused?: (k: string) => boolean;
  projectsSummary?: () => Array<{ conversationKey: string; parked: boolean; title?: string }>;
  // s10 §5, §7.2
  recordChainLink?: (k: string, link: { attemptKey: string; changeKey: string; turnOpenedAt: string | null; turnEndAt: string }) => { outcome: string };
  recordBackgroundLive?: (k: string, attemptKey: string, isVoid: boolean) => { outcome: string };
  actionGate?: (k: string) => { allowedBy?: 'none' | 'chain' | 'floor' | 'backoff' };
} | null | undefined;

export async function startProjectMomentumRuntime(union: () => MomentumUnionRead, d: ProjectMomentumRuntimeDeps): Promise<{
  waitCheck: import('../core/MomentumWaitCheckService.js').MomentumWaitCheckService;
  judge: import('../core/MomentumJudgeService.js').MomentumJudgeService;
  checks: import('../core/MomentumCheckService.js').MomentumCheckService;
  freshAt: (key: string) => number | null;
  applyWakeRequest: (key: string, plan: import('../core/MomentumStopgapBridge.js').WakeRequestPlan) => { outcome: string };
  /** s12 §1: a project's wait facet for the Chief of Staff loop (null when off, not enrolled or unreadable). */
  facet: (key: string) => import('../core/ChiefOfStaffLoop.js').MomentumFacetInput | null;
  /** s12 §7: the repeat-wake floor's pacing keys for an enrolled project while Momentum is on, else null. */
  pacing: (key: string) => import('../core/ChiefOfStaffLoop.js').MomentumPacingInput | null;
  /** s12 S12b: the owner-wait and agent-fixable pass (null when S12b is not wired). */
  ownerFix: import('../core/MomentumOwnerFixService.js').MomentumOwnerFixService | null;
  /** s12 §2b Admission: does the project have a Momentum owner wait (the legacy wait card then closes once)? */
  ownerWait: (key: string) => boolean;
  /** s10: the S10 runtime (null when S10 is not built). */
  s10: import('./projectMomentumS10Runtime.js').S10Runtime | null;
}> {
    const { MomentumWaitCheckService } = await import('../core/MomentumWaitCheckService.js');
    const { createEvidenceReaders } = await import('../core/MomentumEvidenceReaders.js');
    const { accountRoom } = await import('../core/SubscriptionPool.js');
    const { LlmQueue: _PmLlmQueue } = await import('../monitoring/LlmQueue.js');
    let _pmGh: import('../core/MomentumEvidenceReaders.js').GhExec | null = null;
    try { _pmGh = (await import('../core/githubRuntime.js')).createAuthenticatedGhExec({ stateDir: d.config.stateDir }) as unknown as import('../core/MomentumEvidenceReaders.js').GhExec; } catch { /* @silent-fallback-ok: no GitHub runtime ⇒ PR and CI evidence read as couldn't-check, never as a state */ _pmGh = null; }
    const _pmLlm = (d.config as { projectMomentum?: { llm?: { maxDailyCents?: number } } }).projectMomentum?.llm;
    // Momentum's own queue (never the PromiseBeacon/PresenceProxy queue; CMT-1131 starvation precedent).
    const _pmQueue = new _PmLlmQueue({ maxConcurrent: 2, interactiveReservePct: 0, maxDailyCents: _pmLlm?.maxDailyCents ?? 300 });
    const _pmRepo = (d.config as { projectMomentum?: { repo?: string } }).projectMomentum?.repo ?? 'JKHeadley/instar';
    const { MomentumSpendLedger } = await import('../core/MomentumSpendLedger.js');
    const _pmRecords = await import('../core/ProjectMomentumRecords.js');
    const _pmDaily = _pmLlm?.maxDailyCents ?? 300;
    const _pmJudgeReserve = (d.config as { projectMomentum?: { llm?: { judgeReservePercent?: number } } }).projectMomentum?.llm?.judgeReservePercent ?? 40;
    const _pmSpend = new MomentumSpendLedger({
      holder: d.selfMachineId,
      readUnion: union,
      // The wait-check share is what the judge's reserve leaves; the judge (S4) spends the reserve.
      capCents: (c) => Math.floor(_pmDaily * (c === 'momentum-judge' ? _pmJudgeReserve : 100 - _pmJudgeReserve) / 100),
      emit: (recordKey, body) => {
        if (!d.emitter) return { outcome: 'disabled' };
        return d.emitter.emit(_pmRecords.PROJECT_MOMENTUM_STORE_KEY, recordKey, _pmRecords.buildMomentumRecordData({
          type: 'momentum-spend', writerRole: 'server', conversationKey: _pmRecords.MOMENTUM_SPEND_KEY, recordKey, body: body as unknown as Record<string, unknown>,
        })) as { outcome: string };
      },
    });
    const _pmReaders = createEvidenceReaders({
      repo: _pmRepo,
      gh: _pmGh,
      localVerify: d.localVerify() ? {
        isVerifying: (pr, sha) => d.localVerify()!.isVerifying(pr, sha),
        queuedPrs: () => d.localVerify()!.snapshot().queue.map((q) => ({ pr: q.pr, headSha: q.headSha })),
        recordFor: (pr, sha) => { const r = d.localVerify()!.getRecord(pr, sha, 'main'); return r ? { verdict: String(r.outcome) } : null; },
      } : null,
      quotaAccount: (id) => {
        const a = d.subscriptionPool.get(id);
        if (!a) return null;
        const resets = [a.lastQuota?.fiveHour?.resetsAt, a.lastQuota?.sevenDay?.resetsAt].filter((x): x is string => typeof x === 'string').sort();
        const room = accountRoom(a, Date.now());
        // No utilisation figure at all is unknown, never "has room".
        return { room: room.usedPct === null ? null : !room.walled, measuredAt: a.lastQuota?.measuredAt ?? null, nextResetAt: resets[0] ?? null };
      },
      commitment: (id) => { const c = d.commitmentTracker.get(id); return c ? { status: c.status } : null; },
      now: () => Date.now(),
    });
    // ── Project Momentum S12b (§0, §2, §3): built only when wired; every part re-reads the switch and the gate. ──
    const _pmOn = () => d.liveConfig.get<boolean>('projectMomentum.enabled', false) === true;
    const _pmGate = () => { try { return d.s12GateOpen?.() === true && d.s12bGateOpen?.() === true; } catch { return false; } }; // @silent-fallback-ok: an unreadable pool closes the gate (S12a behaviour exactly)
    const _pmOF = await import('../core/MomentumOwnerFix.js');
    const _pmResources = () => d.liveConfig.get<unknown>('projectMomentum.resources', undefined) ?? (d.config as { projectMomentum?: { resources?: unknown } }).projectMomentum?.resources ?? [];
    // A short-lived memo of the union for the per-wait S12b reads inside one pass.
    let _pmMemo: { at: number; read: MomentumUnionRead } | null = null;
    const _pmRead = (): MomentumUnionRead => { const t = Date.now(); if (!_pmMemo || t - _pmMemo.at > 2_000) _pmMemo = { at: t, read: union() }; return _pmMemo.read; };
    let ownerFix: import('../core/MomentumOwnerFixService.js').MomentumOwnerFixService | null = null;
    let _pmJudgeRef: { requestLook(k: string, w: string): void } | null = null;
    let _pmInventory: import('../core/MomentumHeldAccess.js').HeldAccessInventory | null = null;
    // §3: a root-idle look's server-attached `resource:<id>` (from the project's latest turn-end capture), under the gate.
    const _pmAttached = (k: string, w: import('../core/ProjectMomentumFold.js').FoldedWait): Array<{ type: string; ref: string }> => {
      if (!ownerFix || !_pmGate() || w.synthetic !== 'root-idle') return [];
      const r = _pmRead();
      return r.complete ? _pmOF.attachedResourceEvidence(r.entries, k, w) : [];
    };
    if (d.s12b) {
      const { MomentumOwnerFixService } = await import('../core/MomentumOwnerFixService.js');
      const { HeldAccessInventory } = await import('../core/MomentumHeldAccess.js');
      const { momentumCardOps } = await import('../core/ChiefOfStaffWaitCards.js');
      const { scrubForStore: _pmScrub } = await import('../core/durableSecretScrub.js');
      const { clampWaitStateLimits: _pmClampWs } = await import('../core/MomentumWaitStates.js');
      const s12b = d.s12b;
      _pmInventory = new HeldAccessInventory(s12b.inventoryReaders);
      const cosOf = () => d.cosLoop() as unknown as CosS12;
      ownerFix = new MomentumOwnerFixService({
        enabled: _pmOn, gateOpen: _pmGate, holdsLease: () => d.holdsLease(), readUnion: union, passIntervalMs: 180_000,
        // Every S12b record is an S12 type: written only under the version gate, re-read on every write.
        // s10: a delivery-stuck request's later states are S10 shapes too (refused by an older peer): gated on S10 as well.
        write: _pmRecords.gatedMomentumWrite(_pmGate, _pmRecords.gatedS10Write(() => { try { return _pmGate() && d.s10GateOpen?.() === true; } catch { return false; } }, (r: import('../core/MomentumOwnerFixService.js').OwnerFixWrite) => {
          if (!d.emitter) return { outcome: 'disabled' };
          // s10 §4.1 "Never the owner": a card whose lineage traces to a delivery-stuck repair request is refused.
          if (r.type === 'owner-card') { const ur = _pmRead(); if (ur.complete && _pmRecords.ownerCardLineageRefused(ur.entries, r.body as { lineage?: unknown })) return { outcome: 'refused:delivery-stuck-lineage' }; }
          const recordKey = _pmRecords.momentumRecordKey(r.type, r.conversationKey, r.keyParts);
          return d.emitter.emit(_pmRecords.PROJECT_MOMENTUM_STORE_KEY, recordKey, _pmRecords.buildMomentumRecordData({ type: r.type, writerRole: 'server', conversationKey: r.conversationKey, recordKey, body: r.body })) as { outcome: string };
        })),
        inventory: _pmInventory,
        resourcesConfig: _pmResources,
        limits: () => _pmOF.clampOwnerFixLimits(d.liveConfig.get<Record<string, unknown> | undefined>('projectMomentum.ownerFix', undefined), (() => { const v = d.liveConfig.get<unknown>('projectMomentum.fixWakesPerWeek', undefined); return typeof v === 'number' ? v : undefined; })()),
        waitStateLimits: () => _pmClampWs(d.liveConfig.get<Record<string, unknown> | undefined>('projectMomentum.waitStates', undefined) as never),
        resolveChiefOfStaff: s12b.resolveChiefOfStaff,
        resolveConversation: s12b.resolveConversation,
        sendRequest: s12b.sendRequest,
        wake: s12b.wake,
        dailyNote: (k, text) => { cosOf()?.noteFromMomentum?.(k, text); },
        cards: momentumCardOps(() => d.workBoard?.()?.svc ?? null, (t) => _pmScrub(t, { maxBytes: 4 * 1024 }).text),
        requestLook: (k, w) => { _pmJudgeRef?.requestLook(k, w); },
        markDirty: (k) => { cosOf()?.markDirty?.(k); },
        isOwnerPaused: (k) => { const cos = cosOf(); if (!cos?.isOwnerPaused) throw new Error('chief-of-staff-unavailable'); return cos.isOwnerPaused(k); },
        isParked: (k) => { const cos = cosOf(); if (!cos?.projectsSummary) throw new Error('chief-of-staff-unavailable'); return !!cos.projectsSummary().find((p) => p.conversationKey === k)?.parked; },
        ...(s12b.bindingScope ? { bindingScope: s12b.bindingScope } : {}),
        projectTitle: (k) => { try { return s12b.projectTitle?.(k) ?? (cosOf()?.projectsSummary?.().find((p) => p.conversationKey === k)?.title ?? k); } catch { return k; } }, // @silent-fallback-ok: the key names the project
        log: (m) => console.log(m),
      });
      ownerFix.start(180_000);
    }
    const waitCheck = new MomentumWaitCheckService({
      spend: _pmSpend,
      // Read live, so turning the feature off stops checks at the next tick without a restart.
      enabled: () => d.liveConfig.get<boolean>('projectMomentum.enabled', false) === true,
      holdsLease: () => (d.holdsLease()),
      readUnion: union,
      isOwnerPaused: (key) => { const cos = d.cosLoop(); if (!cos) throw new Error('chief-of-staff-unavailable'); return cos.isOwnerPaused(key); },
      // s12 §3: a registered resource's typed probe (S12b), alongside the parent's readers.
      deterministicReaders: d.s12b?.readResource ? { ..._pmReaders, resource: d.s12b.readResource } : _pmReaders,
      ...(ownerFix ? { extraEvidence: _pmAttached } : {}),
      readTelegramThread: (topicId, messageId) => {
        const topicMemory = d.topicMemory; if (!topicMemory) return null;
        const anchor = topicMemory.messageByKey(topicId, messageId);
        if (!anchor) return null;
        const after = topicMemory.getRecentMessages(topicId, 20).filter((m) => m.timestamp > anchor.timestamp);
        return [{ text: anchor.text, fromUser: anchor.fromUser, timestamp: anchor.timestamp }, ...after.map((m) => ({ text: m.text, fromUser: m.fromUser, timestamp: m.timestamp }))];
      },
      smallModel: d.intelligence ? (prompt) => _pmQueue.enqueueMetered({
        component: 'momentum-wait-check',
        // Booked at the estimate: the provider reports tokens, not cost, so the estimate is what the caps count.
        estimatedInputTokens: 2_000, maxOutputTokens: 120, estimatedCostCents: 0.25,
        hourly: { requests: 1_200 },
        daily: { requests: 6_000, inputTokens: 12_000_000, outputTokens: 720_000, costCents: Math.floor(_pmDaily * (100 - _pmJudgeReserve) / 100) },
        run: async (signal, reportUsage) => d.intelligence!.evaluate(prompt, { model: 'fast', temperature: 0, maxTokens: 120, signal, attribution: { component: 'momentum-wait-check' }, onUsage: (u) => reportUsage({ inputTokens: u.inputTokens ?? 0, outputTokens: u.outputTokens ?? 0 }),
          provenance: { decisionPoint: DP_MOMENTUM_WAIT_CHECK, promptId: 'momentum-wait-check-v1', optionsPresented: ['still-waiting', 'resolved', 'couldnt-check'],
            context: buildBoundedContext({ promptIdentitySha256: buildStructuredSha256Identity(prompt), promptChars: prompt.length }) } }),
      }) : null,
      log: (m) => console.log(m),
      // s12 §5: the lease holder's probe records, an S12 record type: written only under the version gate.
      writeProbe: _pmRecords.gatedMomentumWrite(() => d.s12GateOpen?.() === true, (r: { type: 'source-probe'; conversationKey: string; keyParts: string[]; body: Record<string, unknown> }) => {
        if (!d.emitter) return { outcome: 'disabled' };
        const recordKey = _pmRecords.momentumRecordKey(r.type, r.conversationKey, r.keyParts);
        return d.emitter.emit(_pmRecords.PROJECT_MOMENTUM_STORE_KEY, recordKey, _pmRecords.buildMomentumRecordData({ type: r.type, writerRole: 'server', conversationKey: r.conversationKey, recordKey, body: r.body })) as { outcome: string };
      }),
    });
    waitCheck.start();

    // Project Momentum judge (spec §5): same lease holder, same spend ledger ('momentum-judge' reserve), same queue.
    const { MomentumJudgeService, latestOutageSnapshot } = await import('../core/MomentumJudgeService.js');
    const { evaluateTripwire, tripwireInputsFromUnion } = await import('../core/MomentumSelfJudge.js');
    let _pmOutageSeed: import('../core/MomentumOutageRecorder.js').OutageSnapshot | null = null;
    try { const r0 = union(); if (r0.complete) _pmOutageSeed = latestOutageSnapshot(r0.entries); } catch { /* @silent-fallback-ok: no readable outage state ⇒ start with none open; self-judging stays locked, the safe side */ }
    const _pmWaitCheck = waitCheck;
    // Bound once the capture runtime exists (below): a released node re-assesses its project at once (§4.3).
    let _pmReassess: ((k: string) => void) | null = null;
    const judge = new MomentumJudgeService({
      onNodeReleased: (k) => _pmReassess?.(k),
      enabled: () => d.liveConfig.get<boolean>('projectMomentum.enabled', false) === true,
      holdsLease: () => (d.holdsLease()),
      readUnion: union,
      lastPass: () => _pmWaitCheck.getStatus(),
      evidenceFor: (k, ev) => _pmWaitCheck.evidenceFor(k, ev),
      judge: d.intelligence ? (prompt, kind) => _pmQueue.enqueueMetered({
        component: 'momentum-judge',
        estimatedInputTokens: 4_000, maxOutputTokens: 400, estimatedCostCents: kind === 'wait' ? 3 : kind === 'probe' ? 1 : 5,
        hourly: { requests: 600 },
        daily: { requests: 2_000, inputTokens: 8_000_000, outputTokens: 800_000, costCents: Math.floor(_pmDaily * _pmJudgeReserve / 100) },
        run: async (signal, reportUsage) => d.intelligence!.evaluate(prompt, { model: 'balanced', temperature: 0, maxTokens: 400, signal, attribution: { component: 'momentum-judge' }, onUsage: (u) => reportUsage({ inputTokens: u.inputTokens ?? 0, outputTokens: u.outputTokens ?? 0 }),
          provenance: { decisionPoint: kind === 'wait' ? DP_MOMENTUM_WAIT_JUDGMENT : DP_MOMENTUM_DONE_JUDGMENT, promptId: `momentum-${kind}-judgment-v1`,
            optionsPresented: kind === 'wait' ? ['blocks', 'not-blocking', 'couldnt-check'] : kind === 'accept' || kind === 'probe' || kind === 'drop' ? ['accepted', 'rejected', 'couldnt-check'] : ['done', 'not-done', 'couldnt-check'],
            context: buildBoundedContext({ promptIdentitySha256: buildStructuredSha256Identity(prompt), promptChars: prompt.length, judgmentKind: kind }) } }),
      }) : null,
      spend: _pmSpend,
      write: (r) => {
        if (!d.emitter) return { outcome: 'disabled' };
        const recordKey = _pmRecords.momentumRecordKey(r.type, r.conversationKey, r.recordKeyParts);
        return d.emitter.emit(_pmRecords.PROJECT_MOMENTUM_STORE_KEY, recordKey, _pmRecords.buildMomentumRecordData({
          type: r.type, writerRole: r.type === 'momentum-state' ? 'server' : 'judge', conversationKey: r.conversationKey, recordKey, body: r.body,
        })) as { outcome: string };
      },
      tripwire: () => {
        const r = union();
        // Read live: a maturation review's clearance takes effect at the next pass, with no restart.
        const cleared = d.liveConfig.get<{ wait?: string; done?: string } | undefined>('projectMomentum.tripwireClearedAt', undefined);
        return evaluateTripwire({ ...tripwireInputsFromUnion(r.complete ? r.entries : [], Date.now()), replayReopenRate: 0, clearedAt: { wait: cleared?.wait ? Date.parse(cleared.wait) : null, done: cleared?.done ? Date.parse(cleared.done) : null }, now: Date.now() });
      },
      outageSnapshot: _pmOutageSeed,
      // s12 §4: the budget-skip record is S12 behaviour, written only under the version gate.
      s12GateOpen: () => d.s12GateOpen?.() === true,
      s12bGateOpen: () => _pmGate(),
      // S12b: the inventory, the away-hold floor, the attached evidence and the fix recheck (each under the gate).
      ...(ownerFix && _pmInventory ? {
        s12: {
          inventory: () => _pmInventory!.snapshot(),
          awayHold: (svc: string, inv: import('../core/MomentumHeldAccess.js').InventorySnapshot) => { const r = _pmRead(); return r.complete ? ownerFix!.awayHold(r.entries, svc, Date.now(), inv) : { held: true, machines: [], expired: [] }; },
          extraEvidence: _pmAttached,
          episodeOpen: (k: string, w: import('../core/ProjectMomentumFold.js').FoldedWait) => { const r = _pmRead(); return r.complete && ownerFix!.episodeOpenFor(r.entries, k, w, Date.now()); },
        },
        afterPass: async () => { await ownerFix!.tick(); },
      } : {}),
    });
    _pmJudgeRef = judge;
    judge.start();
  // Typed checks (§5.2): command checks on the origin machine, read-only checks on the lease holder.
  const { buildChecksRuntime } = await import('./projectMomentumChecksRuntime.js');
  const { service: checks } = await buildChecksRuntime({
    stateDir: d.config.stateDir, selfMachineId: d.selfMachineId,
    enabled: () => d.liveConfig.get<boolean>('projectMomentum.enabled', false) === true,
    holdsLease: () => d.holdsLease(), union,
    ownerOf: d.ownerOf, runningSessions: d.runningSessions, projectDir: d.config.projectDir,
    readPr: _pmReaders.pr ?? null, readCiRun: _pmReaders['ci-run'] ?? null,
    writeResult: (key, writerRole, body) => {
      if (!d.emitter) return { outcome: 'disabled' };
      const recordKey = _pmRecords.momentumRecordKey('check-result', key, [String(body.nodeId ?? ''), String(body.acceptanceHash ?? ''), String(Date.now())]);
      return d.emitter.emit(_pmRecords.PROJECT_MOMENTUM_STORE_KEY, recordKey, _pmRecords.buildMomentumRecordData({ type: 'check-result', writerRole, conversationKey: key, recordKey, body })) as { outcome: string };
    },
  });
  checks.start();
  // ── Project Momentum S10 (docs/specs/project-momentum-s10-continuation.md): dark behind the switch and its own gate. ──
  const { buildCaptureRuntime, captureSourceReadings } = await import('./projectMomentumCaptureRuntime.js');
  let s10: import('./projectMomentumS10Runtime.js').S10Runtime | null = null;
  let _s10TickOne: ((k: string) => Promise<unknown>) | null = null;
  let _s10QueuePending: ((k: string) => boolean) | null = null;
  if (d.s10Server) {
    const { buildS10Runtime } = await import('./projectMomentumS10Runtime.js');
    const { clampS10Config } = await import('../core/MomentumContinuation.js');
    const { foldProjectMomentum: _s10Fold } = await import('../core/ProjectMomentumFold.js');
    const { linkedSources: _s10Linked } = await import('../core/MomentumCaptureService.js');
    const cosOf = () => d.cosLoop() as unknown as CosS12;
    s10 = buildS10Runtime({
      ...d.s10Server,
      stateDir: d.config.stateDir, machineId: d.selfMachineId,
      enabled: () => d.liveConfig.get<boolean>('projectMomentum.enabled', false) === true,
      // The S10 gate needs the S12 and S12b gates too (every pool machine on an S10 build advertises all three).
      gateOpen: () => { try { return _pmGate() && d.s10GateOpen?.() === true; } catch { return false; } }, // @silent-fallback-ok: an unreadable pool closes the gate (S12b behaviour exactly)
      holdsLease: () => d.holdsLease(), union,
      write: (r) => {
        if (!d.emitter) return { outcome: 'disabled' };
        const recordKey = _pmRecords.momentumRecordKey(r.type as import('../core/ProjectMomentumRecords.js').MomentumRecordType, r.conversationKey, r.keyParts);
        return d.emitter.emit(_pmRecords.PROJECT_MOMENTUM_STORE_KEY, recordKey, _pmRecords.buildMomentumRecordData({ type: r.type as import('../core/ProjectMomentumRecords.js').MomentumRecordType, writerRole: 'server', conversationKey: r.conversationKey, recordKey, body: r.body })) as { outcome: string };
      },
      runningSessions: d.runningSessions, ...(d.sessionWorkState ? { sessionWorkState: d.sessionWorkState } : {}),
      readSources: (ids) => captureSourceReadings(_pmReaders as never, ids),
      linkedSourceIds: (k) => { const r = _pmRead(); if (!r.complete) return []; const v = _s10Fold(k, r.entries, Date.now()); return [...new Set(v.nodes.filter((n) => n.runnable && !n.heldByWait).flatMap((n) => _s10Linked(n, v.waits)))]; },
      cos: {
        recordChainLink: (k, link) => { const cos = cosOf(); return cos?.recordChainLink ? cos.recordChainLink(k, link) : { outcome: 'disabled' }; },
        recordBackgroundLive: (k, a, v) => { const cos = cosOf(); return cos?.recordBackgroundLive ? cos.recordBackgroundLive(k, a, v) : { outcome: 'disabled' }; },
        allowedBy: (k) => { const cos = cosOf(); return cos?.actionGate ? cos.actionGate(k).allowedBy ?? null : null; },
        markDirty: (k) => { cosOf()?.markDirty?.(k); },
        isOwnerPaused: (k) => { const cos = cosOf(); if (!cos?.isOwnerPaused) throw new Error('chief-of-staff-unavailable'); return cos.isOwnerPaused(k); },
        isParked: (k) => { const cos = cosOf(); if (!cos?.projectsSummary) throw new Error('chief-of-staff-unavailable'); return !!cos.projectsSummary().find((p) => p.conversationKey === k)?.parked; },
      },
      config: () => clampS10Config({
        ownerTurnHoldMinutes: d.liveConfig.get<unknown>('projectMomentum.ownerTurnHoldMinutes', undefined),
        chainedWakesPerDay: d.liveConfig.get<unknown>('projectMomentum.chainedWakesPerDay', undefined),
        chainSkewSeconds: d.liveConfig.get<unknown>('projectMomentum.chainSkewSeconds', undefined),
      }),
      tickOne: (k) => (_s10TickOne ? _s10TickOne(k) : Promise.resolve(null)),
      queuePending: (k) => (_s10QueuePending ? _s10QueuePending(k) : true),
    });
  }
  // Turn-end capture and stall wakes (§6, §5.3).
  const { MomentumRolloutLookup } = await import('../core/MomentumRolloutLookup.js');
  const { replicatedMode: _s10Replicated } = await import('../core/MomentumS10.js');
  const { scrubForStore } = await import('../core/durableSecretScrub.js');
  const cap = buildCaptureRuntime({
    stateDir: d.config.stateDir,
    enabled: () => d.liveConfig.get<boolean>('projectMomentum.enabled', false) === true,
    holdsLease: () => d.holdsLease(), union,
    write: (r) => {
      if (!d.emitter) return { outcome: 'disabled' };
      const recordKey = _pmRecords.momentumRecordKey(r.type, r.conversationKey, r.keyParts);
      return d.emitter.emit(_pmRecords.PROJECT_MOMENTUM_STORE_KEY, recordKey, _pmRecords.buildMomentumRecordData({ type: r.type, writerRole: 'server', conversationKey: r.conversationKey, recordKey, body: r.body })) as { outcome: string };
    },
    subscribeStop: d.subscribeStop,
    runningSessions: d.runningSessions,
    sessionWorkState: d.sessionWorkState,
    readers: _pmReaders as never,
    ownLogins: (() => {
      // The agent's own identities (§6): its GitHub login (read through the PR reader's runner, retried with backoff
      // 1, 2, 4 ... up to 30 minutes) and its git commit email (`git config user.email` in the project directory; an
      // agent's commits often carry an email no GitHub account links, so the head commit has no login). Until neither
      // is known the answer is null: a same-state new head reads as couldn't-check, never a stall. With a GitHub runner,
      // the answer stays null until its login has loaded too: an email alone would misread an own push whose commit
      // email IS linked to the account (the head then shows the login), so it would read as someone else's.
      const own = new Set<string>();
      let delay = 60_000;
      let loginKnown = false;
      const tryLoad = () => {
        if (!_pmGh || loginKnown) return;
        void _pmGh(['api', 'user', '--jq', '.login']).then((r) => {
          const l = r.code === 0 ? r.stdout.trim() : '';
          if (/^[A-Za-z0-9-]{1,39}(\[bot\])?$/.test(l)) { own.add(l); loginKnown = true; return; }
          throw new Error('no-login');
        }).catch(() => { const t = setTimeout(tryLoad, delay); t.unref?.(); delay = Math.min(delay * 2, 30 * 60_000); }); // @silent-fallback-ok: unknown login is couldn't-check
      };
      tryLoad();
      const startedAt = Date.now(); let reported = false;
      void import('node:child_process').then(({ execFile }) => execFile('git', ['config', 'user.email'], { cwd: d.config.projectDir, timeout: 5_000 }, (err, out) => {
        const e = err ? '' : String(out).trim().toLowerCase();
        if (/^[^\s@:]{1,64}@[^\s@:]{1,190}$/.test(e)) own.add(e);
      })).catch(() => { /* @silent-fallback-ok: no git email leaves the login as the only identity */ });
      return () => {
        if (!_pmGh) return own.size > 0 ? own : new Set<string>();
        if (loginKnown) return own;
        // Still unknown after 30 minutes: say so once. Pushes stay couldn't-check (never guessed from the email alone, §5).
        if (Date.now() - startedAt > 30 * 60_000) {
          if (!reported) { reported = true; try { void import('../monitoring/DegradationReporter.js').then(({ DegradationReporter }) => DegradationReporter.getInstance().report({ feature: 'ProjectMomentum.ownIdentity', primary: 'The agent GitHub login (gh api user)', fallback: 'push progress reads as couldn\'t-check', reason: 'gh api user has not answered for 30 minutes', impact: 'Pushes to linked pull requests are not counted as progress or as stalls until the login loads.' })); } catch { /* @silent-fallback-ok: the report is best effort */ } }
        }
        return null;
      };
    })(),
    scrub: (text) => { const s = scrubForStore(text, { maxBytes: 64 * 1024 }); return { text: s.text, error: s.error, truncated: s.truncated }; },
    checkpointRef: (sid) => {
      const src = d.checkpointSource();
      const st = sid && src ? src.state(sid) : null;
      return st && sid ? { sessionId: sid, seq: st.seq, toOffset: st.toOffset, sourceMachineId: d.selfMachineId } : null;
    },
    cosClaim: d.cosClaim,
    isOwnerPaused: (k) => { const cos = d.cosLoop(); if (!cos) throw new Error('chief-of-staff-unavailable'); return cos.isOwnerPaused(k); },
    isParked: (k) => { const cos = d.cosLoop() as unknown as { projectsSummary?: () => Array<{ conversationKey: string; parked: boolean }> } | null; if (!cos?.projectsSummary) throw new Error('chief-of-staff-unavailable'); return !!cos.projectsSummary().find((p) => p.conversationKey === k)?.parked; },
    nextActionAllowedAt: (k) => { const cos = d.cosLoop() as unknown as { actionGate?: (k: string) => { nextActionAllowedAt: string | null } } | null; const t = cos?.actionGate?.(k).nextActionAllowedAt; return t ? Date.parse(t) : null; },
    intervalMs: 180_000,
    machineId: d.selfMachineId,
    // s12 §7 and §6: linked changes go into the Chief of Staff journal; its progress evidence feeds the drift label.
    recordLinkedProgress: (k, c) => { const cos = d.cosLoop() as unknown as CosS12; return cos?.recordLinkedProgress ? cos.recordLinkedProgress(k, c) : { outcome: 'disabled' }; },
    cosActivity: (k) => { const cos = d.cosLoop() as unknown as CosS12; return cos?.progressActivity ? cos.progressActivity(k) : null; },
    // s12 §3: the server attaches registered resources a turn end references (only with S12b wired and the gate open).
    ...(ownerFix ? { resourceRefsFor: (text: string) => (_pmGate() ? _pmOF.resourceRefsIn(text, _pmOF.resourcesFromConfig(_pmResources()).entries) : []), resourceRefsGate: _pmGate } : {}),
    latestRolloutPath: d.codexRolloutFor ?? ((lookup) => (c: string, since: number, tmux?: string) => (tmux ? lookup.latestRolloutPath(c, since, tmux) : null))(new MomentumRolloutLookup(d.config.stateDir)),
    ...(s10 ? { s10: {
      captureDeps: s10.captureDeps, claudeStop: s10.claudeStop, noteRollout: s10.noteRollout, noteRolloutUnavailable: s10.noteRolloutUnavailable,
      wake: {
        gateOpen: s10.active,
        mode: (entries: ReadonlyArray<import('../core/ProjectMomentumFold.js').MomentumUnionEntry>, k: string) => (s10!.ledger.mode(k) !== 's7' ? s10!.ledger.mode(k) : (_s10Replicated(entries, k))),
        allowedBy: (k: string) => { const cos = d.cosLoop() as unknown as CosS12; return cos?.actionGate ? cos.actionGate(k).allowedBy ?? null : null; },
        recordBackgroundLiveVoid: (k: string, a: string) => { const cos = d.cosLoop() as unknown as CosS12; return cos?.recordBackgroundLive ? cos.recordBackgroundLive(k, a, true) : { outcome: 'disabled' }; },
        localOutcome: (k: string, id: string) => s10!.ledger.outcomeFor(k, id),
        scanUnknownSince: (k: string, since: number) => s10!.scanUnknownSince(k, since),
        poolGateOpen: () => { try { return _pmGate() && d.s10GateOpen?.() === true; } catch { return false; } }, // @silent-fallback-ok: an unreadable pool is closed
      },
      bindQueue: (f: (k: string) => boolean) => { _s10QueuePending = f; },
      bindTickOne: (f: (k: string) => Promise<unknown>) => { _s10TickOne = f; },
    } } : {}),
  });
  _pmReassess = (k) => { void cap.capture.released(k).catch(() => { /* @silent-fallback-ok: the scheduled assessment still runs */ }); };
  // Daily priority suggestions (§2, §2a): one judge-lane call a day on the lease holder, one owner card, verdicts read back.
  const { MomentumPrioritySuggestionService } = await import('../core/MomentumPrioritySuggestionService.js');
  const { priorityCardOps } = await import('./momentumPriorityCard.js');
  const { readPurposeReview } = await import('../core/MomentumPurposeReview.js');
  const { foldProjectMomentum } = await import('../core/ProjectMomentumFold.js');
  const { latestFreshness } = await import('../core/MomentumCaptureService.js');
  const pacific = (fmt: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-CA', { timeZone: (d.config as { timezone?: string }).timezone || 'America/Los_Angeles', ...fmt });
  const suggestions = new MomentumPrioritySuggestionService({
    enabled: () => d.liveConfig.get<boolean>('projectMomentum.enabled', false) === true,
    holdsLease: () => d.holdsLease(),
    readUnion: union,
    write: (r) => {
      if (!d.emitter) return { outcome: 'disabled' };
      const recordKey = _pmRecords.momentumRecordKey(r.type, r.conversationKey, r.keyParts);
      return d.emitter.emit(_pmRecords.PROJECT_MOMENTUM_STORE_KEY, recordKey, _pmRecords.buildMomentumRecordData({ type: r.type, writerRole: r.writerRole, conversationKey: r.conversationKey, recordKey, body: r.body })) as { outcome: string };
    },
    register: () => {
      const cos = d.cosLoop() as unknown as { priorityRegister?: () => { available: boolean; priorities: Map<string, import('../core/MomentumPriorityRegister.js').PriorityRecord> }; projectsSummary?: () => Array<{ conversationKey: string; title: string }> } | null;
      if (!cos?.priorityRegister || !cos.projectsSummary) throw new Error('chief-of-staff-unavailable');
      return { ...cos.priorityRegister(), projects: cos.projectsSummary().map((p) => ({ conversationKey: p.conversationKey, title: p.title })) };
    },
    purposeReview: () => readPurposeReview(d.liveConfig.get<string | undefined>('projectMomentum.purposeReview.dir', undefined) ?? null, Date.now()),
    reviewConfigured: () => !!d.liveConfig.get<string | undefined>('projectMomentum.purposeReview.dir', undefined),
    evidence: (k, entries) => {
      const r = { entries };
      const v = foldProjectMomentum(k, r.entries, Date.now());
      const out: string[] = [];
      const late = v.nodes.filter((n) => n.status !== 'done' && Date.parse(n.target) < Date.now());
      // Categories, not counts: the evidence fingerprint behind a refusal must not change with a count.
      if (late.length) out.push('steps past their target');
      // Open, project-filed waits only: an ended wait, or one the fold derives (a dependency, nothing runnable), is not the project's own wait.
      if (v.waits.some((w) => !w.synthetic && !w.standing.ended)) out.push('open waits');
      const f = latestFreshness(r.entries, k);
      if (f && (f.verdict === 'stalled' || f.verdict === 'drifting')) out.push(`Momentum's last assessment: ${String(f.verdict)}`);
      return out;
    },
    ask: async (prompt) => {
      if (!d.intelligence) return { kind: 'refused', why: 'no-intelligence' };
      // Its own component, so its six-a-day budget counts only these calls (never the judge's own), inside the
      // Momentum queue's daily cap. An admission refusal or a provider error is temporary: the service retries it.
      try {
        const text = await _pmQueue.enqueueMetered({
        component: 'momentum-priority', estimatedInputTokens: 6_000, maxOutputTokens: 600, estimatedCostCents: 5,
        hourly: { requests: 6 }, daily: { requests: 6, inputTokens: 60_000, outputTokens: 6_000, costCents: 50 },
        run: async (signal, reportUsage) => d.intelligence!.evaluate(prompt, { model: 'balanced', temperature: 0, maxTokens: 600, signal, attribution: { component: 'momentum-priority' },
          onUsage: (u) => reportUsage({ inputTokens: u.inputTokens ?? 0, outputTokens: u.outputTokens ?? 0 }),
          provenance: { decisionPoint: DP_MOMENTUM_PRIORITY_SUGGESTION, promptId: 'momentum-priority-suggestion-v1', optionsPresented: ['suggestions', 'none', 'couldnt-check'],
            context: buildBoundedContext({ promptIdentitySha256: buildStructuredSha256Identity(prompt), promptChars: prompt.length, judgmentKind: 'priority' }) } }),
        }) as unknown as string | null;
        return typeof text === 'string' ? { kind: 'answer', text } : { kind: 'refused', why: 'empty' };
      } catch (e) {
        return { kind: 'refused', why: String((e as Error)?.message ?? e).slice(0, 80) }; // @silent-fallback-ok: retried by the service, up to its daily try limit, then recorded as couldn't-check
      }
    },
    ...priorityCardOps(() => d.workBoard?.()?.svc ?? null),
    localDate: () => pacific({ year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()),
    localHour: () => Number(pacific({ hour: '2-digit', hourCycle: 'h23' }).format(new Date())),
  });
  const suggestionTimer = setInterval(() => { suggestions.tick().catch(() => { /* @silent-fallback-ok: the next pass (every 15 minutes) retries; an assessment is marked only once its card is open */ }); }, 15 * 60_000);
  suggestionTimer.unref?.();
  // s12 §1 and §7: what the Chief of Staff loop reads from Momentum. Both re-read `projectMomentum.enabled` live, so
  // turning the feature off returns the loop to its own assessment and its full-cadence pacing at once.
  const { computeWaitStates, clampWaitStateLimits } = await import('../core/MomentumWaitStates.js');
  const { enrolledKeys } = await import('../core/MomentumStopgapBridge.js');
  const pmOn = () => d.liveConfig.get<boolean>('projectMomentum.enabled', false) === true;
  const facet = (key: string): import('../core/ChiefOfStaffLoop.js').MomentumFacetInput | null => {
    if (!pmOn()) return null;
    const r = union();
    if (!r.complete) return null; // an incomplete read is no facet: the Chief of Staff's own assessment stands
    const now = Date.now();
    const view = foldProjectMomentum(key, r.entries, now);
    if (view.nodes.length === 0) return null;
    // S12b: the owner and fix-in-progress facets (with no Momentum owner wait and no remedy, exactly the S12a facet).
    if (ownerFix) {
      const f = ownerFix.facetFor(r.entries, key, now);
      return { facet: f.facet, coveredNodes: f.covered, uncoveredNodes: f.uncovered, ...(f.ownerWait ? { ownerWait: true } : {}) };
    }
    const st = computeWaitStates(view, r.entries, now, clampWaitStateLimits(d.liveConfig.get<Record<string, unknown> | undefined>('projectMomentum.waitStates', undefined) as never));
    return { facet: st.facet, coveredNodes: st.covered, uncoveredNodes: st.uncovered };
  };
  const ownerWait = (key: string): boolean => {
    if (!ownerFix || !pmOn()) return false;
    const r = _pmRead();
    if (!r.complete) return false;
    try { return ownerFix.facetFor(r.entries, key, Date.now()).ownerWait; } catch { return false; } // @silent-fallback-ok: the legacy card stays as it was
  };
  // The enrolled set is read at most once a minute: the loop folds its pacing on every action gate and summary read.
  let enrolled: { at: number; keys: Set<string> } | null = null;
  const pacing = (key: string): import('../core/ChiefOfStaffLoop.js').MomentumPacingInput | null => {
    if (!pmOn()) return null;
    const now = Date.now();
    if (!enrolled || now - enrolled.at > 60_000) {
      const r = union();
      if (!r.complete) return null; // unreadable: the full cadence, the safe side
      enrolled = { at: now, keys: new Set(enrolledKeys(r.entries, now)) };
    }
    if (!enrolled.keys.has(key)) return null;
    return {
      repeatWakeFloorHours: d.liveConfig.get<unknown>('projectMomentum.repeatWakeFloorHours', undefined),
      floorWakesPerWeek: d.liveConfig.get<unknown>('projectMomentum.floorWakesPerWeek', undefined),
      fixWakesPerWeek: d.liveConfig.get<unknown>('projectMomentum.fixWakesPerWeek', undefined),
      // s10 §7.2: the chain rule's input, only while the S10 gate is open (closed: the fold is exactly S12's).
      ...(s10 && s10.active() ? { chainedWakesPerDay: d.liveConfig.get<unknown>('projectMomentum.chainedWakesPerDay', undefined), s10GateOpen: true } : {}),
    };
  };
  return { waitCheck, judge, checks, freshAt: cap.freshAt, applyWakeRequest: cap.applyWakeRequest, facet, pacing, ownerFix, ownerWait, s10 };
}

/**
 * The server's one Project Momentum entry point. It builds the complete union read (this machine's journal plus every
 * peer stream for the kind) and, when that exists, starts the runtime. It is kept out of server.ts main() so that body
 * stays within TypeScript's control-flow analysis limit. Nothing is built unless the journal runs and
 * `projectMomentum.enabled` is true; every field is then undefined or null, exactly as before.
 */
export async function startProjectMomentumForServer(args: () => {
  journal: unknown;
  registry: unknown;
  selfMachineId: string;
  /**
   * The S12 version gate's inputs (docs/specs/project-momentum-s12-states.md, Version gate): every pool machine's
   * advertised state-sync receive flags, and this machine's own. The gate is composed here (re-read on every S12 write)
   * so server.ts main() carries no condition for it. A `deps.s12GateOpen` given directly wins; absent both, it is closed.
   * The S12b gate (every pool machine, this one included, advertises both capabilities) is built from the same pool;
   * a `deps.s12bGateOpen` given directly wins; absent both, it is closed.
   */
  s12Pool?: {
    machines: () => ReadonlyArray<{ machineId: string; stateSyncReceive?: Record<string, boolean> | null }>;
    selfReceive: () => Record<string, boolean>;
  };
  /**
   * Project Momentum S12b (docs/specs/project-momentum-s12-states.md §0, §2, §3): the server handles S12b's runtime deps
   * are built from (here, so main() carries no import for it). A `deps.s12b` given directly wins; absent both, S12b is
   * not built (S12a behaviour exactly).
   */
  s12bWiring?: import('./projectMomentumS12bWiring.js').S12bServerHandles;
  /**
   * Project Momentum S10: the server handles the S10 runtime reads the session layer through (here, so main() carries no
   * condition for it). A `deps.s10Server` given directly wins; absent both, S10 is not built (S12b behaviour exactly).
   */
  s10Server?: ProjectMomentumRuntimeDeps['s10Server'];
  /** Called once with the started runtime's getters and wake applier (server.ts keeps them module-level). */
  onReady?: (pm: {
    freshAt: ((key: string) => number | null) | null;
    applyWakeRequest: ((key: string, plan: import('../core/MomentumStopgapBridge.js').WakeRequestPlan) => { outcome: string }) | undefined;
    /** s12 §1: the wait facet the Chief of Staff loop reads. */
    facet: (key: string) => import('../core/ChiefOfStaffLoop.js').MomentumFacetInput | null;
    /** s12 §7: the repeat-wake floor's pacing keys the Chief of Staff loop reads. */
    pacing: (key: string) => import('../core/ChiefOfStaffLoop.js').MomentumPacingInput | null;
    /** s12b §2b Admission: does a project have a Momentum owner wait (its legacy wait card closes once)? */
    ownerWait: (key: string) => boolean;
    /** s12b: the owner-fix service (null unless S12b is built). */
    ownerFix: import('../core/MomentumOwnerFixService.js').MomentumOwnerFixService | null;
  }) => void;
  deps: ProjectMomentumRuntimeDeps;
}): Promise<{
  union?: () => MomentumUnionRead;
  waitCheck?: import('../core/MomentumWaitCheckService.js').MomentumWaitCheckService;
  judge?: import('../core/MomentumJudgeService.js').MomentumJudgeService;
  checks?: import('../core/MomentumCheckService.js').MomentumCheckService;
  freshAt: ((key: string) => number | null) | null;
  applyWakeRequest: ((key: string, plan: import('../core/MomentumStopgapBridge.js').WakeRequestPlan) => { outcome: string }) | undefined;
  ownerFix: import('../core/MomentumOwnerFixService.js').MomentumOwnerFixService | null;
  /** The S12b version gate the write routes read (null when Momentum is not built). */
  s12bGateOpen: (() => boolean) | null;
}> {
  const a = args();
  if (!a.journal || !projectMomentumEnabled(a.deps.config)) return { freshAt: null, applyWakeRequest: undefined, ownerFix: null, s12bGateOpen: null };
  const { createMomentumUnionReader } = await import('../core/ProjectMomentumUnion.js');
  const { ReplicatedPeerStreamReader } = await import('../core/ReplicatedPeerStreamReader.js');
  const peers = new ReplicatedPeerStreamReader({ stateDir: a.deps.config.stateDir, registry: a.registry as never, selfMachineId: a.selfMachineId, autoRebuild: true });
  const union = createMomentumUnionReader({ journal: a.journal as never, peers: peers as never, selfMachineId: a.selfMachineId });
  const pool = a.s12Pool;
  const s12GateOpen = a.deps.s12GateOpen ?? (pool
    ? () => s12GateOpenFor(pool.machines(), { machineId: a.selfMachineId, advertises: pool.selfReceive()[PROJECT_MOMENTUM_S12_CAPABILITY] === true })
    : undefined);
  const s12bGateOpen = a.deps.s12bGateOpen ?? (pool
    ? () => { const adv = pool.selfReceive(); return s12bGateOpenFor(pool.machines(), { machineId: a.selfMachineId, advertises: adv[PROJECT_MOMENTUM_S12_CAPABILITY] === true && adv[PROJECT_MOMENTUM_S12B_CAPABILITY] === true }); }
    : undefined);
  const s12b = a.deps.s12b ?? (a.s12bWiring ? (await import('./projectMomentumS12bWiring.js')).buildS12bDeps(a.s12bWiring) : undefined);
  // The S10 gate (docs/specs/project-momentum-s10-continuation.md, Multi-machine posture): every pool machine, this one
  // included, advertises the S12, S12b and S10 capabilities. Re-read before every S10 write and every mode decision.
  const s10GateOpen = a.deps.s10GateOpen ?? (pool
    ? () => { const adv = pool.selfReceive(); return s10GateOpenFor(pool.machines(), { machineId: a.selfMachineId, advertises: adv[PROJECT_MOMENTUM_S12_CAPABILITY] === true && adv[PROJECT_MOMENTUM_S12B_CAPABILITY] === true && adv[PROJECT_MOMENTUM_S10_CAPABILITY] === true }); }
    : undefined);
  const s10Server = a.deps.s10Server ?? a.s10Server;
  const rt = await startProjectMomentumRuntime(union, { ...a.deps, s12GateOpen, s12bGateOpen, ...(s10GateOpen ? { s10GateOpen } : {}), ...(s10Server ? { s10Server } : {}), ...(s12b ? { s12b } : {}) });
  (await import('./projectMomentumS10Handle.js')).setProjectMomentumS10(rt.s10);
  a.onReady?.({ freshAt: rt.freshAt, applyWakeRequest: rt.applyWakeRequest, facet: rt.facet, pacing: rt.pacing, ownerWait: rt.ownerWait, ownerFix: rt.ownerFix });
  return { union, waitCheck: rt.waitCheck, judge: rt.judge, checks: rt.checks, freshAt: rt.freshAt, applyWakeRequest: rt.applyWakeRequest, ownerFix: rt.ownerFix, s12bGateOpen: s12bGateOpen ?? null };
}

/**
 * Whether the server resolves the `project-momentum-record` store: the journal runs, `projectMomentum.enabled` is true,
 * and `multiMachine.stateSync.projectMomentum.enabled` is not false (the kill switch). Kept here so server.ts main()
 * carries one declaration rather than a condition chain.
 */
export function projectMomentumStoreOn(journal: unknown, config: InstarConfig, stores: { projectMomentum?: { enabled?: boolean } } | null | undefined): boolean {
  return !!journal && projectMomentumEnabled(config) && stores?.projectMomentum?.enabled !== false;
}

/**
 * Adds the `project-momentum-record` store to the resolved state-sync stores when Momentum's store is on. With it off
 * the resolved stores pass through unchanged (the same object), so the off state is identical.
 */
export function withProjectMomentumStore<T extends object>(resolved: T | undefined, on: boolean): T | undefined {
  if (!on) return resolved;
  return { ...(resolved ?? {}), projectMomentum: { enabled: true } } as unknown as T;
}
