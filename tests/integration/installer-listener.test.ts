import { expect, it } from 'vitest';
import http from 'node:http';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { installedServerHealthy } from '../../src/commands/install.js';

it('rejects a healthy stranger, stale local records and the previous boot without sending a credential', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'setup-listener-'));
  const state = path.join(dir, 'state');
  fs.mkdirSync(state);
  const readyAt = new Date().toISOString();
  const startedAt = new Date(Date.parse(readyAt) - 2000).toISOString();
  let credential = false;
  const neighbor = http.createServer((req, res) => {
    credential ||= !!req.headers.authorization;
    res.end(JSON.stringify({ status: 'ok', bootReadiness: { state: 'ready', readyAt, startedAt, elapsedMs: 2000 } }));
  });
  await new Promise<void>((ok, fail) => neighbor.once('error', fail).listen(0, '127.0.0.1', ok));
  try {
    const port = (neighbor.address() as import('node:net').AddressInfo).port;
    const row = { v: 1, readyAt, bootMs: 2000 };
    const write = (diff: object) => fs.writeFileSync(path.join(state, 'boot-readiness.json'), JSON.stringify({ ...row, ...diff }));
    expect(await installedServerHealthy(port, dir)).toBe(false);
    for (const bad of [{ readyAt: startedAt }, { bootMs: 1 }]) {
      write(bad);
      expect(await installedServerHealthy(port, dir)).toBe(false);
    }
    // The original v1 record has no process number or port.
    write({});
    expect(await installedServerHealthy(port, dir)).toBe(true);
    expect(await installedServerHealthy(port, dir, readyAt)).toBe(false);
    expect(await installedServerHealthy(port, dir, startedAt)).toBe(true);
    expect(credential).toBe(false);
  } finally {
    await new Promise<void>(ok => neighbor.close(() => ok()));
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test:installer-listener' });
  }
});
