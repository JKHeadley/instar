import type { execFileSync } from 'node:child_process';
import { expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeMacKeychainKey } from '../../src/core/macKeychainWrite.js';
import { MasterKeyManager } from '../../src/core/SecretStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

it('passes only options in argv and confirms the exact secret through fresh readback', () => {
  const key = Buffer.alloc(32, 7);
  const encoded = key.toString('base64');
  const run = vi.fn((_binary: string, args: string[]) => {
    if (args[0] === 'find-generic-password') throw Object.assign(new Error('missing'), { status: 44 });
    return args[0] === 'default-keychain' ? `    "${process.execPath}"\n` : '';
  });
  const read = vi.fn().mockReturnValueOnce(Buffer.alloc(32, 1)).mockReturnValueOnce(Buffer.from(key));
  const exec = run as unknown as typeof execFileSync;
  expect(writeMacKeychainKey(exec, read, 'fixture-service', 'fixture account', key)).toBe(false);
  expect(writeMacKeychainKey(exec, read, 'fixture-service', 'fixture account', key)).toBe(true);
  expect(read).toHaveBeenCalledTimes(2);
  const stores = (run.mock.calls as unknown as Array<[string, string[], { input: string; stdio: string[]; timeout: number; killSignal: string }]>)
    .filter(([, args]) => args[0] === '-q');
  expect(stores).toHaveLength(2);
  for (const [binary, args, options] of stores) {
    expect(binary).toBe('/usr/bin/security');
    expect(args).toEqual(['-q', '-i']);
    expect(options.input.includes(encoded)).toBe(true);
    expect(options.input.endsWith(` "${process.execPath}"\n`)).toBe(true);
    expect(options.stdio).toEqual(['pipe', 'ignore', 'ignore']);
    expect(options.timeout).toBe(5000);
    expect(options.killSignal).toBe('SIGKILL');
  }
});

it.each<[string, () => string]>([
  ['no default keychain, or a question that fails', () => { throw new Error('a default keychain could not be found'); }],
  ['a default keychain whose file is missing', () => '    "/fixture-home/Library/Keychains/login.keychain-db"\n'],
  ['a default keychain that is a folder', () => '    "/"\n'],
])('stores nothing with %s, so macOS opens no dialog', (_case, answer) => {
  const asked: string[] = [];
  const run = vi.fn((_binary: string, args: string[]) => { asked.push(args[0]);
    if (args[0] === 'find-generic-password') throw Object.assign(new Error('missing'), { status: 44 });
    return args[0] === 'default-keychain' ? answer() : ''; });
  const key = Buffer.alloc(32, 7);
  let stored = false;
  // Both callers treat a throw and `false` alike: the store was refused.
  try { stored = writeMacKeychainKey(run as unknown as typeof execFileSync, () => key, 'fixture-service', 'fixture account', key); } catch { /* refused */ }
  expect(stored).toBe(false);
  expect(asked).toEqual(['find-generic-password', 'default-keychain']);
});

it('refuses command delimiters, control characters, oversized input and invalid key length', () => {
  const run = vi.fn();
  const read = vi.fn();
  for (const account of ['fixture\nquit', 'fixture"quoted', 'x'.repeat(4096)]) {
    expect(writeMacKeychainKey(run as unknown as typeof execFileSync, read, 'service', account, Buffer.alloc(32))).toBe(false);
  }
  expect(writeMacKeychainKey(run as unknown as typeof execFileSync, read, 'service', 'account', Buffer.alloc(31))).toBe(false);
  expect(run).not.toHaveBeenCalled();
  expect(read).not.toHaveBeenCalled();
});

it('an unconfirmed write that did reach the keychain leaves two copies of the SAME key, and later reads agree', () => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-dual-copy-'));
  try {
    const slots = new Map<string, Buffer>();
    // Stand-in keychain: the write lands, but its confirmation fails (readback error after a successful upsert).
    const ops = {
      read: (service: string, account: string) => slots.get(`${service}|${account}`) ?? null,
      write: (service: string, account: string, key: Buffer) => { slots.set(`${service}|${account}`, Buffer.from(key)); return false; },
    };
    const first = new MasterKeyManager(stateDir, false, ops).getMasterKey();
    const file = fs.readFileSync(path.join(stateDir, 'machine', 'secrets-master.key'), 'utf-8').trim();
    expect(file).toBe(first.toString('hex'));
    expect([...slots.values()].map((k) => k.toString('hex'))).toEqual([file]);
    const reloaded = new MasterKeyManager(stateDir, false, ops);
    expect(reloaded.getMasterKey().equals(first)).toBe(true);
    const candidates = reloaded.getCandidateKeys();
    expect(candidates).toHaveLength(1);
    expect(candidates[0].key.equals(first)).toBe(true);
  } finally {
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/mac-keychain-write.test.ts' });
  }
});
