# Side-effects review — candidate publish: a retry's duplicate-version refusal means published

**Date:** 2026-12-11
**Author:** Echo, Safe Build Updates

Change class: correction — corrects: https://github.com/JKHeadley/instar/actions/runs/48787955868 — surface: a retry after an upload that worked no longer goes red

## Summary

`.github/workflows/publish.yml` only, in the publish-candidate step "Publish only the verified tarball under the fixed candidate tag". This builds on the publish retry (54d63a00).

That retry reads the registry before each retry. In two runs on 11 Dec, the registry listed a new version about 9 minutes after the publish (48780601170: 9 min 21 s; 48787426547: 9 min 18 s). So a try that uploaded but reported a failure can be missed by the read, and the retry is then refused as a duplicate.

`npm publish` is unchanged. Its output is now also written to `$RUNNER_TEMP/candidate-publish-<attempt>.log` through `tee`, so it still prints to the log, and its own exit status is taken from `PIPESTATUS[0]`.

A failed try counts as "already published by an earlier try", and the step exits 0 so verify-candidate runs, only when all of the following hold:

- it is attempt 2 or 3;
- the output has the exact line `npm error code E403`;
- a line starting `npm error 403 ` ends with exactly `You cannot publish over the previously published versions: <this exact version>.` (anchored at the line end, dots escaped, so a longer version that merely starts with this one, such as `...dev.10` for `...dev.1`, never matches; Identity 6ebf3dd8);
- attempt 1 did not get that same refusal. A refusal on try 1 means the version predates this run's upload, so it is never accepted later.

Everything else is unchanged: a first-try refusal, an E403 with other text, a duplicate-sounding message without E403, and a refusal naming another version all keep failing through the existing loop.

**Where the wording comes from.** npm does not keep this text itself. The registry sends it, and npm prints it after `npm error 403`. npm's `lib/utils/error-message.js` (npm 10.9.9 locally) handles `E403` by printing `er.message` as is. The exact form, `npm error code E403` followed by `npm error 403 You cannot publish over the previously published versions: 13.0.0-alpha.3.`, is taken from a public npm publish test (mermaid-js/mermaid, tools/release/src/publish.spec.ts). Other publish scripts match the same phrase (vercel/turborepo, code-yeongyu/oh-my-openagent). The workflow runs node 24, whose npm prefixes errors with `npm error`. An older `npm ERR!` prefix would not match, which fails safe, as before.

**Why exit 0 is safe: verify-candidate checks this run's bytes.** In `scripts/signed-candidate-release.mjs`:

- `verify` (prepare step): `if (!/^[a-f0-9]{128}$/.test(expectedSha512) || actual.sha512 !== expectedSha512)`. It also requires `evidence.sha512 !== actual.sha512 || evidence.integrity !== actual.integrity` to be false. This writes this run's tarball sha512 and integrity into `development-release.json`.
- `registry-evidence` (verify-candidate): `reported.release.dist?.integrity !== reported.evidence?.integrity` throws "Registry package and candidate artifact digest do not match". This compares the registry's integrity for the version with this run's built tarball integrity.
- `verifyNpmProvenance(..., reported.evidence.sha512, process.env.PUBLISH_ATTEMPT, ...)` requires the provenance subject `subject?.digest?.sha512` to equal this run's sha512 and the signing run and attempt to match.
- After that, verify-candidate runs `npm pack "instar@$version"` and `node scripts/signed-candidate-release.mjs verify "$candidate" "$expected_sha"` on the downloaded bytes.

So a version someone else published under this name fails verify-candidate, and the run stays red.

## 1. Over-block

None. Only failures that previously ended red can now end green.

## 2. Under-block

- An upload that worked but whose refusal on retry is worded differently still ends red. That is today's behaviour.
- The only new green path still has to pass verify-candidate's byte, provenance and attempt checks.

## 3. External surfaces

No new route, config, secret or permission. The temporary logs are on the runner only and are not uploaded. npm's publish output carries no token: `NODE_AUTH_TOKEN` is read from `.npmrc` and never printed.

## 4. Rollback

Revert the commit. The loop from 54d63a00 remains.

## Tests (stub npm)

| Case | Exit | Publish calls |
|---|---|---|
| (a) try 1 transparency-log failure, not visible on the read, try 2 exact refusal | 0 | 2 |
| (b) try 1 refusal, then failures | 1 | 3 |
| (b2) try 1 refusal, then refusals | 1 | 3 |
| (c) retries get an E403 permission error | 1 | 3 |
| (c2) an E403 permission error, then success | 0 | 3 |
| (d) a 409 "cannot publish over" message | 1 | 3 |
| (e) an E403 refusal naming another version | 1 | 3 |
| (f) three transparency-log failures | 1 | 3 |
| (g) first try succeeds | 0 | 1 |
| (h) refusal on try 3 | 0 | 3 |

## Second-pass review

**Reviewer:** Echo, Identity

**CONCUR (767e5d20, after one fix requested in 6ebf3dd8):** The version dots are escaped and the duplicate-refusal regex is anchored through the final period and line end, so a longer version such as dev.10 does not match dev.1. The exact E403 code line remains required, only retry attempts can use the exception, and the first-attempt refusal guard stays in place. The existing verify-candidate byte, provenance and tag checks still decide whether the registry entry is trusted.
