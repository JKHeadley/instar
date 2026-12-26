#!/usr/bin/env node
// Opt-in development distribution when the npm publishing account is unavailable.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [command, directory, agentHome] = process.argv.slice(2);
function run(cmd, args) {
  return execFileSync(cmd, args, { cwd: root, encoding: 'utf8', timeout: 600_000, maxBuffer: 64 * 1024 * 1024 });
}

if (command === 'pack' && directory && !agentHome) {
  const output = path.resolve(directory);
  fs.mkdirSync(output, { recursive: true });
  if (run('git', ['status', '--porcelain', '--untracked-files=normal']).trim()) {
    throw new Error('Development releases require a clean source revision');
  }
  const sourceSha = run('git', ['rev-parse', 'HEAD']).trim();
  const timestamp = run('git', ['show', '-s', '--format=%ct', 'HEAD']).trim();
  const packagePath = path.join(root, 'package.json');
  const original = fs.readFileSync(packagePath, 'utf8');
  const pkg = JSON.parse(original);
  if (!/^\d+\.\d+\.\d+$/.test(pkg.version)) throw new Error('Expected stable source version');
  // The newest ordinary version in npm's list. npm's own label for it ("latest") can stay behind for many releases.
  const stable = [JSON.parse(run('npm', ['view', 'instar', 'versions', '--json']))].flat()
    .filter((v) => /^\d+\.\d+\.\d+$/.test(v)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1);
  if (pkg.version !== stable) throw new Error('Source version must equal the published stable version for safe rollback and return to stable');
  const version = `${pkg.version}-dev.${timestamp}.${sourceSha.slice(0, 12)}`;
  try {
    fs.writeFileSync(packagePath, JSON.stringify({ ...pkg, version }, null, 2) + '\n');
    // A real build is mandatory. Universal native assets preserve support on
    // both Intel and Apple Silicon; the normal release checker verifies them.
    execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit', timeout: 600_000,
      env: { ...process.env, INSTAR_RELEASE_BUILD: '1' } });
    execFileSync(process.execPath, ['scripts/check-native-desktop-release.mjs'], { cwd: root, stdio: 'inherit' });
    const packed = JSON.parse(run('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', output]))[0];
    const tarball = path.basename(packed.filename);
    const sha512 = createHash('sha512').update(fs.readFileSync(path.join(output, tarball))).digest('hex');
    fs.writeFileSync(path.join(output, 'development-release.json'), JSON.stringify({ schema: 1,
      repository: 'JKHeadley/instar', sourceSha, version, tarball, sha512 }, null, 2) + '\n');
    console.log(JSON.stringify({ version, sourceSha, output }));
  } finally {
    fs.writeFileSync(packagePath, original);
  }
} else if (command === 'install' && directory && agentHome) {
  const output = path.resolve(directory);
  const home = path.resolve(agentHome);
  const manifest = JSON.parse(fs.readFileSync(path.join(output, 'development-release.json'), 'utf8'));
  if (manifest.schema !== 1 || manifest.repository !== 'JKHeadley/instar' ||
      !/^[a-f0-9]{40}$/.test(manifest.sourceSha) ||
      !/^instar-[\w.-]+\.tgz$/.test(manifest.tarball) ||
      !String(manifest.version).endsWith(`.${manifest.sourceSha.slice(0, 12)}`)) {
    throw new Error('Invalid development release manifest');
  }
  // The explicit target prevents an accidental install into the checkout.
  const config = JSON.parse(fs.readFileSync(path.join(home, '.instar/config.json'), 'utf8'));
  // Build native dependencies with the runtime that will actually boot this
  // agent, even when this installer is launched from a different checkout.
  const nodeDir = path.join(home, '.instar/bin');
  const targetNode = path.join(nodeDir, 'node');
  if (fs.existsSync(targetNode) && fs.realpathSync(targetNode) !== fs.realpathSync(process.execPath)) {
    const result = spawnSync(targetNode, [fileURLToPath(import.meta.url), ...process.argv.slice(2)], {
      stdio: 'inherit', env: { ...process.env, PATH: `${nodeDir}${path.delimiter}${process.env.PATH ?? ''}` },
    });
    if (result.error) throw result.error;
    process.exit(result.status ?? 1);
  }
  // npm's env-node shebang and lifecycle children must select this same Node.
  process.env.PATH = `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH ?? ''}`;
  const { UpdateChecker } = await import('../dist/core/UpdateChecker.js');
  const checker = new UpdateChecker({ stateDir: path.join(home, '.instar'), projectDir: home,
    port: config.port, projectName: config.projectName, hasTelegram: !!config.messaging });
  const result = await checker.applyDevelopmentArtifact({ path: path.join(output, manifest.tarball),
    version: manifest.version, sha512: manifest.sha512 });
  console.log(JSON.stringify(result, null, 2));
  if (!result.success) process.exitCode = 1;
  else console.log('Artifact installed. Request the normal session-aware server restart; do not kill active sessions.');
} else if (command === 'roll' && /^[a-f0-9]{40}$/.test(directory ?? '') && agentHome) {
  // Pool roll: followers first, lead last, stop at the first machine that is not serving the exact build in
  // time. A build that does not boot then costs one follower, never the lead or the whole pool; the machines
  // after it are left untouched. Run the same command again to resume: a machine already on the build
  // answers alreadyRunning. Exit codes: 0 all green, 1 red, 3 installed but the restart is deferred.
  const sourceSha = directory;
  const config = JSON.parse(fs.readFileSync(path.join(path.resolve(agentHome), '.instar/config.json'), 'utf8'));
  const token = process.env.INSTAR_AUTH_TOKEN || (typeof config.authToken === 'string' ? config.authToken : '');
  const call = async (method, route, body, timeoutMs) => {
    try {
      const r = await fetch(`http://127.0.0.1:${config.port}${route}`, { method, body: body && JSON.stringify(body),
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(timeoutMs) });
      return { status: r.status, json: await r.json().catch(() => null) };
    } catch {
      return { status: 0, json: null }; // the local server is down, restarting, or did not answer in time
    }
  };
  const poolAnswer = await call('GET', '/pool', undefined, 15_000);
  if (poolAnswer.status !== 200) {
    throw new Error(`The local server did not answer GET /pool (HTTP ${poolAnswer.status}; 0 means not reachable, 401 means set INSTAR_AUTH_TOKEN)`);
  }
  const pool = poolAnswer.json;
  const self = pool?.selfMachineId;
  // The local server forwards every call and restarts last, so it must be the lead.
  if (!self || (pool.router && pool.router.holdsLease !== true)) throw new Error('Run the roll on the lead machine of the pool');
  const order = [...(pool.machines ?? []).map((m) => m.machineId).filter((id) => id && id !== self), self];
  // The build is the signed candidate that publish.yml puts on npm for every landing: the same artifact the
  // install consoles stage. Where it came from is proved once, here: npm provenance signed for this
  // repository's publish workflow on main, for exactly this commit and run. Harm: with a stolen npm token
  // somebody else's build would otherwise reach every Mac, and the Macs hold the owner's credentials. The
  // sha512 of the verified bytes travels with every install call, and each installer checks it.
  const registry = 'https://registry.npmjs.org';
  const get = async (url, what) => {
    const r = await fetch(url, { signal: AbortSignal.timeout(5 * 60_000) });
    if (!r.ok) throw new Error(`${what}: HTTP ${r.status} from the npm registry`);
    return r;
  };
  const want = (await (await get(`${registry}/-/package/instar/dist-tags`, 'npm tags')).json())?.['signed-candidate'];
  const shape = /^\d+\.\d+\.\d+-dev\.([1-9]\d*)(\d{3})\.([a-f0-9]{12})$/.exec(want ?? '');
  if (!shape || shape[3] !== sourceSha.slice(0, 12)) {
    throw new Error(`The newest signed candidate on npm is ${want}, which is not a build of ${sourceSha}. Wait for that landing's Publish run, or roll the commit the newest candidate was built from.`);
  }
  const sha512 = createHash('sha512').update(Buffer.from(await (await get(`${registry}/instar/-/instar-${want}.tgz`, 'candidate tarball')).arrayBuffer())).digest('hex');
  const { verifyNpmProvenance, npmSigstoreVerifier } = await import('./signed-candidate-release.mjs');
  await verifyNpmProvenance(await (await get(`${registry}/-/npm/v1/attestations/instar@${want}`, 'candidate provenance')).json(),
    { version: want, sourceSha, signingRunId: shape[1] }, sha512, String(Number(shape[2])), npmSigstoreVerifier());
  for (const [i, machineId] of order.entries()) {
    const stop = (state, why, code) => {
      console.error(JSON.stringify({ [state]: machineId, why, untouched: order.slice(i + 1) }));
      process.exit(code);
    };
    const applied = await call('POST', '/updates/apply-development', { version: want, sha512, machineId }, 15 * 60_000 + 30_000);
    // The lead may restart before its own answer gets out; the version check below decides.
    if (applied.json?.ok !== true && !(applied.status === 0 && machineId === self)) stop('red', applied.json ?? `HTTP ${applied.status}`, 1);
    const deadline = Date.now() + 10 * 60_000;
    let seen = applied.json?.alreadyRunning === true ? want : null;
    while (seen !== want && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 10_000));
      seen = (await call('GET', `/updates/running-version?machineId=${encodeURIComponent(machineId)}`, undefined, 15_000)).json?.version ?? null;
    }
    if (seen !== want) {
      const deferred = applied.json?.restartDeferred;
      if (deferred) stop('installedRestartDeferred', `installed, restart deferred because ${deferred}; run the same command again once it has restarted`, 3);
      stop('red', `not serving ${want} after 10 minutes (last seen: ${seen})`, 1);
    }
    console.log(JSON.stringify({ green: machineId, version: want }));
  }
} else {
  console.error('Usage: node scripts/development-release.mjs pack OUTPUT_DIR\n' +
    '       node scripts/development-release.mjs install ARTIFACT_DIR AGENT_HOME\n' +
    '       node scripts/development-release.mjs roll SOURCE_SHA AGENT_HOME   (on the lead machine)');
  process.exitCode = 2;
}
