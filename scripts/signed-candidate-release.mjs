import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const packageName = 'instar';
const repositorySlug = 'JKHeadley/instar';
const repositoryUrl = `https://github.com/${repositorySlug}`;
const workflowPath = '.github/workflows/publish.yml';
const mainRef = 'refs/heads/main';
const provenanceType = 'https://slsa.dev/provenance/v1';
export const candidateTag = 'signed-candidate';
const stableVersion = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/;
const fullSha = /^[a-f0-9]{40}$/;
const positiveInteger = /^[1-9]\d*$/;

export function candidateVersion(base, sourceSha, runId, attempt) {
  if (!stableVersion.test(base) || !fullSha.test(sourceSha) || !positiveInteger.test(runId)
    || !/^[1-9]\d{0,2}$/.test(attempt) || /^0\d+$/.test(sourceSha.slice(0, 12))) {
    throw new Error('Invalid stable base, full source SHA, run ID or attempt');
  }
  return `${base}-dev.${runId}${attempt.padStart(3, '0')}.${sourceSha.slice(0, 12)}`;
}

export function requireStableHold(config) {
  if (config?.tier !== 'hold') throw new Error('The stable release tier on main must be hold');
}

export function compareTags(before, after, version) {
  if (!stableVersion.test(before?.latest) || !after || after[candidateTag] !== version) {
    throw new Error('Registry did not establish the expected candidate tag');
  }
  for (const tag of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (tag !== candidateTag && before[tag] !== after[tag]) {
      throw new Error(`A different registry tag changed: ${tag}`);
    }
  }
}

function candidateIdentity() {
  const { SOURCE_SHA, STABLE_BASE, SIGNING_RUN_ID, SIGNING_RUN_ATTEMPT } = process.env;
  return { sourceSha: SOURCE_SHA, stableBase: STABLE_BASE, signingRunId: SIGNING_RUN_ID, signingRunAttempt: SIGNING_RUN_ATTEMPT,
    version: candidateVersion(STABLE_BASE, SOURCE_SHA, SIGNING_RUN_ID, SIGNING_RUN_ATTEMPT) };
}

function digest(file) {
  const sha = createHash('sha512').update(readFileSync(file));
  return { integrity: `sha512-${sha.copy().digest('base64')}`, sha512: sha.digest('hex') };
}

export async function verifyNpmProvenance(response, identity, sha512, publishAttempt, verify) {
  const matches = response?.attestations?.filter((item) => item.predicateType === provenanceType);
  if (!Array.isArray(matches) || matches.length !== 1) throw new Error('Expected one npm SLSA provenance bundle');
  const { bundle } = matches[0];
  if (!bundle?.dsseEnvelope?.payload || !/^[a-f0-9]{128}$/.test(sha512)) {
    throw new Error('Malformed provenance bundle or expected digest');
  }

  // Verify DSSE, the Fulcio chain, the exact identity, and transparency logs
  // with the npm CLI's own Sigstore client. Never trust the unsigned registry
  // metadata or parse the statement as evidence before cryptographic verification.
  await verify(bundle, {
    certificateIdentityURI: `${repositoryUrl}/${workflowPath}@${mainRef}`,
    certificateIssuer: 'https://token.actions.githubusercontent.com',
    tlogThreshold: 1,
    ctLogThreshold: 1,
  });

  const statement = JSON.parse(Buffer.from(bundle.dsseEnvelope.payload, 'base64').toString('utf8'));
  const { buildDefinition, runDetails } = statement.predicate ?? {};
  const workflow = buildDefinition?.externalParameters?.workflow;
  const source = buildDefinition?.resolvedDependencies;
  const subject = statement.subject?.[0];
  if (statement._type !== 'https://in-toto.io/Statement/v1' || statement.predicateType !== provenanceType
    || statement.subject?.length !== 1 || subject?.name !== `pkg:npm/${packageName}@${identity.version}`
    || subject?.digest?.sha512 !== sha512
    || buildDefinition?.buildType !== 'https://slsa-framework.github.io/github-actions-buildtypes/workflow/v1'
    || buildDefinition.internalParameters?.github?.event_name !== 'workflow_dispatch'
    || workflow?.repository !== repositoryUrl || workflow?.path !== workflowPath || workflow?.ref !== mainRef
    || source?.length !== 1 || source[0].uri !== `git+${repositoryUrl}@${mainRef}`
    || source[0].digest?.gitCommit !== identity.sourceSha
    || runDetails?.metadata?.invocationId !== `${repositoryUrl}/actions/runs/${identity.signingRunId}/attempts/${publishAttempt}`) {
    throw new Error('Signed SLSA statement differs from the expected package, digest, source, or workflow run');
  }
}

export function npmSigstoreVerifier() {
  const globalRoot = execFileSync('npm', ['root', '--global'], { encoding: 'utf8' }).trim();
  const requireFromNpm = createRequire(join(globalRoot, 'npm', 'package.json'));
  const { verify } = requireFromNpm('sigstore');
  if (typeof verify !== 'function') throw new Error('The installed npm CLI has no Sigstore verifier');
  return verify;
}

function manifestOf(tarball) {
  return JSON.parse(execFileSync('tar', ['-xOzf', tarball, 'package/package.json'], {
    encoding: 'utf8', maxBuffer: 1024 * 1024,
  }));
}

function verifyPackage(manifest, version) {
  if (manifest.name !== packageName || manifest.version !== version || manifest.repository?.url !== `${repositoryUrl}.git`
    || manifest.publishConfig !== undefined) {
    throw new Error('Tarball package metadata does not match the exact authorized candidate');
  }
}

function verifyBundle(directory, identity, expectedSha512) {
  const file = join(directory, `instar-${identity.version}.tgz`);
  const evidence = JSON.parse(readFileSync(join(directory, 'development-release.json'), 'utf8'));
  const actual = digest(file);
  if (!/^[a-f0-9]{128}$/.test(expectedSha512) || actual.sha512 !== expectedSha512) {
    throw new Error('Artifact SHA-512 does not match the prepared artifact digest');
  }
  verifyPackage(manifestOf(file), identity.version);
  if (evidence.schema !== 1 || evidence.repository !== 'JKHeadley/instar' || evidence.tag !== candidateTag
    || evidence.tarball !== basename(file) || evidence.sourceSha !== identity.sourceSha
    || evidence.version !== identity.version || evidence.signingRunId !== identity.signingRunId
    || evidence.signingRunAttempt !== identity.signingRunAttempt || evidence.sha512 !== actual.sha512 || evidence.integrity !== actual.integrity) {
    throw new Error('Candidate digest or exact artifact identity does not match');
  }
  const packed = new Set(execFileSync('tar', ['-tzf', file], {
    encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
  }).split('\n'));
  for (const component of [
    'dist/cli.js',
    'dist/native/instar-desktop-host',
    'dist/native/InstarWedgeCanary.app/Contents/MacOS/InstarWedgeCanary',
    'dist/native/InstarWedgeCanary.app/Contents/_CodeSignature/CodeResources',
  ]) {
    if (!packed.has(`package/${component}`)) throw new Error(`Candidate tarball omits ${component}`);
  }
  return evidence;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [verb, file, extra] = process.argv.slice(2);
  if (verb === 'require-hold') {
    requireStableHold(JSON.parse(readFileSync(file, 'utf8')));
  } else {
    const identity = candidateIdentity();
    if (verb === 'version') {
      console.log(identity.version);
    } else if (verb === 'record') {
      verifyPackage(manifestOf(file), identity.version);
      writeFileSync(extra, JSON.stringify({ schema: 1, repository: 'JKHeadley/instar',
        tag: candidateTag, ...identity, tarball: basename(file), ...digest(file) }, null, 2) + '\n');
    } else if (verb === 'verify') {
      console.log(JSON.stringify(verifyBundle(file, identity, extra)));
    } else if (verb === 'registry-evidence') {
      const before = JSON.parse(readFileSync(file, 'utf8'));
      const reported = JSON.parse(readFileSync(extra, 'utf8'));
      compareTags(before, reported.tags, identity.version);
      if (reported.release?.name !== packageName || reported.release?.version !== identity.version
        || reported.evidence?.version !== identity.version || reported.evidence?.sourceSha !== identity.sourceSha
        || reported.evidence?.tag !== candidateTag || reported.release.dist?.integrity !== reported.evidence?.integrity) {
        throw new Error('Registry package and candidate artifact digest do not match');
      }
      const attestation = new URL(reported.release.dist.attestations?.url);
      if (attestation.origin !== 'https://registry.npmjs.org' || attestation.username || attestation.password) {
        throw new Error('Expected an npm registry provenance attestation endpoint');
      }
      const response = await fetch(attestation, { redirect: 'error', signal: AbortSignal.timeout(15_000) });
      if (!response.ok) throw new Error(`Could not retrieve npm provenance bundle: ${response.status}`);
      await verifyNpmProvenance(await response.json(), identity, reported.evidence.sha512,
        process.env.PUBLISH_ATTEMPT, npmSigstoreVerifier());
      console.log(JSON.stringify({ ...reported.evidence, latest: reported.tags.latest,
        provenanceUrl: attestation.href, provenanceVerified: true }));
    } else {
      throw new Error('Unexpected candidate release command');
    }
  }
}
