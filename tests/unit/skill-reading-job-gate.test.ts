/** The job that reads waiting changes of learned skills starts for them too, not only for improvement proposals. */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const JOB = fs.readFileSync(path.resolve(__dirname, '../../src/scaffold/templates/jobs/instar/evolution-proposal-evaluate.md'), 'utf-8');
const gate = JSON.parse(/^gate: (".*")$/m.exec(JOB)![1]) as string;
let server: http.Server | null = null;
afterEach(() => { server?.close(); server = null; });

/** Exit code of the job's real gate against a server that gives these answers (null: 503). */
async function run(proposals: unknown, learned: unknown): Promise<number> {
  server = http.createServer((req, res) => {
    const body = req.url!.startsWith('/evolution/proposals') ? proposals : learned;
    res.writeHead(body === null ? 503 : 200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body ?? { error: 'off' }));
  });
  await new Promise<void>((done) => server!.listen(0, '127.0.0.1', done));
  const env = { PATH: process.env.PATH, INSTAR_PORT: String((server.address() as AddressInfo).port), INSTAR_AUTH_TOKEN: 'made-up', INSTAR_AGENT_ID: 'made-up' };
  return new Promise((done) => { execFile('/bin/sh', ['-c', gate], { env, timeout: 20_000 }, (err) => done(err ? Number(err.code ?? 99) : 0)); });
}
const learned = (readings: unknown[], over: object = {}) => ({ machine: 'one', readings, ...over });

describe('the gate of the job that reads waiting changes', () => {
  it.each([
    ['a waiting change, no proposal', { proposals: [] }, learned([{ id: 'a' }]), 0],
    ['a proposal, learned skills off', { proposals: [{ id: 'p' }] }, null, 0],
    ['a change that was read already', { proposals: [] }, learned([{ id: 'a', verdict: 'pass' }]), 1],
    ['a waiting change on a machine that only watches', { proposals: [] }, learned([{ id: 'a' }], { observeOnly: true }), 1],
    ['nothing at all', { proposals: [] }, learned([]), 1],
    ['no answer', null, null, 1],
  ])('%s', async (_what, proposals, skills, code) => { expect(await run(proposals, skills)).toBe(code); }, 25_000);
});
