// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { FirstHeadObservations } from '../../../src/localVerify/firstHeadObservation.js';

const sha = (c: string) => c.repeat(40);
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'firstHeadObservation.test.ts' }); });

function store() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'first-head-'));
  dirs.push(dir);
  const events: Array<Record<string, unknown>> = [];
  return { dir, events, obs: new FirstHeadObservations(dir, (e) => events.push(e)) };
}

describe('FirstHeadObservations storage failure', () => {
  it.each([
    ['unparseable', '{not json'],
    ['not an object', '[1]'],
    ['an invalid stored time', JSON.stringify({ [sha('a')]: -5 })],
  ])('audits %s storage, returns no time and leaves the file as it was', (_label, content) => {
    const { dir, events, obs } = store();
    const file = path.join(dir, '7.json');
    fs.writeFileSync(file, content);
    expect(obs.observe(7, sha('a'), 1_000)).toBeUndefined();
    expect(events).toEqual([expect.objectContaining({ event: 'head-observation-unavailable', pr: 7, headSha: sha('a') })]);
    expect(fs.readFileSync(file, 'utf8')).toBe(content);
  });

  it('audits a storage path that cannot be read and does not cache the failure', () => {
    const { dir, events, obs } = store();
    fs.mkdirSync(path.join(dir, '7.json'));
    expect(obs.observe(7, sha('a'), 1_000)).toBeUndefined();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ event: 'head-observation-unavailable', pr: 7 });
    SafeFsExecutor.safeRmSync(path.join(dir, '7.json'), { recursive: true, force: true, operation: 'firstHeadObservation.test.ts' });
    expect(obs.observe(7, sha('a'), 2_000)).toBe(2_000);
    expect(JSON.parse(fs.readFileSync(path.join(dir, '7.json'), 'utf8'))).toEqual({ [sha('a')]: 2_000 });
    expect(events).toHaveLength(1);
  });
});
