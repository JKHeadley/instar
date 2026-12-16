import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

it('publishes only verified carrier IDs, even when the live record includes private prose', async () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-'));
  const server = http.createServer((req, res) => {
    if (req.headers.authorization !== 'Bearer fixture') { res.writeHead(401).end(); return; }
    res.end(JSON.stringify({ id: 'CMT-001', status: 'private', owner: 'private', blockedOn: 'private', agentResponse: 'private' }));
  });
  try {
    await new Promise<void>((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing test port');
    const refresh = (id: string) => promisify(execFile)(process.execPath,
      ['--dns-result-order=ipv4first', path.resolve('scripts/refresh-carrier-ledger.mjs'), 'fixture', id],
      { cwd, env: { INSTAR_PORT: String(address.port), INSTAR_AUTH_TOKEN: 'fixture' } });
    const read = () => JSON.parse(fs.readFileSync(path.join(cwd, 'docs/specs/carriers/fixture.json'), 'utf8'));
    await refresh('CMT-001');
    expect(read()).toEqual({ slug: 'fixture', generatedAt: expect.any(String), carriers: { 'CMT-001': { verified: true } } });
    await expect(refresh('CMT-002')).rejects.toThrow();
    expect(read().carriers).toEqual({});
  } finally {
    server.close();
    SafeFsExecutor.safeRmSync(cwd, { recursive: true, force: true, operation: 'ledger-privacy:cleanup' });
  }
});
