import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { load } from 'js-yaml';
// @ts-expect-error plain script without types
import { check, decide, newer, pacific } from '../../scripts/promote-latest.mjs';

const sha = (c: string) => c.repeat(40);
const bytes = (c: string) => Buffer.from(c.repeat(64));
const build = (c: string) => ({ gitHead: sha(c), dist: { integrity: `sha512-${bytes(c).toString('base64')}` } });
const registry = () => ({
  'dist-tags': { latest: '1.3.10', fleet: '1.3.12' },
  versions: { '1.3.9': build('9'), '1.3.10': build('a'), '1.3.11': build('b'), '1.3.12': build('c') } as Record<string, any>,
});
const statement = (c = 'b') => ({
  subject: [{ digest: { sha512: bytes(c).toString('hex') } }],
  predicate: { buildDefinition: { externalParameters: { workflow: {
    repository: 'https://github.com/JKHeadley/instar', path: '.github/workflows/publish.yml', ref: 'refs/heads/main',
  } } } },
});
const ask = (o: object = {}) => decide({ version: '1.3.11', day: '2026-12-30', registry: registry(), statement: statement(), moves: [], ...o });

describe('may "latest" move?', () => {
  it('moves forward once and uses up the day', () => {
    expect(ask()).toBe('2026-12-30');
    expect(ask({ moves: [{ name: '2026-12-29', version: '1.3.10' }] })).toBe('2026-12-30');
    expect(() => ask({ moves: [{ name: '2026-12-30', version: '1.3.10' }] })).toThrow('already moved today');
  });

  it.each(['latest', '^1.3.11', '1.3', '1.3.11-dev.1', '01.3.11', '1.3.11 ', '', '*'])('refuses "%s" as a version', (version) => {
    expect(() => ask({ version })).toThrow('not one exact published version');
  });

  it('never goes back, stays, or takes a version that is missing or withdrawn', () => {
    expect(() => ask({ version: '1.3.9' })).toThrow('not newer');
    expect(() => ask({ version: '1.3.10' })).toThrow('not newer');
    expect(() => ask({ version: '1.3.99' })).toThrow('is not published');
    const gone = registry();
    gone.versions['1.3.11'].deprecated = 'use another';
    expect(() => ask({ registry: gone })).toThrow('deprecated');
    expect(newer('1.3.100', '1.3.99')).toBe(true);
    expect(newer('1.4.0', '1.3.9999')).toBe(true);
  });

  it('undoes the newest move, also on the same day, and nothing older', () => {
    const now = registry();
    now['dist-tags'].latest = '1.3.11';
    const back = (o: object = {}) => ask({ back: true, version: '1.3.10', statement: statement('a'), registry: now,
      moves: [{ name: '2026-12-29', version: '1.3.9' }, { name: '2026-12-30', version: '1.3.11', from: '1.3.10' }], ...o });
    expect(back()).toBe('2026-12-30-back');
    expect(back({ day: '2027-01-02' })).toBe('2027-01-02-back');
    expect(() => back({ version: '1.3.9', statement: statement('9') })).toThrow('before the newest move');
    expect(() => back({ version: '1.3.12', statement: statement('c') })).toThrow('before the newest move');
    expect(() => back({ moves: [] })).toThrow('before the newest move');
    expect(() => back({ moves: [{ name: '2026-12-30', version: '1.3.11' }] })).toThrow('before the newest move');
    expect(() => back({ moves: [{ name: '2026-12-30', version: '1.3.12', from: '1.3.10' }] })).toThrow('settled first');
    expect(() => back({ statement: null })).toThrow('no statement');
    // After it: no second step back, nothing forward that day, forward again the next day.
    const undone = [{ name: '2026-12-30', version: '1.3.11' }, { name: '2026-12-30-back', version: '1.3.10' }];
    expect(() => ask({ back: true, version: '1.3.9', statement: statement('9'), moves: undone })).toThrow('before the newest move');
    expect(() => ask({ moves: undone })).toThrow('already moved today');
    expect(ask({ day: '2026-12-31', moves: undone })).toBe('2026-12-31');
  });

  it('wants the statement of our own release workflow about exactly this build', () => {
    expect(() => ask({ statement: null })).toThrow('no statement');
    expect(() => ask({ statement: statement('c') })).toThrow('no statement');
    const other = statement();
    other.predicate.buildDefinition.externalParameters.workflow.path = '.github/workflows/other.yml';
    expect(() => ask({ statement: other })).toThrow('no statement');
  });

  it('stands still after an uncertain move until it is settled', () => {
    // The day before, the tag for 1.3.11 was made and the run died: npm still says 1.3.10.
    const died = [{ name: '2026-12-29', version: '1.3.11' }];
    expect(() => ask({ version: '1.3.12', statement: statement('c'), moves: died })).toThrow('settled first');
    expect(() => ask({ moves: died })).toThrow('settled first');
    // Settled by finishing the write: npm says 1.3.11 now.
    const done = registry();
    done['dist-tags'].latest = '1.3.11';
    expect(ask({ version: '1.3.12', statement: statement('c'), registry: done, moves: died })).toBe('2026-12-30');
    expect(() => ask({ moves: null })).toThrow('could not be read');
  });

  it('counts for the day the run began, however slowly the answers come', async () => {
    let clock = Date.parse('2026-12-31T07:59:58Z');
    const payload = Buffer.from(JSON.stringify(statement())).toString('base64');
    const read = async (url: string) => {
      clock += 5_000;
      if (url.includes('/attestations/')) return { attestations: [{ predicateType: 'https://slsa.dev/provenance/v1', bundle: { dsseEnvelope: { payload } } }] };
      if (url.includes('/matching-refs/')) return [{ ref: 'refs/tags/latest-moved/2026-12-30', object: { sha: sha('d') } }];
      if (url.includes('/git/tags/')) return { message: '1.3.10\n' };
      return registry();
    };
    await expect(check('1.3.11', { now: () => clock, read })).rejects.toThrow('already moved today (2026-12-30)');
    expect(pacific(clock)).toBe('2026-12-31');
    await expect(check('1.3.11', { now: () => clock, read })).resolves.toBe('name=latest-moved/2026-12-31\ntext=1.3.11 from 1.3.10');
  });

  it('counts the day in California, also in summer', () => {
    expect(pacific(Date.parse('2026-12-31T07:59:59Z'))).toBe('2026-12-30');
    expect(pacific(Date.parse('2026-12-31T08:00:00Z'))).toBe('2026-12-31');
    expect(pacific(Date.parse('2026-07-01T06:59:59Z'))).toBe('2026-06-30');
    expect(pacific(Date.parse('2026-07-01T07:00:00Z'))).toBe('2026-07-01');
  });
});

describe('the workflow', () => {
  const text = fs.readFileSync(path.join(__dirname, '../../.github/workflows/promote-latest.yml'), 'utf8');
  const flow = load(text) as any;
  const steps = flow.jobs.promote.steps as any[];
  const at = (part: string) => steps.findIndex((s) => String(s.run ?? '').includes(part));

  it('starts only by hand, from main, by the release account, and never as a repeat', () => {
    expect(Object.keys(flow.on ?? flow[true as any])).toEqual(['workflow_dispatch']);
    for (const part of ["github.ref == 'refs/heads/main'", 'github.ref_protected', "github.actor == 'EchoOfDawn'", 'github.run_attempt == 1']) {
      expect(flow.jobs.promote.if).toContain(part);
    }
    expect(flow.concurrency['cancel-in-progress']).toBe(false);
  });

  it('checks first, then uses up the day, then writes once, with the npm key in that step alone', () => {
    const order = [at(' check '), at('npm audit signatures'), at('git/refs'), at('npm dist-tag add'), at('readback')];
    expect(order.every((n, i) => n >= 0 && (i === 0 || n > order[i - 1]))).toBe(true);
    expect(steps.filter((s) => JSON.stringify(s).includes('secrets.'))).toEqual([steps[order[3]]]);
    expect(text).not.toMatch(/npm publish|npm unpublish/);
  });
});
