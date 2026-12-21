---
title: "Local Verify: a failure classed as the change's own is not forgotten when the verifier changes"
slug: local-verify-change-caused-failure-mark
author: echo
status: draft
parent-spec: local-verify-recorded-failure-rerun
parent-principle: Structure beats Willpower
ships-staged: true
supervision: tier1
eli16-overview: local-verify-change-caused-failure-mark.eli16.md
lessons-engaged: [P1-structure-beats-willpower, P2-signal-vs-authority, P4-testing-integrity, P19-no-unbounded-loops, P20-verify-the-state-not-its-symbol, P21-multi-machine-entity, P24-never-silently-cut, bounded-blast-radius, fix-the-class-not-the-instance]
review-convergence: "2026-12-21T08:37:08.928Z"
review-iterations: 3
review-completed-at: "2026-12-21T08:37:08.928Z"
review-report: "docs/specs/reports/local-verify-change-caused-failure-mark-convergence.md"
related-work-review-sha256: c387f8d75432a89972b1224d1c400505fe651e43a74d19e0bb0eb3df0576bccd
cross-model-review: "codex-cli:gpt-6.3-astra"
single-run-completable: true
frontloaded-decisions: 14
cheap-to-change-tags: 0
contested-then-cleared: 0
approved: true
approved-by: "echo (author), after Ladder Operations passed it to build and the Chief of Staff ruled on visible writes and ended review, both on 20 Dec; revisions 11 and 12 carry Operations' build-review corrections of 21 Dec"
---

# Local Verify: a failure classed as the change's own is not forgotten when the verifier changes

## Problem statement

At boot, `LocalVerifyService.rebuildIndex()` (about line 4256 on cb740c75) rebuilds the record index
from `journal.jsonl`. It indexes only records whose `verifierVersion` and `policyHash` match the
running code. The journal lines are kept, but they leave the index. So any install that changes the
verifier makes the line forget every failure it held.

An automatic verify request for an UNCHANGED head, whose failure was classed as the change's own,
then finds no record in `request()`. The head is queued and run again, and fails again on the same
cause.

Observed on 20 December 2026. After the 17:55-18:05 install (verifier 75df9e63 -> 92cc1f7a),
automatic requests requeued unchanged heads hours later:
- #4834 (eba86081) and #4849 (b3abfa80) each ran a full M5 run again and failed on their recorded
  cause again. Acceptance to import took 37 min 06 s, including 35 min 14 s of execution
  (Operations, 20 Dec).
- #4841 and #4875 were caught by hand.
The hand check (the `held-on-arrival` tools and Turns' holds) is a stopgap.

A plain recorded answer is not enough even when the record is indexed. `request()` lets an explicit
request on a new base, and `force`, run a recorded failure again (about line 4730).

Round 1 of review (fcm1/review-r1-*) rejected a machine-local mark store. All Local Verify state is
machine-local: `.instar/state/` and `.instar/logs/` are gitignored, and no route reads another
holder's store. So a local store is forgotten at a lease transfer, exactly when it is needed.

## Proposed design

### 1. The carrier: a structured PR comment by the agent's own GitHub identity
A mark is a comment on the PR, written by the agent's own GitHub identity (the login Local Verify
already expects, `expectedGhLogin`; identity is checked by the stable numeric user id, not the login
text). The acting account is read fresh on every read and every write, never cached, through the
same GitHub identity the post uses, and it counts only when its login is exactly `expectedGhLogin`:
other credentials, a rotated credential, or an unreadable answer give no trusted id, so nothing is
read as marked and no write is made (`identity-unverified`, with a manual hold request). The post
itself pins ONE resolved GitHub environment: it reads the acting account through that environment
(the same login and the same id as at the start of the write, else `identity-unverified`) and posts
through the same environment, so a credential that changes between calls cannot post. After that
identity read, its last await, and with no await before the POST, the service checks the lease, the
switch and stopping, then writes the pending record (below). GitHub's answer names the comment's
author, and a comment written by any other account is not a mark (`mark-unwritable`). Its body is one machine-readable line:

`<!-- local-verify-change-caused v1 repo=<owner/name> pr=<N> head=<40-hex sha> evidence=<16-hex> -->`

plus one fixed plain sentence for a person reading the PR ("Local Verify: this exact version
failed its full run on its own change; it will not be run again until new code is pushed."). The
text names nobody and carries no at-sign, so it notifies no one beyond the PR's ordinary watchers.
Comments are posted only on PRs opened by the agent's own publisher account (section 2). The
`evidence` value is the first 16 hex characters of a SHA-256 over the local failureRef. Nothing
private goes to GitHub: no failureRef, verifier version, machine name, session, reason text or other
free text, in the visible text or in the HTML comment. The full failureRef and provenance stay in
the writer's local audit.

**There are no clear events.** A mark only ever blocks. Its one way out is new code: a new head is a
new key. A wrong mark therefore costs one push, which the PR's author can always make. This removes
the clear route and every forged-clear path.

**Trust model (for the Chief's confirmation before build).** Every session of this agent uses the
same GitHub login, so a comment's author proves only that the agent's account wrote it. It does not
prove which session classified the run. The model is therefore stated plainly: the agent's GitHub
account is the authority boundary for marks, as for every other GitHub write the agent makes. Inside
that boundary, two things hold:
- writes go only through the one authenticated route, with its evidence checks and local audit;
- the effect of any comment, forged or not, can only be to BLOCK an exact head until new code.
There is NO supported clear route. Deleting or editing the only valid mark comment does, in fact,
lift the block, and the account can always do that. That is the same power the account already has
over its own PRs (closing, pushing), so it is not a new hole, and the writer's local audit and the
attribution receipt still show the mark existed. It is not a supported way to clear a mark.

**Reading.** All comment pages are read. A read is COMPLETE only when every page returned
successfully, the pages are consistent, and every comment whose body matches the key has a readable
author. Anything else is a FAILED read: a matching comment with an unreadable author cannot
establish absence. Only comments whose author has the trusted identity's stable numeric user id
count; every other readable author is ignored. There is no event ordering: ANY valid matching mark
comment counts, and the key is marked. An edited comment counts only if its current body still parses
as a valid mark for the key. A deleted comment no longer counts.

Why a comment and not a commit status: a commit status joins the commit's status rollup.
- `StageTransitionValidator.ciIsGreen` (about lines 641-660) treats any non-success context as not
  green.
- The auto-merger raises red-PR alerts from failing checks (`stuckRedChecks`, `redPrRaised`).
- A status is per commit, so it shows on EVERY PR that shares the sha.
A failing status context would therefore block or alarm unrelated work. A PR comment is per PR, is
not in any rollup, and cannot affect `LOCAL_VERIFY_STATUS_CONTEXT`, which `reconcilerSeams.ts` (181-184)
writes and `floorGate.ts` reads. Normal evidence and landings are unaffected.

**Same sha on two PRs.** The key is (repo, pr, head), and the comment lives on one PR. Another PR
with the same sha is not marked. Its own failure needs its own mark.

**Return to an old sha.** If a PR's head returns to a sha that carries a mark, the mark applies
again. That is intended: it is the same code, classed as failing on its own cause. The way out is new
code.

### 2. Writing a mark: one authenticated route, a separate restricted writer
`POST /local-verify/failure-marks` behind the existing bearer authentication of the local-verify
routes. Writing a mark only ever BLOCKS a head; it never clears one. It is accepted only on the
current lease holder, and only when all of these hold:
- the PR is open, by a live read (an unreadable read refuses);
- the live head equals `head` exactly;
- `classification === 'CHANGE-TRIGGERED'`;
- the live PR's opener has the stable user id of the approved publisher account. On a PR opened by
  anyone else, or whose opener cannot be read, no comment is posted. The answer is `not-own-change`
  (or `opener-unreadable`) with a manual hold request only: Turns' hold plus the held-on-arrival
  check. A comment there would be a message to a person, which is the owner's to approve (Chief, 20 Dec);
- writes are serialized per (repo, pr, head): one in flight per key, and concurrent calls for the
  same key wait for it and share its result;
- before posting, a COMPLETE read of every page finds no valid mark for the key. An exact existing
  mark is a SUCCESS (`already-marked`, nothing posted): one comment per (pr, head), never repeated.
  An incomplete read refuses with a manual hold request;
- `failureRef` matches, in full, a retained failed full-run record for exactly this key in this
  holder's index or journal lines, of any verifierVersion. "Failed full run" means: outcome
  `failure`, kind not `main`, not a preflight-only record, not a derived record.
- With no such record, no mark is written. The answer is `no-retained-failure`, and the caller uses
  the manual check (an ordinary Turns hold on the head, which has its own basis, lift condition and
  date).

The lease and the live head are re-read immediately before the comment is posted. The comment is
posted by a NEW, separate seam function (`postFailureMark`), never by the status poster, and it is
restricted to the one mark format above.

**Ambiguous outcomes are never reposted.** Before each post, the key is written to a small pending
record on disk (`mark-posts-pending.json` in the local-verify state folder); if that record cannot be
written, nothing is posted (`mark-unwritable`). Only a missing record (first use) starts empty. A
record that exists but cannot be read, or is not exactly `{ v: 1, keys: [strings] }`, refuses every
write (`pending-unreadable`, with one alert and a manual hold request) and is left exactly as it is;
it is read again on the next write, so a repaired file is picked up. Admissions never read it. A clear answer (success, or a clear refusal) removes it.
A POST that errors without a clear answer, or times out (a lost response), may still land later, so it
is reconciled by a read only: if the read finds the mark, the write succeeded; otherwise the route
answers `mark-unconfirmed` with one alert naming the PR and head, and a manual hold request, and the
key stays pending. While a key is pending, this machine never posts it again: a retry, a restart or a
later call only reads, and only a read that finds the mark clears it (`already-marked`). A post that
clearly fails answers `mark-unwritable`, with the same alert and manual hold request. Across a lease
handover the new holder does not see another machine's pending record; the service never retries a
write by itself, and the caller treats `mark-unconfirmed` as a manual hold, not something to retry.

The mark's cause is the writer's judgment (the classification), not something the failureRef
proves. The failureRef proves only that the head failed. This authority sits with the attribution
(Small Failures) and is disclosed as such. A wrong mark is undone by new code.

### 3. One shared exact-key guard: `changeCausedBlock(pr, headSha)`
It reads an in-memory cache keyed (repo, pr, head), holding `marked`, `not-marked` or `unknown`,
with the time the read started. It never reads GitHub on the hot path. It is consulted at five points:
1. **Restore** (`doRestoreQueue`): a saved entry whose key is `marked` is not restored. It is
   counted under a new drop reason `change-caused-failure` and audited. Entries with `remote`
   (reserved on a peer) or an adopted live run are never dropped: that work is already running.
2. **Admission** (`request()`): right after the head and base are known from the PR read, and
   before any queue change, cancel or kept place. This covers every PR request path: no record, an
   existing record, `force`, explicit on a new base, waiting retry, and the recorded-failure rerun.
   A marked key answers `{ ok: false, code: 'change-caused-failure', mark }` (HTTP 409). The caller
   treats it as terminal, like `recorded`. The PR's waiting-list waiter is removed with reason
   `change-caused-failure`. There is no same-head bypass.
3. **Operator queue controls**: front and release are checked before they place or re-prioritise
   an entry (about lines 12718 and 12785). A marked key refuses with the same code. The existing
   hold is left as it was.
4. **Local start**: `nextRunnableQueuedEntry()` (about 8676) skips a marked entry, and `start()`
   (about 10783) rechecks before it removes the entry or writes execution intent. `peerAttempt`
   entries (runs this machine does for another coordinator) are skipped by the guard; their
   coordinator applied it.
5. **Peer selection and its final recheck**: `dispatchable()` (about 6335), at selection (about
   6463) and at the pre-hand-off recheck (about 6591).
A marked entry already in the queue is removed from the queue and from `prQueueLength()` capacity
accounting when the guard first sees it, and audited. Running and accepted work is never cancelled:
a mark written while its head runs lets that run finish and record as now.

### 4. Reads, refreshes and fencing
**When reads happen.** `start()` and `dispatchable()` are synchronous and read only the cache, so
every refresh completes BEFORE the selection that uses it:
- **Admission:** `request()` awaits the read alongside its PR read, before the guard check.
- **Restore:** `restoreQueue()` reads every saved PR entry's key before it returns. The pump
  already starts nothing while `restoring` is set.
- **Lease change / cold takeover:** on becoming lease holder, the service starts a read of every
  queued PR key, whatever its age (a negative read seconds ago, before a foreign holder, is stale).
  `main` verifies are not held.
- **Operator front and release:** the route awaits a read of the key before it places or
  re-prioritises the entry.
- **Before a hand-off or local start:** a queued PR entry counts as read only when a read BEGUN in
  the current lease epoch has finished for it (complete, or failed and so `unknown`). Local selection
  and peer selection hold an entry that has no such read and start its read; when it finishes, the
  pump runs again. A read that began before a lease change never counts, even if it finished after:
  the key is read again. This fences overlapping takeover passes and a lease change during a pass.
  Reads run at most 4 at a time, one per key. Selection and start then read the cache only. A key
  whose read failed stays `unknown` and is admitted, as under Outages.
A local mark write sets the cache to `marked` at once.

**Fencing.** Each cache entry records the time its read started and the lease epoch. A read result
is dropped, rather than written, when:
- a local mark write for the key happened after that read started;
- a newer read for the key (one that started later) has already been written; or
- the lease epoch changed while the read was in flight.
A complete read can raise `not-marked` to `marked`. Only a complete read that started after the last
local write may set `not-marked`. A failed read never changes a known value.

**The remote-mark race.** Marks are written only by the lease holder, which updates its own cache.
So a mark this machine has not seen can only come from an earlier holder. The takeover refresh pass
reads every queued key before the first selection. The remaining window is one mark that an old
holder posted after this machine's takeover read. That is refused on the old holder, because its
write route re-reads the lease immediately before posting. There is a small gap between that
re-read and the post landing; it is bounded by one GitHub call and is disclosed. Its worst case is
one run that a mark would have stopped.

**Outages.** A known `marked` stays `marked` through any outage. A key with no complete read is
`unknown` and is ADMITTED: this feature adds no protection for it, and it behaves exactly as today.
That is NOT a bound of one repeat. As today, `request()` allows `force` on the same base (about line
4736), and every new base or cold holder can admit it again. The cost during an outage is today's
cost for those heads; the 37 minutes on 20 Dec are observed cost only, not a bound. One degradation
report is raised per outage, deduplicated by outage start. The attribution's manual check covers the
gap. That check is the held-on-arrival tool, run at each install, and it is also run on each
automatic arrival of a head with a CHANGE-TRIGGERED receipt row while the degradation stands.

### 5. Retirement
- A mark covers one exact (repo, pr, head). New code is a new key, so it is not covered.
- There is no clear.
- A closed or merged PR is never admitted (`pr-closed`), so its mark needs no retirement and costs
  nothing; nothing local grows, because the marks live on GitHub.

### 6. Switch
`monitoring.localVerify.changeCausedMarks` gates the guard and the write route. Whether this agent is a
development agent is read the same way as the switches beside it (the ladder's dev-agent rung). The
ladder entry of the same id is added to `src/data/feature-ladders.json` in the same change:
- disposition `ladder`;
- final `default-on`, once the review passes;
- risk `sensitive`.
With the switch off, nothing is checked, the route answers 503, and comments already written are
inert.

## Decision points touched

| Decision point | Classification | Basis |
|---|---|---|
| The guard refuses a marked exact (repo, pr, head) at restore, admission, operator controls, local start and peer selection | invariant; basis: enumerable-domain; evidence: the decision is whether a valid mark comment by the trusted identity exists for the exact key, which is a closed yes/no on a fixed key; the causal judgment is made upstream by the attribution | The guard applies the attribution; it does not re-judge it |
| A mark is written only for classification CHANGE-TRIGGERED, with a live open PR, the exact live head and a matching retained failed full-run record | invariant; basis: enumerable-domain; evidence: the receipts' classification vocabulary is closed (CHANGE-TRIGGERED, UNRELATED, LINE); only the first is the change's own; line and verifier failures must never be marked, because a new verifier can make them pass | Receipts are context, not proof |
| An unknown key (never read) is admitted, with one degradation report | judgment-candidate; floor: known marks are kept through outages; an unknown key behaves exactly as today (no new harm); the manual check at install covers the gap; arbiter: the attribution session and Turns, through an ordinary hold | Chosen over isolating every PR (round 1: unbounded cost for a bounded harm) |
| Comments are posted only on PRs opened by the agent's own publisher | invariant; basis: external-constraint; evidence: the Chief of Staff's ruling of 20 Dec, that a comment on another person's change is a message to a person, which is the owner's to approve | Other authors' heads use the manual check |
| Only the trusted identity's comments count, by stable user id | invariant; basis: enumerable-domain; evidence: authorship is a closed fact returned by GitHub for each comment | Signal vs authority: other authors' text is never authority |
| No clear event; the only way out of a mark is new code | invariant; basis: enumerable-domain; evidence: every session shares the GitHub login, so a clear comment cannot prove operator approval; a new head is a new key by construction | Removes every forged-clear path; a wrong mark costs one push |
| A queued PR entry is selected only after a read begun in the current lease epoch has finished for it | invariant; basis: enumerable-domain; evidence: the lease epoch is a closed fact, and only the lease holder writes marks, so a read begun under the current epoch is the only one that can have seen every earlier holder's marks | Replaces an age-based skip that let a seconds-old negative from before a foreign takeover count (Operations, 21 Dec) |
| Mark reads run at most 4 at a time (`CHANGE_CAUSED_MARKS.readsAtOnce`) | judgment-candidate; floor: every queued key is read before it can be selected, whatever the limit; arbiter: selection itself, which holds an unread entry; the limit only spreads GitHub calls (each bounded by the seams' 30-second timeout) | A larger limit only shortens the hold on PR selection; main is never held |

## Multi-machine posture

- Marks: unified. They live on GitHub, so every lease holder reads the same marks live.
  No replication path is needed, and no machine-local surface is added.
- Read cache: a per-machine, in-memory copy of the GitHub truth. It is refilled at admission, at
  restore and at a lease change. A stale cache can only lag a mark (and is refreshed before
  any start), and never invents one.
- Writes: only on the lease holder, through the routes above.

## Verify the state, not its symbol

- **Guard.**
  - SYMBOL: a valid mark comment by the trusted identity for (repo, pr, head).
  - STATE claimed: the attribution classed this exact head's failure as the change's own.
  - Corroboration: the failureRef in the comment matched a retained failed full-run record at
    write. The cause itself is the attribution's judgment, disclosed as authority, not proof.
  - Unmeasurable: GitHub unreadable means a known mark is kept and an unknown key is admitted with
    a degradation report.
- **Authorship.**
  - SYMBOL: the comment's author has the trusted stable user id.
  - STATE claimed: the agent's account wrote it, NOT that a given session classified the run.
  - Corroboration: the writer's local audit row and the attribution receipt row for (pr, head).
  - Unmeasurable: a matching comment with an unreadable author makes the read incomplete (failed);
    it never establishes absence.

## Frontloaded Decisions

1. **Carrier:** a PR comment by the agent's own identity, not a commit status, because statuses
   join the rollup (section 1) (Operations, 20 Dec asked for a PR-specific context with no effect
   on unrelated landings; this meets that by design).
2. **Writer:** one authenticated route on the lease holder, a separate restricted seam function,
   evidence-bound (Operations, 20 Dec).
3. **No bypass:** force, explicit new base, rerun and operator front or release are refused for a
   marked head (Operations, 20 Dec).
4. **Unknown:** admit, keep known marks, report degradation, manual check (Operations, 20 Dec;
   round 1, P20).
5. **No clear:** new code is the only way out (Operations, 20 Dec: a clear cannot be bound to operator approval under a shared login).
6. **Return to an old sha:** the mark applies again (section 1).
7. **No new pool machinery** (Operations, 20 Dec).
8. **Owner:** Small Failures builds; Operations reviews admission behaviour (Chief, 20 Dec).
9. **Supervision:** tier1 (Operations, 20 Dec).
10. **Trust model:** the agent's GitHub account is the authority boundary (Chief, 20 Dec: yes).
11. **Visible writes:** only on PRs opened by the agent's own publisher account; one comment per
    (pr, head), never repeated; no names, no at-sign. Other authors' PRs get no comment and use the
    manual check (Chief, 20 Dec).
12. **No clear and old-sha return:** confirmed (Chief, 20 Dec).
13. **Review:** one review by Operations, then build; no further rounds unless Operations names a
    mechanical harm (Chief, 20 Dec). Operations PASSED r6 to build with its constraints incorporated
    here (20 Dec).
14. **Manual checks stay until install:** the held-on-arrival check and Turns' holds stay in force
    until this feature is installed and live on every machine of the development agent
    (Operations, 20 Dec).

## Open questions

*(none)*

## Related work

```related-work-json
{
  "observedAt": "2026-12-21T08:09:57Z",
  "paths": [
    "src/localVerify/LocalVerifyService.ts",
    "src/localVerify/localVerifyRoutes.ts",
    "src/localVerify/serviceSeams.ts",
    "src/localVerify/localVerifyWiring.ts",
    "src/localVerify/waitingList.ts",
    "src/data/feature-ladders.json"
  ],
  "keywords": [
    "change-caused",
    "failure mark",
    "recorded failure",
    "rerun",
    "CHANGE-TRIGGERED"
  ],
  "mergedLookbackHours": 72,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on the development agent lists two active projects (Simplify Instar and one other); neither concerns Local Verify admission or failure marks.",
      "locator": "https://github.com/JKHeadley/instar",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "docs/specs on live main searched for change-caused, change-triggered and recorded failure; two Local Verify specs match.",
      "locator": "repo:docs/specs",
      "matchCount": 2,
      "matches": [
        {
          "ref": "repo:docs/specs/local-verify-recorded-failure-rerun.md",
          "decision": "extend",
          "reason": "Its failureRef names the exact recorded failure; the write route requires that same reference and its recorded answer stays unchanged."
        },
        {
          "ref": "repo:docs/specs/local-verify-likely-failing-first.md",
          "decision": "set-aside",
          "reason": "It orders test files within a run; it does not decide whether a head is admitted."
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "Open PRs filtered to the touched files; none adds failure marks or a cross-machine admission refusal. The matches below share LocalVerifyService.ts for other behaviour.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 5,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4890",
          "decision": "set-aside",
          "reason": "Names the release-check refusal; no admission change."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4142",
          "decision": "set-aside",
          "reason": "Peer offer timing; no admission of recorded failures."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4007",
          "decision": "set-aside",
          "reason": "When main turns red; main checks are never marked here."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3893",
          "decision": "set-aside",
          "reason": "Refuses source PRs without a release fragment; a different admission rule, independent of this one."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4379",
          "decision": "set-aside",
          "reason": "Release-fragment refusal cleanup; no overlap with marks."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "126 PRs merged since 18 Dec searched by title for failure, rerun, recorded and mark; two Local Verify merges are near.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 2,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4780",
          "decision": "set-aside",
          "reason": "Keeps passing results across releases and confirms main failures; does not carry a PR failure across a verifier change or a machine."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4880",
          "decision": "set-aside",
          "reason": "Isolated retry of a failed server test; inside a run, not admission."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "GET /initiatives on the development agent lists two items, both feedback-cluster reviews unrelated to Local Verify.",
      "locator": "https://github.com/JKHeadley/instar",
      "matchCount": 0,
      "matches": []
    }
  }
}
```

## Tests

Unit tests, using the `LocalVerifyService.test.ts` harness and a fake comment seam:
- **Guard points:**
  - restore drops a marked entry, but keeps a remote-reserved entry and an adopted run;
  - admission refuses a marked key on every path (no record, existing record, force, explicit new
    base, rerun, waiting retry) and removes the waiter;
  - operator front and release refuse a marked key and leave the hold as it was;
  - local start skips a marked key, and `start()` rechecks;
  - peerAttempt entries are not guarded;
  - peer selection and the pre-hand-off recheck skip a marked key;
  - a mark arriving between selection and dispatch stops the hand-off;
  - a running marked head finishes and records.
- **Reading the comments:**
  - only the trusted identity's comments count; an impostor's identical comment is ignored;
  - any valid matching mark across pages marks the key (no event ordering); an edited comment counts
    only if its current body still parses; a deleted comment stops counting;
  - a matching comment with an unreadable author makes the read incomplete; it never shows absence;
  - same-account direct posts, edits and deletions: a direct post can only block; an edit that no
    longer parses stops counting; a deletion stops counting, and the local audit still shows the
    mark;
  - the posted body holds no failureRef, verifier version, machine, session, free text, name or
    at-sign;
  - the same sha on two PRs marks only the commented PR;
  - a return to an old sha re-applies its mark.
- **Outages:**
  - a read failure keeps a known mark; a partial page read counts as a failed read;
  - fencing: an older read cannot overwrite a newer local write or a newer read, or cross a lease
    change;
  - cold takeover: no PR entry is selected before the refresh pass ends; `main` is not held;
  - operator front and release await a read first;
  - an unknown key is admitted with exactly one degradation report per outage;
  - refreshes happen at restore, at a lease change, and before a hand-off when the read is stale.
- **Write route:**
  - concurrent calls for one key post at most one comment;
  - a lost response (the POST times out after it landed) reconciles by read and does not repost;
  - an incomplete read at an ambiguous outcome answers `mark-unconfirmed` and posts nothing;
  - a handover with a pending write reconciles first;
  - an exact duplicate is a success, `already-marked`, posting nothing;
  - it refuses a PR not opened by the publisher, and one whose opener cannot be read
    (`not-own-change`, `opener-unreadable`), each with a manual hold request only;
  - it refuses a wrong classification, a closed PR, a moved head, a missing or
  mismatched failureRef, `no-retained-failure`, a non-lease-holder, a lease or head change between
  check and post, and a failed post (`mark-unwritable` plus an alert).
- **No effect on landings:** the floor gate and the status reconciler ignore mark comments, and
  `ciIsGreen` and the rollup are unchanged.
Integration: the write route over HTTP. E2E: the feature is alive (200, not 503) on the production init
path.

## Maturation plan

- **test-agent-live:** a throwaway agent runs the guard-point, comment-reading, outage and route cases with the switch on, against a fixture PR on a test repository (no comment is posted to the real repository before the Chief's word on visible writes).
- **dev-agent-live:** the development agent, on all its machines once all carry the build; Small Failures writes marks from its attribution receipts.
- **fleet:** stays dark; proposed only by the day-7 review.
- **graduation criterion:** over 7 days after the dev-agent rung, no marked head runs again on the same head, no unmarked PR is refused, and no landing is held by a mark.
- **dark-window:** dark on the fleet from the release that carries it until the day-7 review.
- **ladder:** monitoring.localVerify.changeCausedMarks
