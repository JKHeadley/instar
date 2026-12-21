import { expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { HostSpawnSemaphore } from '../../src/core/hostSpawnSemaphore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { waitFor } from '../helpers/setup.js';

// Use the current loader for source runs, otherwise the project's compiled worker.
async function withPeer(count: number | 'boot', test: (file: string, stop: () => Promise<void>) => Promise<void>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'machine-cap-'));
  const file = count === 'boot' ? path.join(dir, '.instar', 'host-spawn-holders.json') : path.join(dir, 'holders.json');
  const loader = process.execArgv.indexOf('--import');
  const args = loader < 0 ? [] : process.execArgv.slice(loader, loader + 2);
  const module = loader < 0 ? './dist/core/hostSpawnSemaphore.js' : './src/core/hostSpawnSemaphore.ts';
  const child = spawn(process.execPath, [...args, '--input-type=module', '-e', `
    import { HostSpawnSemaphore, configureHostSpawnSemaphore } from '${module}';
    import os from 'node:os';
    if (${count === 'boot'}) {
      os.totalmem = () => 32 * 2 ** 30;
      delete process.env.INSTAR_HOST_SPAWN_MAX;
      configureHostSpawnSemaphore({ maxConcurrent: 14 });
    } else {
      const sem = new HostSpawnSemaphore({ holdersPath: process.argv[1], cap: 14,
        totalMemBytes: 32 * 2 ** 30, isPathHostLocal: () => true });
      for (let i = 0; i < ${Number(count)}; i++) if (!sem.acquire('peer-' + i)) throw Error('unexpected refusal');
      if (!${Number(count)}) { sem.acquire('temporary'); sem.release('temporary'); }
    }
    process.send('ready');
    process.on('disconnect', () => process.exit());
  `, file], {
    env: { ...process.env, HOME: dir, INSTAR_HOST_SPAWN_HOLDERS_PATH: file },
    stdio: ['ignore', 'ignore', 'inherit', 'ipc'], timeout: 60_000 });
  const exited = once(child, 'exit');
  const stop = async () => {
    if (child.connected) child.disconnect();
    await exited;
  };
  try {
    const ready = await Promise.race([once(child, 'message'), exited]);
    expect(ready[0]).toBe('ready');
    await test(file, stop);
  } finally {
    await stop();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'machine-cap fixture' });
  }
}

function local(holdersPath: string, now = Date.now, gib = 32) {
  return new HostSpawnSemaphore({ holdersPath, cap: 8, now, isPathHostLocal: () => true,
    totalMemBytes: gib * 2 ** 30 });
}

it('admits exactly two more beside twelve, then drops the dead peer and its limit', async () => {
  await withPeer(12, async (file, stop) => {
    const sem = local(file);
    expect(sem.acquire('13')).toBe(true);
    expect(sem.acquire('14')).toBe(true);
    expect(sem.acquire('15')).toBe(false);
    await stop();
    expect(sem.peek()).toEqual({ cap: 8, liveHolders: 2 });
    expect(sem.status().liveHolders).toBe(2);
  });
});

it('counts an absent list as empty and keeps an idle peer visible across a v1 rewrite', async () => {
  await withPeer(0, async file => {
    const sem = local(file);
    fs.renameSync(file, file + '.previous');
    expect(sem.acquire('first')).toBe(true);
    const holders = JSON.parse(fs.readFileSync(file, 'utf8')).holders;
    expect(holders.length).toBe(1);
    holders.push({ id: 'old', pid: process.pid, hostname: os.hostname(), heartbeat: Date.now() });
    fs.writeFileSync(file, JSON.stringify({ version: 1, holders }));
    expect(sem.peek()).toEqual({ cap: 14, liveHolders: 2 });
    expect(sem.getCap()).toBe(14);
  });
});

it('bounds even a larger live request by physical memory', async () => {
  await withPeer(0, async file => {
    const sem = local(file, Date.now, 4);
    expect(sem.status().cap).toBe(5);
    for (let i = 0; i < 5; i++) expect(sem.acquire(String(i))).toBe(true);
    expect(sem.acquire('six')).toBe(false);
  });
});

it('preserves damage, recounts live peers and honors one shared deadline across old writes', async () => {
  await withPeer(12, async file => {
    let now = Date.now();
    const sem = local(file, () => now);
    fs.writeFileSync(file, '{broken');
    expect(sem.acquire('early')).toBe(false);
    const saved = fs.readdirSync(path.dirname(file)).find(name => name.startsWith('holders.json.damaged-'));
    expect(fs.readFileSync(path.join(path.dirname(file), saved!), 'utf8')).toBe('{broken');
    const holders = JSON.parse(fs.readFileSync(file, 'utf8')).holders;
    fs.writeFileSync(file, JSON.stringify({ version: 1, holders }));
    now += 4999;
    expect(local(file, () => now).acquire('still early')).toBe(false);
    await waitFor(() => sem.peek().liveHolders === 12, 10_000);
    now++;
    expect(sem.acquire('after')).toBe(true);
  });
});

it('publishes a configured limit at boot before any acquisition', async () => {
  await withPeer('boot', async file => {
    expect(fs.existsSync(file)).toBe(false);
    expect(local(file).getCap()).toBe(14);
  });
});

it('refuses a malformed row without silently dropping the rest of a v1 list', async () => {
  await withPeer(0, async file => {
    fs.writeFileSync(file, JSON.stringify({ version: 1, holders: [null] }));
    const sem = local(file);
    expect(sem.acquire('early')).toBe(false);
    expect(sem.status().cap).toBe(14);
  });
});

it('never restores a grant that a later instance of this process released, and declares the later limit', async () => {
  await withPeer(0, async file => {
    const first = local(file);
    expect(first.acquire('mine')).toBe(true);
    const later = new HostSpawnSemaphore({ holdersPath: file, cap: 11, isPathHostLocal: () => true, totalMemBytes: 32 * 2 ** 30 });
    later.release('mine');
    first.heartbeat('mine');
    expect(JSON.parse(fs.readFileSync(file + '.machine', 'utf8')).caps[process.pid]).toBe(11);
    fs.writeFileSync(file, '{broken');
    // The older reference recounts what this process holds: nothing.
    expect(first.acquire('early')).toBe(false);
    expect(later.peek().liveHolders).toBe(0);
  });
});

it('keeps refusing until owners have recounted when the companion file is damaged too', async () => {
  await withPeer(12, async file => {
    const sem = local(file);
    fs.writeFileSync(file, '{broken');
    expect(sem.acquire('early')).toBe(false);
    fs.writeFileSync(file + '.machine', '{broken');
    expect(sem.acquire('still early')).toBe(false);
    await waitFor(() => sem.peek().liveHolders === 12, 10_000);
  });
});

it('declares at once past a lock left by a dead process, and never waits for a live one', async () => {
  await withPeer(0, async file => {
    const sem = local(file);
    const declared = () => JSON.parse(fs.readFileSync(file + '.machine', 'utf8')).caps[process.pid];
    fs.writeFileSync(file + '.lock', JSON.stringify({ pid: process.pid, at: Date.now() }));
    sem.declare();
    expect(declared()).toBe(undefined);
    fs.writeFileSync(file + '.lock', JSON.stringify({ pid: spawnSync('/usr/bin/true').pid, at: Date.now() }));
    sem.declare();
    expect(declared()).toBe(8);
  });
});

it.each([[14, 8], [8, 14]])('an older reference follows a limit changed from %i to %i', async (before, after) => {
  await withPeer('boot', async (file, stop) => {
    await stop();
    const make = (cap: number) => new HostSpawnSemaphore({ holdersPath: file, cap, isPathHostLocal: () => true,
      totalMemBytes: 32 * 2 ** 30 });
    const older = make(before);
    const later = make(after);
    for (let i = 0; i < after; i++) expect((i % 2 ? older : later).acquire(String(i))).toBe(true);
    expect(older.getCap()).toBe(after);
    expect(older.acquire('over')).toBe(false);
    expect(later.acquire('over')).toBe(false);
  });
});

it('an older reference follows the reserved reply slots when they are switched on and off', async () => {
  await withPeer('boot', async (file, stop) => {
    await stop();
    const make = (enabled: boolean) => new HostSpawnSemaphore({ holdersPath: file, cap: 8, isPathHostLocal: () => true,
      totalMemBytes: 32 * 2 ** 30, interactivePriority: { enabled, ri: 1, rb: 1 } });
    const older = make(false);
    make(true);
    expect(older.interactivePriorityEnabled()).toBe(true);
    expect(older.status().interactivePriority).toEqual({ enabled: true, ri: 1, rb: 1 });
    for (let i = 0; i < 7; i++) expect(older.acquire(String(i))).toBe(true);
    expect(older.acquire('background')).toBe(false);
    expect(older.acquire('reply', 'interactive')).toBe(true);
    older.release('reply');
    make(false);
    expect(older.interactivePriorityEnabled()).toBe(false);
    expect(older.acquire('background')).toBe(true);
  });
});
