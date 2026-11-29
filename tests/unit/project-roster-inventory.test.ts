/**
 * The pure roster-inventory join (docs/specs/project-roster-shadow-inventory.md): every class,
 * the precedence order, the per-class source needs, and the rule that an unavailable source makes
 * the rows that need it `unknown-source` instead of looking like an empty list.
 */
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { buildRosterInventory, canonicalTopic, checkForwardedInventory, isWellFormedInventory, type RegistryProject, type RosterBinding } from '../../src/core/projectRosterInventory.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const P = (id: string, status: string, telegramTopicId?: unknown, version = 1): RegistryProject => ({ id, status, telegramTopicId, version, title: id });
const B = (conversationKey: string, initiativeId: string | null = null, goal = 'g'): RosterBinding => ({ conversationKey, initiativeId, bindingHlc: { physical: 1, logical: 0, node: 'm_a' }, goal, title: 'T' });
const run = (projects: RegistryProject[], bindings: RosterBinding[], reg: 'current' | 'off' | 'failed' | 'changed' = 'current', ros: 'current' | 'off' | 'failed' | 'changed' = 'current') =>
  buildRosterInventory({ registry: { state: reg, projects }, roster: { state: ros, bindings } });
const classOf = (r: ReturnType<typeof run>, key: string | null, id?: string) =>
  r.rows.find((x) => x.conversationKey === key && (id === undefined || x.projects.some((p) => p.id === id)))?.class;

describe('roster inventory — canonical keys', () => {
  it('accepts only the exact decimal form within the safe-integer range', () => {
    expect(canonicalTopic('150870')).toBe('150870');
    expect(canonicalTopic(150870)).toBe('150870');
    for (const bad of [' 7', '+7', '007', '7.0', '0', '-1', '', '12a', '9'.repeat(20), 0, -3, 1.5, null, undefined, {}]) expect(canonicalTopic(bad)).toBeNull();
  });
});

describe('roster inventory — classes', () => {
  it('both, registry-only, roster-only and registry-no-conversation from healthy sources', () => {
    const r = run([P('a', 'active', '1'), P('b', 'paused', 2), P('c', 'halted')], [B('telegram:1', 'a'), B('telegram:3')]);
    expect(classOf(r, 'telegram:1')).toBe('both');
    expect(classOf(r, 'telegram:2')).toBe('registry-only');
    expect(classOf(r, 'telegram:3')).toBe('roster-only');
    expect(classOf(r, null, 'c')).toBe('registry-no-conversation');
    expect(r.complete).toBe(true);
    expect(r.authority).toBe('none');
  });

  it('two projects on one topic is a conflict even with the roster off', () => {
    const r = run([P('a', 'active', '5'), P('b', 'active', '5')], [], 'current', 'off');
    const row = r.rows.find((x) => x.conversationKey === 'telegram:5')!;
    expect(row.class).toBe('conflict');
    expect(row.subReasons).toEqual(['two-projects']);
  });

  it('an initiativeId naming another project, or none at all, is a conflict; a missing id is unresolved', () => {
    const mismatch = run([P('a', 'active', '1'), P('z', 'active', '9')], [B('telegram:1', 'z')]);
    expect(mismatch.rows.find((x) => x.conversationKey === 'telegram:1')!.subReasons).toEqual(['initiativeId-mismatch']);
    const noneJoins = run([P('z', 'active', '9')], [B('telegram:4', 'z')]);
    expect(noneJoins.rows.find((x) => x.conversationKey === 'telegram:4')!.subReasons).toEqual(['initiativeId-mismatch']);
    const unresolved = run([P('a', 'active', '1')], [B('telegram:1', 'gone')]);
    expect(unresolved.rows.find((x) => x.conversationKey === 'telegram:1')!.subReasons).toEqual(['initiativeId-unresolved']);
  });

  it('a binding naming a closed project on the same topic is roster-only with closedRegistryMatch, not a mismatch', () => {
    const r = run([P('done', 'completed', '8')], [B('telegram:8', 'done')]);
    const row = r.rows.find((x) => x.conversationKey === 'telegram:8')!;
    expect(row.class).toBe('roster-only');
    expect(row.closedRegistryMatch).toEqual({ id: 'done', status: 'completed' });
    expect(row.subReasons).toBeUndefined();
  });

  it('a closed project with a topic and no binding creates no row', () => {
    const r = run([P('done', 'archived', '6')], []);
    expect(r.rows).toEqual([]);
  });

  it('malformed keys on either side and an unknown status are their own defects', () => {
    const r = run([P('a', 'active', '007'), P('b', 'mystery', '3'), P('c', 'mystery')], [B('telegram:abc')]);
    expect(r.rows.filter((x) => x.class === 'malformed-key')).toHaveLength(2);
    expect(classOf(r, 'telegram:3')).toBe('malformed-record');
    expect(r.rows.some((x) => x.class === 'malformed-record' && x.projects[0]?.id === 'c')).toBe(true);
  });

  it('a valid non-Telegram binding is not-comparable and always carries its initiativeId note', () => {
    const r = run([P('a', 'active', '1')], [B('slack:C1', 'a'), B('app:x', 'gone')]);
    expect(r.rows.find((x) => x.conversationKey === 'slack:C1')).toMatchObject({ class: 'not-comparable', initiativeIdNote: { id: 'a', status: 'active' } });
    expect(r.rows.find((x) => x.conversationKey === 'app:x')!.initiativeIdNote).toBe('unresolved');
    const off = run([], [B('slack:C1', 'a')], 'failed', 'current');
    expect(off.rows.find((x) => x.conversationKey === 'slack:C1')).toMatchObject({ class: 'not-comparable', initiativeIdNote: 'unknown-source' });
  });

  it('titles never match: identical titles on different topics stay separate', () => {
    const r = run([{ ...P('a', 'active', '1'), title: 'Same' }, { ...P('b', 'active', '2'), title: 'Same' }], [B('telegram:1', 'a')]);
    expect(classOf(r, 'telegram:1')).toBe('both');
    expect(classOf(r, 'telegram:2')).toBe('registry-only');
  });

  it('a goal is cut at 300 characters and says so', () => {
    const r = run([], [B('telegram:1', null, 'x'.repeat(400))]);
    expect(r.rows[0].binding).toMatchObject({ goalTruncated: true });
    expect(r.rows[0].binding!.goal).toHaveLength(300);
  });
});

describe('roster inventory — unavailable sources are never an empty list', () => {
  it('with the roster failed, rows that need it are unknown-source and the answer is incomplete', () => {
    const r = run([P('a', 'active', '1'), P('c', 'active')], [], 'current', 'failed');
    expect(classOf(r, 'telegram:1')).toBe('unknown-source');
    expect(classOf(r, null, 'c')).toBe('registry-no-conversation');
    expect(r.complete).toBe(false);
  });

  it('with the registry failed, no binding is reported roster-only', () => {
    const r = run([], [B('telegram:1')], 'failed', 'current');
    expect(classOf(r, 'telegram:1')).toBe('unknown-source');
    expect(r.counts['roster-only']).toBe(0);
    expect(r.complete).toBe(false);
  });

  it('a healthy empty inventory and an outage that yields no rows are told apart', () => {
    expect(run([], []).complete).toBe(true);
    expect(run([], [], 'failed', 'current').complete).toBe(false);
    expect(run([], [], 'current', 'off').complete).toBe(false);
  });

  it('a registry that changed between reads makes registry rows unknown-source', () => {
    const r = run([P('a', 'active', '1')], [B('telegram:1', 'a')], 'changed', 'current');
    expect(classOf(r, 'telegram:1')).toBe('unknown-source');
  });
});

describe('roster inventory — review round 1 cases', () => {
  it('a mismatch row carries the named project from another topic', () => {
    const r = run([P('a', 'active', '1'), P('z', 'active', '9')], [B('telegram:1', 'z')]);
    const row = r.rows.find((x) => x.conversationKey === 'telegram:1')!;
    expect(row.projects.map((p) => p.id).sort()).toEqual(['a', 'z']);
  });

  it('a named project with an unknown status makes the binding row malformed-record', () => {
    const r = run([P('a', 'active', '1'), P('z', 'mystery', '9')], [B('telegram:1', 'z')]);
    expect(classOf(r, 'telegram:1')).toBe('malformed-record');
  });

  it('a binding naming a closed project on a topic that has an active project is a mismatch', () => {
    const r = run([P('a', 'active', '1'), P('old', 'completed', '1')], [B('telegram:1', 'old')]);
    expect(r.rows.find((x) => x.conversationKey === 'telegram:1')).toMatchObject({ class: 'conflict', subReasons: ['initiativeId-mismatch'] });
  });

  it('closedRegistryMatch names the closed project the binding names', () => {
    const r = run([P('first', 'archived', '8'), P('named', 'completed', '8')], [B('telegram:8', 'named')]);
    expect(r.rows.find((x) => x.conversationKey === 'telegram:8')!.closedRegistryMatch).toEqual({ id: 'named', status: 'completed' });
  });

  it('a non-Telegram binding with no project id still carries a note', () => {
    const r = run([], [B('slack:C1')]);
    expect(r.rows[0]).toMatchObject({ class: 'not-comparable', initiativeIdNote: 'none' });
  });

  it('one malformed key forms one row across both sides, with a hash of the whole key', () => {
    const r = run([P('a', 'active', '007'), P('b', 'active', '007')], [B('telegram:007')]);
    const bad = r.rows.filter((x) => x.class === 'malformed-key');
    expect(bad).toHaveLength(1);
    expect(bad[0].projects).toHaveLength(2);
    expect(bad[0].binding).not.toBeNull();
    expect(bad[0].storedKeySha256).toMatch(/^[0-9a-f]{64}$/);
    const long = run([P('a', 'active', 'x'.repeat(130) + '1'), P('b', 'active', 'x'.repeat(130) + '2')], []);
    const hashes = long.rows.map((x) => x.storedKeySha256);
    expect(new Set(hashes).size).toBe(2);
  });

  it('a non-string status is malformed, never coerced to a known one', () => {
    const r = run([{ id: 'a', status: ['active'] as unknown as string, telegramTopicId: '1' }], []);
    expect(classOf(r, 'telegram:1')).toBe('malformed-record');
  });
});

describe('InitiativeTracker.readStatus', () => {
  const dirs: string[] = [];
  const mk = (content?: string) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tracker-status-')); dirs.push(dir);
    if (content !== undefined) fs.writeFileSync(path.join(dir, 'initiatives.json'), content);
    return new InitiativeTracker(dir);
  };
  afterAll(() => { for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tracker-status-test' }); });

  it('a missing file is a healthy empty registry', () => {
    expect(mk().readStatus()).toMatchObject({ store: 'json', loadError: null, dropped: 0 });
  });

  it.each(['{ not json', '{}', 'null', '[]', '{"initiatives":{}}'])('a file holding %s is a failed load, while list() stays empty', (content) => {
    const t = mk(content);
    expect(t.readStatus().loadError).not.toBeNull();
    expect(t.list()).toEqual([]);
  });

  it('a record whose status is not text is listed as an unknown status, never coerced', () => {
    const t = mk(JSON.stringify({ initiatives: [{ id: 'x', kind: 'project', title: 't', description: 'd', status: ['active'], phases: [], createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' }] }));
    expect(t.readStatus().unknownStatusIds).toEqual(['x']);
  });

  it('a record without an id is counted as dropped', () => {
    const t = mk(JSON.stringify({ initiatives: [{ title: 'no id' }] }));
    expect(t.readStatus()).toMatchObject({ loadError: null, dropped: 1 });
  });
});

describe('checkForwardedInventory', () => {
  const answer = (code: string, epoch: number | null = null) => ({
    ...run([P('a', 'active', '1')], [B('telegram:1', 'a')]), generatedAt: '2026-11-29T06:00:00.000Z',
    coverage: { holder: { code, machineId: 'm_holder', epoch }, registryMachine: 'm_holder', registry: { state: 'current' }, roster: { state: 'current' } },
  });
  const handoff = (epoch: number | null = null) => ({
    ...run([], [B('slack:C1')], 'failed', 'current'), generatedAt: '2026-11-29T06:00:00.000Z',
    coverage: { holder: { code: 'holder-not-self', machineId: 'm_other', epoch }, registryMachine: null, registry: { state: 'failed', store: null }, roster: { state: 'current' } },
  });
  it('accepts a full answer from the holder at the expected epoch', () => {
    expect(checkForwardedInventory(200, answer('self', 5), 5, false)).toBe('ok');
    expect(checkForwardedInventory(200, answer('self'), null, false)).toBe('ok');
  });
  it('reports an answer from a machine that lost the lease as a handoff', () => {
    expect(checkForwardedInventory(200, handoff(5), 5, false)).toBe('handoff');
    expect(checkForwardedInventory(200, handoff(4), 5, false)).toBe('holder-stale');
    expect(checkForwardedInventory(200, handoff(), 5, false)).toBe('holder-stale');
    // A handoff answer that still carries registry claims is refused.
    const claims = { ...answer('holder-not-self', 5) };
    expect(checkForwardedInventory(200, claims, 5, false)).toBe('holder-unavailable');
    // One change at a time on an otherwise valid handoff: a registry-derived note, or a closed match.
    const h = handoff(5);
    expect(checkForwardedInventory(200, { ...h, rows: [{ ...h.rows[0], initiativeIdNote: { id: 'a', status: 'active' } }] }, 5, false)).toBe('holder-unavailable');
    expect(checkForwardedInventory(200, { ...h, rows: [{ ...h.rows[0], closedRegistryMatch: { id: 'a', status: 'completed' } }] }, 5, false)).toBe('holder-unavailable');
    expect(checkForwardedInventory(200, { ...h, coverage: { ...h.coverage, registryMachine: 'm_other' } }, 5, false)).toBe('holder-unavailable');
    expect(checkForwardedInventory(200, { ...h, coverage: { ...h.coverage, registry: { state: 'failed', store: 'json' } } }, 5, false)).toBe('holder-unavailable');
    const keyOnly = { class: 'malformed-key', conversationKey: null, projects: [], binding: null, storedKey: '007', storedKeySha256: createHash('sha256').update('007').digest('hex') };
    expect(checkForwardedInventory(200, { ...h, rows: [...h.rows, keyOnly], counts: { ...h.counts, 'malformed-key': 1 } }, 5, false)).toBe('holder-unavailable');
  });
  it('refuses a non-200 status, a partial body, or an answer not from the holder itself', () => {
    expect(checkForwardedInventory(202, answer('self', 5), 5, false)).toBe('holder-unavailable');
    expect(checkForwardedInventory(200, { authority: 'none', rows: [], complete: true }, 5, false)).toBe('holder-unavailable');
    expect(checkForwardedInventory(200, answer('not-holder', 5), 5, false)).toBe('holder-unavailable');
    expect(checkForwardedInventory(200, null, 5, false)).toBe('holder-unavailable');
  });
  it('treats a stale cache entry, an older epoch, or a missing epoch as stale', () => {
    expect(checkForwardedInventory(200, answer('self', 5), 5, true)).toBe('holder-stale');
    expect(checkForwardedInventory(200, answer('self', 5), 6, false)).toBe('holder-stale');
    expect(checkForwardedInventory(200, answer('self'), 5, false)).toBe('holder-stale');
  });
  it('a body is malformed if a row is not an object, counts disagree with rows, or complete overclaims', () => {
    const good = answer('self', 5);
    expect(isWellFormedInventory(good)).toBe(true);
    expect(isWellFormedInventory({ ...good, rows: [null] })).toBe(false);
    expect(isWellFormedInventory({ ...good, counts: {} })).toBe(false);
    expect(isWellFormedInventory({ ...good, counts: { ...good.counts, both: good.counts.both + 1 } })).toBe(false);
    const { registryMachine: _omit, ...noMachine } = good.coverage;
    expect(isWellFormedInventory({ ...good, coverage: noMachine })).toBe(false);
    expect(checkForwardedInventory(200, { ...good, coverage: { ...good.coverage, registryMachine: 'm_elsewhere' } }, 5, false)).toBe('holder-unavailable');
    expect(isWellFormedInventory({ ...good, generatedAt: undefined })).toBe(false);
    expect(isWellFormedInventory({ ...good, coverage: { ...good.coverage, roster: { state: 'failed' } } })).toBe(false);
    expect(isWellFormedInventory({ ...good, rows: [{ class: 'invented', projects: [] }], counts: { ...good.counts } })).toBe(false);
    // A row whose shape does not fit its class, even with matching counts.
    expect(isWellFormedInventory({ ...good, rows: [{ class: 'both', projects: [null] }] })).toBe(false);
    expect(isWellFormedInventory({ ...good, rows: [{ class: 'both', conversationKey: 'telegram:1', projects: [], binding: { goal: 'g' } }] })).toBe(false);
    expect(isWellFormedInventory({ ...good, rows: [{ class: 'both', conversationKey: null, projects: [{ id: 'a', status: 'active' }], binding: { goal: 'g' } }] })).toBe(false);
    // Required project and binding fields missing, with a matching key and counts.
    expect(isWellFormedInventory({ ...good, rows: [{ class: 'both', conversationKey: 'telegram:1', projects: [{ id: 'a', status: 'active' }], binding: { goal: 'g' } }] })).toBe(false);
  });
});

describe('roster inventory — review round 2 cases', () => {
  it('two open projects and a binding naming a third project elsewhere report both reasons', () => {
    const r = run([P('a', 'active', '1'), P('b', 'active', '1'), P('z', 'active', '9')], [B('telegram:1', 'z')]);
    expect(r.rows.find((x) => x.conversationKey === 'telegram:1')!.subReasons).toEqual(['two-projects', 'initiativeId-mismatch']);
  });
  it('a binding on a malformed key naming an unknown-status project is malformed-record', () => {
    const r = run([P('z', 'mystery', '9')], [B('telegram:007', 'z')]);
    expect(r.rows.find((x) => x.binding !== null)).toMatchObject({ class: 'malformed-record' });
  });
  it('a roster-only malformed key is shown and hashed as the roster stored it', () => {
    const r = run([], [B('telegram:007')]);
    expect(r.rows[0]).toMatchObject({ class: 'malformed-key', storedKey: 'telegram:007' });
    expect(r.rows[0].storedKeySha256).toBe(createHash('sha256').update('telegram:007').digest('hex'));
  });

  it('a binding naming a closed project on its topic lists that project in the row', () => {
    const r = run([P('a', 'active', '1'), P('old', 'completed', '1')], [B('telegram:1', 'old')]);
    expect(r.rows.find((x) => x.conversationKey === 'telegram:1')!.projects.map((p) => p.id).sort()).toEqual(['a', 'old']);
    const closedOnly = run([P('done', 'completed', '8')], [B('telegram:8', 'done')]);
    expect(closedOnly.rows[0].projects.map((p) => p.id)).toEqual(['done']);
  });

  it('class-specific fields are required on forwarded rows', () => {
    const base = { authority: 'none', complete: true, generatedAt: 'x', coverage: { holder: { code: 'self', machineId: 'm', epoch: 1 }, registryMachine: 'm', registry: { state: 'current' }, roster: { state: 'current' } } };
    const one = (row: unknown, cls: string) => ({ ...base, rows: [row], counts: { ...run([], []).counts, [cls]: 1 } });
    expect(isWellFormedInventory(one({ class: 'malformed-key', conversationKey: null, projects: [], binding: null }, 'malformed-key'))).toBe(false);
    expect(isWellFormedInventory(one({ class: 'conflict', conversationKey: 'telegram:1', projects: [], binding: null }, 'conflict'))).toBe(false);
    const proj = (id: string) => ({ id, status: 'active', version: 1, telegramTopicId: '1', title: id });
    expect(isWellFormedInventory(one({ class: 'conflict', conversationKey: 'telegram:1', projects: [], binding: null, subReasons: ['two-projects'] }, 'conflict'))).toBe(false);
    expect(isWellFormedInventory(one({ class: 'conflict', conversationKey: 'telegram:1', projects: [proj('a'), proj('b')], binding: null, subReasons: ['two-projects'] }, 'conflict'))).toBe(true);
    expect(isWellFormedInventory(one({ class: 'malformed-record', conversationKey: null, projects: [], binding: null }, 'malformed-record'))).toBe(false);
    const goodKey = { class: 'malformed-key', conversationKey: null, projects: [proj('a')], binding: null, storedKey: '007', storedKeySha256: createHash('sha256').update('007').digest('hex') };
    expect(isWellFormedInventory(one(goodKey, 'malformed-key'))).toBe(true);
    // bindingHlc must be a timestamp or null.
    const b = { initiativeId: null, goal: 'g', goalTruncated: false };
    expect(isWellFormedInventory(one({ class: 'roster-only', conversationKey: 'telegram:1', projects: [], binding: { ...b, bindingHlc: {} } }, 'roster-only'))).toBe(false);
    expect(isWellFormedInventory(one({ class: 'roster-only', conversationKey: 'telegram:1', projects: [], binding: { ...b, bindingHlc: { physical: 1, logical: 0, node: 'm' } } }, 'roster-only'))).toBe(true);
  });

  it('a mismatch needs its named project, and a key-derived malformed-record needs its key', () => {
    const base = { authority: 'none', complete: true, generatedAt: 'x', coverage: { holder: { code: 'self', machineId: 'm', epoch: 1 }, registryMachine: 'm', registry: { state: 'current' }, roster: { state: 'current' } } };
    const one = (row: unknown, cls: string) => ({ ...base, rows: [row], counts: { ...run([], []).counts, [cls]: 1 } });
    const bind = { initiativeId: 'a', bindingHlc: null, goal: 'g', goalTruncated: false };
    const pa = { id: 'a', status: 'active', version: 1, telegramTopicId: '9', title: 'a' };
    expect(isWellFormedInventory(one({ class: 'conflict', conversationKey: 'telegram:1', projects: [], binding: bind, subReasons: ['initiativeId-mismatch'] }, 'conflict'))).toBe(false);
    expect(isWellFormedInventory(one({ class: 'conflict', conversationKey: 'telegram:1', projects: [pa], binding: bind, subReasons: ['initiativeId-mismatch'] }, 'conflict'))).toBe(true);
    const bad = { id: 'b', status: 'mystery', version: 1, telegramTopicId: '007', title: 'b' };
    expect(isWellFormedInventory(one({ class: 'malformed-record', conversationKey: null, projects: [bad], binding: null }, 'malformed-record'))).toBe(false);
    // Every malformed row the local join produces passes its own check.
    const local = { ...run([bad, { id: 'c', status: 'mystery' }], [B('telegram:abc')]), generatedAt: 'x', coverage: base.coverage };
    expect(isWellFormedInventory(local)).toBe(true);
  });
});
