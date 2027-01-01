import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { writeStandInScript } from '../helpers/standInScript.js';

// The Windows package job starts a real companion and asks it once through the shipped PowerShell hop.
// Here the same script runs against a stand-in for PowerShell that gives the answers below in turn.
const ROOT = path.resolve(import.meta.dirname, '../..');
const homes: string[] = [];
afterEach(() => {
  for (const dir of homes.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/windows-desktop-smoke-probe.test.ts' });
});

const failed = (phase: string) => JSON.stringify({ status: 503, type: 'application/json', body: '', error: phase });
const good = JSON.stringify({ status: 200, type: 'application/json',
  body: Buffer.from(JSON.stringify({ screenPermission: true, sessionActive: false })).toString('base64') });

const forbidden = JSON.stringify({ status: 403, type: 'application/json', body: '' });
// Each look at the clock is six seconds after the one before, as if PowerShell had taken that long to start.
const SLOW_START = ['--import', 'data:text/javascript,let t=1e12;Date.now=()=>(t+=6000)'];
// The clock stands still: the attempt took no time, also on a busy computer.
const QUICK_START = ['--import', 'data:text/javascript,Date.now=()=>1e12'];

function probe(answers: string[], nodeArgs: string[] = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'windows-smoke-'));
  homes.push(dir);
  answers.forEach((answer, i) => fs.writeFileSync(path.join(dir, `answer-${i + 1}`), answer));
  fs.writeFileSync(path.join(dir, 'secret'), Buffer.alloc(32, 7));
  writeStandInScript(path.join(dir, 'powershell.exe'), `#!/bin/sh
cat >> "${dir}/asked"
n=$(wc -l < "${dir}/asked" | tr -d ' ')
cat "${dir}/answer-$n"
`);
  const run = spawnSync(process.execPath, [...nodeArgs, 'tests/e2e/windows-desktop-local-transport-smoke.mjs'], {
    cwd: ROOT, encoding: 'utf8',
    env: { ...process.env, PATH: `${dir}${path.delimiter}${process.env.PATH}`,
      INSTAR_DESKTOP_TEST_PORT: '45001', INSTAR_DESKTOP_TEST_SECRET: path.join(dir, 'secret') },
  });
  const asked = fs.readFileSync(path.join(dir, 'asked'), 'utf8').trim().split('\n').map(line => JSON.parse(line) as { nonce: string });
  return { status: run.status, output: run.stdout + run.stderr, asked };
}

describe('the Windows package job asks its companion', () => {
  it('asks again, freshly signed, when the companion does not listen yet or answers too late', () => {
    const run = probe([failed('request'), failed('response'), good]);
    expect(run.output).toContain('signed companion probe passed');
    expect(run.status).toBe(0);
    expect(new Set(run.asked.map(a => a.nonce)).size).toBe(3);
  });

  it('fails after five tries, and at once on an answer that stays', () => {
    const late = probe(Array.from({ length: 6 }, () => failed('response')));
    expect(late.status).toBe(1);
    expect(late.output).toContain('phase=response');
    expect(late.asked).toHaveLength(5);
    const wrong = probe([failed('address'), good]);
    expect(wrong.status).toBe(1);
    expect(wrong.asked).toHaveLength(1);
  });

  it('asks again when a slow start made the signature too old, and fails at once after a quick refusal', () => {
    const slow = probe([forbidden, good], SLOW_START);
    expect(slow.output).toContain('signed companion probe passed');
    expect(new Set(slow.asked.map(a => a.nonce)).size).toBe(2);
    const always = probe(Array.from({ length: 6 }, () => forbidden), SLOW_START);
    expect(always.output).toContain('status=403');
    expect(always.asked).toHaveLength(5);
    const refused = probe([forbidden, good], QUICK_START);
    expect(refused.output).toContain('status=403');
    expect(refused.asked).toHaveLength(1);
  });

  it('names the reason when the PowerShell process itself fails', () => {
    const run = probe([]); // no answer prepared: the stand-in ends with an error of its own
    expect(run.status).toBe(1);
    expect(run.output).toMatch(/transport process failed \(exit 1\): .*answer-1/);
    expect(run.asked).toHaveLength(1);
  });

  it('lets Windows name the free port, and says on a failure whether the companion still runs', () => {
    const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/ci.yml'), 'utf8');
    const step = workflow.slice(workflow.indexOf('- name: Verify Windows-local signed update handoff'));
    expect(step).toContain('TcpListener([System.Net.IPAddress]::Loopback, 0)');
    expect(step).toContain('$port = $free.LocalEndpoint.Port');
    expect(workflow).not.toContain('Get-Random');
    expect(step).toContain('transport probe failed ($state)');
  });
});
