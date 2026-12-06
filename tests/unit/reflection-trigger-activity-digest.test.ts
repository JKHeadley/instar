// safe-fs-allow: test file — SafeFsExecutor removes only the per-test tmpdir.
/**
 * The reflection-trigger activity digest is RUN here, not string-matched.
 *
 * Two silent failures motivated this: a machine without `jq` produced an empty
 * digest, and the getDefaultJobs() copy lost its backslashes inside a JS template
 * literal, so its jq program did not compile even where jq was installed. Both read
 * as "nothing happened". These tests execute both shipped copies with no jq on PATH.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getDefaultJobs } from '../../src/commands/init.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const TEMPLATE = path.resolve(__dirname, '../../src/scaffold/templates/jobs/instar/reflection-trigger.md');
type Job = { slug: string; execute: { value: string } };
const canonical = (getDefaultJobs(4042) as Job[]).find(j => j.slug === 'reflection-trigger')!.execute.value;
const digest = (body: string) =>
  body.slice(body.indexOf('echo "=== RECENT ACTIVITY'), body.indexOf('echo "=== YOUR TASK'));

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'reflection-digest-test.cleanup' });
});

function run(body: string, log: string | null, tools = ['tail', 'python3']): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reflection-digest-'));
  dirs.push(dir);
  for (const tool of tools) {
    const real = tool === 'python3'
      ? execFileSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).trim()
      : execFileSync('/bin/sh', ['-c', `command -v ${tool}`], { encoding: 'utf8' }).trim();
    fs.symlinkSync(real, path.join(dir, tool));
  }
  const file = path.join(dir, 'activity.jsonl');
  if (log !== null) fs.writeFileSync(file, log);
  return spawnSync('/bin/bash', ['-c', digest(body)], {
    env: { PATH: dir, RECENT_LOGS: file }, encoding: 'utf8',
  }).stdout;
}

describe.each([
  ['getDefaultJobs() (canonical)', canonical],
  ['shipped markdown template', fs.readFileSync(TEMPLATE, 'utf8')],
])('reflection-trigger activity digest — %s', (_name, body) => {
  it('extracts activity with no jq on PATH, and survives malformed lines', () => {
    const out = run(body, [
      '{"timestamp":"T1","type":"session_complete","summary":"did é it"}',
      'not json', '[1]', '"str"',
      '{"timestamp":"T2","type":"job_triggered","summary":"noise"}',
      '{"timestamp":"T3","type":"job_x","metadata":{"slug":"my-slug"}}',
    ].join('\n') + '\n');
    expect(out).toContain('T1 [session_complete] did é it');
    expect(out).toContain('T3 [job_x] my-slug');
    expect(out).not.toContain('T2 [job_triggered]');
    expect(out).toContain('1 job_triggered');
    expect(out).not.toContain('WARNING');
  });

  it('warns instead of looking quiet when no event can be read', () => {
    expect(run(body, 'garbage\n')).toContain('WARNING');
    expect(run(body, null)).toContain('WARNING');
  });

  it('warns when the extractor itself is missing', () => {
    expect(run(body, '{"type":"x"}\n', ['tail'])).toContain('WARNING');
  });
});

it('both copies ship the same digest', () => {
  const template = fs.readFileSync(TEMPLATE, 'utf8');
  expect(digest(canonical)).toBe(digest(template));
});
