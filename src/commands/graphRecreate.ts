/**
 * `instar graph-recreate <step>` — the per-machine steps of graph-owner-groups-recreate §2.5, run by the agent
 * through Stewardship turns. Every mutation is journaled (write-ahead, fenced); every step is safe to repeat.
 *
 * Order (spec §2.5): hold on (every machine) · build-plan (M5) · open-intake (holder) · send-plan (M5) · propose
 * (holder; the owner approves on the phone) · then per machine, creator last to start: stay-down · stop server ·
 * recheck-source (the machine holding owner changes) · set-aside · config · clear-stay-down (the supervisor starts
 * it) · then the run on the creator · close (every machine). `undo` reverses exactly the journaled steps, with the
 * server stopped; after a machine started on the new config only `undo --rollback` (a Chief of Staff decision).
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { MachineIdentityManager } from '../core/MachineIdentity.js';
import { SecretStore, encryptForSync } from '../core/SecretStore.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { GENESIS_HOLD_FILE, UNDONE_FILE } from '../core/GraphGenesisHold.js';
import { buildRecreatePlan, recheckSourceHash, captureOwnerEvents } from '../core/GraphOwnerRecreatePlan.js';
import { GraphOwnerRecreatePrepJournalStore, PREP_JOURNAL_FILE, atomicWrite } from '../core/GraphOwnerRecreatePrepJournal.js';
import { createPrepPorts, exportSecret, moveFolder, graphSecretKeysToSetAside } from '../core/GraphOwnerRecreatePrepPorts.js';
import { writeStayDown, clearStayDown, writeCreatorDecision, ATTENTION_FILE } from '../core/GraphOwnerRecreateStayDown.js';
import { openPlanIntake, closePlanIntake, PLAN_RECEIVED_FILE } from '../server/GraphOwnerRecreatePlanIntake.js';
import { parseRecreateManifest } from '../core/GraphOwnerRecreateManifest.js';
import { proofSubject } from '../core/trustJourney/AccountPathService.js';
import { proposalHashOf } from '../core/TrustRaiseGuard.js';

export interface GraphRecreateOptions { stateDir: string; runId?: string; out?: string; plan?: string; to?: string; url?: string; from?: string; members?: string; manifestHash?: string; on?: boolean; rollback?: boolean; decision?: string }

const ok = (msg: string) => { console.log(msg); return 0; };
const fail = (msg: string) => { console.error(msg); return 1; };
const need = <T>(v: T | undefined, name: string): T => { if (v === undefined || v === '') throw new Error(`--${name} is required`); return v; };

function topicNames(stateDir: string): (chatId: string, topicId: number) => string | null {
  const file = path.join(stateDir, 'state', 'telegram-topic-names.json');
  const latest = new Map<string, { name: string; atMs: number }>();
  try {
    const d = JSON.parse(fs.readFileSync(file, 'utf8')) as { rows?: Array<{ row?: { chat?: string; topicId?: number; name?: string; atMs?: number } }> };
    for (const v of d.rows ?? []) {
      const r = v.row; if (!r || typeof r.name !== 'string' || typeof r.topicId !== 'number') continue;
      const key = `${r.chat}:${r.topicId}`, prev = latest.get(key);
      if (!prev || (r.atMs ?? 0) >= prev.atMs) latest.set(key, { name: r.name, atMs: r.atMs ?? 0 });
    }
  } catch { /* @silent-fallback-ok: a missing names file makes every lookup null, and the plan builder then refuses with name-unavailable */ }
  return (chatId, topicId) => latest.get(`${chatId}:${topicId}`)?.name ?? null;
}

const sourceDirOf = (stateDir: string) => path.join(stateDir, 'state', 'conversation-graph-source');
/** The graph's agent id, read the way the server reads it; the owner principal is `owner:<agentId>`. */
function ownerPrincipalOf(stateDir: string): string {
  const c = JSON.parse(fs.readFileSync(path.join(stateDir, 'config.json'), 'utf8')) as { projectName?: string; multiMachine?: { conversationGraph?: { agentId?: string } } };
  const agentId = c.multiMachine?.conversationGraph?.agentId ?? c.projectName;
  if (!agentId) throw new Error('graph-owner-recreate-agent-unknown');
  return `owner:${agentId}`;
}
/** Owner changes recorded on this machine but not yet saved into the graph. */
function queuedOwnerIntents(stateDir: string): number {
  const dir = path.join(stateDir, 'state', 'conversation-graph-intake', 'queued-owner-intents');
  try { return fs.readdirSync(dir).filter(n => !n.startsWith('.')).length; } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return 0; throw e; }
}
/** Is this machine's server running? A live same-host holder of the instance lock (a foreign or unreadable lock counts as running). */
function serverRunning(stateDir: string): boolean {
  const lock = path.join(stateDir, 'local', 'server-instance.lock');
  let rec: { pid?: unknown; hostname?: unknown };
  try { rec = JSON.parse(fs.readFileSync(lock, 'utf8')); } catch (e) { return (e as NodeJS.ErrnoException).code !== 'ENOENT'; }
  if (typeof rec.pid !== 'number' || rec.hostname !== os.hostname()) return true;
  try { process.kill(rec.pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; }
}

function portsFor(stateDir: string) {
  const identity = new MachineIdentityManager(stateDir);
  return createPrepPorts({
    secrets: new SecretStore({ stateDir }), ownEncryptionPublicKeyBase64: identity.loadIdentity().encryptionPublicKey,
    ownEncryptionPrivateKey: identity.loadEncryptionKey(), readConfigFile: (f) => JSON.parse(fs.readFileSync(f, 'utf8')),
  });
}

export async function runGraphRecreate(step: string, o: GraphRecreateOptions): Promise<number> {
  try {
    const journal = new GraphOwnerRecreatePrepJournalStore(o.stateDir);
    switch (step) {
      case 'hold': {
        const file = path.join(o.stateDir, GENESIS_HOLD_FILE);
        if (o.on) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify({ v: 1, setAt: new Date().toISOString(), runId: o.runId ?? null }), { mode: 0o600 }); return ok('genesis hold on'); }
        if (fs.existsSync(file)) SafeFsExecutor.safeUnlinkSync(file, { operation: 'graph-owner-recreate:hold-off' });
        return ok('genesis hold off');
      }
      case 'build-plan': {
        const identity = new MachineIdentityManager(o.stateDir);
        const plan = buildRecreatePlan({ ownerPrincipal: ownerPrincipalOf(o.stateDir), sourceDir: sourceDirOf(o.stateDir), machineId: identity.loadIdentity().machineId,
          sealingPrivateKey: identity.loadEncryptionKey(), conversationName: topicNames(o.stateDir) });
        const out = need(o.out, 'out');
        fs.writeFileSync(out, JSON.stringify(plan), { mode: 0o600, flag: 'wx' });
        return ok(`plan: ${plan.entries.length} groups, planHash ${plan.planHash}, sourceHash ${plan.sourceHash} -> ${out}`);
      }
      case 'open-intake': openPlanIntake(o.stateDir, need(o.runId, 'run'), need(o.from, 'from')); return ok('plan intake open');
      case 'close-intake': closePlanIntake(o.stateDir); return ok('plan intake closed');
      case 'propose': {
        // On the holder: build the manifest the owner signs from the received plan, close intake, file the request.
        const received = JSON.parse(fs.readFileSync(path.join(o.stateDir, PLAN_RECEIVED_FILE), 'utf8')) as { entries: unknown; sourceHash: string };
        const config = JSON.parse(fs.readFileSync(path.join(o.stateDir, 'config.json'), 'utf8')) as { projectName?: string; port?: number; authToken?: string; multiMachine?: { conversationGraph?: { agentId?: string } } };
        const agentId = config.multiMachine?.conversationGraph?.agentId ?? config.projectName;
        const self = new MachineIdentityManager(o.stateDir).loadIdentity().machineId;
        const members = need(o.members, 'members').split(',').map(pair => { const [machineId, ...name] = pair.split('='); return { machineId: machineId.trim(), name: name.join('=').trim() }; });
        if (!members.some(m => m.machineId === self)) return fail('the members must include this machine (the creator)');
        const manifest = parseRecreateManifest({ purpose: 'graph-owner-recreate', agentId, sourceHash: received.sourceHash, entries: received.entries, creatorMachineId: self, members });
        if (!manifest) return fail('the plan and members do not form a valid manifest');
        closePlanIntake(o.stateDir);
        const auth = process.env.INSTAR_AUTH_TOKEN ?? config.authToken;
        const res = await fetch(`http://127.0.0.1:${config.port ?? 4040}/trust/requests`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth}` },
          body: JSON.stringify({ change: { kind: 'graph-owner-recreate', manifest } }), signal: AbortSignal.timeout(20_000) });
        const reply = await res.json().catch(() => ({})) as Record<string, unknown>;
        const manifestHash = proposalHashOf(proofSubject({ kind: 'graph-owner-recreate', manifest } as never));
        return res.status === 202 ? ok(`approval requested on the owner's phone: request ${String(reply.requestId)}, manifest hash ${manifestHash}`) : fail(`proposal refused (${res.status}): ${String(reply.error ?? reply.status)}`);
      }
      case 'send-plan': {
        const identity = new MachineIdentityManager(o.stateDir), self = identity.loadIdentity();
        const target = identity.loadRemoteIdentity(need(o.to, 'to'));
        if (!target?.encryptionPublicKey) return fail('target machine identity not found here');
        const plan = JSON.parse(fs.readFileSync(need(o.plan, 'plan'), 'utf8')) as { entries: unknown; sourceHash: unknown };
        const body = { runId: need(o.runId, 'run'), sealed: encryptForSync({ entries: plan.entries, sourceHash: plan.sourceHash } as Record<string, unknown>, target.encryptionPublicKey) };
        const { signRequest } = await import('../server/machineAuth.js');
        const res = await fetch(`${need(o.url, 'url').replace(/\/$/, '')}/api/graph-owner-recreate/plan`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', ...signRequest(self.machineId, identity.loadSigningKey(), body) },
          body: JSON.stringify(body), signal: AbortSignal.timeout(20_000),
        });
        const reply = await res.json().catch(() => ({})) as Record<string, unknown>;
        return res.ok ? ok(`plan accepted by ${o.to}: planHash ${String(reply.planHash)}`) : fail(`plan refused (${res.status}): ${String(reply.error)}`);
      }
      case 'stay-down': {
        const runId = need(o.runId, 'run');
        if (!journal.read()) journal.create(runId);
        const t = journal.takeLease('prep'); journal.setPhase(t, 'set-aside');
        writeStayDown(o.stateDir, runId);
        return ok('stay-down marker written (15 minutes); stop the server now');
      }
      case 'recheck-source': {
        // On the machine holding the owner's events, with its server stopped, before any folder moves.
        if (serverRunning(o.stateDir)) return fail('the server is still running here: stop it first');
        const j = journal.read();
        if (!j || j.phase !== 'set-aside') return fail('no set-aside run here; run stay-down first');
        if (queuedOwnerIntents(o.stateDir) > 0) return fail('graph-owner-recreate-owner-intents-pending: an owner change is recorded but not yet saved; undo and build a fresh preview');
        const plan = JSON.parse(fs.readFileSync(need(o.plan, 'plan'), 'utf8')) as { sourceHash?: unknown };
        if (typeof plan.sourceHash !== 'string') return fail('the plan file has no source hash');
        const r = recheckSourceHash(sourceDirOf(o.stateDir), ownerPrincipalOf(o.stateDir), plan.sourceHash);
        if (!r.ok) return fail(`${r.reason}: undo and build a fresh preview`);
        journal.recordRecheck(journal.takeLease('prep'), plan.sourceHash);
        return ok('source unchanged since the preview (recorded)');
      }
      case 'set-aside': {
        const runId = need(o.runId, 'run'), j = journal.read();
        if (!j || j.runId !== runId || j.phase !== 'set-aside') return fail('no set-aside run for this id; run stay-down first');
        if (serverRunning(o.stateDir)) return fail('the server is still running here: stop it first');
        // An owner change recorded here but not yet saved would be moved aside unreplayed: refuse on every machine.
        if (queuedOwnerIntents(o.stateDir) > 0) return fail('graph-owner-recreate-owner-intents-pending: an owner change is recorded but not yet saved here; undo and build a fresh preview');
        // A machine that holds owner events moves nothing until a recorded recheck still matches them now.
        const principal = ownerPrincipalOf(o.stateDir), sourceDir = sourceDirOf(o.stateDir);
        if (fs.existsSync(sourceDir) && captureOwnerEvents(sourceDir, principal).events.length > 0) {
          if (!j.recheck) return fail('this machine holds owner changes: run recheck-source first');
          if (recheckSourceHash(sourceDir, principal, j.recheck.sourceHash).ok !== true) return fail('graph-owner-recreate-source-changed: undo and build a fresh preview');
        }
        const t = journal.takeLease('prep'), ports = portsFor(o.stateDir), kept = path.join(o.stateDir, 'state', 'graph-owner-recreate', 'kept', runId);
        for (const rel of ['conversation-graph', path.join('state', 'conversation-graph-source'), path.join('state', 'conversation-graph-intake')]) {
          const op = { kind: 'move-folder' as const, source: path.join(o.stateDir, rel), backup: path.join(kept, 'folders', rel.replace(/[\\/]/g, '__')) };
          const src = ports.sourcePresent(op), bak = ports.backupVerifies(op);
          if (!src) continue;                     // nothing there, or already moved
          if (bak) return fail(`graph-owner-recreate-source-reappeared: ${rel} has new data beside its kept copy; stop and report`);
          journal.perform(t, op, ports, () => moveFolder(op.source, op.backup));
        }
        const secrets = new SecretStore({ stateDir: o.stateDir }), identity = new MachineIdentityManager(o.stateDir);
        const sealDeps = { secrets, ownEncryptionPublicKeyBase64: identity.loadIdentity().encryptionPublicKey, ownEncryptionPrivateKey: identity.loadEncryptionKey(), readConfigFile: () => ({}) };
        for (const key of graphSecretKeysToSetAside(secrets)) {
          const op = { kind: 'remove-secret' as const, secretKey: key, backup: path.join(kept, 'secrets', `${key}.sealed.json`) };
          journal.perform(t, op, ports, () => { if (!ports.backupVerifies(op)) exportSecret(key, op.backup, sealDeps); ports.finishForward(op); });
        }
        return ok(`set aside under ${kept}`);
      }
      case 'config': {
        const runId = need(o.runId, 'run'), j = journal.read();
        if (!j || j.runId !== runId) return fail('no journal for this run');
        if (serverRunning(o.stateDir)) return fail('the server is still running here: stop it first');
        const file = path.join(o.stateDir, 'config.json'), t = journal.takeLease('prep');
        const config = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
        const mm = (config.multiMachine ?? {}) as Record<string, unknown>, cg = (mm.conversationGraph ?? {}) as Record<string, unknown>;
        journal.recordPriorConfig(t, file, { genesisMembers: cg.genesisMembers ?? null, genesisApprovalManifestHash: cg.genesisApprovalManifestHash ?? null, readEnabled: cg.readEnabled ?? null, correctionsEnabled: cg.correctionsEnabled ?? null });
        const expected = { genesisMembers: need(o.members, 'members').split(',').map(x => x.trim()).filter(Boolean).sort(), genesisApprovalManifestHash: need(o.manifestHash, 'manifest-hash'), readEnabled: true, correctionsEnabled: true };
        journal.perform(t, { kind: 'write-config', file, expected }, portsFor(o.stateDir), () => atomicWrite(file, { ...config, multiMachine: { ...mm, conversationGraph: { ...cg, ...expected } } }, true));
        journal.setPhase(t, 'configured');
        return ok('config written; start the server now');
      }
      case 'clear-stay-down': {
        // The normal path: preparation finished inside the window. Recorded as the creator's forward decision.
        const j = journal.read(); if (j) writeCreatorDecision(o.stateDir, j.runId, 'forward');
        clearStayDown(o.stateDir); return ok('stay-down marker cleared; the supervisor starts the server');
      }
      case 'decide': {
        // Ruling 1c28b2cd: the creator decides each member's outcome after an expiry (delivered by a Stewardship turn).
        const runId = need(o.runId, 'run'), decision = need(o.decision, 'decision'), j = journal.read();
        if (decision !== 'forward' && decision !== 'undo') return fail('--decision must be forward or undo');
        if (!j || j.runId !== runId) return fail('no journal for this run here');
        writeCreatorDecision(o.stateDir, runId, decision);
        if (decision === 'forward') { clearStayDown(o.stateDir); return ok('decision forward recorded; the supervisor starts the server on the new config'); }
        return ok('decision undo recorded; the supervisor undoes every journaled step, then starts the server on its old state');
      }
      case 'undo': {
        const j = journal.read();
        if (!j) return ok('nothing to undo');
        if (serverRunning(o.stateDir)) return fail('the server is still running here: stop it first');
        const t = journal.takeLease('recovery');
        journal.undoAll(t, portsFor(o.stateDir), { rollback: o.rollback === true });
        const undone = path.join(o.stateDir, UNDONE_FILE);
        fs.mkdirSync(path.dirname(undone), { recursive: true });
        atomicWrite(undone, { v: 1, runId: j.runId, at: new Date().toISOString(), rollback: o.rollback === true });
        clearStayDown(o.stateDir);
        const hold = path.join(o.stateDir, GENESIS_HOLD_FILE); if (fs.existsSync(hold)) SafeFsExecutor.safeUnlinkSync(hold, { operation: 'graph-owner-recreate:undo-hold' });
        return ok(`undone: every journaled step reversed${o.rollback ? ' (rollback: fresh data kept beside the backups)' : ''}, hold and marker cleared`);
      }
      case 'reset': {
        // After a finished undo only: clear this machine's journal so a fresh run can start here.
        journal.clearAfterUndo();
        const undone = path.join(o.stateDir, UNDONE_FILE);
        if (fs.existsSync(undone)) fs.renameSync(undone, `${undone}.${Date.now()}`);
        return ok('journal cleared after undo');
      }
      case 'close': {
        // After the run closed (creator first, then each member): lift the hold and the marker; keep the kept folders.
        const hold = path.join(o.stateDir, GENESIS_HOLD_FILE); if (fs.existsSync(hold)) SafeFsExecutor.safeUnlinkSync(hold, { operation: 'graph-owner-recreate:close-hold' });
        const file = path.join(o.stateDir, 'config.json'), config = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
        const mm = (config.multiMachine ?? {}) as Record<string, unknown>, cg = { ...((mm.conversationGraph ?? {}) as Record<string, unknown>) };
        delete cg.genesisApprovalManifestHash; delete cg.genesisMembers;
        atomicWrite(file, { ...config, multiMachine: { ...mm, conversationGraph: cg } }, true);
        clearStayDown(o.stateDir);
        return ok('hold and marker lifted (restart the server to apply)');
      }
      case 'status': {
        const j = journal.read();
        const attention = (() => { try { return JSON.parse(fs.readFileSync(path.join(o.stateDir, ATTENTION_FILE), 'utf8')); } catch { return null; } })(); // @silent-fallback-ok: no attention file means nothing needs attention
        return ok(JSON.stringify({ journal: j ? { runId: j.runId, phase: j.phase, owner: j.owner, recheck: j.recheck ?? null, steps: j.entries.map(e => `${e.seq}:${e.op.kind}:${e.state}`) } : null,
          hold: fs.existsSync(path.join(o.stateDir, GENESIS_HOLD_FILE)), undone: fs.existsSync(path.join(o.stateDir, UNDONE_FILE)), serverRunning: serverRunning(o.stateDir), attention, journalFile: path.join(o.stateDir, PREP_JOURNAL_FILE) }, null, 2));
      }
      default: return fail(`unknown step ${step}`);
    }
  } catch (err) { return fail(err instanceof Error ? err.message : String(err)); }
}
