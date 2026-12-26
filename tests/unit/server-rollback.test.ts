/** `instar server rollback`: going back while the server is stopped. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { UpdateChecker } from '../../src/core/UpdateChecker.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { OFFLINE_ROLLBACK_MINIMUM, mayBeListening, rollbackWhileStopped, runServerRollback } from '../../src/commands/serverRollback.js';
import { AGY_FRAMEWORK_MIN_VERSION, holdAgyPinsBeforeDowngrade, makeAgyDowngradeGuard } from '../../src/providers/adapters/antigravity-cli/frameworkPinHold.js';
import { AGY_POOL_ROW_SKIP_MIN_VERSION, makeAntigravityBeforeDowngrade } from '../../src/providers/adapters/antigravity-cli/downgradeHold.js';
import { createPairingPolicyBeforeDowngrade, createPairingPolicyDowngradeGuard } from '../../src/threadline/pairingPolicyServer.js';
import { POLICY_MIN_VERSION } from '../../src/threadline/MachineLocalPairingPolicy.js';

const OPERATION = 'tests/unit/server-rollback.test.ts';
const below = (version: string): string => { const [a, b, c] = version.split('.').map(Number); return `${a}.${b}.${c - 1}`; };
const OLDER = OFFLINE_ROLLBACK_MINIMUM;
const RUNNING = '99.0.1';

let dir: string;
let servers: net.Server[];
beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'server-rollback-')));
  fs.mkdirSync(path.join(dir, 'state'));
  servers = [];
});
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(servers.map((s) => new Promise((done) => s.close(done))));
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: OPERATION });
});

const slot = (name: string): string => path.join(dir, name, 'node_modules', 'instar');
function install(name: string, version: string, store = 'export class InboundDeliveryStore {\n}\n'): void {
  fs.mkdirSync(path.join(slot(name), 'dist', 'core'), { recursive: true });
  fs.writeFileSync(path.join(slot(name), 'dist', 'core', 'InboundDeliveryStore.js'), store);
  fs.writeFileSync(path.join(slot(name), 'dist', 'cli.js'), `// ${version}\n`);
  fs.writeFileSync(path.join(slot(name), 'package.json'), JSON.stringify({ name: 'instar', version }));
}

/** A port that was free a moment ago, or one that listens. */
async function port(listening: boolean): Promise<number> {
  const server = net.createServer();
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const chosen = (server.address() as net.AddressInfo).port;
  if (listening) servers.push(server);
  else await new Promise((done) => server.close(done));
  return chosen;
}

function stopped(o: { older?: string; cli?: string; valid?: boolean } = {}): { checker: UpdateChecker; npm: ReturnType<typeof vi.fn> } {
  install('shadow-install', RUNNING);
  install('shadow-install.previous', o.older ?? OLDER);
  const checker = new UpdateChecker(dir);
  const npm = vi.fn(async (..._args: unknown[]) => '');
  Object.assign(checker, {
    npmExec: npm,
    ensurePromotionRecovery: async () => undefined,
    validateCandidate: async (_dir: string, version: string) => { if (o.valid === false) throw new Error('does not start'); return version; },
  });
  vi.spyOn(checker, 'getInstalledVersion').mockReturnValue(o.cli ?? RUNNING);
  return { checker, npm };
}
const liveRecords = (): void => fs.writeFileSync(path.join(dir, 'state', 'codex-lifecycle-downgrade-floor.json'), '{"liveEvidence":3}');

describe('a rollback with the server stopped', () => {
  it.each([[false], [true]])('goes back to the local copy (live delivery records: %s)', async (live) => {
    const { checker, npm } = stopped();
    if (live) liveRecords();
    expect(await rollbackWhileStopped({ checker, port: await port(false) })).toMatchObject({ success: true, restoredVersion: OLDER, message: expect.stringContaining(`Now in place: v${OLDER}. This command did not start the server.`) });
    expect(checker.getShadowInstalledVersion()).toBe(OLDER);
    expect(npm).not.toHaveBeenCalled();
  });

  it('refuses while something listens on the port of the server, even if it never answers', async () => {
    const { checker } = stopped();
    expect(await rollbackWhileStopped({ checker, port: await port(true), host: '0.0.0.0' })).toMatchObject({ success: false, message: expect.stringMatching(new RegExp(`may be listening.*Now in place: v${RUNNING}\\. This command did not start the server\\.$`)) });
    expect(checker.getShadowInstalledVersion()).toBe(RUNNING);
  });

  it.each([
    ['the copy is older than the guards allow without a server', { older: below(OLDER) }, 'only a running server can check'],
    ['the command belongs to another version than the installed one', { cli: '99.0.2' }, 'is not the one this command belongs to'],
    ['the local copy does not pass its check', { valid: false }, `Now in place: v${RUNNING}.`],
  ])('refuses without a download when %s', async (_what, options, message) => {
    const { checker, npm } = stopped(options);
    expect(await rollbackWhileStopped({ checker, port: await port(false) })).toMatchObject({ success: false, message: expect.stringContaining(message) });
    expect(checker.getShadowInstalledVersion()).toBe(RUNNING);
    expect(npm).not.toHaveBeenCalled();
  });

  it('refuses when the installed version cannot be read, and when the record names a copy that is not there', async () => {
    const { checker, npm } = stopped();
    fs.writeFileSync(path.join(dir, 'state', 'update-rollback.json'), JSON.stringify({ previousVersion: '99.0.0', updatedVersion: RUNNING, updatedAt: 'then' }));
    expect(await rollbackWhileStopped({ checker, port: await port(false) })).toMatchObject({ success: false, message: expect.stringContaining('a fresh download was not compared') });
    fs.writeFileSync(path.join(slot('shadow-install'), 'package.json'), '{');
    expect(await rollbackWhileStopped({ checker, port: await port(false) })).toMatchObject({ success: false, message: expect.stringContaining('unreadable') });
    expect(npm).not.toHaveBeenCalled();
  });

  it('still compares the builds when live delivery records exist', async () => {
    const { checker } = stopped();
    install('shadow-install.previous', OLDER, 'export class InboundDeliveryStore {\n    changed() { }\n}\n');
    liveRecords();
    expect(await rollbackWhileStopped({ checker, port: await port(false) })).toMatchObject({ success: false, message: expect.stringContaining('core/InboundDeliveryStore.js handles') });
  });

  it.each([
    ['no signing key', {}],
    ['a placeholder for it', { contextSigningKey: { secret: true }, authToken: { secret: true } }],
  ])('the command itself leaves the settings alone and opens no vault (%s)', async (_what, extra) => {
    install('.instar/shadow-install', RUNNING);
    install('.instar/shadow-install.previous', OLDER);
    const settings = path.join(dir, '.instar', 'config.json');
    const said = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const listening = JSON.stringify({ port: await port(true), ...extra });
    for (const [text, sentence] of [[listening, 'may be listening'], ['{"port": not-for-the-screen', 'cannot be read'], [JSON.stringify({ port: 'x' }), 'no usable port'], [JSON.stringify({ port: await port(false), ...extra }), 'is not the one this command belongs to']]) {
      fs.writeFileSync(settings, text);
      const before = fs.readdirSync(path.join(dir, '.instar'), { recursive: true });
      process.exitCode = undefined;
      try {
        await runServerRollback({ dir });
        expect(process.exitCode).toBe(1);
      } finally {
        process.exitCode = undefined;
      }
      expect(said).toHaveBeenLastCalledWith(expect.stringContaining(sentence));
      expect(said.mock.calls.flat().join(' ')).not.toContain('not-for-the-screen');
      expect(fs.readFileSync(settings, 'utf8')).toBe(text);
      expect(fs.readdirSync(path.join(dir, '.instar'), { recursive: true })).toEqual(before);
    }
  });

  it('asks a server bound to every IPv6 address on the IPv6 loopback', async (context) => {
    const server = net.createServer();
    const bound = await new Promise<boolean>((done) => { server.once('error', () => done(false)); server.listen({ port: 0, host: '::1' }, () => done(true)); });
    if (!bound) return context.skip();
    servers.push(server);
    const { checker } = stopped();
    expect(await rollbackWhileStopped({ checker, port: (server.address() as net.AddressInfo).port, host: '::' })).toMatchObject({ success: false, message: expect.stringContaining('may be listening') });
  });

  it('takes only a refused connection as "nobody listens"', async () => {
    expect(await mayBeListening(await port(false))).toBe(false);
    expect(await mayBeListening(await port(true))).toBe(true);
    expect(await mayBeListening(1, 'no-such-host.invalid', 200)).toBe(true);
  });
});

describe('the guards of the running server, which this command does not build', () => {
  const pool = { holdRowsOfFramework: vi.fn(() => ({ held: 1 })), restoreHeldRows: vi.fn(() => ({ restored: 1 })) };
  const agyGuard = (): ReturnType<typeof makeAgyDowngradeGuard> => makeAgyDowngradeGuard({
    defaultFramework: () => 'antigravity-cli', enabledFrameworks: () => ['antigravity-cli'], stateDir: dir,
    livePeerCount: () => 3, repointDefault: vi.fn(), rollForward: vi.fn(), record: vi.fn(),
  });

  it('all let the oldest allowed version pass and change nothing', () => {
    const before = fs.readdirSync(dir, { recursive: true });
    pool.holdRowsOfFramework.mockClear();
    expect(agyGuard()(OLDER, RUNNING, 'manual')).toBeNull();
    expect(createPairingPolicyDowngradeGuard(dir, () => true)(OLDER, RUNNING, 'manual')).toBeNull();
    expect(createPairingPolicyBeforeDowngrade(dir, () => true)(OLDER, RUNNING)).toBeUndefined();
    expect(makeAntigravityBeforeDowngrade(pool, dir)(OLDER)).toBeNull();
    expect(holdAgyPinsBeforeDowngrade(dir, OLDER).needed).toBe(false);
    expect(pool.holdRowsOfFramework).not.toHaveBeenCalled();
    expect(fs.readdirSync(dir, { recursive: true })).toEqual(before);
  });

  it('each acts just below its own limit, so the limit is the right one', () => {
    expect(agyGuard()(below(AGY_FRAMEWORK_MIN_VERSION), RUNNING, 'manual')).toEqual(expect.any(String));
    expect(createPairingPolicyDowngradeGuard(dir, () => true)(below(POLICY_MIN_VERSION), RUNNING, 'manual')).not.toBeNull();
    expect(() => createPairingPolicyBeforeDowngrade(dir, () => true)(below(POLICY_MIN_VERSION), RUNNING)).toThrow();
    expect(makeAntigravityBeforeDowngrade(pool, dir)(below(AGY_POOL_ROW_SKIP_MIN_VERSION))).toEqual(expect.any(Function));
    expect(holdAgyPinsBeforeDowngrade(dir, below(AGY_FRAMEWORK_MIN_VERSION)).needed).toBe(true);
  });

  it('are exactly the ones judged here: a new registration must be judged for this command first', () => {
    const src = path.join(__dirname, '..', '..', 'src');
    const found: Record<string, string[]> = {};
    for (const file of fs.readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'))) {
      const calls = [...fs.readFileSync(path.join(src, file), 'utf8').matchAll(/\.((?:add|set)(?:DowngradeGuard|BeforeDowngrade))\(/g)].map((m) => m[1]);
      if (calls.length > 0) found[file.split(path.sep).join('/')] = calls.sort();
    }
    expect(found).toEqual({
      'commands/antigravityWiring.ts': ['addBeforeDowngrade', 'addBeforeDowngrade', 'addDowngradeGuard'],
      'commands/server.ts': ['addBeforeDowngrade', 'addDowngradeGuard'],
    });
  });
});
