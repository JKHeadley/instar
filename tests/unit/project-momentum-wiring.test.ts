/**
 * Wiring-integrity tests for Project Momentum step 1, slice S1 (docs/specs/project-momentum-registry-additions.md §1).
 * A part whose wiring is silently dropped passes its own unit tests but fails here.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import { JOURNAL_KINDS, DEFAULT_RETENTION } from '../../src/core/CoherenceJournal.js';
import { RECONCILER_ALLOWLIST } from '../../src/core/ReplicatedStoreReconcilerWiring.js';
import { PROJECT_MOMENTUM_KIND_REGISTRATION, PROJECT_MOMENTUM_RECORD_KIND, PROJECT_MOMENTUM_STORE_KEY, PROJECT_MOMENTUM_S12_CAPABILITY } from '../../src/core/ProjectMomentumRecords.js';
import { projectMomentumJournalFiles } from '../../src/core/BackupManager.js';
import { createMomentumUnionReader } from '../../src/core/ProjectMomentumUnion.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const ROOT = path.join(__dirname, '..', '..');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf-8');

describe('Project Momentum wiring — SOURCE', () => {
  it('passes the current pool to the enrollment check only with a known local identity', () => {
    expect(read('src/commands/server.ts')).toContain('enrollmentMachines: () => _meshSelfId ? _listPoolMachines?.() : undefined');
  });
  it('CoherenceJournal carries the kind in every per-kind table with never-delete retention', () => {
    expect(JOURNAL_KINDS).toContain(PROJECT_MOMENTUM_RECORD_KIND);
    expect(DEFAULT_RETENTION[PROJECT_MOMENTUM_RECORD_KIND as keyof typeof DEFAULT_RETENTION]).toEqual({ maxFileBytes: 8 * 1024 * 1024, rotateKeep: 0 });
    expect((read('src/core/CoherenceJournal.ts').match(/'project-momentum-record'/g) ?? []).length).toBeGreaterThanOrEqual(8);
  });

  it('server.ts registers the kind, gates the store on the feature switch and hands the union reader to the server', () => {
    const src = read('src/commands/server.ts');
    expect(src).toContain("const { PROJECT_MOMENTUM_KIND_REGISTRATION } = await import('../core/ProjectMomentumRecords.js');");
    expect(src).toContain('replicatedKindRegistry.register(PROJECT_MOMENTUM_KIND_REGISTRATION);');
    expect(src).toContain("withProjectMomentumStore(_stateSyncStoresResolvedBeforeMomentum, _projectMomentumOn)");
    expect(read('src/server/projectMomentumRuntime.ts')).toContain('if (!on) return resolved;');
    expect(src).toContain('projectMomentumUnion: _pm.union');
  });

  it('the applier flag path, the reconciler allowlist and the routes name the store', () => {
    expect(read('src/core/JournalSyncApplier.ts')).toContain("'project-momentum-record': 'multiMachine.stateSync.projectMomentum'");
    expect(RECONCILER_ALLOWLIST[PROJECT_MOMENTUM_STORE_KEY]).toMatch(/ProjectMomentumRecords/);
    const routes = read('src/server/routes.ts');
    expect(routes).toContain('mountProjectMomentumRoutes(router, {');
    expect(routes).toContain('enabled: () => projectMomentumEnabled(ctx.config)');
    expect(read('src/server/AgentServer.ts')).toContain('projectMomentumUnion: options.projectMomentumUnion ?? null');
  });

  it('the config migration carries the starting values and never writes enabled', () => {
    const src = read('src/core/PostUpdateMigrator.ts');
    expect(src).toContain("config.json: Project Momentum starting values added");
    expect(src).toContain('maxDailyCents: 300');
    const block = src.slice(src.indexOf('// Project Momentum (docs/specs/project-momentum-registry-additions.md §4.2'), src.indexOf("Project Momentum starting values added"));
    expect(block).not.toMatch(/enabled\s*:/);
  });
});

describe('Project Momentum S12a wiring — SOURCE (docs/specs/project-momentum-s12-states.md)', () => {
  it('server.ts hands the Chief of Staff loop the facet and the pacing, and starts the runtime with the version gate', () => {
    const src = read('src/commands/server.ts');
    expect(src).toContain('momentumFacet: (k) => (_projectMomentumFacet ? _projectMomentumFacet(k) : null),');
    expect(src).toContain("momentumPacing: (k) => _projectMomentumPacing ? _projectMomentumPacing(k) : liveConfig.get<boolean>('projectMomentum.enabled', false) ? 'unknown' : null,");
    // The runtime starts in the helper (main() stays within TS2563); its onReady hands back the facet and the pacing.
    expect(src).toContain('_projectMomentumFacet = pm.facet; _projectMomentumPacing = pm.pacing;');
    // The version gate's inputs: every pool machine's advertised receive flags and this machine's own.
    expect(src).toContain('s12Pool: { machines: () => machinePoolRegistry?.momentumGateMachines() ?? [], selfReceive: selfStateSyncReceive }');
    expect(src).toContain('selfReceive: selfStateSyncReceive },');
    const rt = read('src/server/projectMomentumRuntime.ts');
    expect(rt).toContain('? () => s12GateOpenFor(pool.machines(), { machineId: a.selfMachineId, advertises: pool.selfReceive()[PROJECT_MOMENTUM_S12_CAPABILITY] === true })');
    expect(rt).toContain('const rt = await startProjectMomentumRuntime(union, { ...a.deps, s12GateOpen, localJudgmentUnion, purposeAdverts, s12bGateOpen, ...(s10GateOpen ? { s10GateOpen } : {}), ...(s10Server ? { s10Server } : {}), ...(s12b ? { s12b } : {}) });');
    expect(rt).toContain('a.onReady?.({ freshAt: rt.freshAt, applyWakeRequest: rt.applyWakeRequest, facet: rt.facet, pacing: rt.pacing, pacingSettings: rt.pacingSettings, ownerWait: rt.ownerWait, ownerFix: rt.ownerFix });');
    // The advert uses the capability's literal name; it must match the constant every gate reads.
    expect(src).toContain(`if (out.projectMomentum === true) out.${PROJECT_MOMENTUM_S12_CAPABILITY} = true;`);
  });
  it('the runtime gates the probe writes and passes the Chief of Staff seams into capture', () => {
    const src = read('src/server/projectMomentumRuntime.ts');
    expect(src).toContain('writeProbe: _pmRecords.gatedMomentumWrite(() => d.s12GateOpen?.() === true,');
    expect(src).toContain('recordLinkedProgress: (k, c, scope) =>');
    expect(src).toContain('cosActivity: (k) =>');
    // A project's own numbers: the turn-end look and the chain baseline read them through the same marks.
    expect(src).toContain('stepMarks: _pmMarks.stepMarks,');
    expect(src).toContain('flatMap((n) => _s10Linked(n, v.waits, marks))');
    expect(src).toContain('return { waitCheck, judge, checks, freshAt: cap.freshAt, applyWakeRequest: cap.applyWakeRequest, facet, pacing, pacingSettings, ownerFix, ownerWait, s10 };');
  });
  it('every fold of a project\'s pacing in the loop goes through the one CheckStateConfig helper', () => {
    const src = read('src/core/ChiefOfStaffLoop.ts');
    const folds = (src.match(/foldProjectCheckState\(/g) ?? []).length;
    // 10: Needs-you's currentWait (#4178) is the tenth fold; it also goes through stateCfg, checked on the next line.
    // 11: syncWaitCards (cos-measured-done-items) refreshes the cards right after a restore, through the same helper.
    // 12: setAgentWait (waiting-on-us) reads whether the owner has anything to decide, through the same helper.
    // 13: notifyStall verifies the third delivered wake before reserving the notice.
    // 14: a new stall can make a previously parked project eligible for another wake.
    // 15: the first ordinary check after an inspection restores its own progress baseline.
    // The dashboard shares one configuration between the status and the local timing calculation.
    // 17: the status view reads the local check cadence, inspections included.
    // 18: taking a parked project back reads first that it is still parked, through the same helper.
    // 19: a parked project is read once more from the complete records before its supervisor is told.
    expect(folds).toBe(19);
    expect(src).toContain('foldProjectCheckState(union, p.conversationKey, this.stateCfg(this.d.config(), p, p.conversationKey), new Date(now), p.binding)');
    expect(src).toContain('foldProjectCheckState(local, p.conversationKey, { ...config, includeInspections: true }, now, p.binding, own)');
    expect(src).toContain('const config = this.stateCfg(cfg, p, p.conversationKey, enrollment);');
    expect(src).toContain('foldProjectCheckState(union, p.conversationKey, { ...config, includeInspections: true }, now, p.binding, shared)');
    expect(src).toContain('foldProjectCheckState(local, p.conversationKey, config, now, p.binding, own)');
    expect((src.match(/foldProjectCheckState\([^;]*this\.stateCfg\(cfg, /g) ?? []).length).toBe(folds - 4);
  });
  it('the config migration carries the new pacing keys (clamped in code)', () => {
    const src = read('src/core/PostUpdateMigrator.ts');
    expect(src).toContain('repeatWakeFloorHours: 1, floorWakesPerWeek: 10, fixWakesPerWeek: 14');
  });
});

describe('Project Momentum wiring — FUNCTIONAL', () => {
  it('the kind registry accepts the registration', () => {
    const reg = new ReplicatedKindRegistry();
    expect(() => reg.register(PROJECT_MOMENTUM_KIND_REGISTRATION)).not.toThrow();
  });

  it('backup lists every momentum journal file and nothing else', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-backup-'));
    const j = path.join(dir, 'state', 'coherence-journal');
    fs.mkdirSync(j, { recursive: true });
    for (const n of ['m1.project-momentum-record.jsonl', 'm1.project-momentum-record.17000.jsonl', 'm1.work-card-record.jsonl']) fs.writeFileSync(path.join(j, n), '');
    expect(projectMomentumJournalFiles(dir)).toEqual(['state/coherence-journal/m1.project-momentum-record.17000.jsonl', 'state/coherence-journal/m1.project-momentum-record.jsonl']);
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/project-momentum-wiring.test.ts' });
  });

  it('the union reader reports an incomplete own read and a failed read, never an empty success', () => {
    const peers = { peerStreamsReadComplete: () => true, loadPeerOriginRecords: () => new Map(), loadAllOriginRecords: () => new Map() };
    const incomplete = createMomentumUnionReader({ journal: { flush: () => {}, readKindComplete: () => ({ complete: false, entries: [] }) }, peers, selfMachineId: 'm1' })();
    expect(incomplete).toMatchObject({ complete: false, reason: 'own-journal-incomplete' });
    const failed = createMomentumUnionReader({ journal: { flush: () => {}, readKindComplete: () => { throw new Error('disk'); } }, peers, selfMachineId: 'm1' })();
    expect(failed).toMatchObject({ complete: false, reason: 'read-failed' });
    const peerGap = createMomentumUnionReader({ journal: { flush: () => {}, readKindComplete: () => ({ complete: true, entries: [] }) }, peers: { ...peers, peerStreamsReadComplete: () => false }, selfMachineId: 'm1' })();
    expect(peerGap).toMatchObject({ complete: false, reason: 'peer-stream-incomplete' });
  });

  it('a partial own read keeps the newest own record from the replica reader and stays incomplete', () => {
    const own = { data: { recordType: 'milestone-node', origin: 'm1', recordKey: 'k1' } };
    const at = (origin: string, recordKey: string) => ({ origin, data: { recordType: 'purpose-final-marker' }, envelope: { recordKey, hlc: { physical: 3, logical: 0, node: origin }, op: 'put' } });
    const r = createMomentumUnionReader({
      journal: { flush: () => {}, readKindComplete: () => ({ complete: false, entries: [own] }) },
      peers: { peerStreamsReadComplete: () => true, loadPeerOriginRecords: () => new Map([['k3', [at('m2', 'k3')]]]), loadAllOriginRecords: () => new Map([['k2', [at('m1', 'k2')]], ['k3', [at('m2', 'k3')]]]) },
      selfMachineId: 'm1',
    })();
    expect(r).toMatchObject({ complete: false, reason: 'own-journal-incomplete' });
    expect(r.entries.map((e) => e.data.recordKey ?? null)).toEqual(['k1', 'k2', 'k3']);
  });

  it('the union reader merges own and peer records with their envelope fields', () => {
    const own = { data: { recordType: 'milestone-node', origin: 'm1', recordKey: 'k1' } };
    const peerRec = { origin: 'm2', data: { recordType: 'momentum-wait' }, envelope: { recordKey: 'k2', hlc: { physical: 2, logical: 0, node: 'm2' }, op: 'put' } };
    const r = createMomentumUnionReader({
      journal: { flush: () => {}, readKindComplete: () => ({ complete: true, entries: [own] }) },
      peers: { peerStreamsReadComplete: () => true, loadPeerOriginRecords: () => new Map([['m2', [peerRec]]]), loadAllOriginRecords: () => new Map([['m2', [peerRec]]]) },
      selfMachineId: 'm1',
    })();
    expect(r.complete).toBe(true);
    expect(r.entries.map((e) => e.origin)).toEqual(['m1', 'm2']);
    expect(r.entries[1].data.recordKey).toBe('k2');
  });
});

describe('Project Momentum wiring — S2 write routes', () => {
  it('routes.ts mounts the write routes with real credential verification, the resolver lookups and the emitter', () => {
    const src = read('src/server/routes.ts');
    expect(src).toContain('mountProjectMomentumWriteRoutes(router, {');
    expect(src).toContain('ctx.conversationBindAuth.verify(token)');
    expect(src).toContain('ctx.sessionManager.listRunningSessions().find((x) => x.tmuxSession === tmux)');
    expect(src).toContain("return d && d.platform === 'app' ? d.key : null;");
    expect(src).toContain('ctx.conversationRegistry?.resolve(id)');
    expect(src).toContain('projectEdges: (key) =>');
    expect(src).toContain('ctx.chiefOfStaffLoop.bindingSummary(key)');
    expect(src).toContain('ctx.replicatedRecordEmitter.emit(store, recordKey, build)');
  });
  it('the Chief of Staff loop exposes a binding summary from a complete read that refuses an unconfirmed binding', () => {
    const src = read('src/core/ChiefOfStaffLoop.ts');
    expect(src).toContain('if (!bs || !bs.confirmed) return null;');
    expect(src).toContain("if (!union) throw new Error('chief-of-staff union could not be read completely');");
  });
  it('the write domain registry names the momentum writes', () => {
    expect(read('src/core/WriteDomainRegistry.ts')).toContain('project-momentum-record kind for POST /work/projects/:key/momentum/{nodes,waits}');
  });
});

describe('Project Momentum wiring — S3 wait-check service', () => {
  it('server.ts builds the runtime only with the union reader and passes both services to the server', () => {
    const src = read('src/commands/server.ts');
    expect(src).toContain("startProjectMomentumForServer(() => ({");
    const rt = read('src/server/projectMomentumRuntime.ts');
    expect(rt).toContain('if (!a.journal || !projectMomentumEnabled(a.deps.config)) return { freshAt: null, applyWakeRequest: undefined, ownerFix: null, s12bGateOpen: null };');
    expect(rt).toContain('const rt = await startProjectMomentumRuntime(union, { ...a.deps, s12GateOpen, localJudgmentUnion, purposeAdverts, s12bGateOpen, ...(s10GateOpen ? { s10GateOpen } : {}), ...(s10Server ? { s10Server } : {}), ...(s12b ? { s12b } : {}) });');
    expect(src).toContain('holdsLease: () => (leaseCoordinatorRef ? leaseCoordinatorRef.holdsLease() : true), cosLoop: () => _cosLoop');
    expect(src).toContain('projectMomentumWaitCheck: _pm.waitCheck, projectMomentumJudge: _pm.judge');
  });
  it('the runtime runs both services on Momentum’s own LlmQueue and spend ledger, and starts them', () => {
    const src = read('src/server/projectMomentumRuntime.ts');
    expect(src).toContain("component: 'momentum-wait-check'");
    expect(src).toContain("component: 'momentum-judge'");
    expect(src).toContain('new _PmLlmQueue({ maxConcurrent: 2, interactiveReservePct: 0,');
    expect(src).toContain('waitCheck.start();');
    expect(src).toContain('judge.start();');
    expect(src).toContain('holdsLease: () => (d.holdsLease())');
    // Read live, so turning the feature off stops the checks without a restart.
    expect(src).toContain("enabled: () => d.liveConfig.get<boolean>('projectMomentum.enabled', false) === true,");
    // Cost is booked at the estimate: the provider reports tokens, never a cost of 0.
    expect(src).toContain('onUsage: (u) => reportUsage({ inputTokens: u.inputTokens ?? 0, outputTokens: u.outputTokens ?? 0 })');
    expect(src).not.toMatch(/costCents: u\.costCents/);
    // No utilisation figure is unknown, never room.
    expect(src).toContain('room: room.usedPct === null ? null : !room.walled');
    // Fenced spend blocks, written as momentum-spend records under the agent-wide key, passed to both services.
    expect(src).toContain("type: 'momentum-spend', writerRole: 'server', conversationKey: _pmRecords.MOMENTUM_SPEND_KEY");
    expect(src.match(/spend: _pmSpend,/g)!.length).toBe(2);
    // The judge writes as `judge`, except its own agent-wide state records.
    expect(src).toContain("writerRole: r.type === 'momentum-state' ? 'server' : 'judge'");
    // The outage survives a restart: it is seeded from the newest persisted state.
    expect(src).toContain('latestOutageSnapshot(r0.entries)');
  });
  it('routes expose the wait-check status', () => {
    expect(read('src/server/routes.ts')).toContain('waitCheckStatus: () => ctx.projectMomentumWaitCheck?.getStatus() ?? null');
    expect(read('src/server/AgentServer.ts')).toContain('projectMomentumWaitCheck: options.projectMomentumWaitCheck ?? null');
    expect(read('src/server/AgentServer.ts')).toContain('projectMomentumJudge: options.projectMomentumJudge ?? null');
    // Self-judged verdicts are planned against the live judge's outage recorder.
    // …from the persisted, replicated outage state, never one machine's in-memory copy (a former lease holder can't act on a stale outage).
    expect(read('src/server/routes.ts')).toContain('const outage = new MomentumOutageRecorder(undefined, snap ?? undefined);');
    expect(read('src/server/routes.ts')).not.toContain('ctx.projectMomentumJudge!.outage');
  });
});

describe('Project Momentum wiring — S5 typed checks', () => {
  it('the runtime builds and starts the check service; server.ts passes ownership and sessions', () => {
    const rt = read('src/server/projectMomentumRuntime.ts');
    expect(rt).toContain("await import('./projectMomentumChecksRuntime.js')");
    expect(rt).toContain('checks.start();');
    expect(rt).toContain("type: 'check-result', writerRole, conversationKey: key");
    const srv = read('src/commands/server.ts');
    expect(srv).toContain("ownerOf: (k) => sessionOwnershipRegistry?.ownerOf(k.replace(/^telegram:/, '')) ?? null, runningSessions: () => sessionManager.listRunningSessions(),");
    expect(srv).toContain('projectMomentumChecks: _pm.checks');
  });
  it('the checks runtime always sandboxes, resolves real paths, and asks for a test slot for every run', () => {
    const c = read('src/server/projectMomentumChecksRuntime.ts');
    // Every check runs sandboxed, whatever the framework: there is no unsandboxed path at all.
    expect(c).toContain('if (!sandbox.available().ok) return null;');
    expect(c).not.toContain('runCapped(');
    // Binaries come only from the tree's own node_modules; paths are checked against their real paths.
    expect(c).toContain("real(path.join(root, 'node_modules', '.bin', tool))");
    expect(c).toContain('fs.realpathSync(p)');
    expect(c).toContain('getHostTestRunnerSemaphore()');
    expect(c).toContain('scrubOutputText(s)');
    expect(c).toContain("{ mode: 0o600 }");
  });
  it('routes wire the session check request and the env allowlist', () => {
    const r = read('src/server/routes.ts');
    expect(r).toContain("if (!read.complete || !foldProjectMomentum(k, read.entries).nodes.some((n) => n.nodeId === nodeId)) return false;");
    expect(r).toContain('setEnvAllowlist: ctx.projectMomentumChecks ? (k, names) => writeEnvAllowlist(ctx.config.stateDir, k, names) : undefined,');
  });

  it('S6/S7: the runtime starts capture with the Stop hook, the Chief of Staff claim, the read-only Codex rollout lookup and the stopgap apply', () => {
    const rt = read('src/server/projectMomentumRuntime.ts');
    expect(rt).toContain('const cap = buildCaptureRuntime({');
    // The production default for Codex capture is the read-only lookup (no certified-store change).
    expect(rt).toContain('latestRolloutPath: d.codexRolloutFor ?? ((lookup) =>');
    expect(rt).toContain('new MomentumRolloutLookup(d.config.stateDir)');
    expect(rt).toContain('applyWakeRequest: cap.applyWakeRequest');
    // Unreadable projects are timed on the replicated view; the ordinary looks keep the local one.
    expect(rt).toContain('unread: { union, ownerOf: d.ownerOf, readable: (keys) =>');
    expect(rt).toContain('union: d.localJudgmentUnion ?? union,');
    const s = read('src/commands/server.ts');
    expect(s).toContain('subscribeStop: (cb) => wireMomentumStop(hookEventReceiver, cb)');
    expect(s).toContain('onReady: (pm) => { _projectMomentumFreshAt = pm.freshAt; _projectMomentumApplyWake = pm.applyWakeRequest; _projectMomentumFacet = pm.facet; _projectMomentumPacing = pm.pacing; _dashboardPacing = pm.pacingSettings; _projectMomentumOwnerWait = pm.ownerWait; }');
    expect(s).toContain('projectMomentumApplyWake: _projectMomentumApplyWake');
    // The Chief of Staff inject executor runs the shared receiving-side gate (dedupe + mid-turn drop), the real one.
    expect(s).toContain('const { MomentumWakeLedger, gateInject } = await import(\'../core/MomentumWakeLedger.js\');');
    expect(s).toContain('workState: () => sessionManager.checkSessionWorkState(name),');
    expect(read('src/server/routes.ts')).toContain('mountProjectMomentumStopgapRoutes(router, {');
    // The owner pause reaches the stopgap route from the Chief of Staff loop (unavailable = paused).
    expect(read('src/server/routes.ts')).toContain("isOwnerPaused: (key) => { if (!ctx.chiefOfStaffLoop) throw new Error('chief-of-staff-unavailable'); return ctx.chiefOfStaffLoop.isOwnerPaused(key); },");
    // The read-only lookup never opens the store for writing.
    expect(read('src/core/MomentumRolloutLookup.ts')).toContain('{ readonly: true, fileMustExist: true }');
  });

  it('allows a morning assessment with sourced priority reasons in the running server', () => {
    const rt = read('src/server/projectMomentumRuntime.ts');
    const start = rt.indexOf('const suggestions = new MomentumPrioritySuggestionService({');
    const end = rt.indexOf('const suggestionTimer', start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    expect(rt.slice(start, end)).toContain('lookWithoutReview: () => true');
    expect(rt.slice(start, end)).toContain('return priorityReasons(');
  });

  it('S8: the runtime starts the daily suggestion service under its own component; server.ts passes the Work Board; routes read the register and the purpose review', () => {
    const rt = read('src/server/projectMomentumRuntime.ts');
    expect(rt).toContain('const suggestions = new MomentumPrioritySuggestionService({');
    expect(rt).toContain("decisionPoint: DP_MOMENTUM_PRIORITY_SUGGESTION");
    expect(rt).toContain("component: 'momentum-priority', estimatedInputTokens: 6_000");
    expect(rt).toContain('...priorityCardOps(() => d.workBoard?.()?.svc ?? null),');
    expect(read('src/commands/server.ts')).toContain('workBoard: () => _workBoardRuntime,');
    const r = read('src/server/routes.ts');
    expect(r).toContain('const reg = ctx.chiefOfStaffLoop!.priorityRegister();');
    expect(r).toContain('purposeReview: () => readPurposeReview(');
    expect(read('src/core/ChiefOfStaffLoop.ts')).toContain("(COS_RECORD_TYPES as ReadonlyArray<string>).includes('project-priority')");
  });
});


describe('Project Momentum S12b wiring — SOURCE (docs/specs/project-momentum-s12-states.md §0, §2, §3)', () => {
  it('server.ts builds the S12b edges, hands the legacy wait cards the owner-wait read, and passes the pass and the gate to the routes', () => {
    const src = read('src/commands/server.ts');
    // The S12b handles go to the helper (nothing new in main()'s body); it builds the runtime deps from them.
    expect(src).toContain('s12bWiring: {');
    const rtSrc = read('src/server/projectMomentumRuntime.ts');
    expect(rtSrc).toContain("const s12b = a.deps.s12b ?? (a.s12bWiring ? (await import('./projectMomentumS12bWiring.js')).buildS12bDeps(a.s12bWiring) : undefined);");
    expect(src).toContain('chiefOfStaffConversation: () => { const t = _cosOwnerOnlyTopicId?.() ?? null;');
    expect(src).toContain('operatorConversation: () => { const t = telegram?.getLifelineTopicId() ?? null;');
    expect(src).toContain('routerSend: (from, to, type, priority, subject, body) => messageRouter.send(from, to, type, priority, subject, body),');
    expect(src).toContain('momentumOwnerWait: (k) => (_projectMomentumOwnerWait ? _projectMomentumOwnerWait(k) : false),');
    expect(src).toContain('_projectMomentumOwnerWait = pm.ownerWait;');
    expect(src).toContain("momentumOff: () => liveConfig.get<boolean>('projectMomentum.enabled', false) !== true,");
    expect(src).toContain('projectMomentumOwnerFix: _pm.ownerFix ?? undefined, projectMomentumS12bGateOpen: _pm.s12bGateOpen ?? undefined,');
    // B1: an S12b build advertises its own capability, and the runtime gets the S12b gate.
    expect(src).toContain('if (out.projectMomentum === true) out.projectMomentumS12b = true;');
    // The S12b gate is built in the helper next to the S12 gate, from the same s12Pool: this machine advertises both.
    expect(rtSrc).toContain('const s12bGateOpen = a.deps.s12bGateOpen ?? (pool');
    expect(rtSrc).toContain('s12bGateOpenFor(pool.machines(), { machineId: a.selfMachineId, advertises: adv[PROJECT_MOMENTUM_S12_CAPABILITY] === true && adv[PROJECT_MOMENTUM_S12B_CAPABILITY] === true });');
    expect(read('src/server/AgentServer.ts')).toContain('projectMomentumOwnerFix: options.projectMomentumOwnerFix ?? null,');
    const routes = read('src/server/routes.ts');
    expect(routes).toContain('ownerFix: () => ctx.projectMomentumOwnerFix ?? null,');
    expect(routes).toContain('s12GateOpen: () => (ctx.projectMomentumS12bGateOpen ? ctx.projectMomentumS12bGateOpen() === true : false),');
    expect(routes).toContain('bindLookups: {');
    expect(routes).toContain('s12bGateOpen: () => (ctx.projectMomentumS12bGateOpen ? ctx.projectMomentumS12bGateOpen() === true : false),');
  });
  it('the runtime gates every S12b write, runs the pass after the judge, and attaches evidence only under the gate', () => {
    const src = read('src/server/projectMomentumRuntime.ts');
    // S10: the S12b writer is also wrapped in the S10 gate (a delivery-stuck request's later states are S10 shapes).
    expect(src).toContain('write: _pmRecords.gatedMomentumWrite(_pmGate, _pmRecords.gatedS10Write(() => { try { return _pmGate() && d.s10GateOpen?.() === true; } catch { return false; } }, (r: import(\'../core/MomentumOwnerFixService.js\').OwnerFixWrite) => {');
    expect(src).toContain('afterPass: async () => { await ownerFix!.tick(); },');
    expect(src).toContain('const _pmGate = () => { try { return d.s12GateOpen?.() === true && d.s12bGateOpen?.() === true; }');
    expect(src).toContain('s12bGateOpen: () => _pmGate(),');
    expect(src).toContain('resourceRefsGate: _pmGate');
    expect(src).toContain("if (!ownerFix || !_pmGate() || w.synthetic !== 'root-idle') return [];");
    expect(src).toContain('resourceRefsFor: (text: string) => (_pmGate() ?');
    expect(src).toContain('...(ownerFix ? { extraEvidence: _pmAttached } : {}),');
  });
});
