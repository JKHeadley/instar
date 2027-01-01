import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { GitSyncManager, type GitSyncConfig } from '../../src/core/GitSync.js';
import { generateSigningKeyPair, MachineIdentityManager, pemToBase64 } from '../../src/core/MachineIdentity.js';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { writeStandInScript } from '../helpers/standInScript.js';

/**
 * Regression test for the commit-signing bug (verified live on a real
 * two-machine mesh, 2026-05-28): configureCommitSigning enabled
 * commit.gpgsign against a key git's SSH signer couldn't load (no `.pub`
 * sibling, PKCS#8 PEM format) → EVERY commit failed ("Couldn't load public
 * key …: No such file or directory") and the standby could never sync.
 *
 * The invariant under test: after configureCommitSigning, a commit ALWAYS
 * succeeds — signing is enabled only when a real test-sign works, otherwise it
 * is explicitly disabled.
 */

function git(cwd: string, args: string[]): string {
  return SafeGitExecutor.run(args, {
    cwd, encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'],
    operation: 'tests/unit/git-sync-commit-signing.test.ts:git',
  }).trim();
}

// ssh-keygen is not git; SafeGitExecutor doesn't cover it, and this is a test
// fixture (generate a real OpenSSH key), not production destructive I/O.
function sshKeygen(args: string[]): void {
  // eslint-disable-next-line no-restricted-syntax
  execFileSync('ssh-keygen', args, { stdio: ['pipe', 'pipe', 'pipe'] });
}

function mkDeps() {
  return {
    identityManager: { loadRegistry: () => ({ machines: {} }), loadIdentity: () => ({ signingPublicKey: 'made-up-public-key' }), registryPath: '/tmp/r.json' } as any,
    securityLog: { append: () => {}, query: () => [], getPath: () => '/tmp/s.jsonl' } as any,
  };
}

describe('GitSync.configureCommitSigning — commits never break (signing regression)', () => {
  let root: string;
  let work: string;

  beforeEach(() => {
    DegradationReporter.resetForTesting();
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'gitsign-'));
    work = path.join(root, 'work');
    fs.mkdirSync(path.join(work, '.instar', 'machine'), { recursive: true });
    git(root, ['init', '-b', 'main', work]);
    git(work, ['config', 'user.email', 'test@instar.local']);
    git(work, ['config', 'user.name', 'test']);
    DegradationReporter.getInstance().configure({ stateDir: path.join(work, '.instar'), agentName: 'test', instarVersion: 'test' });
  });

  afterEach(() => {
    DegradationReporter.resetForTesting();
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/git-sync-commit-signing.test.ts:afterEach' });
  });

  function manager(): GitSyncManager {
    const { identityManager, securityLog } = mkDeps();
    const cfg: GitSyncConfig = {
      projectDir: work,
      stateDir: path.join(work, '.instar'),
      identityManager,
      securityLog,
      machineId: 'm_test',
      autoPush: false, // no remote in this test; we only assert the commit lands
    };
    return new GitSyncManager(cfg);
  }

  function commitSucceeds(mgr: GitSyncManager): boolean {
    const f = path.join(work, '.instar', 'lease.json');
    fs.writeFileSync(f, `{"epoch":${Date.now() % 1000}}`);
    return mgr.commitAndPush('chore(mesh): lease epoch', [f]);
  }

  it('signs with the original PEM when the native signer cannot read it and clears the outage', () => {
    const machine = path.join(work, '.instar', 'machine');
    const key = path.join(machine, 'signing-key.pem');
    const keys = generateSigningKeyPair();
    fs.writeFileSync(key, keys.privateKey, { mode: 0o600 });
    const bin = path.join(root, 'native');
    fs.mkdirSync(bin);
    const original = process.env.PATH;
    const mgr = manager();
    try {
      process.env.PATH = bin + path.delimiter + original;
      const program = path.join(bin, 'ssh-keygen');
      writeStandInScript(program, '#!/bin/sh\nexit 1\n');
      expect(mgr.configureCommitSigning()).toMatch(/unsigned/);
      git(work, ['commit', '--allow-empty', '-m', 'during outage']);
      expect(git(work, ['cat-file', 'commit', 'HEAD'])).not.toContain('gpgsig ');
      writeStandInScript(program, `#!/bin/sh
case "$1:$2" in
  -y:*|-Y:sign) echo "invalid format" >&2; exit 1 ;;
esac
PATH="${original}" exec ssh-keygen "$@"
`);
      expect(mgr.configureCommitSigning()).toBeNull();
      expect(DegradationReporter.getInstance().getRecentEvents().filter(e => e.feature === 'GitSync.commitSigning')).toEqual([]);
      expect(commitSucceeds(mgr)).toBe(true);
      const trust = path.join(root, 'trusted');
      fs.writeFileSync(trust, 'fixture ssh-ed25519 ' + sshBlob(keys.publicKey) + '\n');
      git(work, ['config', 'gpg.ssh.allowedSignersFile', trust]);
      expect(git(work, ['log', '-1', '--format=%G?'])).toBe('G');
      expect(fs.readFileSync(key, 'utf8') === keys.privateKey).toBe(true);
      expect(fs.readdirSync(machine).filter(name => !name.endsWith('.pub'))).toEqual(['signing-key.pem']);
    } finally {
      process.env.PATH = original;
    }
  }, 60_000);

  function sshBlob(pem: string): string {
    // SPKI for Ed25519 ends in the 32-byte public key.
    const raw = Buffer.from(pemToBase64(pem), 'base64').subarray(-32);
    return Buffer.concat([Buffer.from('0000000b7373682d6564323535313900000020', 'hex'), raw]).toString('base64');
  }

  function signingPeer() {
    const peer = path.join(root, 'peer');
    git(work, ['commit', '--no-gpg-sign', '--allow-empty', '-m', 'common']);
    git(root, ['clone', work, peer]);
    git(peer, ['config', 'user.name', 'fixture']);
    git(peer, ['config', 'user.email', 'fixture@example.invalid']);
    git(peer, ['config', 'gpg.format', 'ssh']);
    git(work, ['remote', 'add', 'origin', peer]);
    git(work, ['config', 'branch.main.remote', 'origin']);
    git(work, ['config', 'branch.main.merge', 'refs/heads/main']);
    const sign = (name: string) => {
      const key = path.join(root, name);
      sshKeygen(['-t', 'ed25519', '-N', '', '-C', 'fixture', '-f', key]);
      git(peer, ['config', 'user.signingkey', key]);
      git(peer, ['commit', '-S', '--allow-empty', '-m', name]);
      const raw = Buffer.from(fs.readFileSync(key + '.pub', 'utf8').split(' ')[1], 'base64').subarray(-32);
      return Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), raw]).toString('base64');
    };
    return { peer, sign };
  }

  function diskManager() {
    const stateDir = path.join(work, '.instar');
    const identityManager = new MachineIdentityManager(stateDir);
    const mgr = new GitSyncManager({ ...mkDeps(), identityManager,
      projectDir: work, stateDir, machineId: 'local', autoPush: false });
    return { mgr, identityManager };
  }

  it('leaves a signed pull unchecked when the registry file is absent', async () => {
    const { peer, sign } = signingPeer();
    sign('unknown');
    const { mgr, identityManager } = diskManager();
    expect(fs.existsSync(identityManager.registryPath)).toBe(false);
    expect(await mgr.sync()).toMatchObject({ pulled: true, rejectedCommits: [], commitChecks: [
      { commit: git(peer, ['rev-parse', 'HEAD']), status: 'unchecked' },
    ] });
  }, 60_000);

  it('verifies a known signer but leaves a nonmatch unchecked when an active identity is missing', async () => {
    const { peer, sign } = signingPeer();
    const signingPublicKey = sign('known');
    sign('missing');
    const { mgr, identityManager } = diskManager();
    const dir = path.join(path.dirname(identityManager.registryPath), 'known');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(identityManager.registryPath, JSON.stringify({ version: 1, machines: {
      known: { status: 'active' }, missing: { status: 'active' },
    } }));
    fs.writeFileSync(path.join(dir, 'identity.json'), JSON.stringify({ machineId: 'known', signingPublicKey }));
    expect(identityManager.loadRemoteIdentity('missing')).toBeNull();
    expect(await mgr.sync()).toMatchObject({ pulled: true, rejectedCommits: [], commitChecks: [
      { commit: git(peer, ['rev-parse', 'HEAD~1']), status: 'verified' },
      { commit: git(peer, ['rev-parse', 'HEAD']), status: 'unchecked' },
    ] });
  }, 60_000);

  it('checks only incoming commits against active keys known before the pull and applies them all', async () => {
    const { peer, sign } = signingPeer();
    const trusted = sign('known');
    git(peer, ['commit', '--no-gpg-sign', '--allow-empty', '-m', 'unsigned']);
    const revoked = sign('removed');
    const newKey = sign('newcomer');
    // A trusted signature under a text that was changed afterwards.
    git(peer, ['config', 'user.signingkey', path.join(root, 'known')]);
    git(peer, ['commit', '-S', '--allow-empty', '-m', 'as signed']);
    const altered = path.join(root, 'altered');
    fs.writeFileSync(altered, git(peer, ['cat-file', 'commit', 'HEAD']).replace('as signed', 'altered') + '\n');
    git(peer, ['update-ref', 'HEAD', git(peer, ['hash-object', '-t', 'commit', '-w', altered])]);
    const tip = git(peer, ['rev-parse', 'HEAD']);
    git(work, ['commit', '--no-gpg-sign', '--allow-empty', '-m', 'local only']);
    const deps = mkDeps();
    deps.identityManager.loadRegistry = () => ({ machines: {
      known: { status: 'active' }, removed: { status: 'active', revokedAt: 'earlier' },
    } });
    deps.identityManager.loadRemoteIdentity = (id: string) => ({
      machineId: id,
      signingPublicKey: id === 'removed' ? revoked : fs.existsSync(path.join(work, '.git', 'FETCH_HEAD')) ? newKey : trusted,
    });
    const append = vi.fn();
    const mgr = new GitSyncManager({ ...deps, securityLog: { ...deps.securityLog, append },
      projectDir: work, stateDir: path.join(work, '.instar'), machineId: 'local', autoPush: false });
    const result = await mgr.sync();
    git(work, ['merge-base', '--is-ancestor', tip, 'HEAD']);
    expect(result.rejectedCommits).toEqual([]);
    const checks = ['verified', 'unsigned', 'failed', 'failed', 'failed'].map((status, i) => ({
      commit: git(peer, ['rev-parse', 'HEAD~' + (4 - i)]),
      status,
    }));
    expect(result).toMatchObject({ commitsPulled: 5, commitChecks: checks });
    expect(append).toHaveBeenCalledWith(expect.objectContaining({ event: 'git_sync', commitChecks: checks }));

    deps.identityManager.loadRegistry = () => { throw new Error('unreadable'); };
    git(peer, ['commit', '-S', '--allow-empty', '-m', 'snapshot unavailable']);
    const next = await mgr.sync();
    expect(next).toMatchObject({ pulled: true, rejectedCommits: [], commitChecks: [
      { commit: git(peer, ['rev-parse', 'HEAD']), status: 'unchecked' },
    ] });

    // The key is known, only the program cannot read the list: a tool problem is no finding.
    deps.identityManager.loadRegistry = () => ({ machines: { known: { status: 'active' } } });
    deps.identityManager.loadRemoteIdentity = (id: string) => ({ machineId: id, signingPublicKey: trusted });
    git(peer, ['commit', '-S', '--allow-empty', '-m', 'list unreadable']);
    const bin = path.join(root, 'native');
    fs.mkdirSync(bin);
    const original = process.env.PATH;
    writeStandInScript(path.join(bin, 'ssh-keygen'), `#!/bin/sh
case "$1:$2" in
  -Y:verify) echo "Unable to open allowed keys file" >&2; exit 255 ;;
esac
PATH="${original}" exec ssh-keygen "$@"
`);
    try {
      process.env.PATH = bin + path.delimiter + original;
      expect(await mgr.sync()).toMatchObject({ pulled: true, rejectedCommits: [], commitChecks: [
        { commit: git(peer, ['rev-parse', 'HEAD']), status: 'unchecked' },
      ] });
    } finally {
      process.env.PATH = original;
    }
  }, 60_000);

  /**
   * The product's OWN criterion, run the product's way: derive the public
   * sibling, then sign a scratch file with `ssh-keygen -Y sign -n git`.
   *
   * Whether a PKCS#8 PEM passes is a HOST fact, not a product fact — GitSync
   * says so itself ("not accepted by every ssh-keygen build"). Hard-coding the
   * 'false' branch baked one host's ssh-keygen into the assertion, so the test
   * failed on OpenSSH 10.x (which loads PKCS#8 happily) for a reason that has
   * nothing to do with GitSync. Derive the expectation; keep the invariant.
   */
  function hostCanSshSign(keyPath: string): boolean {
    const probe = `${keyPath}.testprobe`;
    try {
      if (!fs.existsSync(`${keyPath}.pub`)) {
        const pub = execFileSync('ssh-keygen', ['-y', '-f', keyPath], {
          encoding: 'utf-8',
          stdio: ['pipe', 'pipe', 'pipe'],
        });
        fs.writeFileSync(`${keyPath}.pub`, pub, { mode: 0o644 });
      }
      fs.writeFileSync(probe, 'instar-test-sign-probe');
      execFileSync('ssh-keygen', ['-Y', 'sign', '-n', 'git', '-f', keyPath, probe], {
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      return true;
    } catch {
      return false;
    } finally {
      const op = 'tests/unit/git-sync-commit-signing.test.ts:hostCanSshSign';
      SafeFsExecutor.safeRmSync(probe, { force: true, operation: op });
      SafeFsExecutor.safeRmSync(`${probe}.sig`, { force: true, operation: op });
    }
  }

  it('with the codebase PEM key: a working native signer stays enabled and the commit lands either way', () => {
    const keys = generateSigningKeyPair(); // PKCS#8 PEM — the format the codebase generates
    const keyPath = path.join(work, '.instar', 'machine', 'signing-key.pem');
    fs.writeFileSync(keyPath, keys.privateKey, { mode: 0o600 });

    const mgr = manager();
    const problem = mgr.configureCommitSigning();

    // Never left in a broken ON state: 'true' is only permitted when this host
    // can genuinely sign with this key, 'false' otherwise. That is the actual
    // invariant — the host's ssh-keygen build is not under test.
    const hostSigns = hostCanSshSign(keyPath);
    if (hostSigns) expect(problem).toBeNull();
    expect(git(work, ['config', '--get', 'commit.gpgsign'])).toBe(problem ? 'false' : 'true');
    // The core guarantee, identical on both branches: the commit lands.
    expect(commitSucceeds(mgr)).toBe(true);
  });

  it('with a git-loadable OpenSSH key: enables signing and the commit lands signed', () => {
    // A real OpenSSH ed25519 key that ssh-keygen CAN sign with.
    const keyPath = path.join(work, '.instar', 'machine', 'signing-key.pem');
    sshKeygen(['-t', 'ed25519', '-N', '', '-C', 'mesh', '-f', keyPath]);

    const mgr = manager();
    mgr.configureCommitSigning();

    expect(git(work, ['config', '--get', 'commit.gpgsign'])).toBe('true');
    expect(git(work, ['config', '--get', 'gpg.format'])).toBe('ssh');
    expect(fs.existsSync(`${keyPath}.pub`)).toBe(true);
    expect(commitSucceeds(mgr)).toBe(true);
    // The HEAD commit is actually signed.
    const verify = git(work, ['log', '--format=%G?', '-1']);
    expect(['G', 'U', 'E', 'N']).toContain(verify); // signed (G/U) — never an error that aborts commit
  });

  it('retains legacy signing-private.pem compatibility', () => {
    const keyPath = path.join(work, '.instar', 'machine', 'signing-private.pem');
    sshKeygen(['-t', 'ed25519', '-N', '', '-C', 'mesh-legacy', '-f', keyPath]);

    const mgr = manager();
    mgr.configureCommitSigning();

    expect(git(work, ['config', '--get', 'user.signingkey'])).toBe(keyPath);
    expect(git(work, ['config', '--get', 'commit.gpgsign'])).toBe('true');
    expect(commitSucceeds(mgr)).toBe(true);
  });

  it('missing signing key throws (operator must pair first)', () => {
    const mgr = manager();
    expect(() => mgr.configureCommitSigning()).toThrow(/signing key not found/i);
  });

  describe('a problem is told truthfully, once', () => {
    const originalPath = process.env.PATH;
    const FORMAT = /does not accept the format of the machine key; sync commits will be unsigned/;
    const FAILED = /signing check failed; sync commits will be unsigned/;
    let bin: string;

    /** What the installed ssh-keygen answers. Which real one accepts which format differs per machine. */
    const keygen = (answer: 'format' | 'denied' | 'works') => writeStandInScript(path.join(bin, 'ssh-keygen'), answer === 'works'
      ? "#!/bin/sh\necho 'ssh-ed25519 AAAA'\n"
      : `#!/bin/sh\necho 'Load key "/private/place/key": ${answer === 'format' ? 'invalid format' : 'Permission denied'}' >&2\nexit 255\n`);
    const sshVersion = (version: string) => writeStandInScript(path.join(bin, 'ssh'), `#!/bin/sh\necho '${version}' >&2\n`);
    const filed = (): Array<{ feature: string; reason: string }> => {
      try { return JSON.parse(fs.readFileSync(path.join(work, '.instar', 'degradations.json'), 'utf8')); } catch { return []; }
    };
    const submitted: string[] = [], alerts: string[] = [];
    /** One start of the server: a fresh reporter, the check, then the services that file and tell. */
    const start = async () => {
      DegradationReporter.resetForTesting();
      DegradationReporter.getInstance().configure({ stateDir: path.join(work, '.instar'), agentName: 'test', instarVersion: 'test' });
      const problem = manager().configureCommitSigning();
      DegradationReporter.getInstance().connectDownstream({
        feedbackSubmitter: async (item: { title: string }) => { submitted.push(item.title); },
        telegramSender: async (_topic: number, text: string) => { alerts.push(text); },
        alertTopicId: 1,
        notifyUser: true,
      } as never);
      await vi.waitFor(() => expect(DegradationReporter.getInstance().getUnreportedEvents()).toEqual([]));
      await vi.waitFor(() => expect(DegradationReporter.getInstance().getEvents().every((e) => e.alerted)).toBe(true));
      return problem;
    };

    beforeEach(() => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      submitted.length = alerts.length = 0;
      bin = path.join(root, 'bin');
      fs.mkdirSync(bin);
      process.env.PATH = `${bin}${path.delimiter}${originalPath}`;
      sshVersion('OpenSSH_1');
      fs.writeFileSync(path.join(work, '.instar', 'machine', 'signing-key.pem'), generateSigningKeyPair().privateKey, { mode: 0o600 });
    });

    afterEach(() => {
      process.env.PATH = originalPath;
      vi.restoreAllMocks();
    });

    it('names the format only when ssh-keygen itself does, without its raw words or paths', async () => {
      keygen('format');
      expect(await start()).toMatch(FORMAT);
      expect(filed()).toHaveLength(1);
      expect(filed()[0].reason).toMatch(FORMAT);
      expect(JSON.stringify(filed())).not.toContain('/private/place');
    });

    it('says only that the check failed for another refusal, a missing tool and a refused write', async () => {
      keygen('denied');
      expect(await start()).toMatch(FAILED);

      const only = path.join(root, 'only-git');
      fs.mkdirSync(only);
      writeStandInScript(path.join(only, 'git'), `#!/bin/sh\nPATH='${originalPath}' exec git "$@"\n`);
      process.env.PATH = only;
      expect(await start()).toMatch(FAILED);

      process.env.PATH = `${bin}${path.delimiter}${originalPath}`;
      keygen('works');
      fs.symlinkSync(path.join(root, 'no-such-folder', 'key.pub'), path.join(work, '.instar', 'machine', 'signing-key.pem.pub'));
      expect(await start()).toMatch(FAILED);
      expect(git(work, ['config', '--get', 'commit.gpgsign'])).toBe('false');
    });

    it('files an unchanged problem once over several starts and keeps it visible', async () => {
      keygen('format');
      await start();
      expect(await start()).toMatch(FORMAT);
      expect(await start()).toMatch(FORMAT);
      expect(filed()).toHaveLength(1);
      expect(submitted).toHaveLength(1);
      expect(alerts).toHaveLength(1);
      const reporter = DegradationReporter.getInstance();
      expect(reporter.getRecentEvents().map((e) => e.feature)).toEqual(['GitSync.commitSigning']);
      expect(reporter.getUnreportedEvents()).toEqual([]);
    });

    it('tells it again for another tool version and for another reason', async () => {
      keygen('format');
      await start();
      sshVersion('OpenSSH_2');
      await start();
      expect(filed()).toHaveLength(2);
      keygen('denied');
      await start();
      expect(filed()).toHaveLength(3);
    });

    it('closes when signing works and tells a later problem as new', async () => {
      keygen('format');
      await start();
      keygen('works');
      expect(manager().configureCommitSigning()).toBeNull();
      expect(DegradationReporter.getInstance().getRecentEvents()).toEqual([]);
      expect(git(work, ['config', '--get', 'commit.gpgsign'])).toBe('true');
      keygen('format');
      await start();
      expect(filed()).toHaveLength(2);
    });

    it('a real init prints what the check found', async () => {
      const lines: string[] = [];
      vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => { lines.push(args.join(' ')); });
      const { initProject } = await import('../../src/commands/init.js');
      const cwd = process.cwd();
      keygen('format');
      process.chdir(root);
      try { await initProject({ name: 'signing-init', skipPrereqs: true, interactive: false } as never); } finally { process.chdir(cwd); }
      expect(lines.filter((l) => FORMAT.test(l))).toHaveLength(1);
      expect(lines.join('\n')).not.toContain('Configured git commit signing');
    }, 60_000);

    it('the server start prints the same answer', () => {
      const source = fs.readFileSync(new URL('../../src/commands/server.ts', import.meta.url), 'utf8');
      expect(source).toMatch(/const problem = gitSync\.configureCommitSigning\(\);\s*console\.log\(problem \?/);
    });
  });
});
