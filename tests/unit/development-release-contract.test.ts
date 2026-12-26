import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';

describe('development release entry points', () => {
  it('exposes explicit pack/install commands and rejects missing target homes', () => {
    const result = spawnSync(process.execPath, ['scripts/development-release.mjs', 'install', '/tmp/no-target'], { encoding: 'utf8' });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('AGENT_HOME');
  });

  it('roll takes a full 40-character commit id and an agent home, and touches nothing otherwise', () => {
    const short = spawnSync(process.execPath, ['scripts/development-release.mjs', 'roll', '123456789abc', '/tmp/no-target'], { encoding: 'utf8' });
    expect(short.status).toBe(2);
    expect(short.stderr).toContain('roll SOURCE_SHA AGENT_HOME');
    const noHome = spawnSync(process.execPath, ['scripts/development-release.mjs', 'roll', 'a'.repeat(40)], { encoding: 'utf8' });
    expect(noHome.status).toBe(2);
  });

  it('refuses a dirty release cut before touching package version or building', () => {
    // This checkout is normally clean in CI. Use a disposable git repo with
    // just the script, since this test is about its real admission boundary.
    const output = execFileSync(process.execPath, ['--input-type=module', '-e', `
      import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
      import {execFileSync,spawnSync} from 'node:child_process';
      const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dev-release-contract-'));
      try {
        fs.mkdirSync(path.join(dir,'scripts')); fs.copyFileSync('scripts/development-release.mjs',path.join(dir,'scripts/development-release.mjs'));
        fs.writeFileSync(path.join(dir,'package.json'),'{}');
        const git=(a)=>execFileSync('git',a,{cwd:dir,stdio:'pipe'});
        git(['init']); git(['add','package.json']);
        git(['-c','user.name=Test','-c','user.email=test@instar.local','commit','-m','initial']);
        fs.writeFileSync(path.join(dir,'package.json'),'changed');
        const result=spawnSync(process.execPath,[path.join(dir,'scripts/development-release.mjs'),'pack',path.join(dir,'out')],{encoding:'utf8'});
        process.stdout.write(JSON.stringify({status:result.status,error:result.stderr,package:fs.readFileSync(path.join(dir,'package.json'),'utf8')}));
      } finally {fs.rmSync(dir,{recursive:true,force:true});}
    `], { encoding: 'utf8' });
    const result = JSON.parse(output);
    expect(result.status).not.toBe(0);
    expect(result.error).toContain('clean source revision');
    expect(result.package).toBe('changed');
  });

  it.skipIf(process.platform === 'win32')('compares with the newest version npm holds, also while its label "latest" stays behind', { timeout: 60_000 }, () => {
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'dev-release-label-')));
    try {
      fs.mkdirSync(path.join(dir, 'repo', 'scripts'), { recursive: true });
      fs.copyFileSync('scripts/development-release.mjs', path.join(dir, 'repo', 'scripts', 'development-release.mjs'));
      fs.mkdirSync(path.join(dir, 'bin'));
      // The answers have the form npm 10 gives: bare text for one field, an indented JSON list for `versions --json`,
      // the signed candidates between the ordinary versions.
      fs.writeFileSync(path.join(dir, 'bin', 'npm'), `#!${process.execPath}
        const asked = process.argv.slice(2).join(' ');
        if (asked === 'view instar version') console.log('1.3.9');
        else if (asked === 'view instar versions --json') console.log(JSON.stringify(['1.3.2', '1.3.9', '1.3.10', '1.3.11-dev.48209103234001.123456789abc'], null, 2));
        else { console.error('stand-in npm: ' + asked); process.exit(3); }
      `, { mode: 0o755 });
      const git = (...args: string[]) => SafeGitExecutor.execSync(args, { cwd: path.join(dir, 'repo'), stdio: 'pipe', operation: 'tests/unit/development-release-contract.test.ts:label' });
      const pack = (version: string): string => {
        const manifest = path.join(dir, 'repo', 'package.json');
        fs.writeFileSync(manifest, JSON.stringify({ version }));
        git('add', '.');
        git('-c', 'user.name=Test', '-c', 'user.email=test@instar.local', 'commit', '-m', version);
        const result = spawnSync(process.execPath, [path.join(dir, 'repo', 'scripts', 'development-release.mjs'), 'pack', path.join(dir, 'out')],
          { encoding: 'utf8', timeout: 20_000, // fixed-deadline-ok: the first start of a program this test has just written
            env: { ...process.env, PATH: `${path.join(dir, 'bin')}${path.delimiter}${process.env.PATH}` } });
        expect(result.status).not.toBe(0);
        expect(JSON.parse(fs.readFileSync(manifest, 'utf8'))).toEqual({ version });
        return result.stderr;
      };
      git('init');
      expect(pack('1.3.10')).toContain('stand-in npm: run build'); // the check let it through to the build
      expect(pack('1.3.9')).toContain('Source version must equal the published stable version');
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/development-release-contract.test.ts:label' });
    }
  });

  it('publishes immutable prerelease assets with no npm account auth', () => {
    const workflow = fs.readFileSync('.github/workflows/development-release.yml', 'utf8');
    expect(workflow).toContain('ref: main');
    expect(workflow).toContain('development-release.mjs pack');
    expect(workflow).toContain('--target "$sha" --prerelease');
    expect(workflow).not.toContain('NPM_TOKEN');
    expect(workflow).not.toMatch(/run:.*npm publish/);
    expect(workflow).not.toContain('--clobber');
  });
});

/**
 * The roll installs code on every machine of the pool with nobody watching. These tests run the real script
 * in a child process and pin the two things that keep a bad build from taking the pool down: the order
 * (followers first, lead last) and the stop (the first machine that is not serving the build ends the roll and
 * the machines after it are never called). They also pin that nothing is called before the build's origin is
 * proved.
 *
 * Nothing real is reached. A preload module replaces `fetch` in the child (the pool server and the npm
 * registry are both scripted, and any other address throws), and a stand-in `npm` on PATH points the script's
 * verifier at a stand-in `sigstore` module, so the statement checks in verifyNpmProvenance run for real and
 * only the signature check is scripted. The preload also makes the script's ten-second sleeps return at once
 * and moves `Date.now` forward by the same amount, so the ten-minute wait per machine takes milliseconds.
 */
describe.skipIf(process.platform === 'win32')('pool roll: order, stops and what is checked first', () => {
  const SHA = `123456789abc${'d'.repeat(28)}`;
  const WANT = '1.3.1719-dev.48209103234001.123456789abc'; // run 48209103234, attempt 001
  const OLD = '1.3.1719-dev.48209000000001.abcdef123456';
  const TARBALL = Buffer.from('signed candidate bytes for the roll test');
  const SHA512 = createHash('sha512').update(TARBALL).digest('hex');
  const dirs: string[] = [];
  afterEach(() => { for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/development-release-contract.test.ts:roll' }); });

  const PRELOAD = `
    import fs from 'node:fs';
    const s = JSON.parse(fs.readFileSync(process.env.ROLL_TEST_SCENARIO, 'utf8'));
    const log = (entry) => fs.appendFileSync(process.env.ROLL_TEST_LOG, JSON.stringify(entry) + '\\n');
    const realSetTimeout = globalThis.setTimeout;
    const realNow = Date.now.bind(Date);
    let skipped = 0;
    globalThis.setTimeout = (fn, ms, ...rest) => { skipped += Number(ms) || 0; return realSetTimeout(fn, 0, ...rest); };
    Date.now = () => realNow() + skipped;
    const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    globalThis.fetch = async (input, init = {}) => {
      const url = new URL(String(input));
      if (url.hostname === 'registry.npmjs.org') {
        log({ registry: url.pathname });
        if (url.pathname === '/-/package/instar/dist-tags') return json(200, { latest: '1.3.1719', 'signed-candidate': s.tag });
        if (url.pathname === '/instar/-/instar-' + s.tag + '.tgz') return new Response(Buffer.from(s.tarballBase64, 'base64'), { status: 200 });
        if (url.pathname === '/-/npm/v1/attestations/instar@' + s.tag) return json(200, s.attestations);
        return json(404, {});
      }
      if (url.hostname !== '127.0.0.1') throw new Error('the roll test reached an address it does not script: ' + url.href);
      if (url.pathname === '/pool') return json(s.poolStatus, s.pool);
      if (url.pathname === '/updates/apply-development' && init.method === 'POST') {
        const body = JSON.parse(init.body);
        log({ apply: body.machineId, version: body.version, sha512: body.sha512 });
        const answer = s.apply[body.machineId];
        if (!answer) throw new TypeError('fetch failed');
        return json(answer.status, answer.json);
      }
      if (url.pathname === '/updates/running-version') {
        const machineId = url.searchParams.get('machineId');
        log({ poll: machineId });
        return json(200, { version: s.serving[machineId] ?? null });
      }
      throw new Error('the roll test reached a route it does not script: ' + url.pathname);
    };
  `;

  function attestations(sourceSha: string) {
    const repo = 'https://github.com/JKHeadley/instar';
    const statement = {
      _type: 'https://in-toto.io/Statement/v1', predicateType: 'https://slsa.dev/provenance/v1',
      subject: [{ name: `pkg:npm/instar@${WANT}`, digest: { sha512: SHA512 } }],
      predicate: {
        buildDefinition: {
          buildType: 'https://slsa-framework.github.io/github-actions-buildtypes/workflow/v1',
          internalParameters: { github: { event_name: 'workflow_dispatch' } },
          externalParameters: { workflow: { repository: repo, path: '.github/workflows/publish.yml', ref: 'refs/heads/main' } },
          resolvedDependencies: [{ uri: `git+${repo}@refs/heads/main`, digest: { gitCommit: sourceSha } }],
        },
        runDetails: { metadata: { invocationId: `${repo}/actions/runs/48209103234/attempts/1` } },
      },
    };
    return { attestations: [{ predicateType: 'https://slsa.dev/provenance/v1', bundle: { dsseEnvelope: { payload: Buffer.from(JSON.stringify(statement)).toString('base64') } } }] };
  }

  const ok = { status: 200, json: { ok: true, previousVersion: OLD, newVersion: WANT, restartRequested: true, restartDeferred: null } };
  type Answer = { status: number; json: unknown };
  interface Scenario {
    tag?: string; poolStatus?: number; holdsLease?: boolean; attestedSha?: string; signatureFails?: boolean;
    /** A machine with no entry does not answer at all (the call throws, as when its server is down). */
    apply?: Record<string, Answer>;
    serving?: Record<string, string>;
  }

  function roll(scenario: Scenario) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'roll-contract-'));
    dirs.push(dir);
    const home = path.join(dir, 'home');
    fs.mkdirSync(path.join(home, '.instar'), { recursive: true });
    // Port 9 (discard): if the preload were ever not loaded, the first real call fails and the script stops
    // before it reaches the registry or any server.
    fs.writeFileSync(path.join(home, '.instar/config.json'), JSON.stringify({ port: 9, authToken: 'roll-test-token' }));
    const sigstore = path.join(dir, 'global/npm/node_modules/sigstore');
    fs.mkdirSync(sigstore, { recursive: true });
    fs.writeFileSync(path.join(dir, 'global/npm/package.json'), '{}');
    fs.writeFileSync(path.join(sigstore, 'package.json'), JSON.stringify({ name: 'sigstore', version: '0.0.0', main: 'index.js' }));
    fs.writeFileSync(path.join(sigstore, 'index.js'), `
      const fs = require('node:fs');
      exports.verify = async (_bundle, options) => {
        fs.appendFileSync(process.env.ROLL_TEST_LOG, JSON.stringify({ verify: options.certificateIdentityURI }) + '\\n');
        if (process.env.ROLL_TEST_SIGNATURE_FAILS === '1') throw new Error('signature does not verify');
      };
    `);
    const bin = path.join(dir, 'bin');
    fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, 'npm'), `#!/bin/sh\nprintf '%s\\n' '${path.join(dir, 'global')}'\n`);
    fs.chmodSync(path.join(bin, 'npm'), 0o755);
    const preload = path.join(dir, 'preload.mjs');
    fs.writeFileSync(preload, PRELOAD);
    const scenarioFile = path.join(dir, 'scenario.json');
    const logFile = path.join(dir, 'calls.jsonl');
    fs.writeFileSync(logFile, '');
    fs.writeFileSync(scenarioFile, JSON.stringify({
      tag: scenario.tag ?? WANT,
      tarballBase64: TARBALL.toString('base64'),
      attestations: attestations(scenario.attestedSha ?? SHA),
      poolStatus: scenario.poolStatus ?? 200,
      // The lead is listed first on purpose: the order must come from the script, not from the list.
      pool: { selfMachineId: 'lead', router: { holdsLease: scenario.holdsLease ?? true }, machines: [{ machineId: 'lead' }, { machineId: 'f1' }, { machineId: 'f2' }] },
      apply: scenario.apply ?? { f1: ok, f2: ok, lead: ok },
      serving: scenario.serving ?? { f1: WANT, f2: WANT, lead: WANT },
    }));
    const result = spawnSync(process.execPath, ['--import', pathToFileURL(preload).href, 'scripts/development-release.mjs', 'roll', SHA, home], {
      encoding: 'utf8', timeout: 60_000,
      env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH ?? ''}`, ROLL_TEST_SCENARIO: scenarioFile, ROLL_TEST_LOG: logFile, ROLL_TEST_SIGNATURE_FAILS: scenario.signatureFails ? '1' : '0' },
    });
    const calls = fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as Record<string, string>);
    const lastLine = (text: string) => text.trim().split('\n').pop() ?? '';
    return {
      status: result.status, stdout: result.stdout, stderr: result.stderr, calls,
      applied: calls.filter((c) => c.apply).map((c) => c.apply),
      polled: calls.filter((c) => c.poll).map((c) => c.poll),
      stop: () => JSON.parse(lastLine(result.stderr)) as Record<string, unknown>,
    };
  }

  it('installs the followers first and the lead last, and sends every machine the digest of the verified bytes', () => {
    const r = roll({});
    expect(r.status).toBe(0);
    expect(r.applied).toEqual(['f1', 'f2', 'lead']);
    for (const call of r.calls.filter((c) => c.apply)) expect(call).toMatchObject({ version: WANT, sha512: SHA512 });
    expect(r.stdout.trim().split('\n').map((line) => JSON.parse(line))).toEqual([
      { green: 'f1', version: WANT }, { green: 'f2', version: WANT }, { green: 'lead', version: WANT },
    ]);
    // The origin of the build is proved once, against this repository's publish workflow on main, before any machine is called.
    const verified = r.calls.findIndex((c) => c.verify);
    expect(r.calls.filter((c) => c.verify)).toEqual([{ verify: 'https://github.com/JKHeadley/instar/.github/workflows/publish.yml@refs/heads/main' }]);
    expect(verified).toBeGreaterThan(-1);
    expect(verified).toBeLessThan(r.calls.findIndex((c) => c.apply));
  });

  it('stops at the first follower whose install is refused and never calls the machines after it', () => {
    const r = roll({ apply: { f1: { status: 500, json: { ok: false, reason: 'install-failed', detail: 'Development artifact checksum mismatch' } }, f2: ok, lead: ok } });
    expect(r.status).toBe(1);
    expect(r.stop()).toEqual({ red: 'f1', why: { ok: false, reason: 'install-failed', detail: 'Development artifact checksum mismatch' }, untouched: ['f2', 'lead'] });
    expect(r.applied).toEqual(['f1']);
    expect(r.polled).toEqual([]);
  });

  it('stops at a follower whose server does not answer the install call', () => {
    const r = roll({ apply: { f2: ok, lead: ok } });
    expect(r.status).toBe(1);
    expect(r.stop()).toEqual({ red: 'f1', why: 'HTTP 0', untouched: ['f2', 'lead'] });
    expect(r.applied).toEqual(['f1']);
  });

  it('a follower that installs but is not serving the build after ten minutes stops the roll before the lead', () => {
    const r = roll({ serving: { f1: WANT, f2: OLD, lead: WANT } });
    expect(r.status).toBe(1);
    expect(r.stop()).toMatchObject({ red: 'f2', untouched: ['lead'] });
    expect(String(r.stop().why)).toContain(`not serving ${WANT} after 10 minutes (last seen: ${OLD})`);
    expect(r.applied).toEqual(['f1', 'f2']);
    expect(r.stdout.trim().split('\n').map((line) => JSON.parse(line))).toEqual([{ green: 'f1', version: WANT }]);
  });

  it('a restart the gate deferred ends the roll with exit code 3, not red, and leaves the later machines untouched', () => {
    const deferred = { status: 200, json: { ok: true, previousVersion: OLD, newVersion: WANT, restartRequested: false, restartDeferred: 'held for in-flight work: a local verify is running' } };
    const r = roll({ apply: { f1: deferred, f2: ok, lead: ok }, serving: { f1: OLD, f2: WANT, lead: WANT } });
    expect(r.status).toBe(3);
    expect(r.stop()).toMatchObject({ installedRestartDeferred: 'f1', untouched: ['f2', 'lead'] });
    expect(String(r.stop().why)).toContain('held for in-flight work: a local verify is running');
    expect(r.applied).toEqual(['f1']);
  });

  it('the lead may restart before its own answer gets out: the version check decides, both ways', () => {
    const lost = roll({ apply: { f1: ok, f2: ok } });
    expect(lost.status).toBe(0);
    expect(lost.applied).toEqual(['f1', 'f2', 'lead']);
    expect(lost.stdout).toContain(JSON.stringify({ green: 'lead', version: WANT }));

    const down = roll({ apply: { f1: ok, f2: ok }, serving: { f1: WANT, f2: WANT, lead: OLD } });
    expect(down.status).toBe(1);
    expect(down.stop()).toMatchObject({ red: 'lead', untouched: [] });
  });

  it('a machine already serving the build is passed without waiting, so a second run resumes', () => {
    const already = { status: 200, json: { ok: true, alreadyRunning: true, newVersion: WANT } };
    const r = roll({ apply: { f1: already, f2: already, lead: already }, serving: {} });
    expect(r.status).toBe(0);
    expect(r.applied).toEqual(['f1', 'f2', 'lead']);
    expect(r.polled).toEqual([]);
  });

  it('calls no machine when it is not run on the lead, or when the local server refuses the token', () => {
    const follower = roll({ holdsLease: false });
    expect(follower.status).toBe(1);
    expect(follower.stderr).toContain('Run the roll on the lead machine of the pool');
    expect(follower.calls).toEqual([]);

    const unauthorised = roll({ poolStatus: 401 });
    expect(unauthorised.status).toBe(1);
    expect(unauthorised.stderr).toContain('401 means set INSTAR_AUTH_TOKEN');
    expect(unauthorised.calls).toEqual([]);
  });

  it('calls no machine when the newest signed candidate is a build of another commit', () => {
    const other = '1.3.1719-dev.48209103999001.abcdef123456';
    const r = roll({ tag: other });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(`The newest signed candidate on npm is ${other}, which is not a build of ${SHA}`);
    expect(r.applied).toEqual([]);
    expect(r.calls).toEqual([{ registry: '/-/package/instar/dist-tags' }]);
  });

  it('calls no machine when the signed statement names another commit, or when the signature does not verify', () => {
    const otherCommit = roll({ attestedSha: 'e'.repeat(40) });
    expect(otherCommit.status).toBe(1);
    expect(otherCommit.stderr).toContain('Signed SLSA statement differs');
    expect(otherCommit.applied).toEqual([]);

    const badSignature = roll({ signatureFails: true });
    expect(badSignature.status).toBe(1);
    expect(badSignature.stderr).toContain('signature does not verify');
    expect(badSignature.applied).toEqual([]);
  });
});
