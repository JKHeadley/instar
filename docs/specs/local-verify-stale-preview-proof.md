---
title: "Local Verify: prove a stale merge preview for a stacked pass against current main"
slug: "local-verify-stale-preview-proof"
author: "echo"
parent-principle: "Structure beats Willpower"
parent-spec: "docs/specs/local-verify-stacked-start.md"
eli16-overview: "docs/specs/local-verify-stale-preview-proof.eli16.md"
tier: 2
supervision: tier0
---
# Local Verify: prove a stale merge preview for a stacked pass against current main

Status: draft, staged and disabled for the Sunday 13 December 18:00 Pacific review (Chief 9cdf6e2d). Not yet run through `/spec-converge`; One Decision Card concurred on the source at f49205cd. Runtime screening remains outstanding. Side-effects review: `upgrades/side-effects/local-verify-stale-preview-proof.md`.

## Problem

A stacked pass (`docs/specs/local-verify-stacked-start.md`) is promoted only when GitHub's potential merge commit for the dependent names live main as its first parent. After the parent lands, GitHub can keep the old preview for a long time. #4656: parent #4655 landed as de7b971c on 370643e4 (observed 19:04:22 Pacific); GitHub's preview e85bac71 still named 370643e4 and 195730dc at 19:38. The tenth unavailable read (19:41:00) ended the provisional result and an ordinary run of the SAME tree ea62c407 took 23 min 54 s on M5. A stale preview alone cannot exclude a conflict or an intervening change on the current main, so it cannot simply be accepted.

## Decision rule

A new live opt-in, `monitoring.localVerify.stalePreviewProof`. Absent, invalid or anything but `true` = off; no default is written. Off keeps today's behaviour exactly (the preview-stale audit, the bounded wait and the tenth-read fallback), and additionally records why the exception did not apply, so saved runs can be measured before anyone turns it on.

The exception applies only inside `stackMergedProof` (an active, complete, exact stacked green) and only when GitHub's preview is present and its first parent is not live main. All existing stacked checks still run first and unchanged: exact green record with complete green gating lanes, current verifier version, policy and node, signed peer provenance, both pinned heads, base closed, base exact green retained, healthy main, lease, merge hold, `mergedPr(base, liveMain, pinnedBaseHead)` and live main's tree equal to the base's verified tree.

`decideStalePreview` (pure) then requires, field by field:

1. The switch is on (`refused: disabled` otherwise, audited).
2. Valid stack evidence; live main differs from the pinned pre-landing main.
3. Preview: `OPEN`, base `main`, head = the pinned dependent head, `MERGEABLE`, exactly two valid parents, second parent = that head, tree = the tested tree.
4. The stale first parent = the pinned pre-landing main (`observedMainSha` of this stack).
5. Live main read from the branch API (never the PR row's `baseRefOid`): its tree = the base's verified tree; its first parent = the pinned pre-landing main (so no intervening commit); one parent (squash or rebase landing) or two parents with the pinned base head second (merge landing); never zero or more than two.
6. GitHub confirms the exact base PR merged with merge commit = live main and head = the pinned base head (an unrelated commit with an equal tree is refused).

Then, under the merge hold, `computeIndependentMerge` (the Git adapter) computes the prospective merge of exact live main FIRST and the unchanged dependent head SECOND, with Git's own merge base, and `decideIndependentMerge` requires: Git's parents of live main equal GitHub's; the pinned base head is in the dependent's history; the computed tree equals BOTH the tested tree and the preview tree.

After every asynchronous read the mutable pins are read again before promotion: the dependent's live head and base branch, live main (stable), the merge hold, the lease (holds, same epoch and holder), main health, the signed peer evidence under current trust, and the switch itself.

Outcomes:

| Result | What happens |
|---|---|
| Proven | Promoted exactly as a fresh preview would be: the identical provisional record enters `complete()` once, one hand-off with `stackedTreeProof.expectedBaseSha` = live main, so safe-merge's exact-base guard and the later landed-tree credit apply unchanged. |
| Conflict, different tree, dependent lacks the pinned base head | The existing failure path: the stack falls back to an ordinary verify on live main. |
| Refused field, switch off, missing objects, shallow or ambiguous history, timeout, busy, unsupported Git, nonzero exit | No proof: one read of the existing bounded wait; the tenth falls back as before, with `stacked-start-stale-preview-fallback` naming the last refusal. |
| Switched off during the calculation | No promotion on that evidence; one read of the bounded wait. |

A later offer of the same promoted head through `prepareStackedMergeCandidate` re-proves the same conditions from the same stack evidence (remembered in memory per `pr:head`, at most 50) or stays strict. After a restart nothing is remembered, so the re-offer is strict. An ordinary (never stacked) stale-base result is never given the exception.

## The Git adapter

`src/localVerify/stalePreviewProof.ts` `computeIndependentMerge`, wired in `localVerifyWiring.ts` as the `independentMergeTree` seam:

- A throwaway bare repository `<agentHome>/.worktrees/.verify/stale-preview/sp-<16 hex>.git`, created with `init --bare --template=` (no hooks), with the verifier's fixed bare config (`hooksPath` empty, `gc.auto 0`, `merge.directoryRenames false`, the same merge behaviour as the verifier's tested tree).
- Read-only input: an `objects/info/alternates` entry naming the verifier's own clone `repo.git`, only when that clone exists and is not shallow. Git never writes to an alternate. The agent's checkout, index, refs and object store are never named.
- If either commit is missing, one `fetch --no-tags --no-recurse-submodules --no-write-fetch-head origin <main> <head>` into the scratch repository from `https://github.com/<repo>.git` (the coordinator's own clone may be shallow and a peer's head may exist only on GitHub). Objects are content-addressed, so a fetched object is the object named.
- Refuses a shallow scratch history, a missing commit, no merge base, more than one merge base (criss-cross), a conflict (`merge-tree` exit 1), any other nonzero exit, and output that is not a tree id. Never passes `--merge-base`; never checks out; never runs candidate code (no hooks, no configured merge drivers, global and system Git config disabled by `SafeGitExecutor`).
- Every Git call goes through `SafeGitExecutor` with the local-verify clone carve-out (`localVerifyCloneOk`), which admits only targets under the verify root.
- The scratch repository is removed in `finally`; a leftover from a crash (`sp-*.git` older than 10 minutes, in that folder only) is removed at the next call.

## Safety limits

| Limit | Value |
|---|---|
| Whole calculation | 120 s |
| Fetch | 90 s |
| Each local Git step | 20 s |
| Output kept per step | 64 KiB |
| Calculations at once | 1 per process (a second call is refused `busy`) |
| Scratch leftover age before removal | 10 min |
| Remembered proofs for re-offer | 50 (memory only) |
| Reads before fallback | unchanged: `STACKED_START_LIMITS.prospectivePendingMax` (10) |

A timed-out step is killed with its process group.

## Read surface and measurement

`GET /local-verify` → `stacked.stalePreview`: `{ enabled, proven, unavailable, differs, refused, fallbacksAfterStale, reasons, last }` (since this process started). Durable measures in `logs/local-verify.jsonl`:

- `stacked-start-stale-preview-checked` (calculation proved the tree; `gitMs`, `usedAlternates`, computed tree, merge base)
- `stacked-start-stale-preview-refused` / `-differs` (reason, both previews' fields, live main's parents and tree)
- `stacked-start-stale-preview-fallback` (the tenth read after a stale refusal: `lastRefusal`, `reads`, `provisionalAgeMs`), which counts the repeat runs the exception would or could not save
- `stacked-start-proven` gains `stalePreview: { stale, fresh }`, `provisionalAgeMs` and `pendingReads`; `merge-handoff-stacked-tree-accepted` gains `stalePreview`.

The stale preview's identity is recorded only under `stale`; the independent calculation only under `fresh`. The old preview is never described as current.

## Merge delay and fetch risk

The coordinator holds the merge line during the calculation for up to 120 seconds. If its verifier clone is missing or shallow, fetching the two commits can download their entire reachable history. A head tested on another machine may also be absent locally. A fetch that exceeds 90 seconds leaves the proof unavailable. Repeated timeouts can erase the expected savings and delay other merges.

Before enabling this setting, measure the delay with a complete clone and with missing objects. Consider limiting work under the hold to local objects or computing before the hold and checking all pins again after acquiring it. Neither change is implemented here.

## Multi-machine posture

Coordinator only (the stacked proof runs where the merge hold and lease live). The scratch repository is under that machine's own verify root. The setting is per machine, read live.

## Migration and awareness

No config default is written and no migration step is needed: absent means off on every existing agent, and the switched-off set is unchanged. Agents learn the setting and the read from `src/data/awareness/local-verify-stale-preview-proof.md`, which reaches existing agents through the rebuilt feature-notes section.

## Not changed

Ordinary verification, fresh previews, the ten-read fallback, PR state, branch rules, independent review, the push hooks and safe-merge. No manual override.

## Tests

- `tests/unit/localVerify/stalePreviewProof.test.ts`: pure decisions (every field both sides) and the adapter on real Git fixtures (#4656 squash and merge landings, #4659's two-commit dependent, Group 6s conflict, stale child, criss-cross, missing objects, shallow verifier clone, shallow object source, complete clone with no fetch, single flight, timeouts, unsupported output, leftover sweep, nothing written to the verifier clone).
- `tests/unit/localVerify/stalePreviewStacked.test.ts`: promotion once with one hand-off on live main; fresh preview untouched; duplicate ticks; off and the tenth read; one-field refusals; no-proof results; conflict and different tree; moved main, moved head, red health, lost hold, revoked peer trust and switch-off during the calculation; restart; re-offer re-proof and strict after restart; never for an ordinary stale-base record.
- `tests/integration/local-verify-stale-preview-route.test.ts`: the route, off and on.
- `tests/e2e/local-verify-stale-preview-lifecycle.test.ts`: production build and switch wiring, the real Git seam, a restored provisional promoted through the real calculation.
