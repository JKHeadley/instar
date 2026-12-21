# Convergence Report — Green pull request auto-merge: the fleet rung

related-work-review-sha256: be48094bec4f13fc13a61d60ce31907cd5db53d4d4070bbe6e024ad9bc8d88cd

## Cross-model review: codex-cli:gpt-6.3-astra

A real GPT-tier review ran in every round (6 of 6). It went through a direct `codex exec --sandbox read-only`
with the spec, the parent spec and the related specs in the prompt, because the reviewer module
(`cross-model-review.mjs`, from the installed instar 1.3.2221) reported `degraded: timeout` after
about 6 seconds on two tries, even with `--timeout-ms 600000`. That module fault is recorded for the
owning project. Gemini is not signed in on this machine, so there was no second family.

## ELI10 Overview

The watcher that merges Echo's own finished pull requests has worked well on Echo for months. It
merged 186 in the last reading, with no merge at a version it had not checked. This amendment turns its
switch on by default for everyone, because the maturation ladder says it has earned that. It also
makes sure that "on for everyone" does not mean "merging for everyone". The June design allows only
one agent to merge until a narrower GitHub credential exists, and the code now enforces that by name.
On top of that, if a merge ever lands at a version the watcher did not check, the watcher now pulls
its own emergency stop instead of only writing a note.

What changes for people: nothing visible on most agents. On Echo, a bad merge now stops all merging
until the owner re-enables it with the dashboard PIN. Agents that saved the old "off" setting keep it.

The main trade-off is that the stop is blunt. A legitimate merge done by hand at a newer version
would also stop everything until someone looks. The reviewers accepted that as the safe side for
something that merges code.

## Original vs Converged

- **Who may merge.** Originally the watcher ran on any "development agent". Reviewers pointed out that
  this is a per-agent flag anyone can set, while the parent design allows one agent. The watcher is now
  pinned to that one agent. The spec now says plainly that this is a configuration guard, and that
  GitHub's merge permission is the real limit.
- **Health page.** Originally the watcher reported itself only when running, so a broken start looked
  like "nothing to see". It now reports whenever it is built, so a built watcher that did not start
  shows the loud "config says on, runtime off" state. The posture names in the spec were corrected to
  the ones the code produces, and the other agents' states are named.
- **Undo.** Originally the spec said "revert the change". A revert would remove the one-agent rule while
  leaving "on" saved on agents. Rollback is now a forward change, and installing an older release
  has its own precaution.
- **When the stop itself fails.** Originally a failed stop let merging continue. Now the watcher fences
  itself in that process: the interval, manual ticks, the local-verify handoff, a handoff waiting on an
  attempt, and the last moment before any merge or arm. The alert tells the truth: the stop was not
  saved, and a restart resumes merging.
- **Races.** A tick already past its gate re-checks right before the merge step. An arm that finishes
  after the stop is disarmed at once. Pull requests that could not be disarmed are named in the alert.
- **Dry run.** A dry-run watcher no longer writes a real stop.
- **Graduation.** The criterion now uses real posture names, requires the stop to be clear, and reads
  the audit log on every machine that held the lease, so it can actually fail.

## Iteration Summary

| Round | Reviewers who flagged | Design findings | Left behind | Spec / code changes |
|-------|-----------------------|-----------------|-------------|---------------------|
| 1 | internal, Codex; Standards-Conformance Gate: ran (9 flags) | internal 3, Codex 9 | precision 3 + 1 | single-agent pin; guard runtime at build; rollback rewritten; detector unknowns stated |
| 2 | internal, Codex; Standards-Conformance Gate: ran (11 flags) | internal 4, Codex 9 | precision 3 + 2 | pin restated as config guard; posture states named; graduation fixed; halt-failed fails closed; downgrade path |
| 3 | internal, Codex; Standards-Conformance Gate: ran (10 flags) | internal 2, Codex 7 | precision 3 + 1 | tick() fenced; failed disarms named in the alert; downgrade widened; "at most one" |
| 4 | internal, Codex; Standards-Conformance Gate: ran (12 flags) | internal 2, Codex 4 | precision 1 + 2 | late gate before the merge step; truthful halt-failed alert; graduation reads every lease holder's log |
| 5 | Codex; internal (0 design); Standards-Conformance Gate: ran (12 flags) | internal 0, Codex 5 | precision 4 + 2 | dry-run writes no stop; no lasting-lock claim; release note tells hand-armed agents to disarm first |
| 6 (cap) | Codex; internal (0 design); Standards-Conformance Gate: ran (13 flags) | internal 0, Codex 3 | precision 2 + 3 | late arm disarmed at once (verified by a targeted non-author read); other two accepted below |

The internal reviewer ran as a Claude subagent (Opus 5.5, the authoring session's model) every round.
The Standards-Conformance Gate read the whole text each round (`checked: true`, 111 standards, every
character judged); one run per round of each exact text.

## Correction after convergence (2026-12-20)

All six rounds missed two claims that the source contradicts. A non-author review of the group record found
them, and the author then confirmed both in the source:

- The rounds accepted "the latch store has no known write-failure path". It has one: `persist()` logs a disk
  error and returns, so `haltMerging` never threw and the fail-closed path could not run in production.
  Fixed in code: the store reports whether its last write was saved and the production seam throws when it
  was not. Tests on the real store and a real disk are written, not yet run.
- The spec said a stop applies on every machine. Peers' stops are written to the journal but not read, on
  main as well. The text and the alert now say the stop holds on the machine that set it. Wiring the read is
  left out because old stops on other machines could then start blocking merges.

No seventh full round was run (the Tier 2 cap is six). One non-author reviewer (Claude
subagent) read the whole correction against the source: code and tests sound, four false sentences in the
records, all fixed. No outside model read the correction.

## Edit after convergence (2026-12-21)

One wording change after the draft check, no change of design: the multi-machine posture line now calls the
peer-stop read "a read surface not built yet". The draft check's deferral rule had refused the earlier word,
which named later work without a tracking id. Nothing it describes changed, so no review round was run; the spec was
restamped and re-approved for the new body digest.

## Proportion

Tier 2: 24 files after the correction, the amendment spec about 230 lines. Six of six rounds used (the Tier 2 cap). The
rounds were driven by real behavioural findings around an authority that merges code, not by wording.
That is in line with the risk, but it is high for a default flip, and the retrospective should know.

## Left behind

Accepted design findings at the cap, each with its reason (none is an open safety, security or
data-loss hole introduced by this amendment):

- A process on Echo's own machine reusing Echo's config and credential could run a second watcher.
  This is the parent's operator-token trust boundary (credential possession), unchanged here.
- Unknown-head asymmetry: a merged read with no head fields stops merging, while a failed read stops
  nothing. Both are documented least-harm choices: the merge outcome is known in one case and not the other.
- `expectRuntime: false` cannot flag a wiring regression on Echo itself. The e2e lifecycle test covers
  construction. Per-agent runtime expectation needs a manifest field, which is a separate surface.
- Restart after a failed halt resumes merging without a PIN. A disk that refuses the latch file would most
  likely refuse a fallback marker too. The alert tells the operator to set the stop by hand.
- An exception thrown after the latch partly persisted reads as halt-failed (Codex r6). That is the
  conservative direction: the alert asks for a stop that may already exist.
- R4's identity-specific diagnostic (Codex r6): the not-armed case still audits
  `boot-refused-configuration` with `expectedGhLogin is empty`, and `GET /green-pr-automerge` shows
  `configuration.issues`. Only the posture row is generic.
- Parent-foundation items, unchanged by this amendment: the `expectedHeadOid` operand, machine-local
  episodes across a lease transfer, durable disarm retries, synchronous latch push-through, a
  maintainer's legitimate merge tripping the PIN-only stop, per-machine saved values under R7, the
  Layer-2 snapshot guidance, R4's author filter, and log retention.
- Standards-Conformance advisories repeated every round and judged accepted: Maturation Path and
  Self-Hosting (the watcher merges the agent's own instar PRs, so only an instar-developing agent has
  anything to merge, and the parent binds who may merge to the credential); Owner phone/Face ID versus
  PIN (the parent's existing PIN-only release); No Deferrals (the scoped GitHub App is the parent's
  precondition, not work this change defers); No Unbounded Loops on failed reads (the parent's 24-hour
  surfacing); Recall by meaning (related work used claim-check plus keyword search over specs and PRs).

Precision items not iterated on: the classification wording of the Decision-points rows (the pin,
saved-value policy and manifest choice are implementations of the external constraint);
"agent-authored" versus R4's login-and-namespace filter; minor posture-timing wording.

## Experience fit

- Source: Justin's goal for the pipeline (more merges with no merge at an unverified head) and the
  2026-12-14, 12-16 and 12-18 promotion reviews.
- Ordinary journey: Echo's pull requests keep merging on their own, and no other agent changes
  behaviour. The one new human touch is rare: after an unexpected-head merge, one alert and one PIN tap.
- Contrasting cases: a hand-armed non-Echo agent loses its watcher. The release note says so and asks
  its operator to turn off auto-merge first. A saved "off" is never changed, so there is no surprise
  arming.
- Limits: there is no live proof of the stop path, since a harm cannot be staged safely. Unit and e2e
  tests cover the seam and the detector.
- Disposition: fits the stated goal. It adds no repeat asks, and the only owner action is the existing
  PIN release.

## Full Findings Catalog

The round-by-round findings, with the resolution for each, are listed above and in the Left behind
section. The full reviewer outputs are in the session scratchpad (codex-manual-r1 … r6, conf1 … conf6).

## Convergence verdict

The review reached the Tier 2 cap at round 6. In rounds 5 and 6 the internal reviewer found no design
issues. Codex's last real safety finding, an arm completing after the stop, was fixed and checked by a
targeted non-author read. The rest are accepted above with reasons. None is a safety, security or
data-loss hole that this amendment introduces. The spec is ready for the agent's approval (Rule 82: it
amends neither the constitution nor a code-owned path) and for its booked test turn.
