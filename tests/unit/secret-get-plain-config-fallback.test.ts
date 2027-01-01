import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { ensureBindTokenSecret, mintBindToken } from '../../src/core/conversationBindToken.js';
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

  describe('one local owner check', () => {
    const sessionName = 'fixture-session';
    const authToken = 'invented-local-auth';
    const vault = {
      authToken, lantern: { login: 'invented-login' }, former: 'invented-login',
      pins: ['invented-factor'], spare: 'invented-spare',
      owner_only: { orchard: { password: { lantern: true, former: true }, factor: { pins: { 0: true } } } },
    };
    let bind: string;
    let audit: string;
    let encrypted: string;
    let uses: string;
    beforeEach(() => {
      const store = new SecretStore({ stateDir, forceFileKey: true });
      store.write(vault);
      writeConfig({ local: 'invented-local', ordinary: 'invented-other', owner_only: { garden: { password: { local: true } } } });
      bind = mintBindToken(ensureBindTokenSecret(stateDir), {
        sessionName, bootstrapConversationIds: [], mintedAt: new Date().toISOString(),
      });
      audit = path.join(stateDir, 'logs', 'owner-checks.jsonl');
      encrypted = path.join(stateDir, 'secrets', 'config.secrets.enc');
      uses = path.join(stateDir, 'state', 'owner-releases.jsonl');
      fs.writeFileSync(uses, '{}\n');
    });

    function check(input: string, outcome: string, extra: string[] = [], proof = bind, token = authToken, name = sessionName) {
      const previous = outcome !== 'audit failure' && fs.existsSync(audit) ? fs.readFileSync(audit, 'utf8') : '';
      const snapshots = [encrypted, uses, path.join(stateDir, 'config.json')].map(file =>
        [file, fs.existsSync(file) ? fs.readFileSync(file) : null] as const);
      const child = spawnSync(process.execPath, [scriptSrc, '--check-owner', ...extra], {
        cwd: tmpDir, input, encoding: 'utf8', timeout: 20_000, stdio: ['pipe', 'pipe', 'pipe', 'pipe'],
        env: { VITEST: '1', INSTAR_AUTH_TOKEN: token, INSTAR_BIND_TOKEN: proof, INSTAR_SESSION_NAME: name },
      });
      expect(child.stderr).toBe('');
      expect(child.output[3]).toBe('');
      const present = outcome === 'marked' || outcome === 'unmarked';
      const known = present || outcome === 'absent';
      const failed = outcome === 'audit failure';
      expect(child.status).toBe(failed ? 3 : known ? 0 : 1);
      expect(child.stdout).toBe(failed ? '' : JSON.stringify(known ? { present, marked: outcome === 'marked' } : 'unknown') + '\n');
      for (const [file, prior] of snapshots) {
        if (prior) expect(fs.readFileSync(file)).toEqual(prior);
        else expect(fs.existsSync(file)).toBe(false);
      }
      if (failed) return;
      const lines = fs.readFileSync(audit, 'utf8');
      expect(lines.startsWith(previous)).toBe(true);
      const row = JSON.parse(lines.slice(previous.length));
      expect(row).toEqual({
        session: proof === bind && name === sessionName ? expect.stringMatching(/^[a-f0-9]{64}$/) : 'unverified',
        machine: expect.stringMatching(/^[a-f0-9]{64}$/), at: new Date(row.at).toISOString(),
        correlation: expect.stringMatching(/^[a-f0-9-]{36}$/), outcome,
      });
      expect(previous).not.toContain(row.correlation);
      expect(lines).not.toMatch(/invented|orchard|lantern|former|pins|spare|garden|fixture-session/);
    }

    it('checks only the supplied leaf including its ancestor mark, alias and second factor', () => {
      check('lantern.login\n', 'marked');
      check('former', 'marked');
      check('pins[0]', 'marked');
      check('spare', 'unmarked');
      check('form', 'absent');
    }, 120_000);

    it('checks plain fallback and refuses to count unresolved references as absence', () => {
      check('local', 'marked');
      check('ordinary', 'unmarked');
      writeConfig({ local: { secret: true } });
      check('local', 'unknown');
      fs.writeFileSync(path.join(stateDir, 'config.json'), '{');
      check('spare', 'unknown');
    }, 100_000);

    it('withholds a verdict for conflicting aliases and malformed mark trees', () => {
      writeConfig({ owner_only: { garden: { password: { former: true } } } });
      check('former', 'unknown');
      writeConfig({ owner_only: { orchard: { password: { former: 'yes' } } } });
      check('former', 'unknown');
    }, 60_000);

    it('never infers absence or plain status from a locked, unreadable or missing vault', () => {
      const key = path.join(stateDir, 'machine', 'secrets-master.key');
      fs.renameSync(key, key + '.away');
      check('local', 'unknown');
      fs.renameSync(key + '.away', key);
      fs.writeFileSync(encrypted, 'unsupported');
      check('former', 'unknown');
      fs.renameSync(encrypted, encrypted + '.away');
      check('missing', 'unknown');
    }, 80_000);

    it('requires a signed local session and matching authorization before disclosing status', () => {
      check('former', 'denied', [], 'invalid');
      check('former', 'denied', [], bind, 'wrong');
      check('former', 'denied', [], bind, authToken, 'another-session');
    }, 60_000);

    it('rejects wildcards, malformed paths, bulk input and delivery switches', () => {
      for (const value of ['lantern.*', 'pins[]', 'former\nspare', 'owner_only.orchard', 'metered_fixture']) {
        check(value, 'invalid');
      }
      check('former', 'invalid', ['--pipe-fd3']);
      check('former', 'invalid', ['--names']);
      check('former', 'invalid', ['--owner-message', 'app:fixture/7', '--purpose', 'fixture only']);
    }, 180_000);

    it('releases no status when the audit cannot be appended', () => {
      fs.mkdirSync(audit, { recursive: true });
      check('former', 'audit failure');
    }, 40_000);

    // Windows knows no such owner and mode, and the helper makes no claim about them there.
    it.skipIf(process.platform === 'win32')('releases no status when other accounts can read the existing audit', () => {
      fs.mkdirSync(path.dirname(audit), { recursive: true });
      fs.writeFileSync(audit, '', { mode: 0o600 });
      fs.chmodSync(audit, 0o644);
      check('former', 'audit failure');
      expect(fs.readFileSync(audit, 'utf8')).toBe('');
      fs.chmodSync(audit, 0o600);
      check('former', 'marked');
    }, 60_000);

    it('keeps the report of a second vault key out of both streams', () => {
      // The installed copy comes first. This one gives the real store an invented keychain with another key,
      // so the vault opens only with its second source, the file.
      const core = path.join(stateDir, 'shadow-install', 'node_modules', 'instar', 'dist', 'core');
      const real = (name: string) => JSON.stringify(path.resolve(__dirname, '../../dist/core', name));
      fs.mkdirSync(core, { recursive: true });
      fs.writeFileSync(path.join(core, 'package.json'), '{"type":"module"}');
      fs.writeFileSync(path.join(core, 'conversationBindToken.js'), `export * from ${real('conversationBindToken.js')};\n`);
      fs.writeFileSync(path.join(core, 'SecretStore.js'), `import { SecretStore as Real } from ${real('SecretStore.js')};
export class SecretStore extends Real {
  constructor(config) { super({ ...config, keychainOps: { read: () => Buffer.alloc(32, 7), write: () => false } }); }
}
`);
      const direct = spawnSync(process.execPath, ['--input-type=module', '-e',
        `import { SecretStore } from ${JSON.stringify(path.join(core, 'SecretStore.js'))}; new SecretStore({ stateDir: ${JSON.stringify(stateDir)} }).read();`],
      { cwd: tmpDir, encoding: 'utf8', timeout: 20_000, env: { VITEST: '1' } });
      expect(direct.status).toBe(0);
      expect(direct.stderr).toContain('SecretStore.dualKeyRead');
      check('former', 'marked');
      SafeFsExecutor.safeRmSync(audit, { force: true, operation: 'tests/unit/secret-get-plain-config-fallback.test.ts:second-key' });
      fs.mkdirSync(audit);
      check('former', 'audit failure');
    }, 100_000);
  });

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
