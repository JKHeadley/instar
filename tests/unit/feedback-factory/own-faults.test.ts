/** The server's own record of faults in its own code: what is written down, what counts, what is ever spelled out. */
import Database from 'better-sqlite3';
import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DegradationReporter } from '../../../src/monitoring/DegradationReporter.js';
import type { FeedbackDrainStore } from '../../../src/feedback-factory/drain/FeedbackDrainStore.js';

type Module = typeof import('../../../src/feedback-factory/execute/ownFaults.js');
const HOUR = 3_600_000;
const FOREIGN = 'Quillonby asked for the blue folder';
const stackAt = (...frames: string[]) => ['Error', '    at DegradationReporter.report (file:///made/dist/monitoring/DegradationReporter.js:9:9)', ...frames.map((f) => `    at ${f}`)].join('\n');

describe('own faults on record', () => {
  let own: Module; let db: Database.Database; let now: number; let store: InstanceType<Module['OwnFaultStore']>;
  const seal = (label: string, text: string) => createHmac('sha256', 'made-up').update(`${label}:${text}`).digest('hex');
  const same = async () => ({ text: "function load() { report('Made.name'); }", unchanged: true });
  const root = () => new URL('../../../', import.meta.url).pathname;
  const see = (more: Partial<{ code: string | null; name: string; version: string; fn: string }> = {}) => store.record({
    stack: stackAt(`Made.${more.fn ?? 'load'} (file://${root()}dist/core/Made.js:4:2)`), code: more.code ?? null, name: more.name ?? 'Made.name', version: more.version ?? '1.2.3' });

  beforeEach(async () => {
    own = await import('../../../src/feedback-factory/execute/ownFaults.js');
    db = new Database(':memory:'); now = Date.UTC(2026, 2, 1, 8, 10);
    store = new own.OwnFaultStore({ sharedDatabase: () => db } as unknown as FeedbackDrainStore, seal, { clock: () => now });
  });
  afterEach(() => { DegradationReporter.getInstance().setOwnFaultSink?.(null); db.close(); });

  it('the place is the first named function of our own source, the reporters left out', () => {
    const place = (...frames: string[]) => own.placeOf(stackAt(...frames), '/made');
    expect(place('Store.save (file:///made/dist/core/Store.js:1:2)', 'run (file:///made/dist/a.js:1:2)')).toEqual({ file: 'src/core/Store.ts', fn: 'save' });
    expect(place('async Store.save [as write] (/made/src/core/Store.ts:1:2)')).toEqual({ file: 'src/core/Store.ts', fn: 'save' });
    expect(place('Object.report (file:///made/dist/core/momentumDegradationReporter.js:1:2)', 'new Store (file:///made/dist/core/Store.js:1:2)')).toEqual({ file: 'src/core/Store.ts', fn: 'Store' });
    // A part that was handed its reporter: the small function between them is only the messenger.
    expect(place('Object.reportDegradation (file:///made/dist/core/build.js:3:9)', 'Store.noteCloseFailure (file:///made/dist/core/Store.js:1:2)')).toEqual({ file: 'src/core/Store.ts', fn: 'noteCloseFailure' });
    expect(place('Store.report (file:///made/dist/core/Store.js:3:9)', 'Store.save (file:///made/dist/core/Store.js:1:2)')).toEqual({ file: 'src/core/Store.ts', fn: 'save' });
    expect(place('Object.reportDegradation (file:///made/dist/core/build.js:3:9)')).toBeNull();
    expect(place('file:///made/dist/core/Store.js:7:2', 'load (file:///made/dist/core/Store.js:1:2)')).toEqual({ file: 'src/core/Store.ts', fn: 'load' });
    expect(place('file:///made/dist/core/Store.js:7:2', 'load (file:///made/dist/core/Other.js:1:2)')).toBeNull();
    expect(place('load (file:///made/node_modules/x/dist/x.js:1:2)', 'go (file:///elsewhere/dist/x.js:1:2)', 'node:internal/timers:5:6')).toBeNull();
  });

  it('writes one line an hour for a place, and only codes from the fixed list', () => {
    expect([see({ code: 'SQLITE_BUSY' }), see({ code: 'SQLITE_BUSY' }), see({ code: 'E_QUILLONBY' }), see()]).toEqual([true, false, true, false]);
    now += HOUR;
    expect(see({ code: 'SQLITE_BUSY' })).toBe(true);
    expect(db.prepare('SELECT DISTINCT code FROM own_faults ORDER BY code').pluck().all()).toEqual(['SQLITE_BUSY', 'none']);
  });

  it('keeps no name in clear and spells it out only when the source file holds the same words', async () => {
    see({ name: FOREIGN }); now += HOUR; see({ name: FOREIGN });
    expect(JSON.stringify(db.prepare('SELECT * FROM own_faults').all())).not.toContain('Quillonby');
    expect((await store.survey(same)).ready[0].facts).toEqual({ file: 'src/core/Made.ts', fn: 'load', code: 'none', name: null, version: '1.2.3' });
    now += HOUR; see();
    expect((await store.survey(same)).ready[0].facts.name).toBe('Made.name');
  });

  it('may be taken after two different hours, across versions, within a day of the last sighting', async () => {
    see(); now += 10 * 60_000; see({ version: '1.2.4' });
    expect((await store.survey(same)).counts).toMatchObject({ seen: 1, ready: 0, onlyOneHour: 1 });
    now += HOUR; see({ version: '1.2.4' });
    expect((await store.survey(same)).ready).toHaveLength(1);
    now += 24 * HOUR;
    expect((await store.survey(same)).ready).toHaveLength(1);
    now += 1;
    expect((await store.survey(same)).counts).toMatchObject({ ready: 0, notInPastDay: 1 });
  });

  it('waits when the file has changed, cannot be compared, has no such function, or the version is unknown', async () => {
    see(); now += HOUR; see();
    const counts = async (against: Parameters<typeof store.survey>[0]) => (await store.survey(against)).counts;
    expect(await counts(async () => ({ text: 'function load() {}', unchanged: false }))).toMatchObject({ ready: 0, fileChanged: 1 });
    expect(await counts(async () => null)).toMatchObject({ ready: 0, notComparable: 1 });
    expect(await counts(async () => ({ text: 'function reload() {}', unchanged: true }))).toMatchObject({ ready: 0, notComparable: 1 });
    now += HOUR; see({ version: 'local build' });
    expect(await counts(same)).toMatchObject({ ready: 0, notComparable: 1 });
  });

  it('a line whose time, version or place was changed does not count', async () => {
    see(); now += HOUR; see();
    for (const change of ['at = at - 7200000', "version = '1.2.9'", "fn = 'other'", "sum = 'x'"]) {
      db.exec(`SAVEPOINT one; UPDATE own_faults SET ${change} WHERE at = ${now}`);
      expect((await store.survey(same)).counts, change).toMatchObject({ seen: 1, ready: 0, onlyOneHour: 1 });
      db.exec('ROLLBACK TO one; RELEASE one');
    }
    expect((await store.survey(same)).ready).toHaveLength(1);
    // The clock was set back: a line from later on is no sighting either.
    now -= 2 * HOUR;
    expect((await store.survey(same)).counts.seen).toBe(0);
  });

  it('frozen evidence belongs to one attempt and one item, and any change ends it', async () => {
    see(); now += HOUR; see();
    const [fault] = (await store.survey(same)).ready;
    const kept = store.freeze('a1', 'i1', fault);
    expect(store.frozen(kept, 'a1', 'i1')).toEqual(fault.facts);
    now += HOUR; see();
    expect(store.frozen(kept, 'a1', 'i1')).toEqual(fault.facts);
    expect([store.frozen(kept, 'a2', 'i1'), store.frozen(kept, 'a1', 'i2'), store.frozen(null, 'a1', 'i1'), store.frozen({ body: kept.body }, 'a1', 'i1'),
      store.frozen({ ...kept, body: kept.body.replace('load', 'lead') }, 'a1', 'i1'), store.frozen({ ...kept, body: kept.body.replace(/"at":\d/, '"at":9') }, 'a1', 'i1')]).toEqual([null, null, null, null, null, null]);
  });

  it('explains an empty list with counts and reasons only', async () => {
    expect(own.ownFaultSentence((await store.survey(same)).counts)).toBe('No fault of our own code is on record in the past 30 days.');
    see({ fn: 'save' }); see();
    now += HOUR; see();
    expect(own.ownFaultSentence((await store.survey(same)).counts)).toBe('2 on record: 1 may be taken; 1 seen in one hour only.');
    expect(own.ownFaultSentence((await store.survey(async () => null)).counts)).toBe('2 on record: 1 seen in one hour only; 1 could not be compared with main.');
  });

  it('what waits for a person or for the attempt in work is counted apart and not compared', async () => {
    see(); now += HOUR; see();
    let compared = 0;
    const count = async (why: 'forPerson' | 'inWork') => (await store.survey(async () => { compared++; return null; }, () => why)).counts;
    expect(own.ownFaultSentence(await count('forPerson'))).toBe('1 on record: 1 left to a person (held, paused or closed).');
    expect(own.ownFaultSentence(await count('inWork'))).toBe('1 on record: 1 behind the one in work or waiting for its release.');
    expect(compared).toBe(0);
  });

  it('the reporter hands over the call stack, the code and the name, and never the text; internal events are left out', () => {
    const reporter = DegradationReporter.getInstance();
    const got: Array<Record<string, unknown>> = [];
    reporter.setOwnFaultSink((fault) => { got.push({ ...fault }); throw new Error('the sink fails'); });
    const event = { feature: 'Made.name', primary: FOREIGN, fallback: FOREIGN, reason: `SQLITE_BUSY ${FOREIGN}`, impact: FOREIGN };
    reporter.report(event);
    reporter.report({ ...event, internalOnly: true });
    reporter.noteInMemory(event);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ code: 'SQLITE_BUSY', name: 'Made.name' });
    expect(Object.keys(got[0]).sort()).toEqual(['code', 'name', 'stack', 'version']);
    expect(JSON.stringify(got)).not.toContain('Quillonby');
  });
});
