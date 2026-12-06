/**
 * Wiring-integrity tests for the SQLite close-on-exit registry (P4 Wiring
 * Integrity; docs/specs/MULTI-MACHINE-LEASE-ROBUSTNESS-SPEC.md §Problem B).
 *
 * Two guards:
 *   1. ALLOWLIST COMPLETENESS (static) — every long-lived store registers, and
 *      every better-sqlite3 open-callsite in src/ is accounted for (either a
 *      long-lived store that registers, OR an explicitly-allowlisted transient).
 *      This is the structural guarantee that a NEW store added later can't
 *      silently fall out of the close-list — the exact bug this fixes.
 *   2. REGISTRATION FIRES (functional) — instantiating a representative store
 *      against a real temp db actually grows the registry by one.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { fileURLToPath } from 'node:url';
import {
  closeAllSqlite,
  sqliteRegistrySize,
  __resetSqliteRegistryForTests,
} from '../../src/core/SqliteRegistry.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { StopGateDb } from '../../src/core/StopGateDb.js';
import { PreferenceStore } from '../../src/providers/uxConfirm/PreferenceStore.js';
import { SpawnLedger } from '../../src/threadline/SpawnLedger.js';
import { witnessFixture } from './graph-witness-fixtures.js';
import { JobSupervisionStore } from '../../src/scheduler/JobSupervisionStore.js';
import { EmergencyStopOutcomeStore } from '../../src/messaging/EmergencyStopOutcomeStore.js';
import { RecoveryAdmission } from '../../src/recovery/RecoveryAdmission.js';
import { RuleResponseLedger } from '../../src/messaging/RuleResponseLedger.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = path.join(REPO_ROOT, 'src');

/** Stores whose live handles participate in shutdown cleanup. */
const REGISTERED_STORES = [
  'src/import/HistoryAcquisition.ts',
  'src/import/AcquisitionWorkerLease.ts',
  // Native Mac capture receipt store (#3393): registers its handle (registerSqliteHandle); process-lifetime.
  'src/import/nativeCaptureReceiver.ts',
  'src/core/GraphWitnessService.ts',
  'src/core/StopGateDb.ts',
  'src/core/FeatureRegistry.ts',
  'src/core/MomentumRolloutLookup.ts',
  'src/providers/uxConfirm/PreferenceStore.ts',
  'src/threadline/SpawnLedger.ts',
  'src/threadline/relay/RegistryStore.ts',
  'src/monitoring/TokenLedger.ts',
  'src/monitoring/CorrectionLedger.ts',
  'src/monitoring/CorrectionCaptureBacklog.ts',
  'src/monitoring/FailureLedger.ts',
  'src/monitoring/FeatureMetricsLedger.ts',
  'src/monitoring/ResourceLedger.ts',
  'src/monitoring/FrameworkIssueLedger.ts',
  'src/monitoring/ApprenticeshipCycleStore.ts',
  'src/memory/TopicMemory.ts',
  'src/memory/topicRowWatermark.ts',  // row-carrier watermark store (context-budget S3)
  'src/memory/SemanticMemory.ts',
  // Conversation meaning-search index (conversation-search-meaning): registers its handle in
  // the constructor (registerSqliteHandle) and unregisters in close(); process-lifetime.
  'src/memory/ConversationEmbeddingIndex.ts',
  'src/messaging/MessageProcessingLedger.ts',
  // The per-message handle stays open while the stop receipt is sent.
  'src/messaging/EmergencyStopOutcomeStore.ts',
  'src/messaging/OutboundDedupStore.ts',
  'src/messaging/pending-relay-store.ts',
  // Native app conversation index (mobile-native-conversations §4.5): registers its handle in
  // the constructor (registerSqliteHandle), process-lifetime; derived from the JSONL files.
  'src/core/AppConversationStore.ts',
  // App media upload index (mobile-native-chat-media §4.2): registers its handle in the
  // constructor (registerSqliteHandle), process-lifetime.
  'src/core/AppMediaStore.ts',
  'src/messaging/imessage/NativeBackend.ts',
  'src/monitoring/skillLearning/Ledger.ts',
  'src/threadline/A2ADeliveryTracker.ts',
  // A2A inbound message-id ledger: registers its handle in the constructor and
  // unregisters in close() (docs/specs/a2a-inbound-id-ledger.md §1).
  'src/threadline/InboundIdLedger.ts',
  // Durable Inbound Message Queue (CMT-1118): the custody store registers its
  // handle in the constructor (registerSqliteHandle), process-lifetime.
  'src/core/PendingInboundStore.ts',
  // routing-control-room-spend Layer 1c (CMT-1929): the provider-report store
  // registers its handle in the constructor (registerSqliteHandle), process-
  // lifetime, closed once at shutdown like FeatureMetricsLedger beside it.
  'src/monitoring/ProviderCostReportStore.ts',
  // Unified usage ledger (docs/specs/unified-usage-ledger.md): registers its handle in the
  // constructor, process-lifetime. Its snapshot write and import open short-lived handles
  // that close in finally.
  'src/monitoring/UsageLedger.ts',
  // Correction-class review is durable process-lifetime state and registers
  // its handle in the constructor like the other monitoring stores above.
  'src/monitoring/ClassReviewStore.ts',
  'src/monitoring/BlockerLifecycleLedger.ts',
  // Feedback Factory's operated drain is process-lifetime durable state and
  // participates in the same close-on-exit registry as the other stores.
  'src/feedback-factory/drain/FeedbackDrainStore.ts',
  // Self-heal episode state may remain open for governor queue continuation.
  'src/core/SelfHealGate.ts',
  // Passive subscription sign-in history is process-lifetime durable state.
  'src/core/SubscriptionLoginLedger.ts',
  // Assisted relogin episodes, audit events, and notification outbox are
  // process-lifetime durable state and participate in close-on-exit cleanup.
  'src/core/SubscriptionReloginStore.ts',
  // Codex lifecycle delivery/effect evidence are process-lifetime stores.
  'src/core/InboundDeliveryStore.ts',
  // Purpose review owns two process-lifetime databases and registers both handles.
  'src/core/PurposeDeliveryStore.ts',
  'src/core/RecoveryActuationAuthority.ts',
  // Script-result supervision keeps its WAL journal open for the scheduler's
  // lifetime and must close before process exit.
  'src/scheduler/JobSupervisionStore.ts',
  // The independent sidecar owns its admission handle for its process lifetime;
  // short-lived SSH/install callers unregister in their explicit close().
  'src/recovery/RecoveryAdmission.ts',
  // Ask-links escalation ledger: opened per request and closed in finally; it
  // registers so teardown closes an in-flight handle, and closes on setup failure.
  'src/messaging/RuleResponseLedger.ts',
];

/**
 * Files that open a better-sqlite3 handle but legitimately do NOT register —
 * each documented as a transient (closes itself) or a non-owning helper.
 */
const TRANSIENT_SKIP: Record<string, string> = {
  'src/import/ImportedHistoryStore.ts': 'withWriter registers its transaction-scoped writer-lock handle, then unregisters and closes it in finally',
  'src/core/GraphCustodyRetiredRoles.ts': 'Opens a retired role database briefly to purge or verify it, then closes it in the same call.',
  'src/messaging/telegram-origin/OriginStoreBackend.ts': 'worker-owned outbox handle is owned and registered by PendingRelayStore; archive handles close in finally',
  'src/messaging/telegram-origin/OriginEvidenceSpool.ts': 'worker opens one evidence transaction and closes its handle in finally',
  'src/commands/server.ts': ':memory: probe testDb — closes itself immediately',
  'src/messaging/telegram-origin/OriginStore.ts': 'parent-thread addon hold: opens one :memory: database and closes it at once, only to keep better-sqlite3 loaded while store workers exit',
  'src/server/routes.ts': 'readonly per-request open — closed per request, not process-lifetime',
  'src/memory/NativeModuleHealer.ts': 'generic ABI-heal helper — owns no handle (a comment mentions new Database)',
  'src/core/InstarWorktreeManager.ts': 'The checkout probe opens an in-memory database in a child process and immediately closes it. The parent owns no handle.',
  'src/core/UpdateChecker.ts': 'candidate startup probe opens an in-memory database in a child process and closes it in finally',
  'src/recovery/RecoveryRuntimeSlot.ts': 'bounded copied-runtime qualification opens only an in-memory database in its isolated child process, closes it before success, and the parent owns no handle',
};

function walkTs(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules') continue;
      walkTs(full, acc);
    } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) {
      acc.push(full);
    }
  }
  return acc;
}

describe('SqliteRegistry wiring — allowlist completeness (static)', () => {
  it('every long-lived store calls registerSqliteHandle', () => {
    const missing: string[] = [];
    for (const rel of REGISTERED_STORES) {
      const src = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      if (!/registerSqliteHandle\s*\(/.test(src)) missing.push(rel);
    }
    expect(missing).toEqual([]);
  });

  it('every better-sqlite3 open-callsite in src/ is accounted for (no silent un-registered store)', () => {
    // Detect ANY way a store opens a handle: literal `new Database(` /
    // `new BetterSqlite3(`, OR the NativeModuleHealer.openWithHealSync wrapper.
    const OPEN_RE = /new\s+Database\s*\(|new\s+BetterSqlite3\s*\(|openWithHealSync\s*\(/;
    const unaccounted: string[] = [];
    for (const abs of walkTs(SRC)) {
      const rel = path.relative(REPO_ROOT, abs).replace(/\\/g, '/');
      // The registry module itself + test fixtures are not stores.
      if (rel === 'src/core/SqliteRegistry.ts') continue;
      const src = fs.readFileSync(abs, 'utf8');
      if (!OPEN_RE.test(src)) continue;
      const isRegistered = REGISTERED_STORES.includes(rel);
      const isTransient = rel in TRANSIENT_SKIP;
      if (!isRegistered && !isTransient) {
        unaccounted.push(rel);
      }
      // Every store in the registry inventory must register its handle.
      if (isRegistered && !/registerSqliteHandle\s*\(/.test(src)) {
        unaccounted.push(`${rel} (listed but does not register!)`);
      }
    }
    // If this fails, a NEW sqlite store was added: either register it (and add
    // to REGISTERED_STORES) or document it in TRANSIENT_SKIP with the reason.
    expect(unaccounted).toEqual([]);
  });
});

describe('SqliteRegistry wiring — registration fires (functional)', () => {
  let tmp: string;
  beforeEach(() => {
    __resetSqliteRegistryForTests();
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sqlite-reg-'));
  });
  afterEach(() => {
    try { SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/SqliteRegistry-wiring.test.ts' }); } catch { /* ignore */ }
  });

  it('GraphWitnessService registers its real live handle, unregisters on close, and closes through process teardown',()=>{
    const fixture=witnessFixture(tmp),service=fixture.open();expect(sqliteRegistrySize()).toBe(1);
    expect(service.membershipProof(fixture.membership.agentId,1)).toEqual(fixture.membership);service.close();expect(sqliteRegistrySize()).toBe(0);
    const reopened=fixture.open();expect(sqliteRegistrySize()).toBe(1);closeAllSqlite();expect(sqliteRegistrySize()).toBe(0);
    expect(()=>reopened.membershipProof(fixture.membership.agentId,1)).toThrow();reopened.close();expect(sqliteRegistrySize()).toBe(0);
  });

  it('closes live emergency-stop handles on shutdown and can reopen their records', () => {
    const record = {
      key: 'telegram:1:2:3', topicId: 2, messageId: '3', original: '/stop',
      sessionName: null, sessionId: null, judge: 'fast-path', startedAt: Date.now(),
    };
    const store = new EmergencyStopOutcomeStore(tmp);
    expect(sqliteRegistrySize()).toBe(1);
    expect(store.reserve(record)).toBe(true);
    store.close();
    expect(sqliteRegistrySize()).toBe(0);

    const reopened = new EmergencyStopOutcomeStore(tmp);
    expect(reopened.get(record.key)).toMatchObject(record);
    expect(closeAllSqlite()).toBe(1);
    expect(sqliteRegistrySize()).toBe(0);
    expect(() => reopened.get(record.key)).toThrow();
    expect(() => reopened.close()).not.toThrow();
  });

  it('StopGateDb registers on construct', () => {
    expect(sqliteRegistrySize()).toBe(0);
    new StopGateDb({ dbPath: path.join(tmp, 'stopgate.db') });
    expect(sqliteRegistrySize()).toBe(1);
  });

  it('PreferenceStore registers on construct', () => {
    expect(sqliteRegistrySize()).toBe(0);
    new PreferenceStore({ dbPath: path.join(tmp, 'prefs.db') });
    expect(sqliteRegistrySize()).toBe(1);
  });

  it('SpawnLedger registers on construct', () => {
    expect(sqliteRegistrySize()).toBe(0);
    new SpawnLedger(path.join(tmp, 'spawn.db'));
    expect(sqliteRegistrySize()).toBe(1);
  });

  it('JobSupervisionStore registers and unregisters its live journal', () => {
    const store = new JobSupervisionStore(tmp);
    expect(sqliteRegistrySize()).toBe(1);
    store.close();
    expect(sqliteRegistrySize()).toBe(0);
  });

  it('RecoveryAdmission registers its sidecar handle and allows normal close after exit cleanup',()=>{
    const store=new RecoveryAdmission({stateDir:path.join(tmp,'recovery'),agentId:'test',machineId:'target',bootId:'test-boot',certificationRoot:''});
    expect(sqliteRegistrySize()).toBe(1);expect(closeAllSqlite()).toBe(1);
    expect(sqliteRegistrySize()).toBe(0);expect(()=>store.close()).not.toThrow();
  });

  it('RecoveryAdmission closes and unregisters when its real schema setup fails',()=>{
    const stateDir=path.join(tmp,'recovery');fs.mkdirSync(stateDir,{mode:0o700});
    const file=path.join(stateDir,'recovery-admission.db'),db=new Database(file);
    db.exec('CREATE TABLE operations (wrong_column TEXT)');db.close();fs.chmodSync(file,0o600);
    expect(()=>new RecoveryAdmission({stateDir,agentId:'test',machineId:'target',bootId:'test-boot',certificationRoot:''})).toThrow();
    expect(sqliteRegistrySize()).toBe(0);
    const reopened=new Database(file);expect(()=>reopened.exec('BEGIN EXCLUSIVE; ROLLBACK')).not.toThrow();reopened.close();
  });

  it('JobSupervisionStore closes an opened journal when schema setup fails', () => {
    const ledger = path.join(tmp, 'ledger');
    fs.mkdirSync(ledger);
    const db = new Database(path.join(ledger, 'job-supervision.db'));
    db.exec('CREATE TABLE attempts (id TEXT)');
    db.close();
    fs.writeFileSync(path.join(ledger, 'job-supervision-baseline.json'), JSON.stringify({ at: new Date().toISOString() }));
    expect(() => new JobSupervisionStore(tmp)).toThrow();
    expect(sqliteRegistrySize()).toBe(0);
  });

  it('RuleResponseLedger registers its per-request handle and unregisters on close', () => {
    const ledger = new RuleResponseLedger(path.join(tmp, 'rule-responses.db'));
    expect(sqliteRegistrySize()).toBe(1);
    expect(ledger.response('ask-links').total).toBe(0);
    ledger.close();
    expect(sqliteRegistrySize()).toBe(0);
    expect(() => ledger.close()).not.toThrow();
    const live = new RuleResponseLedger(path.join(tmp, 'rule-responses.db'));
    expect(closeAllSqlite()).toBe(1);
    expect(() => live.response('ask-links')).toThrow();
    expect(() => live.close()).not.toThrow();
  });

  it('RuleResponseLedger closes and unregisters when schema setup fails', () => {
    const file = path.join(tmp, 'rule-responses.db');
    fs.writeFileSync(file, 'this is not a sqlite database, just bytes that fill the header page'.repeat(20));
    expect(() => new RuleResponseLedger(file)).toThrow();
    expect(sqliteRegistrySize()).toBe(0);
  });
});
