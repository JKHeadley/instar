# Exact signed npm candidates

The official npm workflow can publish an opt-in candidate at the exact protected main commit that triggers a manual dispatch. The tracked stable release tier must be held. Each dispatch publishes one unique prerelease under the fixed `signed-candidate` tag. A later dispatch can move that tag. Install only the exact version and digest in the verified evidence.

## Before dispatch

1. Hold the stable release tier on main and drain any earlier stable publish jobs before advancing main. Keep other stable publishers paused during the candidate window. The workflow shares the stable publisher’s GitHub concurrency group and checks the live hold at source selection and immediately before publication.
2. Use the existing `npm-publish` environment and its protected-main branch policy. Dispatch the official `publish.yml` workflow from main with the one full SHA it will run against. Review the exact candidate and its intended use before dispatch. The environment adds no new human approval step.
3. The existing GitHub-hosted native build uses the official release signer and normal release identity. The job checks the exact source, current stable tier and published base before reaching the signer. A candidate fails if the normal signing identity is unavailable.
4. The package job builds that same source SHA, checks the packaged native assets and existing release certification, and assembles a candidate guide in its disposable checkout. The source package’s base version must equal npm’s current `latest` version during preparation and before publication.
5. GitHub injects the existing npm Actions secret only into the candidate publish step. The job requests `id-token: write` for npm provenance. No new npm Trusted Publisher binding or credential change is needed.

A manual dispatch can reach the existing hosted native signing job for its one verified SHA. The stable publish job remains push-only. Candidate jobs have read-only repository permissions. They create no stable Git tag, consume no tracked release fragments and commit no version bump. Only the dedicated candidate step writes to npm, using a fixed tag and the previously verified tarball.

## Publication and installation evidence

The readback job has no npm publishing credential. It verifies the registry's Sigstore bundle against the public TUF-backed trust roots, transparency logs, the GitHub Actions issuer and the exact official main workflow certificate identity. It then validates the signed statement's exact package, SHA-512, protected source SHA, and workflow invocation. The dispatch source equals the triggering commit so the published SLSA statement can bind the packaged SHA without relying on an unsigned side manifest.

The job also checks that every dist-tag except `signed-candidate` is unchanged. It downloads the exact prerelease, checks those bytes against the independently verified digest, and runs the smoke check on that tarball. Any mismatch fails the job and leaves registry tags for the release authority to investigate. If publication succeeded and evidence collection failed, retry verification of the same exact version and digest.

A recipient uses the evidence to obtain `instar@<exact-version>` and checks its integrity and SHA-512 before an attended install. The moving candidate tag provides no install authority. Stable discovery uses the unchanged latest tag, and the fleet’s numeric-only exact route rejects this prerelease. The package remains publicly downloadable by explicit version. Installation and boot require separate approval and the appropriate route rehearsal.

The offline workflow and provenance-policy checks are `tests/unit/signed-candidate-release.test.ts`, which runs in the unit lane.

[npm provenance requirements](https://docs.npmjs.com/generating-provenance-statements/)
