/**
 * User Intent Alignment wiring integrity (docs/specs/user-intent-alignment.md §2, §14): the journal kinds, the
 * replicated-store registration, the mesh verb (union, RBAC, fence, handler), the store injection, the
 * development-agent gate, migration parity (config block without `enabled`, the Registry First row in the template
 * and for existing agents), the awareness entry, the backup exclusion of the keys and the route mount.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { JOURNAL_KINDS } from '../../src/core/CoherenceJournal.js';
import { checkCommandRBAC } from '../../src/core/MeshRpc.js';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import { INTENT_REQUEST_KIND_REGISTRATION, INTENT_RECEIPT_KIND_REGISTRATION } from '../../src/intentAlignment/IntentRecords.js';
import { intentAlignmentEnabled, hasOwnerChannel, withIntentAlignmentStores, intentKeyVerbHandler, getIntentAlignmentRuntime, projectViews } from '../../src/intentAlignment/runtime.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { generateClaudeMd } from '../../src/scaffold/templates.js';
import { CAPABILITY_INDEX } from '../../src/server/CapabilityIndex.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const ROOT = path.resolve(__dirname, '..', '..');
const src = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

describe('journal and replicated store', () => {
  it('both kinds are journal kinds and register on the replicated-kind registry', () => {
    expect(JOURNAL_KINDS).toContain('intent-request-record');
    expect(JOURNAL_KINDS).toContain('intent-receipt-record');
    const reg = new ReplicatedKindRegistry();
    reg.register(INTENT_REQUEST_KIND_REGISTRATION as never);
    reg.register(INTENT_RECEIPT_KIND_REGISTRATION as never);
    expect(reg.getByStore('intentRequests')?.kind).toBe('intent-request-record');
    expect(reg.getByStore('intentReceipts')?.kind).toBe('intent-receipt-record');
  });

  it('the stores are forced on with the feature, never behind a stateSync flag; off passes through unchanged', () => {
    const base = { relationships: { enabled: true } };
    expect(withIntentAlignmentStores(base, false)).toBe(base);
    expect(withIntentAlignmentStores(base, true)).toMatchObject({ relationships: { enabled: true }, intentRequests: { enabled: true }, intentReceipts: { enabled: true } });
  });

  it('server.ts registers both kinds, injects the stores and wires the mesh handler and seams', () => {
    const s = src('src/commands/server.ts');
    expect(s).toContain('replicatedKindRegistry.register(INTENT_REQUEST_KIND_REGISTRATION)');
    expect(s).toContain('replicatedKindRegistry.register(INTENT_RECEIPT_KIND_REGISTRATION)');
    expect(s).toContain('withIntentAlignmentStores(');
    expect(s).toContain("'intent-source-key': async (cmd, sender) =>");
    expect(src('src/server/AgentServer.ts')).toContain('chiefOfStaffChat: () => { const t = cosTopic(); return t ? `telegram:${t}` : null; }');
    expect(s.match(/setIntentServerSeams\(/g)?.length).toBe(2);
  });
});

describe('the review reads two project lists', () => {
  const registry = { items: [
    { id: 'harbour-lights', title: 'Harbour Lights', status: 'active', telegramTopicId: '101' },
    { id: 'old-kites', title: 'Old kites', status: 'archived', telegramTopicId: '102' },
  ] };
  it('a registry project on the Work list without tracking is counted once, by its record', () => {
    const views = projectViews(registry, { projects: [{ key: 'telegram:101', conversationKey: 'telegram:101', title: '🌊 Harbour Lights', state: 'unknown' }] });
    expect(views.map((p) => p.key)).toEqual(['harbour-lights', 'old-kites']);
  });
  it('a tracked project stays, also when an archived record names the same topic', () => {
    const views = projectViews(registry, { projects: [{ key: 'telegram:102', conversationKey: 'telegram:102', title: 'Kites', state: 'moving', actions: {} }] });
    expect(views.find((p) => p.key === 'telegram:102')).toMatchObject({ active: true, conversationKey: 'telegram:102' });
  });
  it('a project counts as paused by the owner only with the message the Work list gives, whichever list its record is in', () => {
    const paused = { at: '2026-11-02T18:00:00.000Z', quote: 'Stop the lights for now', via: 'telegram' };
    const row = (topic: string, over: object) => ({ key: `telegram:${topic}`, conversationKey: `telegram:${topic}`, title: 'Row', state: 'paused', actions: {}, ...over });
    const views = projectViews(registry, { projects: [row('101', { paused }), row('103', { paused }), row('104', { paused: null })] });
    expect(views.filter((p) => 'pausedByOwner' in p).map((p) => p.key)).toEqual(['harbour-lights', 'telegram:101', 'telegram:103']);
    expect(views[0]).toMatchObject({ conversationKey: null, home: 'telegram:101' }); // a topic written as text is no conversation key
  });
  it('a project carries the first line of what it is for; one of a confined conversation carries none', () => {
    const items = [{ id: 'lights', title: 'Lights', description: 'Aim: Every lamp is seen from the sea.\nTarget: by spring', telegramTopicId: 101 }, { id: 'private', title: 'Private', description: 'Aim: Hidden.', telegramTopicId: 103 }, { id: 'quiet', title: 'Quiet', description: 'Aim: Hidden.', telegramTopicId: '104' }];
    const work = { projects: [{ key: 'telegram:102', conversationKey: 'telegram:102', title: 'Kites', goal: 'Kites fly by themselves.', actions: {} }, { key: 'telegram:104', conversationKey: 'telegram:104', title: 'Quiet', goal: 'Hidden too.', actions: {} }] };
    const goals = projectViews({ items }, work, (ck) => ck === 'telegram:103' || ck === 'telegram:104').map((p) => [p.key, p.goal]);
    expect(goals).toEqual([['lights', 'Every lamp is seen from the sea.'], ['private', null], ['quiet', null], ['telegram:102', 'Kites fly by themselves.'], ['telegram:104', null]]);
  });
});

describe('mesh verb', () => {
  it('any registered peer may send it (the handler is the gate)', () => {
    const r = checkCommandRBAC({ type: 'intent-source-key', op: 'fetch', id: 'a'.repeat(40) }, 'm_peer', { routerHolder: () => null, ownerOf: () => null, placementTargetOf: () => null } as never);
    expect(r.ok).toBe(true);
  });
  it('the handler refuses cleanly while the feature is off', () => {
    expect(getIntentAlignmentRuntime()).toBeNull();
    expect(intentKeyVerbHandler({ type: 'intent-source-key', op: 'fetch', id: 'a'.repeat(40) }, 'm_peer')).toEqual({ ok: false, reason: 'intent-alignment-off' });
  });
});

describe('the switch', () => {
  it('on for a development agent with an owner channel; off without a channel; an explicit false wins', () => {
    const tg = { messaging: [{ type: 'telegram', enabled: true }] };
    expect(hasOwnerChannel(tg)).toBe(true);
    expect(hasOwnerChannel({ messaging: [] })).toBe(false);
    expect(hasOwnerChannel({ mobile: { native: { enabled: true } } })).toBe(true);
    expect(intentAlignmentEnabled({ developmentAgent: true }, true)).toBe(true);
    expect(intentAlignmentEnabled({ developmentAgent: true }, false)).toBe(false);
    expect(intentAlignmentEnabled({ developmentAgent: true, userIntentAlignment: { enabled: false } }, true)).toBe(false);
    expect(intentAlignmentEnabled({}, true)).toBe(false); // fleet rung flips the default later
    expect(intentAlignmentEnabled({ userIntentAlignment: { enabled: true } }, true)).toBe(true);
  });
});

describe('migration parity', () => {
  let dir: string;
  type R = { upgraded: string[]; skipped: string[]; errors: string[] };
  const run = (method: 'migrateClaudeMd' | 'migrateConfig'): R => {
    const m = new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' });
    const r: R = { upgraded: [], skipped: [], errors: [] };
    (m as unknown as Record<string, (r: R) => void>)[method](r);
    return r;
  };
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uia-mig-')); fs.mkdirSync(path.join(dir, '.instar'), { recursive: true }); });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/intent-alignment-wiring.test.ts' }); });

  it('adds the config block without `enabled`, once', () => {
    fs.writeFileSync(path.join(dir, '.instar', 'config.json'), JSON.stringify({ monitoring: {} }));
    run('migrateConfig');
    const c = JSON.parse(fs.readFileSync(path.join(dir, '.instar', 'config.json'), 'utf8'));
    expect(c.userIntentAlignment).toEqual({});
    fs.writeFileSync(path.join(dir, '.instar', 'config.json'), JSON.stringify({ userIntentAlignment: { enabled: false } }));
    run('migrateConfig');
    expect(JSON.parse(fs.readFileSync(path.join(dir, '.instar', 'config.json'), 'utf8')).userIntentAlignment).toEqual({ enabled: false });
  });

  it('adds the Registry First row to an existing agent once, and new agents have it', () => {
    fs.writeFileSync(path.join(dir, 'CLAUDE.md'), '# x\n\n| Question | Check First |\n|---|---|\n| What jobs do I have? | `GET /jobs` |\n');
    run('migrateClaudeMd');
    run('migrateClaudeMd');
    const md = fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8');
    expect(md.split('| What has my person asked for?').length).toBe(2);
    expect(md).toContain('GET /intent/requests');
    expect(generateClaudeMd('p', 'A', 4042, false)).toContain('| What has my person asked for?');
  });
});

describe('awareness, capabilities, backup, routes', () => {
  it('ships an awareness entry and a capability index entry', () => {
    expect(src('src/data/awareness/user-intent-alignment.md')).toMatch(/^---\ntitle: /);
    const entry = CAPABILITY_INDEX.find((e) => e.key === 'userIntentAlignment');
    expect(entry).toBeDefined();
    expect(JSON.stringify((entry!.build as () => unknown)())).toContain('GET /intent/requests');
  });
  it('the per-source keys never enter a backup; the ledger does', () => {
    const b = src('src/core/BackupManager.ts');
    expect(b).toContain("'intent-alignment-keys/'");
    expect(b).toContain("'state/intent-alignment/ledger.jsonl'");
  });
  it('the routes are mounted and the runtime is attached after createRoutes', () => {
    expect(src('src/server/routes.ts')).toContain('mountIntentAlignmentRoutes(router, getIntentAlignmentRuntime)');
    expect(src('src/server/AgentServer.ts')).toMatch(/this\.attachWorkBoardRequestGate\(options\);\n\s*this\.attachIntentAlignment\(options\);/);
  });
});
