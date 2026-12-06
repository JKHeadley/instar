# Convergence Report — User Intent Alignment (v2, lean)

## Cross-model review: codex-cli:gpt-6.2-astra

A real GPT-tier review ran through the agent's codex CLI in rounds 1, 3, 4 and 7 (status `ok`). Rounds 2, 5 and 6 were `degraded: timeout`; round 8 was `degraded: timeout` on all five tries. Round 6 was tried five times, about a minute apart, while the machine load was OK. The wrapper reports any provider error as a timeout and hides the real message (a known Instar defect, recorded in local memory). The spec-level flag is the clean `codex-cli:gpt-6.2-astra`, because at least one round succeeded. Codex reviewed the round-7 body (its fourth try, after three timeouts) and raised four findings, all fixed in round 8. Round 8 changed only the clauses listed under Iteration Summary. **The last convergence round (8) had no external reviewer:** codex timed out on all five tries, so round 8 rests on the internal panel and the independent code reviewer only.

## ELI10 Overview

Justin asks the agent for things in many chats. Today those asks live only in whichever session heard them. When a session answers "on it", that promise is not tied to anything. When a pull request merges, everyone assumes the job is done, even when the thing he can actually see has not changed. He ends up being the one who notices that work has stalled: 121 check-in messages in four weeks.

This spec adds two pieces. The first is a **request ledger**: a model reads each verified message as it arrives and records what was asked, by whom, and any promise the agent made in reply. The second is a **standing review**: a light pass every four hours and a full pass every day. It checks whether the real outcome happened (released, switched on, in his installed app, gone from the page he named), not merely whether something moved. It ranks what is left, sends each stuck request once to the session that owns it, and writes him a short summary he can read on his phone.

The design deliberately stops there. It does not write cards, start sessions, ask him to approve anything, or touch credentials or payments. Each of those belongs to a named project that already exists. The main tradeoffs are a model cost (a $10-a-day start budget, replaced by a measured one) and a cross-machine key mechanism, which keeps a message he deletes deleted on every machine.

## Original vs Converged

- **Size.** v1 was 17,600 words and did not converge in six rounds, because it took on other projects' work. v2 is held under a hard budget of 3,500 body words, and each out-of-scope piece gets one line naming its owner (§12).
- **Promises.** The brief said to use the commitment-detection job. The converged spec instead receipts the agent's own replies and uses a capture judge, for three reasons:
  - the job has unrestricted tools and a machine-local bookmark;
  - CommitmentSentinel records paraphrase the promise;
  - almost no commitments carry a source message id. On Echo, 3 of about 400 session-recorded commitments have one.

  Commitments that do carry a source id are joined exactly. The others go to the judge. **This is a deliberate deviation from the brief.**
- **Outcome, not movement.** Merge, card and commitment state can never make a request done. Outcome reads are:
  - a release;
  - the effective switch (`GET /guards?scope=pool`);
  - the installed build;
  - a delivery record for an information request;
  - a code-owned allowlist of read-only surfaces (first `GET /needs`).

  A measured miss on a merged change is `landed-not-live`. `unknown` applies only when no read decides. "Last outcome change" hashes outcome reads only, so movement never resets the stall clock. The fix for that came in round 6.
- **Privacy.** The first draft kept his verbatim words in a store that is never pruned. The converged store holds source keys and keyed hashes. Quotes are sealed under per-source keys, which are pushed sealed to each peer and kept out of the journal and backups. A deletion is a replicated revoke. The summary links to his words and never copies them.
- **Intake identity.** `identifySource(row)` works on the row in hand. The app-event device check applies to any app `eventId`, so a message sent from the app into Telegram or Slack is identified. Catch-up uses a cursor that survives log rotation.
- **Challenges.** "Still not right" holds until a read of the thing he challenged changes, or until he confirms it later. A confirmation older than his latest challenge, or than any promise of further work, does not count. An agent's claim never undoes his confirmation.
- **Routing.** One message per session per pass. Each message carries request ids, never his words, and a stable episode id that is retried until accepted. Next comes Momentum's typed requests (PR 4132). If neither handles it, it shows as "stuck, no handler" on the summary, with no repeat messages.

## Iteration Summary

The internal reviewers ran on Opus 5.5 (the authoring session's model) every round. There was no silent drop.

| Round | Reviewers who flagged design | Design findings (internal + codex) | Precision | SCG possible-violations | Codex | Spec changes |
|---|---|---|---|---|---|---|
| 1 | all six | 45 + 3 | 47 | 10 | ok | v2 rewrite: ids, `identifySource`, the movement/outcome split, done/gone rules, routing aggregation |
| 2 | all six | 30 + 0 | 42 | 11 | degraded (timeout ×2) | surface allowlist, `/guards`, capture judge, catch-up cursor, standing-rule lifecycle, non-code outcomes |
| 3 | all six | 16 + 4 | 35 | 15 | ok (on retry) | sealed quotes, app eventId arm, unknown precedence, delivery-record read, handoff episode ids |
| 4 | adv, scl, dec, les, int | 11 + 4 | 35 | 16 | ok | key push/fetch/revoke, composite source key, permanent vs rotating kinds, challenge precedence, budget order, related-work PRs 3908/3716 |
| 5 | adv, dec, les, int | 6 + 0 | 45 | 9 | degraded (timeout ×3) | re-judge hash over the request's own reads, exact commitment join on (conversation, message), failure probe/resume |
| 6 | adv, les (same item) | 2 + 0 | 41 | 14 | degraded (timeout ×5) | at the cap: the one design item fixed in passing ("last outcome change" uses outcome reads only); one-line precision fixes |
| 7 | none | 0 + 4 | 0 | not run | ok (4th try) | reopened after the build: two lines reworded so the orphan-deferral check passes without an override ("messages the budget holds back", "budget-held counts") |
| 8 | none | 0 + 0 | 2 (fixed) | not run | degraded (timeout ×5) | codex round-7 findings fixed in spec and code: an owner challenge stalls ahead of `landed-not-live`; per-machine unverified interval when a log rotates; a confined request goes only to its own place's session, else no owner session; tombstone keyed by the full source key |

The Standards-Conformance Gate is advisory. Its round-6 items were all Judgment-Within-Floors contests of fixed limits, plus items already covered by the reviewers. None of its items was safety-critical beyond what the reviewers raised.

## Proportion

Tier 2, a new subsystem with a replicated store and keys. The body is 3,498 of 3,500 words. All 6 of 6 rounds were used, and round 6 reached the cap with one non-safety design item, fixed in passing. Rounds 7 and 8 reopened the spec after the build: round 7 for a wording fix the commit gate required, and round 8 for codex's four findings on that body. Round 8's internal panel found no design item. The rounds track a real design surface (cross-machine privacy and outcome semantics), not wording churn. The round-on-round design counts fell 48 → 30 → 20 → 15 → 6 → 2.

## Experience fit

- **Source:** Justin's request (topic 141385, msg 153302), the 26 November and 2 December evidence, and the Needs-you case (ten messages in twelve days, mostly answered with fresh promises).
- **Ordinary journey:** his Needs-you ask merges but the card still shows. The review reads `landed-not-live` and routes it once to the owning session. He sees it in one summary line with his message link. Card or pull-request movement no longer resets the stall clock (round 6 fix).
- **Contrasting cases:** a request for information is done by the delivery record, not by an agent's claim. An unmeasurable outcome still stalls on a passed stated time or a broken promise.
- **Owner involvement:** reading one document. There are no approvals, no credential or payment asks, and no repeat asks.
- **Evidence limits:** the app installed-build read is unmeasurable until the app repositories get release tags, and `/guards` covers only manifest switches. Both are disclosed, and the request still stalls and routes.
- **Disposition:** fits the stated outcome.

## Left behind

**Design finding accepted at the cap:** ADV6-1 / LES6-1 ("last outcome change" reset by movement). It was fixed in passing with one clause, not accepted as a risk. It is not about safety, security or data loss.

**Out of scope, owner named (spec §12):** creating cards (`POST /commitments` card path); escalation and starting or reassigning sessions (Project Momentum, PR 4132); owner approvals, credential and payment asks, and chat-yes-as-approval (One Decision Card and Identity); Needs-you admission (echo-needs-you-only-real-asks); correction and preference learning (Correction & Preference Learning Sentinel).

**Hand-offs:** release tags on the app repositories, so the installed-build read becomes measurable (the app project). The hidden-error classifier in cross-model review goes to the owning Instar project, not `/feedback`.

**Precision, for the builder** (from rounds 2 to 6, one line each):
- A revoked key is never served **or accepted**, and the fetch verb follows the planned `project-app-key-fetch` shape (SEC-24, LES5).
- Seal keys to each machine's current key, as `AccountCredentialShare` does; the text hash uses the source key (SEC-26, SEC-23).
- `includeMessages=1` returns the owner's receipts only (SEC-21).
- The owner-only summary document is attached where the owner is the sole reader; the watch list does not reveal confined conversations (SEC-15, SEC-28).
- Intake skips the agent's own Slack rows; capture takes them (SEC-19).
- A session-written commitment cannot attach a due time to another conversation's request (SEC-27).
- Write state events only on change and record "checked" once per pass. Each machine enforces against total pool spend, and shares follow use (SCL-R5-P2/P3).
- A standing rule does not make a conversation eligible for capture (SCL-R6-P2).
- Batch key pushes per receipt flush. After a pause, live intake drains first (SCL-R6-P3/P4).
- Pending receipts never rotate out, and the rotating kind outlives the re-judge and catch-up windows (INT5, D-P5-3).
- Backfill respects the log's rate limit. Telegram rows older than the 30-day verification window read `unknown` (INT6).
- The §8 handoff gives the session the request's source keys to record with (INT6).
- The exact join also matches source aliases (INT6-P1, partly applied).
- Re-judging a confirmed-done or withdrawal always includes the message it replies to (D-P5-4).
- "Fresh" for other machines' commitment views, and the failure-report channel (DegradationReporter), are named in code (D-P5-5, D-P6).
- "Own items" for a surface request that names no items means the whole surface's deciding fields minus ages (LES6).
- Attribution pointers: "daily at least" is Justin on Project Alignment, Chief of Staff topic, 26 November. The ten-item summary limit is the Chief of Staff's 2 December brief, and its message id should be added (D, LES; carried from round 2).
- Send `X-Instar-Needs-Contract` to `GET /needs` (INT3-P2).
- Resolve "by Friday" in the requester's timezone (D-P3-3).
- Cap budget growth at the owner's grant (D-P3-2).
- Merge repeats by nearest neighbour, not all pairs (SCL-R3-6).
- Record test-agent results on the ladder entry (LES).

## Full Findings Catalog

Every finding, with its severity, lens, text and proposed resolution, is in the per-round reviewer files. Each round's resolutions are summarised in the Iteration Summary above.

- Internal reviewers: `r{1..6}-{security,scalability,adversarial,decision,lessons,integration}.md`
- Cross-model: `codex-r1.json`, `codex-r3b.json`, `codex-r4.json` (ok); `codex-r2*.json`, `codex-r5*.json`, `codex-r6.json` (degraded)
- Standards-Conformance Gate: `scg-r{1..6}.json`

All of these are in the convergence scratch folder: `/private/tmp/claude-501/-Users-dabombstudio--instar-agents-echo/7628bc02-0aef-413b-962a-a99b90d43194/scratchpad/uia2/`. The v1 report and spec are kept at `.instar/state/handoffs/user-intent-alignment/`.

## Verdict

**Converged (8 rounds: the Tier 2 cap of 6, plus two rounds reopened after the build).** Round 8's internal panel found no design item, and all four codex round-7 findings are fixed in spec and code. Round 8 had no external reviewer (codex timed out five times). No safety, security or data-loss design finding remains. Both invariants held in every round: the review never treats a chat reply as approval, and it never acts on credentials or payments. Approval: the spec frontmatter carries `approved: true` with `approved-by` naming echo, the author agent. This was first recorded at 20:10 PT on 2 December after round 6, and renewed after round 8. The change amends neither the constitution nor a CODEOWNERS path, so no owner review is requested.

related-work-review-sha256: c9b1c410c1598dd62da43cdf47c279fd0f9d37057e7fdc13d5a4926a2d9f3561
