import { it, expect, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'device-notice-'));
afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/device-loss.test.ts:cleanup' }));
async function load() {
  const source = '../../src/core/deviceLoss.js';
  return new (await import(source)).DeviceLoss(dir);
}

it('rejects failed authentication and a remote shell before writing', async () => {
  const loss = await load();
  expect(() => loss.change('report', () => false)).toThrow(/verification/);
  const source = '../../src/commands/deviceLoss.js';
  const cli = await import(source);
  expect(() => cli.deviceLossCommand(dir, 'report')).toThrow(/installed agent/);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'config.json'), '{}');
  const prior = process.env.SSH_CONNECTION;
  try {
    process.env.SSH_CONNECTION = 'test';
    expect(() => cli.deviceLossCommand(dir, 'report')).toThrow(/Terminal/);
  } finally {
    if (prior === undefined) delete process.env.SSH_CONNECTION;
    else process.env.SSH_CONNECTION = prior;
  }
  expect(loss.history()).toEqual([]);
});

it('keeps the first timestamp and binds withdrawal to the incident at prompt time', async () => {
  const loss = await load();
  const yes = () => true;
  expect(loss.change('withdraw', yes)).toBe(false);
  expect(loss.change('report', yes)).toBe(true);
  const initial = loss.history();
  const folder = path.join(dir, 'machine', 'device-loss');
  const file = path.join(folder, 'local.json');
  if (process.platform !== 'win32') expect(fs.statSync(file).mode & 0o777).toBe(0o600);
  const before = fs.readdirSync(folder);
  const rename = fs.renameSync;
  const fault = vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
    if (to === file) throw new Error('notice rename failed');
    return rename(from, to);
  });
  try {
    expect(() => loss.change('withdraw', yes)).toThrow('notice rename failed');
  } finally {
    fault.mockRestore();
  }
  expect(fs.readdirSync(folder)).toEqual(before);
  expect(loss.history()).toEqual(initial);
  expect(loss.change('report', yes)).toBe(false);
  expect(loss.history()).toEqual(initial);
  expect(() => loss.change('withdraw', () => {
    loss.change('withdraw', yes);
    loss.change('report', yes);
    return true;
  })).toThrow(/changed/);
  const rows = loss.history();
  expect(rows).toHaveLength(3);
  expect(rows[0].id).toBe(rows[1].id);
  expect(rows[2].id).not.toBe(rows[1].id);
});

it('rejects truncated and conflicting peer history after withdrawal', async () => {
  const loss = await load();
  loss.change('report', () => true);
  loss.change('withdraw', () => true);
  const rows = loss.history();
  loss.accept('peer', rows);
  const prior = loss.received('peer');
  loss.accept('peer', rows);
  expect(() => loss.accept('peer', rows.slice(0, 1))).toThrow();
  expect(() => loss.accept('peer', [rows[0], { ...rows[1], id: 'invalid' }])).toThrow();
  expect(() => loss.accept('peer', [{ ...rows[0], at: 1 }, rows[1]])).toThrow();
  expect(loss.received('peer')).toEqual(prior);
});
