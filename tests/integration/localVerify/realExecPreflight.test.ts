import { spawn } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const seamUrl = new URL('../../../dist/localVerify/orchestratorSeams.js', import.meta.url).href;

/** The service launches runVerifyMain as a detached process-group leader. */
function inVerifierGroup(childCode: string, deadlineMs = 5000): Promise<{ status: number | null; output: string }> {
  const script = `import { realExec } from ${JSON.stringify(seamUrl)}; const r = await realExec(process.execPath, ['-e', ${JSON.stringify(childCode)}], { cwd: process.cwd(), env: process.env, deadlineMs: ${deadlineMs}, isolatedGroup: true }); console.log('RESULT:' + JSON.stringify(r));`;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', script], { detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (d) => { output += d.toString(); });
    child.stderr.on('data', (d) => { output += d.toString(); });
    const timer = setTimeout(() => { if (child.pid) { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* group already gone */ } } reject(new Error(output || 'preflight group test timed out')); }, 20_000);
    child.on('close', (status) => { clearTimeout(timer); resolve({ status, output }); });
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
  });
}

/**
 * Why a run was not confirmed quiet, named in the assertion message so a failure says which read
 * failed (the M5 lost two full runs in this file, in different cases; the descendant case gave no reason).
 */
function reasonOf(result: { groupReadDeadlineKilled?: unknown; groupReadUnknown?: unknown }): string {
  const why = result.groupReadDeadlineKilled ? 'group read timed out'
    : result.groupReadUnknown ? 'group unreadable' : 'check for a surviving group member';
  return `${why}; result ${JSON.stringify(result)}`;
}

describe('real preflight process-group cleanup', () => {
  it('confirms a normal targeted process leaves no worker behind', async () => {
    const r = await inVerifierGroup('process.stdout.write("ok")');
    expect(r.status).toBe(0);
    const result = JSON.parse(r.output.split('RESULT:')[1]);
    expect(result, reasonOf(result)).toMatchObject({ status: 0, quiescent: true });
  }, 20_000);

  it('kills a detached-stdio descendant before confirming quiescence', async () => {
    const childCode = 'const {spawn}=require("node:child_process");spawn(process.execPath,["-e","setInterval(()=>{},1000)"],{stdio:"ignore"}).unref();';
    const r = await inVerifierGroup(childCode);
    expect(r.status).toBe(0);
    const result = JSON.parse(r.output.split('RESULT:')[1]);
    expect(result, reasonOf(result)).toMatchObject({ status: 0, quiescent: true });
  }, 20_000);

  it('waits for a timed-out process that ignores TERM to be killed before reporting quiescence', async () => {
    const r = await inVerifierGroup('process.on("SIGTERM",()=>{});setInterval(()=>{},1000)', 500);
    expect(r.status).toBe(0);
    const result = JSON.parse(r.output.split('RESULT:')[1]);
    expect(result, reasonOf(result)).toMatchObject({ deadlineKilled: true, quiescent: true });
  }, 25_000);
});
