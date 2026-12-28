import { it, expect, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import * as wiring from '../../src/core/ownerRecordWiring.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notice-life-'));
const adapters: TelegramAdapter[] = [];
afterEach(async () => {
  wiring.resetOwnerRecordWiringForTests();
  for (const adapter of adapters.splice(0)) await adapter.stop();
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/device-loss.test.ts:cleanup' });
});

function adapter(shared = false) {
  const hub = new TelegramAdapter({ token: 'fake', chatId: shared ? '-101' : '42', ownerUserId: 42, pollIntervalMs: 100 }, dir);
  adapters.push(hub);
  // Keep real admission, persistence and closure. No external delivery in a test.
  const admit = hub.upsertAttentionItem.bind(hub);
  vi.spyOn(hub, 'upsertAttentionItem').mockImplementation(item => admit(item, { recordOnly: true }));
  vi.spyOn(hub as any, 'apiCall').mockRejectedValue(new Error('No network in this test'));
  return hub;
}

async function local() {
  const source = '../../src/core/deviceLoss.js';
  return new (await import(source)).DeviceLoss(dir);
}

function start(hub: TelegramAdapter | null) {
  return (wiring as any).startDeviceLossDelivery(dir, () => hub, 'Example Mac');
}

it('the production timer admits one alert per transition across restart without peers', async () => {
  const server = fs.readFileSync(path.join(__dirname, '../../src/commands/server.ts'), 'utf8');
  expect(server).toContain('ownerRecordWiring.startDeviceLossDelivery(config.stateDir, () => telegram, os.hostname())');
  const loss = await local();
  const hub = adapter();
  const first = start(hub);
  loss.change('report', () => true);
  loss.change('report', () => true);
  await Promise.all([first(), first()]);
  expect(hub.upsertAttentionItem).toHaveBeenCalledTimes(1);
  expect(loss.awaitingAlert()).toBe(false);
  const prefix = 'device-loss:' + loss.history()[0].id;
  expect(hub.getAttentionItem(prefix + ':report')?.summary).toContain('Example Mac');
  wiring.resetOwnerRecordWiringForTests();
  const restarted = adapter();
  const second = start(restarted);
  await second();
  loss.change('withdraw', () => true);
  loss.change('withdraw', () => true);
  await second();
  await second();
  expect(restarted.upsertAttentionItem).toHaveBeenCalledTimes(1);
  expect(restarted.getAttentionItem(prefix + ':report')?.status).toBe('DONE');
  expect(restarted.getAttentionItem(prefix + ':withdraw')?.status).toBe('DONE');
  expect(loss.awaitingAlert()).toBe(false);
});

it('retries a failed save after restart and keeps the Mac name out of shared alerts', async () => {
  const loss = await local();
  loss.change('report', () => true);
  const hub = adapter(true);
  vi.spyOn(hub as any, 'writeAttentionFile').mockImplementation(() => { throw new Error('disk full'); });
  await start(hub)();
  expect(loss.awaitingAlert()).toBe(true);
  wiring.resetOwnerRecordWiringForTests();
  const next = adapter(true);
  await start(next)();
  const id = 'device-loss:' + loss.history()[0].id + ':report';
  expect(next.getAttentionItem(id)?.summary).toContain('one of your Macs');
  expect(next.getAttentionItem(id)?.summary).not.toContain('Example Mac');
  expect(loss.awaitingAlert()).toBe(false);
});

it('warns once while waiting for the channel and records one recovery', async () => {
  const loss = await local();
  loss.change('report', () => true);
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const info = vi.spyOn(console, 'info').mockImplementation(() => {});
  let channel: TelegramAdapter | null = null;
  const run = (wiring as any).startDeviceLossDelivery(dir, () => channel, 'Example Mac');
  await run();
  await run();
  expect(warn.mock.calls.filter(args => String(args[0]).includes('[device-loss]'))).toHaveLength(1);
  channel = adapter();
  await run();
  await run();
  expect(info.mock.calls.filter(args => String(args[0]).includes('[device-loss]'))).toHaveLength(1);
  expect(loss.awaitingAlert()).toBe(false);
});

it('a missing earlier item cannot block withdrawal or a later report', async () => {
  const loss = await local();
  const first = adapter();
  loss.change('report', () => true);
  await start(first)();
  expect(loss.awaitingAlert()).toBe(false);
  wiring.resetOwnerRecordWiringForTests();
  for (const name of ['attention-items.json', 'attention-items-archive.json']) {
    fs.writeFileSync(path.join(dir, 'state', name), JSON.stringify({ items: [] }));
  }
  const next = adapter();
  const run = start(next);
  loss.change('withdraw', () => true);
  await run();
  expect(loss.awaitingAlert()).toBe(false);
  loss.change('report', () => true);
  await run();
  expect(next.getAttentionItem('device-loss:' + loss.history()[2].id + ':report')?.status).toBe('OPEN');
  expect(loss.awaitingAlert()).toBe(false);
});
