# Exact signed npm candidates

The official npm workflow can publish an opt-in candidate at the exact protected main commit that triggers a manual dispatch. The tracked stable release tier must be held. Each dispatch publishes one unique prerelease under the fixed `signed-candidate` tag. A later dispatch can move that tag. Install only the exact version and digest in the verified evidence.

## Before dispatch

1. Hold the stable release tier on main and drain any earlier stable publish jobs before advancing main. Keep other stable publishers paused during the candidate window. The workflow shares the stable publisher’s GitHub concurrency group and checks the live hold at source selection and immediately before publication.
2. Use the existing `npm-publish` environment and its protected-main branch policy. Dispatch the official `publish.yml` workflow from main with the one full SHA it will run against. Review the exact candidate and its intended use before dispatch. The environment adds no new human approval step.
3. The existing GitHub-hosted native build uses the official release signer and normal release identity. The job checks the exact source, current stable tier and published base before reaching the signer. A candidate fails if the normal signing identity is unavailable.
4. The package job builds that same source SHA, checks the packaged native assets and existing release certification, and assembles a candidate guide in its disposable checkout. The source package’s base version must equal npm’s current `latest` version during preparation and before publication.
5. GitHub injects the existing npm Actions secret only into the candidate publish step, and only while candidates use the stored key (see "Publishing without a stored key"). The job requests `id-token: write` for npm provenance and for npm's own connection.

A manual dispatch can reach the existing hosted native signing job for its one verified SHA. The stable publish job remains push-only. Candidate jobs have read-only repository permissions. They create no stable Git tag, consume no tracked release fragments and commit no version bump. Only the dedicated candidate step writes to npm, using a fixed tag and the previously verified tarball.

## Publication and installation evidence

The readback job has no npm publishing credential. It verifies the registry's Sigstore bundle against the public TUF-backed trust roots, transparency logs, the GitHub Actions issuer and the exact official main workflow certificate identity. It then validates the signed statement's exact package, SHA-512, protected source SHA, and workflow invocation. The dispatch source equals the triggering commit so the published SLSA statement can bind the packaged SHA without relying on an unsigned side manifest.

The job also checks that every dist-tag except `signed-candidate` is unchanged. It downloads the exact prerelease, checks those bytes against the independently verified digest, and runs the smoke check on that tarball. Any mismatch fails the job and leaves registry tags for the release authority to investigate. If publication succeeded and evidence collection failed, retry verification of the same exact version and digest.

A recipient uses the evidence to obtain `instar@<exact-version>` and checks its integrity and SHA-512 before an attended install. The moving candidate tag provides no install authority. Stable discovery uses the unchanged latest tag, and the fleet’s numeric-only exact route rejects this prerelease. The package remains publicly downloadable by explicit version. Installation and boot require separate approval and the appropriate route rehearsal.

The offline workflow and provenance-policy checks are `tests/unit/signed-candidate-release.test.ts`, which runs in the unit lane.

[npm provenance requirements](https://docs.npmjs.com/generating-provenance-statements/)

## Publishing without a stored key

npm can take a release from this workflow over a connection that npm calls a trusted publisher. No key is stored for it.
One repository variable, `INSTAR_NPM_TRUSTED_PUBLISHING`, says which releases use it:

| Value | Signed candidates | Ordinary releases |
| --- | --- | --- |
| not set | stored key | stored key |
| `candidate` | connection | stored key |
| `both` | connection | connection |

Any other value stops the job with an error, and nothing is published. An ordinary release stops before it installs
anything, a candidate directly before it would publish.

A step that uses the connection is not given the key at all. This matters because npm says nothing when it refuses a
connection: it goes on with whatever key it finds. Without one it asks for a login, the step fails, and nothing is
published. On the way with the stored key npm also tries a connection first, if there is one. So only a release
without the key proves the connection.

npm shows afterwards which way a version took. `npm view instar@VERSION _npmUser.trustedPublisher.id` prints `github` for
one that came over the connection, and nothing for one that came with a key.

**The way back:** delete the variable, or set it to `candidate` when only ordinary releases fail. Then start a new run.
A run that has already started may keep the old value. For this the stored key must still be valid, and the package
setting that disallows tokens must stay off until the way with the key has been taken out.

**Before the variable is set:**

- The connection must exist at npm for this package and for the file `publish.yml`, and it must allow `npm publish`.
- Candidates run in the environment `npm-publish`, ordinary releases in none. Prove the two one after the other, with
  `candidate` first.
- npm removes a new connection that has not published within two days, so make it when a release is about to follow.
- Set the variable for the repository. A variable of the same name in the environment `npm-publish` would win for
  candidates.

## An ordinary release before npm lists it

npm accepts a release and then keeps it invisible, as a rule for minutes and at times for close to an hour. The
machines of one owner need not wait for that. The release job packs once: npm, the smoke test and those machines all get
the same file. When npm has accepted it, the smoke test has passed and main has the release commit, the job signs one
statement and puts both on the standing pre-release `machine-packages`. That pre-release only stores files, the newest
100 versions. Everybody else installs from npm.

If packing fails, the release does not stop: npm gets the folder as before, the release run warns "Release not packed
once", and that version is not offered early.

`node scripts/released-package.mjs fetch VERSION SOURCE_COMMIT FOLDER` gives the file with its proof:

| Exit | Meaning | What an installer does |
| --- | --- | --- |
| 0 | proven; the last line is JSON with version, commits, run, sum and file | installs exactly that file |
| 3 | not there yet, or the network failed | waits for npm, as before |
| 4 | there, but the proof does not fit; the reason is one word | installs nothing and tells a person |

The proof never takes its own word for anything. Workflow, trigger, hosted runner, source commit, run and attempt are read
from the signing certificate, which Sigstore fills from the code host's token. They are compared with the tag, its parent
and the run whose publishing job succeeded, as the code host shows them. A signed candidate started by hand carries another trigger and is
refused. Only then the file's sum is compared, and only then the archive is opened.

`compare VERSION SHA512` says later whether npm serves the same bytes: 0 = the same, 3 = not listed yet, 5 = different.
On 5 stop and let a person decide.

`POST /updates/apply-exact` takes the same source commit as `sourceSha`. It uses the file only to go upwards; without the
field, and for the same or an older version, it installs from npm.
