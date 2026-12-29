import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { SecretStore } from '../../src/core/SecretStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

// A machine whose secrets were never moved into the vault keeps them as plain
// strings in .instar/config.json (seen on the M5, 2026-11-17: `secret-get.mjs
// authToken` printed nothing there). The script falls back to that plain value;
// a `{ secret: true }` placeholder is a vault reference and is never returned.

describe('secret-get.mjs — plain config.json fallback', () => {
  let tmpDir: string;
  let stateDir: string;
  const scriptSrc = path.resolve(__dirname, '../../src/templates/scripts/secret-get.mjs');

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'secret-get-cfg-'));
    stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
    fs.symlinkSync(path.resolve(__dirname, '../../dist'), path.join(tmpDir, 'dist'));
  });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/secret-get-plain-config-fallback.test.ts:afterEach' });
  });

  const run = (args: string[]) => spawnSync(process.execPath, [scriptSrc, ...args, '--pipe-fd3'], {
    cwd: tmpDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe', 'pipe'], env: { ...process.env, VITEST: '1' },
  });
  const writeConfig = (cfg: unknown) => fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify(cfg));

  it('refuses aggregate reads and transfers only one array leaf through a private channel', () => {
    writeConfig({ messaging: [{ config: { token: 'synthetic-array-token', appToken: 'synthetic-other-token' } }] });
    const bare = spawnSync(process.execPath, [scriptSrc, 'messaging'], { cwd: tmpDir, encoding: 'utf8' });
    expect(bare.status).toBe(2);
    expect(bare.stdout).toBe('');
    expect(bare.stderr).not.toContain('synthetic-array-token');
    const leaf = run(['messaging[0].config.token']);
    expect(leaf.status).toBe(0);
    expect(leaf.stdout).toBe('');
    expect(leaf.output[3]).toBe('synthetic-array-token');
    expect(run(['messaging']).status).toBe(1);
  });

  it('gives no value through ordinary output in any shell, also behind the redirection that zsh splits', () => {
    writeConfig({ authToken: 'synthetic-scalar-token' });
    const bare = spawnSync(process.execPath, [scriptSrc, 'authToken'], { cwd: tmpDir, encoding: 'utf8' });
    expect(bare.status).toBe(2);
    expect(bare.stdout).toBe('');
    expect(bare.stderr).toContain('--pipe-fd3');
    expect(bare.stderr).not.toContain('synthetic-scalar-token');
    if (process.platform === 'win32') return;
    for (const shell of [['/bin/bash', '-c'], ['zsh', '-fc']]) {
      const invoke = (command: string) => spawnSync(shell[0], [shell[1], command, 'fixture', process.execPath, scriptSrc],
        { cwd: tmpDir, encoding: 'utf8' });
      const split = invoke('"$1" "$2" authToken 2>&1 >/dev/null | head -c 400');
      if ((split.error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT') continue; // zsh is not on every Linux machine
      expect(split.stdout + split.stderr, shell[0]).not.toContain('synthetic-scalar-token');
      const captured = invoke('v=$("$1" "$2" authToken --pipe-fd3 3>&1 >/dev/null 2>/dev/null) && test "$v" = synthetic-scalar-token');
      expect(captured.status, shell[0]).toBe(0);
    }
  });

  it('refuses an internal pipe aliased to stdout or stderr', () => {
    if (process.platform === 'win32') return;
    writeConfig({ authToken: 'synthetic-aliased-token' });
    for (const destination of ['3>&1', '3>&2']) {
      const refused = spawnSync('/bin/sh', ['-c', '"$1" "$2" authToken --pipe-fd3 ' + destination, 'fixture', process.execPath, scriptSrc],
        { cwd: tmpDir, encoding: 'utf8' });
      expect(refused.status).toBe(2);
      expect(refused.stdout).toBe('');
      expect(refused.stderr).not.toContain('synthetic-aliased-token');
    }
  });

  it('drops both streams from an explicit child, including when a child echoes stdin', () => {
    writeConfig({ authToken: 'synthetic-child-token' });
    const consuming = spawnSync(process.execPath, [
      scriptSrc, 'authToken', '--run', '--', process.execPath, '-e',
      "const value = require('node:fs').readFileSync(0, 'utf8'); process.stdout.write(value); process.stderr.write(value); process.exit(value === 'synthetic-child-token' ? 0 : 9)",
    ], { cwd: tmpDir, encoding: 'utf8' });
    expect(consuming.status).toBe(0);
    expect(consuming.stdout).toBe('');
    expect(consuming.stderr).not.toContain('synthetic-child-token');
  });

  it('with no vault, returns a plain config value and names the source on stderr only', () => {
    writeConfig({ authToken: 'plain-token-123', messaging: { slack: { botToken: 'xoxb-plain' } } });
    const r = run(['authToken']);
    expect(r.status).toBe(0);
    expect(r.output[3]).toBe('plain-token-123');
    expect(r.stderr).toContain('config.json');
    expect(r.stderr).not.toContain('plain-token-123');
    const nested = run(['messaging.slack.botToken']);
    expect(nested.status).toBe(0);
    expect(nested.output[3]).toBe('xoxb-plain');
  });

  it('with a vault lacking the key, falls back to the plain config value', () => {
    new SecretStore({ stateDir }).write({ github_token: 'ghp_x' });
    writeConfig({ authToken: 'plain-token-456' });
    const r = run(['authToken']);
    expect(r.status).toBe(0);
    expect(r.output[3]).toBe('plain-token-456');
    expect(r.stderr).toContain('not in the vault');
  });

  it('prefers the vault value when both exist', () => {
    new SecretStore({ stateDir }).write({ authToken: 'vault-token' });
    writeConfig({ authToken: 'stale-plain-token' });
    const r = run(['authToken']);
    expect(r.status).toBe(0);
    expect(r.output[3]).toBe('vault-token');
    expect(r.stderr).toBe('');
  });

  it('never returns a { secret: true } placeholder, and fails with zero stdout bytes', () => {
    new SecretStore({ stateDir }).write({ github_token: 'ghp_x' });
    writeConfig({ authToken: { secret: true } });
    const r = run(['authToken']);
    expect(r.status).toBe(1);
    expect(r.stdout).toBe('');
    expect(r.stderr).toContain('github_token');
  });

  it('with no vault and no plain value, keeps the no-vault error', () => {
    writeConfig({ authToken: { secret: true }, port: 4042 });
    for (const key of ['authToken', 'port', 'missing']) {
      const r = run([key]);
      expect(r.status).toBe(1);
      expect(r.stdout).toBe('');
      expect(r.stderr).toContain('no vault');
    }
  });

  it('keeps a marked entry closed without the owner\'s message, in the vault and in plain config, and asks nobody for the others', async () => {
    const asked: Array<{ body: Record<string, unknown>; bind: unknown }> = [];
    let answer: { status: number; body: unknown } = { status: 200, body: { allowed: true } };
    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', d => { body += d; }).on('end', () => {
        asked.push({ body: JSON.parse(body), bind: req.headers['x-instar-bind-token'] });
        res.writeHead(answer.status, { 'Content-Type': 'application/json' }).end(JSON.stringify(answer.body));
      });
    });
    await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
    const port = (server.address() as AddressInfo).port;
    const get = (args: string[]) => new Promise<{ status: number | null; value: string; err: string }>((done) => {
      const child = spawn(process.execPath, [scriptSrc, ...args], { cwd: tmpDir, stdio: ['ignore', 'pipe', 'pipe', 'pipe'], env: { ...process.env, VITEST: '1', INSTAR_AUTH_TOKEN: 'synthetic-server-token', INSTAR_BIND_TOKEN: 'synthetic-bind' } });
      let value = '', err = '';
      child.stdio[3]!.on('data', d => { value += d; });
      child.stderr!.on('data', d => { err += d; });
      child.on('close', status => done({ status, value, err }));
    });
    const word = ['--owner-message', 'telegram:12/340', '--purpose', 'Order the lamp', '--pipe-fd3'];
    try {
      const marks = { 'lamp-shop': { password: { lamp_shop: true, old_lamp_name: true }, factor: { codes: { lamp: true } } } };
      new SecretStore({ stateDir }).write({ lamp_shop: { login: 'invented-one' }, old_lamp_name: 'invented-one', codes: { lamp: 'invented-code', boat: 'invented-boat' }, twin: 'invented-one', owner_only: marks });
      writeConfig({ port, plain_lamp: 'invented-plain', owner_only: { 'plain-shop': { password: { plain_lamp: true } } } });
      for (const name of ['lamp_shop.login', 'old_lamp_name', 'codes.lamp', 'plain_lamp']) {
        for (const args of [[name, '--pipe-fd3'], [name, '--run', '--', process.execPath, '-e', '0'], [name, '--owner-message', 'telegram:12/340', '--pipe-fd3']]) {
          const closed = await get(args);
          expect({ status: closed.status, value: closed.value }, args.join(' ')).toEqual({ status: 3, value: '' });
          expect(closed.err).toContain('Ask the owner in your conversation');
          expect(closed.err).not.toContain('invented-');
        }
      }
      for (const [name, value] of [['codes.boat', 'invented-boat'], ['twin', 'invented-one']]) expect(await get([name, '--pipe-fd3'])).toEqual({ status: 0, value, err: '' });
      expect(asked).toEqual([]);

      expect(await get(['codes.lamp', ...word])).toEqual({ status: 0, value: 'invented-code', err: '' });
      expect(await get(['plain_lamp', ...word])).toMatchObject({ status: 0, value: 'invented-plain' });
      expect(asked).toEqual([
        { bind: 'synthetic-bind', body: { entry: 'codes.lamp', account: 'lamp-shop', part: 'factor', conversation: 'telegram:12', message: '340', purpose: 'Order the lamp' } },
        { bind: 'synthetic-bind', body: { entry: 'plain_lamp', account: 'plain-shop', part: 'password', conversation: 'telegram:12', message: '340', purpose: 'Order the lamp' } },
      ]);
      expect((await get(['codes.lamp', ...word.slice(0, 4), '--run', '--', process.execPath, '-e', "process.exit(require('node:fs').readFileSync(0, 'utf8') === 'invented-code' ? 0 : 9)"])).status).toBe(0);
      answer = { status: 403, body: { allowed: false, reason: 'already-used' } };
      const used = await get(['codes.lamp', ...word]);
      expect(used).toMatchObject({ status: 3, value: '' });
      expect(used.err).toContain('already used');
      answer = { status: 500, body: { allowed: true } };
      expect(await get(['codes.lamp', ...word])).toMatchObject({ status: 3, value: '' });
      const names = await get(['--names']);
      expect(names.err).toContain('codes.lamp');
      expect(names.err).not.toContain('owner_only');
    } finally { await new Promise(done => server.close(done)); }
    expect(await get(['codes.lamp', ...word])).toMatchObject({ status: 3, value: '' });
    SafeFsExecutor.safeRmSync(path.join(stateDir, 'secrets'), { recursive: true, force: true, operation: 'tests/unit/secret-get-plain-config-fallback.test.ts:no-vault' });
    expect(await get(['plain_lamp', '--pipe-fd3'])).toMatchObject({ status: 3, value: '' });
  }, 60_000);
});
