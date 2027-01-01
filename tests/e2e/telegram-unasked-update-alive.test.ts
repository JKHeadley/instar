/**
 * S2251 — alive for a session: the shipped reply script, a listening server with the real routes, runtime and
 * store. The script answers WAITS (exit 0), replaces, withdraws, and says when it is too late.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { compileOriginWorker, temporaryState } from '../helpers/telegramOriginStore.js';
import { MIN, unaskedHarness } from '../helpers/unaskedUpdate.js';

let worker: URL;
const open: Array<() => Promise<void>> = [];
beforeAll(async () => { worker = await compileOriginWorker('retry-clock'); });
afterEach(async () => { for (const close of open.splice(0).reverse()) await close(); vi.unstubAllGlobals(); });

describe('the reply script and an update nobody asked for', () => {
  it('answers WAITS with a number, replaces, withdraws, and says when it is too late', async () => {
    const h = await unaskedHarness(worker); open.push(h.close);
    const server = h.current().app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    open.push(async () => { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); });
    const home = temporaryState();
    fs.mkdirSync(path.join(home, '.instar'));
    fs.writeFileSync(path.join(home, '.instar/config.json'), JSON.stringify({ port: (server.address() as AddressInfo).port, projectName: 'echo' }));
    const run = (...args: string[]) => new Promise<{ status: number | null; out: string }>((resolve, reject) => {
      const child = spawn('bash', [path.resolve('src/templates/scripts/telegram-reply.sh'), ...args], { cwd: home,
        env: { PATH: process.env.PATH, HOME: home, INSTAR_AUTH_TOKEN: 'agent-test', INSTAR_ORIGIN_TOKEN: h.current().sessionToken } });
      let out = '';
      child.stdout.on('data', data => { out += String(data); }); child.stderr.on('data', data => { out += String(data); });
      child.on('error', reject); child.on('close', status => resolve({ status, out }));
    });
    const number = (out: string) => /\(number ([^)]+)\)/.exec(out)?.[1] ?? 'none';

    const first = await run('42', 'Lamp one.');
    expect(first.out).toMatch(/WAITS: goes out by itself at \d\d:\d\d\. Do not send it again\./);
    expect(first.status).toBe(0);
    const second = await run('--replace', number(first.out), '42', 'Lamp two.');
    expect(second.out).toContain('WAITS'); expect(second.status).toBe(0);
    expect(await run('--withdraw', number(second.out))).toMatchObject({ status: 0, out: expect.stringContaining('WITHDRAWN') });

    const third = await run('42', 'Lamp three.');
    h.clock.advance(11 * MIN); await h.tick();
    expect(h.sent).toEqual(['Lamp three.']);
    expect(await run('--withdraw', number(third.out))).toMatchObject({ status: 1, out: expect.stringContaining('TOO LATE: nothing was changed. The update was sent.') });
    expect(await run('--replace', number(third.out), '42', 'Lamp four.')).toMatchObject({ status: 1, out: expect.stringContaining('this text was NOT sent') });
    expect(h.sent).toEqual(['Lamp three.']);
  }, 60_000);
});
