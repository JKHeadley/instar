// @ts-nocheck -- moved from tests/release/*.test.mjs (plain JavaScript over parsed YAML); its checks are runtime assertions.
import { describe, it } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import yaml from 'js-yaml';
import {
  candidateTag,
  candidateVersion,
  compareTags,
  requireStableHold,
  verifyNpmProvenance,
} from '../../scripts/signed-candidate-release.mjs';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const workflow = yaml.load(read('.github/workflows/publish.yml'));
// The one step that holds the npm token, exactly as it was reviewed. A change to that step fails here until
// someone reads the new text and updates this file with it.
const reviewedTokenStep = read('tests/fixtures/signed-candidate-publish-step.sh');
const registryLookup = /npm view "instar@\$version" version .*--registry https:\/\/registry\.npmjs\.org/;

function checkRetryAsksFirst(script) {
  const lines = script.split('\n').map((line) => line.trim()).filter((line) => !line.startsWith('#'));
  const lookup = lines.findIndex((line) => registryLookup.test(line));
  const publish = lines.findIndex((line) => line.startsWith('npm publish '));
  assert.ok(lookup >= 0, 'a retry asks the registry for this exact version');
  assert.ok(publish > lookup, 'a retry asks the registry before it publishes');
}

function checkTokenStep(script) {
  assert.equal(script, reviewedTokenStep, 'the step with the npm token differs from the reviewed text');
  checkRetryAsksFirst(script);
}

const sha = 'abcd'.repeat(10);
const candidate = candidateVersion('1.3.2214', sha, '12345', '1');

describe('signed candidate version and containment', () => {
  it('accepts one exact SHA, generates a unique prerelease per signing run attempt, and rejects unsafe inputs', () => {
    assert.equal(candidate, '1.3.2214-dev.12345001.abcdabcdabcd');
    assert.notEqual(candidateVersion('1.3.2214', sha, '12345', '2'), candidate);
    assert.notEqual(candidateVersion('1.3.2214', sha, '12346', '1'), candidate);
    for (const inputs of [
      ['main', sha, '12345', '1'],
      ['1.3.2214', 'main', '12345', '1'],
      ['1.3.2214', sha + ' ' + sha, '12345', '1'],
      ['1.3.2214', sha, '0', '1'],
      ['1.3.2214', sha, '12345', '001'],
      ['1.3.2214', '0' + '1'.repeat(39), '12345', '1'],
    ]) {
      assert.throws(() => candidateVersion(...inputs), /Invalid/);
    }
    const exactRoute = read('src/localVerify/lineSteward/lineStewardRoutes.ts');
    const updater = read('src/core/UpdateChecker.ts');
    const routePattern = exactRoute.match(/const VERSION_RE = \/(.*)\//)?.[1];
    const updatePattern = updater.match(/if \(!\/(.*)\/\.test\(version\)\) throw new Error\('installExactVersion/)?.[1];
    for (const pattern of [routePattern, updatePattern]) {
      assert.ok(pattern);
      assert.equal(new RegExp(pattern).test('1.3.2214'), true);
      assert.equal(new RegExp(pattern).test(candidate), false);
    }
  });

  it('fails closed on absent/invalid stable holds and any noncandidate dist-tag change', () => {
    assert.doesNotThrow(() => requireStableHold({ tier: 'hold' }));
    assert.throws(() => requireStableHold(undefined), /must be hold/);
    assert.throws(() => requireStableHold({ tier: 'patch' }), /must be hold/);
    const before = { latest: '1.3.2214', beta: '1.4.0-beta.1' };
    const after = { ...before, [candidateTag]: candidate };
    assert.doesNotThrow(() => compareTags(before, after, candidate));
    assert.throws(() => compareTags(before, { ...after, latest: candidate }, candidate), /latest/);
    assert.throws(() => compareTags(before, { latest: before.latest, [candidateTag]: candidate }, candidate), /beta/);
    assert.throws(() => compareTags(before, before, candidate), /candidate tag/);
  });
});

describe('candidate dispatch in the official publish workflow', () => {
  const candidateJobs = ['prepare-candidate', 'publish-candidate', 'verify-candidate'];
  const publish = workflow.jobs['publish-candidate'];
  const stable = workflow.jobs.publish;

  it('keeps stable writes push-only and gates dispatch on canonical protected main', () => {
    assert.deepEqual(workflow.on.push.branches, ['main']);
    assert.deepEqual(Object.keys(workflow.on.workflow_dispatch.inputs), ['source-sha']);
    // A dispatched candidate queues in its own group so a later push run cannot cancel it; every push run stays in 'publish'.
    assert.equal(workflow.concurrency.group, "${{ github.event_name == 'workflow_dispatch' && 'publish-candidate' || 'publish' }}");
    assert.equal(workflow.concurrency['cancel-in-progress'], false);
    assert.match(stable.if, /^github\.event_name == 'push'/);
    assert.doesNotMatch(stable.if, /workflow_dispatch/);
    assert.match(workflow.jobs['build-desktop-host'].if, /github\.event_name == 'workflow_dispatch'.*github\.ref_protected/);
    assert.equal(publish.environment, 'npm-publish');
    assert.match(publish.if, /refs\/heads\/main/);
    assert.match(publish.if, /github\.ref_protected/);
    assert.match(publish.if, /JKHeadley\/instar/);
    for (const name of candidateJobs) {
      const job = workflow.jobs[name];
      assert.match(job.if, /^github\.event_name == 'workflow_dispatch'/);
      assert.equal(job.permissions['id-token'], name === 'publish-candidate' ? 'write' : undefined);
      assert.equal(job.permissions.contents, 'read');
      for (const step of job.steps.filter(({ uses }) => uses?.includes('checkout'))) {
        assert.equal(step.with['persist-credentials'], false);
        assert.match(step.with.ref, /github\.workflow_sha|build-desktop-host\.outputs\.source_sha/);
      }
      if (name !== 'publish-candidate') {
        assert.doesNotMatch(JSON.stringify(job), /NODE_AUTH_TOKEN|NPM_TOKEN|RELEASE_TOKEN|MACOS_SIGNING/);
      }
    }
  });

  it('runs the existing hosted signer only after verifying the exact protected candidate source', () => {
    const native = workflow.jobs['build-desktop-host'];
    const prepare = workflow.jobs['prepare-candidate'];
    const pin = native.steps.find(({ name }) => name?.includes('Verify the exact candidate source'));
    const signer = native.steps.find(({ name }) => name === 'Import macOS signing identity');
    assert.equal(native['runs-on'], 'macos-latest');
    assert.ok(pin && signer && native.steps.indexOf(pin) < native.steps.indexOf(signer));
    assert.match(native.steps[0].with.ref, /workflow_dispatch.*github\.sha/);
    assert.match(pin.run, /"\$SOURCE_SHA" == "\$GITHUB_SHA"/);
    assert.match(pin.run, /git rev-parse HEAD/);
    assert.match(pin.run, /merge-base --is-ancestor/);
    assert.match(pin.run, /require-hold/);
    assert.equal(native.steps.filter(({ name }) => name === 'Import macOS signing identity').length, 1);
    assert.ok(native.steps.some(({ name }) => name?.includes('Require the normal release signing identity')));
    assert.equal(prepare.needs, 'build-desktop-host');
    const build = JSON.stringify(prepare);
    for (const required of [
      'build-desktop-host.outputs.native-artifact',
      'check-native-desktop-release.mjs',
      'verify-codex-stage-b-release-evidence.mjs',
      'check:contract-evidence',
      'check:upgrade-guide',
    ]) {
      assert.ok(build.includes(required), required);
    }
    assert.doesNotMatch(build, /signing identity|MACOS_SIGNING/);
  });

  it('builds and rechecks the newest stable base while the public tag lags behind', async () => {
    const command = 'node scripts/resolve-publish-version.mjs --highest-published';
    const pin = workflow.jobs['build-desktop-host'].steps.find(step => step.name?.includes('Verify the exact candidate source'));
    const build = workflow.jobs['prepare-candidate'].steps.find(step => step.id === 'build');
    const ready = publish.steps.find(step => step.id === 'ready');
    assert.ok(pin.run.includes(`stable_base="$(${command})"`));
    assert.ok(build.run.includes(`STABLE_BASE="$(${command})"`));
    assert.ok(ready.run.includes(`[[ "$(${command})" == "$STABLE_BASE" ]]`));
    assert.doesNotMatch(ready.run, /\.latest.*== "\$STABLE_BASE"/);
    const { highestPublishedVersion } = await import('../../scripts/resolve-publish-version.mjs');
    const tags = { latest: '1.0.9', fleet: '1.0.10' };
    const base = highestPublishedVersion([tags.latest, tags.fleet, '1.0.11-dev.1']);
    assert.equal(base, tags.fleet);
    const version = candidateVersion(base, 'a'.repeat(40), '12', '1');
    assert.match(version, /^1\.0\.10-dev\./);
    const after = { ...tags, [candidateTag]: version };
    assert.doesNotThrow(() => compareTags(tags, after, version));
    for (const key of ['latest', 'fleet']) {
      assert.throws(() => compareTags(tags, { ...after, [key]: version }, version), /tag changed/);
    }
  });

  it('verifies ancestry, stable hold and artifact integrity before the sole tag-scoped candidate publish', () => {
    const steps = candidateJobs.flatMap((name) => workflow.jobs[name].steps);
    const publishers = steps.filter(({ run }) => /^\s*npm publish\b/m.test(run ?? ''));
    assert.equal(publishers.length, 1);
    const publisher = publishers[0];
    const ready = publish.steps.find(({ id }) => id === 'ready');
    assert.ok(ready && publish.steps.indexOf(ready) + 1 === publish.steps.indexOf(publisher));
    for (const check of [/merge-base --is-ancestor/, /require-hold/, /EXPECTED_SHA512/, /signed-candidate-release\.mjs verify/, /STABLE_BASE/]) {
      assert.match(ready.run, check);
    }
    assert.match(publisher.run, new RegExp(`npm publish --provenance --access public --tag ${candidateTag} --registry https://registry\\.npmjs\\.org --ignore-scripts`));
    assert.equal(publisher.env.TARBALL, '${{ steps.ready.outputs.tarball }}');
    assert.doesNotMatch(JSON.stringify(steps), /RELEASE_TOKEN|npm dist-tag\s|git push|git tag|upgrades\/next/);
    const verify = workflow.jobs['verify-candidate'].steps.find(({ run }) => run?.includes('registry-evidence'));
    assert.ok(verify.run.indexOf('registry-evidence "$candidate/tags-before.json"') < verify.run.indexOf('npm pack "instar@$version"'));
    assert.ok(verify.run.indexOf('verify "$candidate" "$expected_sha"') < verify.run.indexOf('npm install'));

  });

  it('exposes the existing npm secret only to one candidate publish command', () => {
    for (const name of candidateJobs) {
      assert.doesNotMatch(JSON.stringify(workflow.jobs[name].env ?? {}), /NPM_TOKEN|NODE_AUTH_TOKEN/);
    }
    const steps = candidateJobs.flatMap((name) => workflow.jobs[name].steps);
    const withToken = steps.filter((step) => /NPM_TOKEN|NODE_AUTH_TOKEN/.test(JSON.stringify(step)));
    assert.equal(withToken.length, 1);
    assert.ok(publish.steps.includes(withToken[0]));
    // The key only while the variable is not set. What each value does is run in publish-job-npm-version.test.ts.
    assert.equal(withToken[0].env.NODE_AUTH_TOKEN, "${{ vars.INSTAR_NPM_TRUSTED_PUBLISHING == '' && secrets.NPM_TOKEN || '' }}");
    assert.deepEqual(Object.keys(withToken[0].env).sort(), ['INSTAR_NPM_TRUSTED_PUBLISHING', 'NODE_AUTH_TOKEN', 'TARBALL']);
    checkTokenStep(withToken[0].run);
  });

  it('refuses an extra command in the step with the npm token, and a retry that does not ask the registry first', () => {
    const lines = reviewedTokenStep.split('\n');
    const at = lines.findIndex((line) => registryLookup.test(line));
    const without = lines.filter((_, i) => i !== at);
    assert.throws(() => checkTokenStep(`${reviewedTokenStep}echo done\n`), /differs from the reviewed text/);
    assert.throws(() => checkRetryAsksFirst(without.join('\n')), /for this exact version/);
    assert.throws(() => checkRetryAsksFirst([...without, lines[at]].join('\n')), /before it publishes/);
  });

  it('parses every run block as bash without executing it', () => {
    for (const job of Object.values(workflow.jobs)) {
      for (const step of job.steps.filter(({ run }) => run)) {
        const checked = spawnSync('bash', ['-n'], { input: step.run, encoding: 'utf8' });
        assert.equal(checked.status, 0, checked.stderr);
      }
    }
  });
});

describe('independent npm provenance', () => {
  const repository = 'https://github.com/JKHeadley/instar';
  const workflowFile = '.github/workflows/publish.yml';
  const branchRef = 'refs/heads/main';
  const predicateType = 'https://slsa.dev/provenance/v1';
  const sha512 = '0a'.repeat(64);
  const identity = { version: candidate, sourceSha: sha, signingRunId: '12345' };

  function provenance(change = () => {}) {
    const statement = {
      _type: 'https://in-toto.io/Statement/v1', predicateType,
      subject: [{ name: `pkg:npm/instar@${candidate}`, digest: { sha512 } }],
      predicate: {
        buildDefinition: {
          buildType: 'https://slsa-framework.github.io/github-actions-buildtypes/workflow/v1',
          internalParameters: { github: { event_name: 'workflow_dispatch' } },
          externalParameters: { workflow: { repository, path: workflowFile, ref: branchRef } },
          resolvedDependencies: [{ uri: `git+${repository}@${branchRef}`, digest: { gitCommit: sha } }],
        },
        runDetails: { metadata: { invocationId: `${repository}/actions/runs/12345/attempts/2` } },
      },
    };
    change(statement);
    return { attestations: [{ predicateType, bundle: { dsseEnvelope: { payload: Buffer.from(JSON.stringify(statement)).toString('base64') } } }] };
  }

  it('requires cryptographic verification with exact certificate and transparency policy', async () => {
    const response = provenance();
    let calls = 0;
    await verifyNpmProvenance(response, identity, sha512, '2', async (bundle, options) => {
      assert.equal(bundle, response.attestations[0].bundle);
      assert.deepEqual(options, {
        certificateIdentityURI: `${repository}/${workflowFile}@${branchRef}`,
        certificateIssuer: 'https://token.actions.githubusercontent.com',
        tlogThreshold: 1,
        ctLogThreshold: 1,
      });
      calls++;
    });
    assert.equal(calls, 1);
    await assert.rejects(verifyNpmProvenance(response, identity, sha512, '2', async () => {
      throw new Error('Untrusted signature');
    }), /Untrusted signature/);
  });

  it('rejects a signed statement for another source, digest, workflow, or run', async () => {
    for (const change of [
      ({ subject }) => { subject[0].digest.sha512 = '2'.repeat(128); },
      ({ predicate }) => { predicate.buildDefinition.resolvedDependencies[0].digest.gitCommit = 'e'.repeat(40); },
      ({ predicate }) => { predicate.buildDefinition.externalParameters.workflow.path = '.github/workflows/elsewhere.yml'; },
      ({ predicate }) => { predicate.runDetails.metadata.invocationId += '0'; },
    ]) {
      await assert.rejects(verifyNpmProvenance(provenance(change), identity, sha512, '2', async () => {}),
        /Signed SLSA statement differs/);
    }
  });
});
