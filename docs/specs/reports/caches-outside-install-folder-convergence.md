# Convergence Report — Keep the embedding model and the tunnel binary outside the install folder

**Spec:** [docs/specs/caches-outside-install-folder.md](../caches-outside-install-folder.md)
**Slug:** `caches-outside-install-folder`
**Converged at:** 2026-12-08T07:13:56Z
**Iterations:** 6
**Final-round design findings:** 3, each fixed in the spec at the round cap without a further review round (see Left behind)

related-work-review-sha256: 01e2070516b6f17beff110764f75df78e7782cc602bcf01b73f27f8b31ff9796

## ⚠ Cross-model review: DEGRADED — ALL ROUNDS (degraded-all-rounds)

The codex CLI (gpt-6.2-astra) was detected and available in every round, and the external pass was attempted in all six
rounds (plus one retry in round 1 with less context). Every attempt came back `degraded: timeout`. The codex CLI itself
answered a one-line prompt normally during round 1, so the CLI and its login work; the failure is in the review call's
time budget for a full spec. **This spec converged without one real outside (non-Claude) opinion.** It was checked by
the internal Claude reviewers and by the constitutional Standards-Conformance Gate (two runs per round, all completed).
The approver should weigh that before approving.

## ELI10 Overview

Every Instar agent downloads two big files the first time it needs them: a language model that powers meaning-based
memory search (about 90 MB) and the program that opens the web tunnel to the dashboard (about 39 MB). Today both land
inside the agent's install folder, and every update replaces that folder, so every machine downloads both again after
every update before search and the tunnel fully work. It also makes the installed folder differ from the one the
installer prepared, so the installer carries a list of "differences that are fine".

This spec moves both into a part of the agent's own state folder that updates never touch and that file syncing already
skips. After the first boot on the fixed version, updates no longer re-download the model, and the tunnel program is
re-downloaded only when Cloudflare has actually published a newer one, in the background. A damaged copy is repaired
once per version without ever losing the original. Nothing the person does changes.

Tradeoffs: the first fixed version still downloads both once. Each agent keeps its own copy (two agents on one Mac means
two copies). Repairs and freshness checks happen at most once per Instar version, the same cadence an update gives today.

## Original vs Converged

- **Originally:** copy an existing cache from the previous version's install folder on first use. **After review:**
  dropped, because the updater deletes that folder before the new version starts (UpdateChecker `retire-previous`). The
  copy would almost never find anything, and it carried most of the complexity.
- **Originally:** caches at `.instar/cache/` and `.instar/bin/`. **After review:** under `.instar/state/caches/`,
  because `.instar/cache/` was not ignored by git sync and about 130 MB would have been committed and pushed to every
  machine every hour. `state/` is already ignored by both git paths, with a code-level exclusion added as a backstop.
- **Originally:** call the tunnel package's `use()` and rely on it updating every reader. **After review:** every check,
  install, token-file check and spawn reads one resolved path, because an ESM import of a CommonJS export is a snapshot;
  `use()` would have moved only the package's own spawn. A stale path could also have silently moved the named tunnel
  token back onto the command line (undoing #3104).
- **Originally:** no answer for a damaged cache, which now survives updates. **After review:** one repair per version,
  done without ever destroying the existing copy (set aside and restored; or replaced only by a verified new binary).
- **Originally:** "freshness unchanged". **After review:** the tunnel program would never have been refreshed (a
  security regression). It is now checked once per version with one small request, downloaded only when strictly newer,
  pinned to that release, verified, staged, and swapped in at the next start (the only way that works on Windows).
- **Throughout:** downloads never hold a lock that a tunnel start needs, there is at most one download in flight, a
  stalled one is abandoned, failed swaps stop after three, and every delete goes through the safe delete funnel.

## Experience fit

- **Goal (attributable):** the operator's words, relayed by the Chief of Staff on 7 Dec 18:06 in topic 154539: "We need
  standars that match AI level/exponential rates" and "not the same day, within 30 mins or an hour". The four-Mac,
  60-then-30-minute finish line is the Chief's statement of it in the same message.
- **Ordinary journey:** update → first boot → semantic search and tunnel ready without a 130 MB download. No person
  step is added or removed; the update stays unattended.
- **Contrasting cases:** offline boot (now better: cached copies keep working); a damaged copy (repaired once, original
  never lost, reported); Windows with a running tunnel during restart (swap deferred, start unaffected).
- **Evidence and its limits:** the time saved per Mac is not yet measured; the spec requires a before/after measurement
  on the Studio after merge, and a network-blocked second boot on a throwaway agent before merge. The saving may mostly
  shorten "fully useful" rather than first start.
- **Trust/approval surfaces:** none touched.

## Iteration Summary

| Iteration | Reviewers who flagged design issues | Design findings | Precision findings | Spec sections changed |
|-----------|-------------------------------------|-----------------|---------------------|-----------------------|
| 1 | security, scalability, adversarial, integration, decision-completeness, lessons-aware; gate 6/7 flags; codex degraded (timeout) | 12 distinct | ~20 | design rewritten: adoption dropped, location moved, single resolved path, heal, freshness |
| 2 | sec+adv, int+scal, dec+lessons; gate 6/7 flags; codex degraded | 5 | ~12 | heal restores original, never-delete-first, SafeFsExecutor, staged swap, tag-based freshness |
| 3 | six-lens reviewer; gate 8/8 flags; codex degraded | 2 (+3 from gate: tag vs binary version, sweep by pid, install probe) | 4 | swap failure, lock for loads, pid sweep, version compare |
| 4 | six-lens reviewer; gate 10/8 flags; codex degraded | 1 (+ gate: tag verify, real fixtures, network-blocked proof) | 2 | downloads outside lock |
| 5 | six-lens reviewer: zero design; gate 7/8 flags; codex degraded | 0 (+ gate: download ceiling, swap brake, no-fetch proof — applied) | 5 | in-flight set, lock scope wording, test network rules |
| 6 | six-lens reviewer; gate 9/9 flags; codex degraded | 3 (in-flight set vs abandonment; slow first install abandoned; pre-merge test counts unrelated connections) | 4 | abandon keeps slot, EACCES not damage, tunnel off on test boot, attribution |

Standards-Conformance Gate: ran every round, twice per round (round 1: 7 and 6 flags; round 2: 6 and 7; round 3: 8 and
8; round 4: 10 and 8; round 5: 7 and 8; round 6: 9 and 9). All runs completed (`checked: true`, not degraded). Internal
reviewers ran on the authoring session's model (Opus 5.5) in every round.

## Full Findings Catalog

Round 1 (design): git sync would commit caches (security, scalability, integration, decision); ESM snapshot of `bin`
(security, adversarial, lessons, integration); adoption never finds the previous folder (integration); truncated binary
and model persist (adversarial, security, lessons, decision); cloudflared never refreshed (security, adversarial);
`CLOUDFLARED_BIN` overridden (adversarial, security); silent adoption fallback (lessons); no real-layout test (lessons);
sync work on the event loop (scalability); temp leaks (scalability); allowlist cleanup unowned (decision); posture key
parked (integration, decision). Resolutions: see Original vs Converged.
Round 2 (design): heal could strand a good model copy; binary heal deleted first; deletes outside SafeFsExecutor;
Windows refresh could never succeed and looped; per-version refresh bandwidth. Resolved as listed in the table.
Round 3 (design): failed Windows swap could stop a start; model load during another instance's heal. Resolved.
Round 4 (design): a stalled download held the lock and could block tunnel restarts. Resolved (downloads outside lock).
Round 5: zero design. Gate items (download ceiling, swap brake, no-fetch proof) applied as precision-in-passing.
Round 6: D1 in-flight set contradicted abandonment; D2 a total-time download cutoff would leave a slow fresh machine without a binary forever; D3 the zero-denial test would fail on unrelated networked features. All fixed at the cap: abandonment frees the set and slot; abandonment only on a 2-minute stall, never on total time; the throwaway disables every networked feature and lists them. Precision: package version 0.7.3, a garbled sentence, the package's own sync tar on darwin, the start waits for a damaged-binary heal.

## Proportion

Tier 2 (touches the tunnel spawn path and every agent's update outcome; about 6 source files plus tests). Six rounds
used of a cap of six. The rounds were driven by real design findings through round 4; rounds 5 and 6 found none. The
spec grew from about 120 to about 280 lines, mostly concurrency and heal rules that the first draft lacked.

## Left behind

Accepted at the cap, each with its reason (all were raised repeatedly by the Standards-Conformance Gate as
"Judgment Within Floors" signals; none is about safety, security or data loss):
- Heal once per instar version (an offline attempt uses the budget): matches today's recovery cadence exactly (an update
  is today's only wipe); the original copy is always restored, so nothing is lost, and the next version retries.
- Freshness check once per version, recorded before the request: matches today's per-update fetch; a missed check costs
  one version's freshness, never a working binary. Queue: none (deliberate).
- A deliberate upstream rollback is not followed (strictly-newer only): avoids downgrade loops; rare; next version
  re-checks.
- **Round-6 design findings fixed at the cap without another round** (D1–D3 above). Each fix is one sentence and
  none concerns safety, security or data loss; a reader should still check them in the build's review.
- Fixed bounds (10 s start probe, 60 s install probe, 10 s redirect, 2-minute stall, three swaps): each only bounds a
  wait or a retry, and the outcome at the bound is today's behaviour with the working binary untouched.
- Model replication from a peer machine for an offline machine with no cache: would be new cross-machine transfer
  infrastructure for a one-time public download; today's behaviour is the same.
- Related-spec search used a word filter on titles before judging meaning (recorded as `partial` with that limit).
- Precision items: Disk Steward could count `state/caches` as regenerable (not required); a stale `.broken` folder is
  bounded to one per model.

## Convergence Verdict

Converged at round 6, the Tier 2 cap. Rounds 1–4 each found real design problems that changed what gets built; round
5 found none; round 6 found three one-sentence design gaps, fixed in the spec at the cap and listed in Left behind
rather than reviewed again. The open-questions section is empty. **Cross-model review is degraded in every round
(codex timed out each time)**, so this spec has had no outside, non-Claude reading. Ready to approve and build, with
that limit stated.

## Post-convergence change (2026-12-08)

After convergence, a security review held the build on the automatic cloudflared refresh: it read the tag behind
`releases/latest`, downloaded it and ran its `--version` before any authenticity check, and swapped it in at the next
start. The refresh (freshness check, `.next` staging and swap) was removed. Freshness is kept by parity instead:
cloudflared is re-installed once per instar version through the same install path the old package install used, and a
failed re-install keeps the working binary. Adding a refresh between versions back needs independently trusted digest
or signature verification before executing or swapping, and a re-check of the staged bytes at swap. The history above
is unchanged.
