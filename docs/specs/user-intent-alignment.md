---
title: "User Intent Alignment: every request a person makes of the agent is recorded, re-verified against the real outcome, ranked, and routed when stuck"
slug: user-intent-alignment
author: echo
tier: 2
eli16-overview: docs/specs/user-intent-alignment.eli16.md
parent-principle: "Close the Loop"
parent-standards: ["Structure > Willpower", "Judgment Within Floors", "Signal vs Authority", "Verify the State, Not Its Symbol", "Intelligent Prompts — An LLM Gate Must Not String-Match", "Cross-Machine Coherence", "Quiet by Default", "Maturation Path — Test Agent → Development Agent → Fleet"]
owner-source: ["Telegram topic 141385 (Chief of Staff), message 153302, 2026-12-02 17:14 PT (the request)", "topic 141385, message 152766, 2026-12-02 (\"it should be INTELLIGENT and not just string matching based. It should use a model like Luna or perferrably Jev\")", "topic 141385, message 149932, 2026-11-26 (Project Alignment should see his messages about a project from any chat)", "topic 149855, message 152207, 2026-11-30 (against overcomplicating and overengineering)", "topic 145625, message 152843, 2026-12-01 20:50 PT (no self-imposed limitations)", "Chief of Staff session message 163d83fa, 2026-12-02 17:45 PT (watch lists must not depend on anyone remembering to add a project; a Chief of Staff requirement)"]
supersedes-draft: ".instar/state/handoffs/user-intent-alignment/spec-v1-17k.md (v1, 17,600 words, did not converge in 6 rounds)"
review-convergence: "2026-12-03T05:16:03.633Z"
review-iterations: 8
review-completed-at: "2026-12-03T05:16:03.633Z"
review-report: "docs/specs/reports/user-intent-alignment-convergence.md"
related-work-review-sha256: 9a59833fe252cf69ec5f70527b265c66d22115bd60893f0797d0d4223198d6cf
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 6
cheap-to-change-tags: 0
contested-then-cleared: 0
approved: true
approved-by: "echo (author agent), 2026-12-02 21:16 PT: reconverged in 8 rounds (rounds 7 and 8 reopened after the build; round 8 panel found no design item, codex round-7 findings fixed); amends neither the constitution nor a CODEOWNERS path; Justin quotes checked against the message log"
---


# User Intent Alignment

## Problem statement

Justin (Chief of Staff topic 141385, message 153302, 2 December 2026):

> ... a standing project that regularly batch-reviews the messages for each chat and compares them with the current status to see what has drifted ...
> - Project chats could be considered higher weight, with Chief of Staff the highest
> - the audit should capture related agent responses or simply intelligently identify and group distinct messages that form a conversation cluster
> - each user request that is identified could be intelligently ranked in terms of any explicit or implicit priorities the user has expressed
> - each request could be checked for any linked projects or tasks/cards
>
> This could serve as a type of regular global re-alignment ... to make sure nothing has fallen through the cracks.

Evidence:
1. **Requests live only in session memory:** on 25 November, 23 of 92 owner requests had cards.
2. **Promises tie nothing together.** Needs-you: ten messages in twelve days, mostly answered with a fresh promise.
3. **Movement passes for outcome.** Five Needs-you pull requests merged; his list still showed the card he objected to.
4. **The owner is the stall detector:** 121 check-in messages in four weeks.
5. **Watch lists are hand-kept:** five active projects were on neither list.

## Proposed design

### 1. Shape

A **request ledger** filled by a model at acceptance, and a **standing review** that checks real outcomes, ranks, routes stuck requests and writes an owner summary. It creates no cards, starts no sessions, and asks the owner to approve nothing (§12).

### 2. The request ledger (new)

Each request has a permanent id from creation; a merged request's id stays resolvable as an alias. Fields:
- **requester** and **role** (from the sender verdict, never text); **sources**: each message that makes up, repeats, checks in on, confirms or withdraws it, with source key (provider, account, conversation, native id), time, role and keyed text hash;
- **promises** (§4): reply reference, date, stated due time, and any matching commitment;
- **link**: project, card and commitment ids, each confirmed by a server read, or `none`; **owner session** (§8);
- **state**, **evidence**, **checked-at**: `open`, `in-progress`, `landed-not-live`, `stalled`, `done`, `withdrawn`, `standing-rule`, `over` or `unknown`;
- **last outcome change**: the last time an outcome read (§6) changed.

**Store.** A new replicated kind, `intent-request-record`, on the HLC replicated-store foundation (tombstones, rollback unmerge), forced on with the feature, never behind a `multiMachine.stateSync.*` flag, never pruned (`rotateKeep: 0`) and backed up; it holds request sources, promises, states and tombstones. Receipts that make no request or promise go to a rotating coverage kind. **Words are sealed:** extracted quotes are encrypted under a per-source key that the accepting machine creates and pushes, sealed to each live peer, with the receipt over the mesh (a new small verb; a machine missing one fetches it from any peer); keys stay outside the journal and backups, and deletion is a replicated revoke every machine applies, after which the key is never served. A quote no reachable machine can unseal reads "words unavailable" and is re-read from an untombstoned source if one exists; the request is kept.

**Routes** (Bearer; scoped sessions see only their own place): `GET /intent/requests` (filters; `waiting=1` gives the requests nobody has, §8; `includeMessages=1` adds a project's non-request receipts for Project Alignment), `GET /intent/requests/:id`, `GET /intent/watchlist` (§9), `GET /intent/review/latest` (§10). No route lets a session set a state, close a request or edit words.

### 3. Intake at acceptance

**Receipt first, no model, never blocks delivery.** Intake chains onto the acceptance hooks (Telegram's and Slack's `onMessageLogged`, the app store's append listener with `replicated:false`), previous callback first; a channel row mirroring an app event is skipped and its message id kept on the app receipt as an alias, so one message is one receipt. Off the delivery path, on the accepting machine, it calls `identifySource(row)`, a new read-only sibling of the request-card gate's `verifySource` (unchanged) that applies its row arms to the row in hand, the app-event device arm for any app `eventId` whatever the key prefix, returning `{person, flags}`; scrubs credentials; and writes a `receipt`. An identity failure is an unproven coverage item. This spec adds the missing Slack row arm (from `slack-messages.jsonl`).

**Classification by a model.** A judge reads the message, the conversation before it (sized to budget, omissions stated), and the requester's open and recent requests, closest by meaning first. Per ask it returns one kind: `new-request`, `more-of(id)`, `check-in(id)`, `challenges-done(id)`, `confirmed-done(id)`, `withdrawal(id)`, `standing-rule`, `answer-or-approval(id?)` or `conversation`, plus exact quotes of the outcome asked for, priority words and stated timing, a project tag, and a one-line reason. A standing rule ("from now on…") is listed in its own summary section, never stalled or routed, ends only by his later words, and links to the Correction & Preference Learning Sentinel's record where one exists.

**Model.** Justin: "It should use a model like Luna or perferrably Jev" (152766). The judge runs on the Jev-first route (`JevFirstDecision`) where its evidence rules allow, else the fast tier; re-judging is frontier.

**Floors.** Ids must be in the requester's candidate set and quotes exact substrings of the verified text; otherwise the receipt stays pending, and one still failing after the re-judge becomes a `new-request` in `unknown`, listed for confirmation. Nothing defaults to `conversation`: the full pass re-judges the day's `conversation`, `standing-rule` and `answer-or-approval` verdicts at the frontier tier, owner first, batched per conversation. `challenges-done` reopens at once; `withdrawal` and `confirmed-done` act only after the re-judge, and withdrawals are listed on the summary. In doubt between repeat and new, new.

**A message that came with an attachment** (a picture, a voice note without its words, a file, a bare link; an app message with a file). The judge cannot see it, and `[photo]` alone looks like every other `[photo]`. So the receipt waits (`attachment: waiting`) for what the agent, who could open it, answers. The judge then reads the message with our answers of the 30 minutes after it, fenced apart as `ANSWER`, and says whether they show what the attachment was about; a mere "looking at it" does not, and the message waits on. Our answers are never quoted as the person's: quotes, priority words and timing still come from the message alone; the pieces of our answer the verdict rests on are kept beside them (`understood`) and shown marked as ours. If there is no answer after 30 minutes, no model is asked; if there are answers, the judge reads them a last time. Without a useful one the message is a `new-request` of its own, marked as not read, never a repeat or a check-in. A useful answer within the next day lifts that mark. A picture without words within ten seconds of another message of the same person is a part of that message (`partOf`): one verdict, and a commitment made for the picture belongs to it. A picture that was missing from an earlier message is put with that one. The timer reads only the record, so a restart loses no waiting message. These verdicts use the frontier tier; a message without an attachment is judged at once, with the prompt it always had. The text inside a picture is not read here.

**A second judging.** `POST /intent/messages/judge-again {conversationKey, messageId}` has one filed message judged again, for agent-wide readers; anybody else gets the answer of a message that does not exist, and so does everybody for a message from a confined place. The verdict before stays on the record (`earlier`), commitments follow the message to its new request; promises in our answers move only if the message now has one single ask, unless their old request is gone; and a verdict that would take away a request other messages build on is not written. Nobody can write a verdict, a state or words.

**Confined places** (memory-privacy design): their words never reach an agent-wide output.

### 4. Promise capture

Each machine also receipts the agent's own replies into conversations with open requests or pending receipts, which are classified first. A capture judge (Jev-first where its evidence allows, else fast tier) returns, per promise or claim, the request it concerns (candidates: that conversation's open requests, then the closest by meaning, all under the audience rule), the quote, and any stated time verbatim. Capture is idempotent on (reply, request, quote). A promise with no stated time is never counted as broken. A commitment carrying `sourceMessageId` is joined exactly on (`sourceConversationKey`, `sourceMessageId`); all others, and any matching no request, go to the capture judge; keyed `(originMachineId, id)` and read through `GET /commitments?scope=mesh`; "no matching commitment" holds only when every machine's view is fresh, otherwise it is `unknown` and not routed as unlinked. `CommitmentSentinel` and the `commitment-detection` job are unchanged.

### 5. History and gaps

Receipts are written only by the machine that accepted the row, where `identifySource` can prove the sender. Each machine catches up its own logs and its own app-store events once, asynchronously, from a cursor (file identity, offset, last message id) kept in the store, rescanning by message id when the file is rotated, receipting any row it accepted without a receipt (deduplicated by source key). This covers downtime and first-enablement backfill, newest first. The full pass reads each machine's cursor: a silent machine, or a window older than any machine holds, marks that window `unknown`. Coverage is per accepting machine and log: when a log is replaced, that machine cannot tell whether it had read the old file to the end, so it records the interval from its last read to the replacement as unverified (merged with any earlier one), and the coverage line names it, since no other machine's history can stand in for it. Identity still unresolved after two full passes ages to `unknown`; messages the budget holds back, and provider failures, retry until judged. Looking old never closes a request.

**Messages receipted before the owner could be recognised.** Without a team record the owner's key is the one the Work Board uses, else `owner`; it names the person and proves nothing, `identifySource` still does. After a start each machine reads its Telegram log once more, on its own offset, and tries again only the receipts stamped `no-requester`: at most ten a step, while nothing waits to be judged and less than half of the day's budget is used. The verdict may also be a member who has been linked since. Slack and app receipts are not tried again. A rescued receipt keeps that reason beside the verified identity, which marks it as old. A request whose sources are all old is recorded, checked and listed, but never routed and never the cause of a focus-drift line; one later message about it makes it a current one. The full pass merges, ranks and checks current requests first, and checks old ones from the same half of the budget, those checked longest ago first; the light pass leaves old ones alone. No old message changes a current request: it is compared only with old requests that existed when it was written, and the merge never joins an old one with a current one. A version without this rule reads such a receipt as verified and routes its request like any other.

### 6. The standing review (outcome, not movement)

On the lease holder. **Light pass**, every 4 hours and when a due time passes or intake records a repeat, check-in or challenge: those requests only. **Full pass**, daily: coverage, re-judging, merging cross-chat repeats, verify, rank, route, summary. A request is re-judged only if an input (source, promise, link, or any §6 read hashed over that request's own items, never a whole response; "last outcome change" hashes outcome reads only, never ages, so movement never resets it) changed or its due or expected time passed; else its verdict carries forward.

**Reads.** The server performs every read; the judge has no tools.
- **Movement reads, never outcome:** pull request and commit state (batched GitHub query, paged); card and commitment state.
- **Outcome reads:** a published release containing the change (registry query bypassing caches); the effective switch on every machine (`GET /guards?scope=pool`; an unlisted switch or silent machine is `unknown`); the installed app build on each of the requester's active devices (`appBuild`) against app release tags where they record the change, else unmeasurable; for a request for information or an artifact, a delivery record (document, file or message) in its own conversation that carries it, checked by record, never by a path or id from request text; a promise or claim of finished work never counts; and the **surface** he named, if it is on this feature's code-owned allowlist of read-only routes (first `GET /needs`, `GET /work/projects`, `GET /work-board`), each entry declaring its output audience. Any other surface is `unknown`.

**States.** A frontier judge, given reads as delimited data, sets the state citing read ids; the server checks citations.
- **Landed-not-live:** merged but not released, not switched on, missing from the installed build, or the named surface unchanged. The Needs-you case.
- **Done:** an outcome read shows it live and, if he named a surface, his named items resolved there; or a `confirmed-done` source newer than his latest challenge and any promise of further work; a claim never undoes his confirmation. Movement never makes it done; an item he named still visible means not done. The title of a document or the number of entries on a page never makes it done by itself: such a request closes when a reader has opened the proof of every part (checked proofs).
- **Over:** not finished and no longer owed. Only by an entry of the checked proofs from a reader who did not do the work, and only in two cases: `replaced`, with the number of a later message of the same person that took its place, and `moment-passed`, with the reason why the thing itself can no longer be done or used. Age, silence or a similar title is never a reason. The summary shows it on the day it ends, under its own heading. It has its own number and is never counted as done; a later word of the person, or taking the entry out, opens it again. A version that does not know this state refuses the record and keeps the last one it knew, normally an open one.
- **Gone:** absent only if an earlier cited read of that surface showed it and every source answered (`couldNotCheck` empty).
- **Stalled:** no outcome change since the oldest unmet promise, repeat or check-in, past the expected time: his own stated timing if any; else one the judge sets from priority words and project cadence, at most 72 hours, and 72 when the judge fails. His "still not right" stalls it at once, ahead of `landed-not-live` (code applies this order, so routing is immediate), and holds until a read of what he challenged changes after it, or his later `confirmed-done`; a failed read never clears it; activity never resets it.
- **Unknown** only when no measured read decides: any measured miss of a merged change is `landed-not-live`; unmerged work stays `open`, `in-progress` or `stalled`. An unmeasurable outcome still stalls on a passed stated time, a broken promise or check-ins past the expected time, and the routed message says the outcome could not be read.

### 7. Ranking and focus

Rank facts: chat class (Chief of Staff, then project chats, then others); his priority words; repeats and check-ins; broken promises and false claims; age since outcome change; project priority; owner before member. The server pre-orders by that key; a frontier judge re-orders the top with reasons, checked as a permutation; on failure the labelled fallback order stands.

**Focus drift**, the re-alignment he asked for: the day's effort (sessions, card and pull-request movement) going to projects with no ranked request while higher-ranked ones stall, sent to the Chief of Staff as one line; reallocation is the Chief's decision.

### 8. Routing a stuck request

Stuck: `stalled`, `landed-not-live` past its expected time, a broken promise or false claim, or still unlinked at the next full review.

**Owner session**, in order: the session that holds the request (below); the linked card's carrier; the linked project's session; the session serving the chat where it was asked; for an owner request with no project, the Chief of Staff (General lane). A member's request goes only to its own chat's session. A request from a confined place goes only to the session of its single place, ahead of any card or project session; one that no session may read in full (merged across confined places) has no owner session and is not messaged, and it stays listed as stuck to its authorized readers.

**Requests nobody has.** An owner's open request whose project has no live session, and neither has the chat where it was asked, and that no open card or commitment carries, stands in one list (`GET /intent/requests?waiting=1`), the longest wait first, late after three days. The Chief of Staff's chat takes requests for every project, so one asked there counts as the Chief's only when its project is the Chief's. A project that is on no list any more is named as unclear, and the letter says how many open requests have no project yet and so are not on the list. A review that cannot read the projects changes no mark and sends no list. A project whose record gives its topic as text is found for this list too, and it gives its project to a request asked in its chat that has none, when exactly one project names that chat; never in the Chief of Staff's chat. It enters when two daily reviews in a row find it so. The daily review sends the list to the Chief of Staff in one letter: ids, project and days, never the words; no session is started and nothing goes to the owner. A session that starts later does not end the wait. An open card or commitment does, a holder with a day does (below), and so does the owner's own message that pauses the project. When that card or commitment ends and the request is still open, the wait starts again. A commitment that cannot be read counts as open. Without a Chief of Staff the list stands at the route. A request from a confined place is not in it.

**Held.** A session that has a request, with the day it answers for, stands in `state/intent-alignment/holders.json`: `{"on":true,"requests":[{"request","session","day","at","project"}]}`. Sessions write that file, it stays on the machine that runs the review, and no route serves it. While the entry counts, the request is off the list of those nobody has, its owner session is that session, and nobody is asked to record a commitment for it. `project` gives a project to a request that has none, when that key is on the project list; it never replaces one. The entry counts through its day in the owner's time zone, while that session runs on this machine, and until the person writes about the request again (`at`, in UTC, must be later). After that the request is judged as if the entry were not there. It is never evidence that something is done, and it never touches a confined request or a member's. No file, a broken one or `"on":false`: nothing is held.

**One message per session per pass** (`POST /messages/send`, type `handoff`) lists its stuck requests by id, marked data, not instructions: requester role, message reference, promises, and what the reads show and miss ("merged, not in installed build 148"); the session reads the words through `GET /intent/requests/:id`. Each episode has a stable id, recorded as pending before sending and retried by any later lease holder until accepted, so a receiver can ignore repeats. An unlinked request asks the session to record it through `POST /commitments`. A request is included once per stuck episode, which ends when an outcome read changes or it closes; backfilled requests route from the second full pass, old ones (§5) never.

**Then hand off.** If no live session acknowledged it, or the next full pass shows no outcome change, it goes by id to Project Momentum's typed requests (PR 4132), shown as handed off only with an accepted id. Where those are not live it stays on the summary as "stuck, no handler", with no further messages. The Chief of Staff gets only decisions (conflicting ranked requests, ambiguous intent) and focus drift.

### 9. Computed watch lists

`GET /intent/watchlist` lists, with reasons, every registered active project (`GET /projects`, `/work/projects`) and every project or conversation with an open request, promise or verified message since the last full pass. Registration or a first message adds it at once; a verified conversation missing from it is a reported defect. Membership grants no authority. Consumers (Momentum, the Chief of Staff's stall checks, Project Alignment) get it by tracked handoff.

### 10. Owner summary and metrics

The full pass updates one standing owner-only document (`POST /docs`, stable link; a private view where documents are off), in plain sentences: what changed; the ten most important requests not done, each with its message link (his words by link only, never copied), what he was told and when, what the reads show, and owner session; "no handler" requests; withdrawals; decisions for him, via the Chief of Staff's decision path; a coverage line with pending and budget-held counts. The full list is one tap away. Push only on his opt-in.

**Metrics** with history: promises kept on time; days to done; repeats per request; check-ins per week (baseline 121 in four weeks); stuck requests found before he raised them again.

### 11. Privacy and invariants

- **Audience rule.** Words and read results from a place reach a reader only if that reader could already read the place. Merged requests show only to readers of all sources.
- **Deleted words stay deleted.** A source deleted or erased through its conversation's delete path has its key destroyed (§2); a tombstone keyed by its full source key (provider, account, conversation, native message id) keeps coverage from re-creating it, so a deleted message never matches another conversation's message with the same id. The decision log drops with it every text its model checks were shown, and their answers (`_contentFull.judged`), on each machine the deletion reaches: one question holds words of several messages, so it goes from all rows, while the rows stay. A clearing that a restart cuts short is finished at the next start, as long as its mark could be written to disk. A check that answers after the deletion keeps no text, and neither does a question that waited in the queue meanwhile. On a development agent these copies also hold the questions and answers of this feature's own judges (intake, capture, state, rank, merge; not the choice of screens), on this machine only. Every other private copy in that log (`_contentFull`) is not covered: what the message check, the stop check, the completion-claim check and the first-decision checks were shown. They go with the log's regular cleanup.
- **Never an approval.** `answer-or-approval` is a signal only; no gate, card, authorization or action consumes it. The review never treats a chat reply as approval of anything.
- **Never credentials or money.** It never asks for, stores unscrubbed, moves or acts on a credential or payment; such requests are recorded and routed like others.
- **All text is data** to the judges; a requester's words affect only that requester's records.

### 12. Boundaries (out of scope, owner named)

- **Creating cards:** the `POST /commitments` owner card path ("Agent work cards from every request").
- **Escalation, starting or reassigning sessions:** Project Momentum (PR 4132 typed requests).
- **Owner approvals, credential and payment asks, a chat yes as approval:** One Decision Card and Identity.
- **What appears in Needs-you:** echo-needs-you-only-real-asks.
- **How the owner wants work done:** the Correction & Preference Learning Sentinel.

### 13. Reused and new

| Piece | Reused or new |
|---|---|
| Acceptance hooks, scrubber, `verifySource`'s row arms, Jev-first route | reused |
| `identifySource`; Slack row arm | new, small |
| Replicated store foundation, lease holder | reused; two new kinds, one key push/fetch verb |
| Commitments (`?scope=mesh`), `GET /guards?scope=pool`, `appBuild` | reused reads |
| Card path, session send, Momentum typed requests, documents | reused |
| Ledger, intake and capture judges, review, surface allowlist, ranking, watch list, summary | new |

### 14. Failures, cost and shipping

**Failures.** Degradations retry with backoff, and after a day of failure pause, report once, and probe each full pass, resuming on success; a failed review keeps the previous summary with a banner. Supervision tier 1: the server validates judge results.

**Cost.** Fast-tier intake and capture, frontier only for changed requests, on its own `LlmQueue` component (`intent-alignment`): live intake first, owner before member, then capture, then the review from a reserved daily share, then backfill. Owner-settable pool budget: $10 a day until seven days are measured, then twice the trailing mean; each machine enforces its share. A refusal defers, never drops.

**Shipping.** `migrateConfig` adds a `userIntentAlignment` block without `enabled`; the dev-agent gate resolves it live on development agents and the fleet rung flips the default. `generateClaudeMd` and `migrateClaudeMd` add a Registry First row ("What has my person asked for?" → `GET /intent/requests`); the capability index lists the routes. Off stops the writers; records stay readable; older readers ignore the new kinds.

## Multi-machine posture

- **Ledger events, receipts, cursors, tombstones, spend: `unified`.** One replicated store, written by the accepting machine (receipts, its cursor) and the lease holder (review), wherever journal replication runs. Quotes are sealed (§2).
- **History catch-up:** each machine reads only its own logs; coverage is read from the replicated cursors, and a silent machine is `unknown`.
- **Review, timers, ranking, routing: `unified`**, once per pool on the lease holder; a takeover resumes from replicated cursors and states.
- **Watch list and summary: `unified`**, computed from the fold on any machine.

No new machine-local surface.

## Decision points touched

| Decision | Classification | Floor and arbiter |
|---|---|---|
| Who wrote this message | invariant; basis: enumerable-domain; evidence: `identifySource` returns a person or one of a closed set of reasons from recorded row fields | code |
| Intake kind | judgment-candidate | Arbiter: Jev-first or fast tier, then frontier. Floor: §3 floors |
| Repeat matching, merge | judgment-candidate | Arbiter: intake judge, then review. Floor: reversible aliases; in doubt, new |
| Promise capture | judgment-candidate | Arbiter: capture judge. Floor: exact quote; candidates under the audience rule, or none; no stated time, never broken |
| Request state | judgment-candidate | Arbiter: frontier judge, no tools. Floor: §6 states; citations checked; else `unknown` |
| Which surfaces may be read | invariant; basis: irreversible-consequence; evidence: a judge-chosen route with side effects cannot be undone, so only the code-owned allowlist of read-only routes qualifies | code |
| Stalled | judgment-candidate | Arbiter: review judge. Floor: his stated timing; else at most 72 h; his "still not right" stalls at once |
| Ranking, focus drift | judgment-candidate | Arbiter: frontier judge. Floor: fallback order; permutation check; nothing dropped |
| Routing a stuck request | invariant; basis: enumerable-domain; evidence: an ordered lookup over recorded links and role | code |
| Watch-list membership | invariant; basis: enumerable-domain; evidence: three recorded facts | code |
| Audience rule | invariant; basis: enumerable-domain; evidence: a subset test over recorded audiences | code |
| A reply as approval | invariant; basis: irreversible-consequence; evidence: a wrongly taken approval can spend money or widen access | never |

## Fixed limits

Daily pass: Justin, Chief of Staff topic, 26 November: "It needs to be daily at least". 4-hour light pass: cost cadence under his ~29-hour Needs-you check-in interval; events trigger sooner. 72 hours: ceiling on judge-set times only, before a third unanswered check-in (~87 hours). Two identity passes: a binding repaired later re-opens the row; it stays listed. One inclusion per episode: repeated reminders did not move Needs-you. Ten summary items: the Chief of Staff's 2 December brief. $10: inside his $50 daily grant, replaced by measurement.

Verify the State, Not Its Symbol: merge, card and commitment state are movement, never outcome (§6).

## Frontloaded Decisions

1. **Cadence:** intake at acceptance; light pass 4-hourly and on events; full daily.
2. **Who counts:** every verified person, owner first.
3. **Cards:** never written here; promises captured from replies.
4. **Stuck:** one message per session per pass, then Momentum, else "no handler".
5. **Models:** Jev-first or fast tier for intake; frontier for review.
6. **Default:** dev-gated live, fleet at the fleet rung; $10 a day until measured.

## Maturation plan

- **test-agent-live:** a throwaway two-machine agent, fixture owner and member: two asks in one message; a cross-chat repeat; a challenged done; a withdrawal; a promise due unmet; an app message into Telegram; a surface source down; a deleted message; a lease takeover mid-send.
- **dev-agent-live:** at merge, once the test-agent scenarios pass. The first full pass must tie the Needs-you messages into their requests with each promise and date, agreeing with a separate manual review.
- **graduation criterion:** seven daily reviews missing no request against a manual cross-check, every `done` citing an outcome read or his words, no output outside its audience; the recurring review then decides.
- **dark-window:** merge to merge + 14 days; owner: the User Intent Alignment project session.
- **fleet:** default-on for every agent with an owner channel.
- **ladder:** userIntentAlignment.enabled

## Related work

```related-work-json
{
  "observedAt": "2026-12-03T04:10:00Z",
  "paths": [
    "src/core/WorkBoardRequestGate.ts",
    "src/core/WorkBoardService.ts",
    "src/monitoring/neverSilent",
    "src/monitoring/CommitmentTracker.ts",
    "src/monitoring/GoalRealignment.ts",
    "src/core/ownerWords.ts",
    "src/core/MomentumPriorityRegister.ts",
    "src/scaffold/templates/jobs/instar/commitment-detection.md",
    "src/monitoring/CommitmentSentinel.ts"
  ],
  "keywords": [
    "owner request",
    "intent alignment",
    "reconciliation",
    "request ledger",
    "needs you",
    "commitment detection",
    "goal realignment",
    "landed not live"
  ],
  "semanticScope": "Server-side ledger of each verified person's requests across chats, model intake classification at acceptance, promise capture by a judge reading the agent's own replies, joined to existing commitments (commitment-detection job and CommitmentSentinel unchanged), daily outcome re-verification (landed-not-live), ranking, one-message routing of stuck requests to owner sessions, computed watch lists, owner summary.",
  "mergedLookbackHours": 360,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on the development agent (31 items) read 2026-12-03 03:20Z; active projects whose purpose touches owner requests, project tracking or Needs-you were considered.",
      "locator": "evidence:get-projects-20261203",
      "matchCount": 5,
      "matches": [
        {
          "ref": "project:user-intent-alignment",
          "decision": "reuse",
          "reason": "The registered home of this standing project; the spec's journal and the first manual review live there."
        },
        {
          "ref": "project:project-alignment",
          "decision": "extend",
          "reason": "Its daily purpose check reads the ledger by project, as the owner asked in message 149932."
        },
        {
          "ref": "project:project-momentum",
          "decision": "reuse",
          "reason": "Owns escalation, restarts and reassignment; a stuck request goes to its typed requests after the one message; the watch list feeds its enrolment."
        },
        {
          "ref": "project:chief-of-staff",
          "decision": "reuse",
          "reason": "Carries General requests and receives decisions only; its /work/projects registry is a watch-list input."
        },
        {
          "ref": "project:dashboard-makeover",
          "decision": "set-aside",
          "reason": "Owns the Needs-you surface; this spec adds nothing to Needs-you."
        }
      ]
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "git ls-tree origin/main docs/specs (71a3820434, 2026-12-02) and git grep for owner request, intent, reconcil, request card; read agent-work-cards-default, periodic-goal-realignment, chief-of-staff-topic, project-momentum-s12-states, correction sentinel. Round 1 added promise-review-and-priority and CommitmentSentinel (git grep origin/main 71a3820434).",
      "locator": "repo:docs/specs",
      "matchCount": 10,
      "matches": [
        {
          "ref": "docs/specs/agent-work-cards-default.md",
          "decision": "reuse",
          "reason": "Its verifySource row arms are reused by a sibling identifySource for intake; its POST /commitments path writes every card; its b27-check is set aside (per-reply recording check, not a standing review). This spec writes no cards."
        },
        {
          "ref": "docs/specs/periodic-goal-realignment.md",
          "decision": "reuse",
          "reason": "Per-run, per-topic priority digest; shares the owner-words check and its closing rule; its priority events are a ranking fact. Different question, not replaced."
        },
        {
          "ref": "docs/specs/CORRECTION-PREFERENCE-LEARNING-SENTINEL-SPEC.md",
          "decision": "reuse",
          "reason": "Same acceptance hook and owner-words check and scrubber; records how, this records what."
        },
        {
          "ref": "docs/specs/chief-of-staff-topic.md",
          "decision": "reuse",
          "reason": "General lane carrier and decision recipient; watch-list membership grants it no new authority."
        },
        {
          "ref": "docs/specs/project-momentum-s12-states.md",
          "decision": "reuse",
          "reason": "Typed requests are where a stuck request goes after its one message."
        },
        {
          "ref": "docs/specs/never-silent-conversation.md",
          "decision": "set-aside",
          "reason": "Judges unanswered messages; this feature judges unmet requests over days. No dependency."
        },
        {
          "ref": "docs/specs/PROMISE-BEACON-SPEC.md",
          "decision": "set-aside",
          "reason": "Beacon heartbeats are owner-visible; this feature checks due times in its own light pass and never messages the owner about them."
        },
        {
          "ref": "docs/specs/topic-intent-capture-loop.md",
          "decision": "set-aside",
          "reason": "Per-topic goal and decision references that decay to keep context small; requests persist until done, so the loops stay separate."
        },
        {
          "ref": "docs/specs/memory-privacy.md",
          "decision": "reuse",
          "reason": "Confined places keep their words; the ledger replicates metadata only and reads words from the place under its rules."
        },
        {
          "ref": "docs/specs/promise-review-and-priority.md",
          "decision": "reuse",
          "reason": "Reviews and prioritises the same commitment records; its priority is a ranking fact here, and its commitment closure is treated as movement, never as a request's outcome."
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state open with intent, owner request, reconcil, needs-you, promise, follow-through and commitment searches, and instar dev:claim-check over the touched paths, 2026-12-03.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 8,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4132",
          "decision": "reuse",
          "reason": "Momentum S12b typed requests: the handoff for a request still stuck after its one message."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3678",
          "decision": "reuse",
          "reason": "Owner-set High/Normal/Low project priority is a ranking fact."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4178",
          "decision": "set-aside",
          "reason": "Needs-you source adapters; tracked by the ledger as part of the Needs-you request, not changed here."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3869",
          "decision": "set-aside",
          "reason": "Needs-you owner admission default; tracked as request evidence, not changed here."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4212",
          "decision": "reuse",
          "reason": "Confined member conversations: the ledger's readership follows the same confinement."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3833",
          "decision": "set-aside",
          "reason": "Promise follow-through picks work up before a due time; this feature checks the outcome after it. Independent."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3908",
          "decision": "set-aside",
          "reason": "Commitment detection reads a message's real source; capture here reads the agent's own replies directly and leaves that detector unchanged."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3716",
          "decision": "set-aside",
          "reason": "Consumed-source receipts for the commitment-detection job's cost; this feature keeps its own receipts and does not change that job."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state merged since 2026-11-18 for work-board, commitment, never-silent, momentum, needs, owner.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matchCount": 4,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3596",
          "decision": "reuse",
          "reason": "The request-card gate whose verifySource intake uses and whose POST /commitments path writes cards."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3331",
          "decision": "set-aside",
          "reason": "Its checkInAt posts an owner-visible reminder; this feature watches due times on its own timer and never messages the owner about a slipped promise."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3887",
          "decision": "set-aside",
          "reason": "Owner-decision projection into Needs-you; this spec adds nothing to Needs-you."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4120",
          "decision": "set-aside",
          "reason": "Momentum S12a wait facets; consumes the watch list later, no change needed here."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "GET /projects (InitiativeTracker) and the Chief of Staff /work/projects registry are both inputs to the computed watch list.",
      "locator": "evidence:get-projects-20261203",
      "matchCount": 1,
      "matches": [
        {
          "ref": "project:user-intent-alignment",
          "decision": "reuse",
          "reason": "The standing project record created 2026-12-03 01:19Z."
        }
      ]
    }
  }
}
```
## Open questions

*(none)*

## Left behind

**Moved from v1 to owners:** server-written cards → Work Board; escalation and session starts → Project Momentum (PR 4132); owner cards, credential and spend asks, chat approvals → One Decision Card and Identity; Needs-you admission → echo-needs-you-only-real-asks.

**Known gaps:** app repositories lack release tags (app project) and `GET /guards` lists only manifest switches, so those reads are often unmeasurable; Jev commitment detection is shadow-only, so the fast tier decides at launch.

**Precision, for the builder:** judges read scrubbed text only; send `X-Instar-Needs-Contract` to `GET /needs`; pending receipts never rotate out; budget shares follow use.
