# Convergence Report — Never-Silent notice delivery

## Cross-model review: codex-cli:gpt-6.2-astra

A real GPT-tier external pass ran through the agent's codex CLI in all six rounds (status `ok` each round). Gemini was not signed in on this machine (`gemini-not-authed`), so codex was the only outside family.

related-work-review-sha256: fafd4112b88c38168484ad0498304dee4b900eee1ce6be6782378da7d699a7f9

## ELI10 Overview

When you message the agent and it goes quiet, a watcher posts "I haven't answered yet" in the chat. Half of those notices were being recorded as failed. Most of that number came from one notice that kept failing and was retried every 15 seconds, with each try counted as a new failure. The watcher also only knew one way to reach anyone: the chat that was broken.

This change gives every notice a small, restart-proof record. If posting fails, it retries twice more, then stops hammering the chat and sends one push to the owner's phone: "A message in one of your conversations hasn't been answered, and I couldn't post an update there." It keeps quietly re-trying the chat later, spacing the tries out further each time. Every notice ends with exactly one result (posted, owner told, chat deleted, or nobody reachable), so the number we watch counts real misses, once each.

The trade-offs: a rare duplicate notice or push after a crash is accepted as cheaper than silence. A conversation gets at most one push every six hours, and a machine at most six a day. A slow-but-working conversation never buzzes a phone. An install with no paired phone has no second route and is measured honestly as "nobody reached".

## Original vs Converged

- **Who gets the push.** Originally it said "a message you sent" to whoever had a phone. Review showed the push only reaches the owner's phones, and the writer may be someone else. It now uses wording that doesn't say who wrote the message, and records "owner told", never "sender told".
- **How the push travels.** Originally it was a new approval-style push subject. Review showed approval subjects are filtered (computer-admitted phones, Android approvers) and open the approval screen on tap. It is now an information push on its own path, with a real result (accepted / queued / handed to a peer / unrouted).
- **Counting.** Originally a failed-then-retried notice wrote several rows. It now writes exactly one outcome row per notice, keyed and crash-safe (an atomic outcome plus an evidence outbox). The graduation figure counts anything not confirmed delivered: pushes only handed to a peer, queued pushes, suppressed pushes, and slow parked notices.
- **Bounds.** Originally the retry budget could restart and the push dedupe lasted only 10 minutes. Now the budget survives revision changes, a store record enforces one push per conversation per 6 hours, sends are batched once per sweep with a stable dispatch id, there is a daily ceiling, and a per-platform brake that only counts transport failures.
- **Not giving up.** Originally exhaustion was final. Now parked notices keep late, widening retries (sooner when the platform shows a success), and an unrouted notice is retried on the push route when a phone pairs.
- **Machines.** Originally the design assumed a single machine. Now a machine stops speaking for a conversation only when another machine has provably taken it: ownership is active elsewhere and no message is queued here. This keeps the "waiting for the other machine" notice that started this whole review.
- **Gone chats.** Originally any topic error counted as "gone". Now only a deleted topic is gone. A closed topic, an archived channel, or a bot removed from the group still counts as a failure.

## Iteration Summary

Model per round: the internal reviewers ran as Claude subagents on the session model (Opus 5.5) every round; external = codex-cli gpt-6.2-astra every round.

| Round | Reviewers who flagged design | Design findings | Left behind | Spec changes |
|---|---|---|---|---|
| 1 | gate (9 flags), codex, security+adversarial, scale+integration+P20, lessons+decisions | ~20 (deduped ~14) | 6 | Full rewrite of §2–§9 |
| 2 | gate (9 flags), codex (5), all-lens internal (4) | 9 | 4 | Per-conversation ownership, peer outcome, parked recovery, one row per noticeKey |
| 3 | codex (4), all-lens internal (2) | 6 | 7 | Hand-off rule that keeps waiting-for-machine, crash-safe batch, separate route state |
| 4 | codex (4), internal (0) | 4 | 9 | Inherit/replay results, standby cancels retry, brake covers first attempts |
| 5 | codex (4), internal (1) | 5 | 12 | Brake counts transport failures only, push-not-ready deadline, atomic evidence outbox |
| 6 | codex (4), internal (0) | 4 (applied, none safety/security/data-loss) | 9 | Suppressed never credited, slow-parked unconfirmed, batch API with dispatchId, 20 s dispatch deadline |

Standards-Conformance Gate: round 1 ran (9 flags), round 2 ran (9 flags); rounds 3–6 not re-run (its round-2 flags were all engaged in the round-2 edit, and the internal reviewers carried the constitutional lenses each round).

## Proportion

Tier 2 (multi-file behaviour change to a live user-facing safety feature; spec about 500 lines). It used 6 of 6 rounds. ⚠ Codex raised new design-class edge cases every round. The internal reviewers reached zero design findings at rounds 4 and 6. The round-6 codex items were applied directly at the cap rather than starting a 7th round. None concerned safety, security or data loss.

## Left behind

The tracking commitment, as recorded when this was written:

> **CMT-2078** — "Filed to the fix pipeline as fb-c986f344-ad3; Both reviewers (Claude Opus 5.5 and GPT-6 Astra) chose improve. Opus: Count and retry each incident once with backoff, not every 30s. After N failed deliveries of the 'waiting-for-machine' notice, fall back to another channel or a dashboard card. Measure error-rate per incident. GPT: Deduplicate notices by incident, bound retries with backoff, and prov"


- Android shows generic notice text for the info push until the app reads `infoSubject` (follow-up to the app project, tracked on CMT-2078).
- Tapping the push opens the app's default screen, not the conversation (needs an app change; same follow-up).
- `GET /never-silent/incidents?scope=pool` is not built (the parent wrongly claims it); a per-machine read stays.
- A transfer or ownership change can add one extra push for the same conversation (accepted, bounded).
- A reply landing between the 6-hour check and the batch send can still cause one buzz (accepted).
- The "and more" summary on the last push before the daily ceiling is not added.
- The parent spec §3.4 claims "retried with the existing delivery retry", and §8 claims a pool read: corrected in the parent's as-built note in the build PR.
- No in-chat third route when no phone is paired (§9 decision 9; accepted harm).
- Historical per-notice baseline is unknowable (pre-label rows); the first 14 days after ship are the baseline.

## Experience fit

Source: the review decision (handoff 9e58fbe8: "the guard goes silent exactly when it is needed") and parent §0 (an unanswered person with no notice is the harm). The ordinary journey after this change: the person writes, the agent stalls, and the chat notice either posts (as today) or, within about 2.5 minutes of a failure, the owner's phone buzzes once. Contrasting cases: a team member writing in a group (the owner is told and the writer is not; recorded honestly as owner-told, not sender-told), and a slow-but-working session (no buzz, matching parent §3.4). Evidence limit: none of the 61 historical failures has a cause, so the share of real chat outages, against gate holds, is unknown until the labels accumulate. Disposition: accepted; the outcome rows will show it within 14 days.

## Post-convergence amendment check (during the build, 2026-11-30)

A unit test showed that a handed-off conversation was re-noticed by the regular sweep. I first fixed that by applying the hand-off rule to the first send attempt as well, and put that change to one amendment round (codex and an internal reviewer). Both rejected it as DESIGN-class. Codex showed that a message already given to this machine's session before ownership moved would be silenced. The internal reviewer showed that an owner machine that had gone dark, with nothing queued here, would silence the first notice. The amendment was withdrawn, and the spec text is back to the converged wording ("the first attempt is unchanged"). The loop is fixed inside the converged rule instead: when retries stop on hand-off, the messages that notice covered are marked as covered for that kind, so it "sends nothing" as §2.3 says. The hand-off check also now requires the owning machine to be online in this machine's own pool view; offline or unknown means speak.

Codex's other amendment-round points are recorded as left behind (none concern safety, security or data loss):
- A failing platform's send timeouts can delay a due notice on another platform within one sweep (up to about 45 s before the brake trips). Accepted; the per-platform brake bounds it.
- The ladder metric should drop `notice-handed-off` and `notice-target-gone` from the graduation denominator, so that hand-offs alone cannot meet the sample floor. This goes into the ladder metric definition for `monitoring.neverSilent`, tracked on CMT-2078.
- The push dispatch deadline is recorded as `unconfirmed` by the watcher (implemented), so a slow provider never becomes a harm row.

Re-stamp note: after this report, three tracking markers (`<!-- tracked: CMT-2078 -->`) and the frozen CMT-2078 excerpt were added beside the spec's follow-up mentions, because the commit gate requires each to be tracked. No design wording changed, and the digest above is the body with those markers.

## Full Findings Catalog

Round 1 (codex): row double-counting → one outcome per notice; waiting key collision → separate slots; crash after send → intent written before dispatch; recipient unspecified → owner-only wording.
Round 1 (internal, security/adversarial): routed has no source → notifyInfo result; approval filters → info path; 10-min dedupe → store record; target-gone too broad → narrowed; classification location → in sender; ambiguous timeouts → bounded retries, duplicate accepted; reply race → retryDue under lock; budget reset → kept across revisions; wrong platform/pool claims → corrected; nonce in route → removed; restart replay → recompute at retry.
Round 1 (internal, scale/integration/P20): budget reset; routed source; approval filters + tap target; owner vs writer; multi-machine claims; target-gone; channel-wide brake; type changes (precision); §2.4 path (precision); retry detail (precision); Standard B brakes (precision).
Round 1 (internal, lessons/decisions): wrong recipient; approval plumbing; conversation never re-tried; held dead end; double-count; target-gone; transfer reset; working-slow push; one-push cap basis; live proof; cheap tag on retry bound rejected → frontloaded.
Round 2: (codex) unrouted left unmeasured, two end states per notice, parked stranding, transfer losing retry, queued not expressible; (internal) lease vs conversation ownership, peer phones, stranded records, parked deadlock + self-heal before push. All resolved.
Round 3: (codex) evidence loss on crash, route state conflated, batch crash protocol, graduation on unconfirmed; (internal) hand-off silencing waiting-for-machine (high), no outcome for suppression. All resolved.
Round 4: (codex) fanned inherited as told, replay upgrade, standby during backoff, brake not covering first attempts. All resolved; internal zero design.
Round 5: (codex) row-rate label, push-not-ready unmeasured, crash outcome ambiguity, queued as confirmed, brake on deleted topics; (internal) brake inputs. All resolved.
Round 6: (codex) slow-parked as success, suppressed credited to earlier push, batch API, dispatch deadline. All applied; internal zero design.

## Convergence verdict

Converged at the round cap (6). The internal reviewers found nothing that changes the build in rounds 4 and 6. Codex's round-6 design items were applied, and none concerned safety, security or data loss. Nine items are left behind with reasons. The spec is ready to approve and build.
