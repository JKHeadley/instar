---
title: "Never-Silent notice delivery — a failed notice is retried with backoff, takes a second route, and is counted once"
slug: "never-silent-notice-delivery"
author: "echo"
status: "approved"
approved: true
approved-by: "echo — agent approval per Approval Only Where Required (not a constitution or protected-list change); basis: converged at 6 rounds, report docs/specs/reports/never-silent-notice-delivery-convergence.md; build requested by feature-maturation review handoff 9e58fbe8 (CMT-2078)"
created: 2026-11-30
parent-spec: "never-silent-conversation.md (§3.4 Tell)"
parent-principle: "No Silent Degradation"
sibling-principles: "Structure > Willpower; No Unbounded Loops; Bounded Notification Surface; Verify the State, Not Its Symbol; Close the Loop"
lessons-engaged: "CMT-2078 (maturation:monitoring.neverSilent, two reviews: improve 2026-11-20, redesign 2026-11-30); #4025 never-silent-undelivered-reason (labels first, so this change can act on causes); sentinelConsolidatedSend / BurnAlertDelivery isTopicGone (2026-06-09 incident: every send returned 'message thread not found' and a bare catch hid it); Needs-you = only real owner asks (Justin 2026-11-25)"
origin: "Feature maturation review 2026-11-30, handoff 9e58fbe8 from echo-job-feature-maturation-review; both reviewers (Claude Fable 5.2, GPT-6-astra) chose REDESIGN"
eli16-overview: "never-silent-notice-delivery.eli16.md"
review-convergence: "2026-11-30T20:36:16.944Z"
review-iterations: 6
review-completed-at: "2026-11-30T20:36:16.944Z"
review-report: "docs/specs/reports/never-silent-notice-delivery-convergence.md"
related-work-review-sha256: 3e6306b728e2b747108c7f7a3016dcb83f2f4b21d2b9a48c35eb0752dce9a049
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 9
cheap-to-change-tags: 0
contested-then-cleared: 4
---

# Never-Silent notice delivery

## 0. The decision being implemented

The 2026-11-30 maturation review measured `monitoring.neverSilent` at a 53% error rate over 14
days (61 of 115 evidence rows `kind=error`, all `notice-undelivered`), against a harm bar of 5%.
Both reviewers chose REDESIGN: "the notice travels on the same channel that is failing, so the
guard goes silent exactly when it is needed." Direction given: a durable record of undelivered
notices with retry, an independent second route, an error row that names why, and gone
conversations classified rather than counted as harm.

## 1. What the 61 rows actually are (measured 2026-11-30)

Joined `logs/feature-evidence.jsonl*` with `logs/never-silent.jsonl` and
`.instar/state/never-silent.json` on the Studio (all 61 rows are this machine's):

| Finding | Rows | Meaning |
|---|---|---|
| One incident, `nsi-94543963cba1`, status revision `waiting-for-machine\|tell\|`, all on 2026-11-20 (v1.3.1941) | 33 | One failed notice, re-sent on every sweep. The metric counts attempts, not notices. |
| `waiting` notices on `working-slow` incidents in live conversations (topics 141385, 145097) | 24 | Notices that did not go out while the session was answering. Cause unknown (pre-label). |
| Other status notices (`crashed`, `engine-login`, `message-not-delivered`) | 4 | Single failures. |
| Rows carrying a `reason` label | 0 | Labels (#4025) shipped in v1.3.2163; the last failure ran on v1.3.2155. |

Two structural faults explain the shape; neither needs the missing labels to be seen in the code
(`src/monitoring/neverSilent/NeverSilentWatcher.ts`, main @ 6f631bfb1a):

1. **No delivery state.** `sendStatus` / `sendWaitingIfUncovered` return on failure without
   recording anything. The next sweep (every 15 s) finds the same revision "not yet sent" and
   tries again, writing another error row each time. There is no backoff, no attempt cap, and no
   end state. One unreachable conversation becomes dozens of error rows and dozens of sends.
2. **One route.** The notice can only go to the conversation it is about. When that route is the
   thing that is failing (adapter gone, topic deleted, the send held), nobody is told.

A third, latent fault: the Telegram sender takes the waiting message's id from
`store.openFor(...).at(-1)?.inboundMessageId ?? ''`. When that is empty the selectivity gate's
`never-silent-floor` (which requires `inboundMessageId`) does not apply, so the notice can be
held as a quiet notification (`held-quiet`) instead of delivered.

## 2. Design

The notice path keeps its triggers, wording and timing (parent §3.4). What changes is what
happens once a send does not go out: it gets a durable record, a bounded retry on the
conversation, a second route to the owner's phone, and exactly one measured outcome.

### 2.1 Pending notices: one per kind, durable, on the incident

Each incident gains `pending: { waiting?: PendingNotice, status?: PendingNotice }` and
`secondRoute?: { at, outcome, reason? }`, persisted by `NeverSilentStore` (same file, same atomic
write; older builds carry unknown fields through untouched).

`PendingNotice = { noticeKey, revision, obligations: string[],
conversation: { state: 'retrying' | 'parked' | 'delivered', attempts, firstAttemptAt, nextAttemptAt, lastReason },
phone: { state: 'none' | 'dispatching' | 'accepted' | 'queued' | 'fanned' | 'unconfirmed' | 'suppressed' | 'over-ceiling' | 'unrouted', dispatchId?, at?, reason? },
outcome?: { kind, at } }`.

The two routes have independent state and independent next steps: a parked conversation keeps its
late attempts while the phone route waits on readiness, and either can change after a restart.

`noticeKey` is `<incidentId>:<kind>:<n>`, allocated when the notice is first due (before its first
send) and kept when a newer revision replaces the record. It is the unit of measurement (2.4).

- **Render inputs, not text.** The record holds the revision and the obligation ids it is for,
  never the rendered text or the button data. Every attempt re-renders from the incident's current
  state, so a retry covers the obligations open *now* (a message that arrived during backoff is
  included; one answered meanwhile is not). The ask button's nonce is read from `incident.ask` at
  send time. The incidents route serves `pending` without any nonce, and stops serving
  `ask.nonce` (it does today).
- **Waiting and status are separate slots** (codex finding 2), so a status change never displaces
  a waiting notice and the parent's batching rules stay as they are.
- **A newer status revision replaces a pending status notice, keeping its `attempts` and
  `firstAttemptAt`.** The person needs the current state, and a revision that flips between
  sweeps cannot restart the budget or add another error row. A waiting class change (the judge
  can move between `working-slow`, `undetermined` and `other`) likewise keeps the record.
- **Intent before dispatch.** `attempts` and `nextAttemptAt` are written *before* each send, so a
  crash after the provider accepted but before the success was recorded is counted as an attempt
  and retried. Telegram and Slack have no idempotency key; a duplicate notice after a crash is
  the accepted cost (§9, decision 1). Retries are bounded (2.2), so the worst case is bounded too.

### 2.2 Retry on the conversation: bounded, classified, and braked per channel

Classification happens at the sender in `server.ts` (`sendTelegramNotice` / `sendSlackNotice`
catch the error and return a reason), because the watcher only ever sees `threw:<ErrorName>`.
New reasons join `NoticeUndeliveredReason` and `NOTICE_UNDELIVERED_REASONS`.

| Reason | Retry on the conversation? | Outcome row (2.4) |
|---|---|---|
| `threw:*`, `no-message-id`, `no-receipt`, `unknown-reason` | yes: attempts at 0 s, 30 s and 150 s after the first (gaps of 30 s then 120 s; 3 in all), then the second route | depends on the end state |
| `no-adapter` | one retry at +60 s (an adapter can come back after a restart or reconnect: the cheap self-heal), then park and the second route | depends on the end state |
| `held-quiet` | no: after 2.5 this means the floor was missed, which is a bug. Reported once through `DegradationReporter`, then the second route | depends on the end state |
| `topic-closed` (Telegram `TOPIC_CLOSED`, Slack `is_archived`) | no: the chat still exists and the person can see it, so it is a delivery failure, not "gone". The watcher does not reopen it: someone closed it on purpose, and reopening a person's closed topic is not this feature's call | depends on the end state |
| `target-gone` (Telegram `message thread not found` / `TOPIC_DELETED` only) | no | `held: notice-target-gone` whatever the push result (the push is a courtesy; a gone topic is not a delivery failure) |
| `chat-not-found` (Telegram `chat not found`, Slack `channel_not_found`) | no: this is the bot removed or a whole group gone, a channel-wide outage, not one gone topic | depends on the end state, plus one `DegradationReporter` event |

The topic-gone patterns move to one shared helper in `src/messaging/topicGone.ts`
(`classifyTopicSendError(text): 'thread-gone' | 'topic-closed' | 'chat-not-found' | null`), used by
this sender, `sentinelConsolidatedSend` and `BurnAlertDelivery` so the three stay in step. The
two existing callers keep their current behaviour: each maps all three classes to "topic gone"
exactly as its regex does today.

**Retries run outside judging.** A new `retryDue()` step at the start of each sweep enumerates
incidents with a due pending notice (the overdue scan does not find them once obligations are
covered). Each retry runs under the conversation's existing lock and first recomputes, for its
kind, the open obligations not yet covered (for a waiting notice, also not covered by a delivered
standby line, as the first send does); if none remain, the retry is cancelled
(`notice-dropped: covered`). It also checks the incident is open. `closeIncident` clears `pending`. So a
reply that lands between sweeps drops the retry (`notice-dropped: answered`, incidents log only),
and a tap and a retry cannot run at once.

**Changed 2026-12-28: every minute, and never the same line twice.** The quick tries are now at
0 s, 30 s and 90 s. A parked notice is tried about every minute for its first hour, and only then at
the growing spacing below. Each try goes out under its own number, which is stored first. Before
the next try, what became of the last one is read from its send record. Delivered: the notice is
done. Still under way: it is looked at again a minute later. Unknown, or open for ten minutes: it may
have arrived, so it is not sent again and the phone is told (2.3). Only a try that did not go out is
followed by a new one. On the machine that sends, the general recovery of held messages leaves these
notices alone, so a notice has one carrier and cannot turn up after the answer. The five-minute check
(never-silent-conversation, section on the first build) makes these tries too, beside the sweep.

**Parked, not abandoned.** When the conversation retries are used up, the notice is `parked`.
A parked notice gets late attempts on the conversation, spaced 10 minutes after its
last attempt and doubling after each failed late attempt, up to a 6-hour spacing. A late attempt
comes sooner (but never before 10 minutes) when the platform shows it works again: any successful
outbound, reader-visible send on that platform by this server, not only a never-silent notice. The
hook `onPlatformSendOk(platform)` is emitted from the two egress doors: `telegramFetch`
(`src/messaging/telegram-egress.ts`) for `sendMessage` / `sendMedia*` returning `ok:true`, and
`SlackApiClient.call` for `chat.postMessage` returning `ok:true`. The signal is platform-wide while
some failures are per chat; that is acceptable because it can only bring a late attempt forward. At most 5 parked notices per
platform are tried in one sweep; the rest wait for the next sweep. So a parked notice never waits
on a send that may never come, a topic that keeps failing is tried at 10, 20, 40 … minutes up to
every 6 hours, and the work per recovery is capped. It ends when its obligations close or its
conversation moves to another machine (2.3).

**Per-channel brake.** Only transport failures count toward it (`threw:*` including
`TimeoutError`, `no-receipt`, `no-message-id`, `no-adapter`); per-conversation answers
(`target-gone`, `topic-closed`, `chat-not-found`, `held-quiet`) never do, so closed or deleted
topics cannot trip it. A notice parked only because the brake was set gets an attempt as soon as
the brake clears, without the 10-minute minimum (still at most 5 per platform per sweep). If 3 such failures on one platform happen within 2 minutes (counted
across different conversations), the platform is marked `degraded` for this watcher. This is a
signal that sends are failing broadly, not proof of an outage: it only changes how fast affected
notices move to the second route, never whether they reach it. While marked, first attempts and due retries on
the platform are both skipped and those notices go straight to `parked` (reason
`platform-degraded`) + the second route, so a backlog of new notices during an outage does not wait
out one send timeout each before the push. Each notice send also carries an explicit 15-second
deadline (a timeout is `threw:TimeoutError`). The mark clears on
the first successful outbound send on that platform (`onPlatformSendOk`), or after 10 minutes,
whichever is first. Sends within one sweep stay sequential, as today; the
brake stops a Telegram outage with many conversations from stacking a send timeout per
conversation per sweep.

### 2.3 Second route: one push to the owner's phone, with honest wording

When a notice is parked (or classified as non-retryable), the watcher calls a new dep,
`notifyOwner(batch: { dispatchId: string; members: Array<{ platform, key, noticeKey }>; platformOutage?: ConversationPlatform }): Promise<{ outcome: 'accepted' | 'queued' | 'fanned' | 'unconfirmed' | 'unrouted'; reason? }>`.
The caller persists the batch first (below); `dispatchId` is the transport dedupe key, while the
conversation and platform keys stay with the watcher's 6-hour records. One result applies to every
member.

**Who and what.** The push goes to the owner's phones: `receivesNotices` already excludes team
phones, and those are the phones that can act on the agent. The person who wrote may not be the
owner (a team member in a Telegram group, a Slack user). So the wording makes no claim about who
wrote:

> iPhone: "A message in one of your conversations hasn't been answered, and I couldn't post an update there."
> Android: same text.

It carries `conversationKey`-free fixed text (no conversation content, as every push), and the
outcome is recorded as "owner told", never as "sender told" (2.4).

**Plumbing.** `MobilePushService` gains a synchronous-result method,
`notifyInfo(subject: InfoSubject, dedupeKey): Promise<{ eligible: number; accepted: number; queued: number; fannedTo: number; deduped: boolean; reason? }>`,
built as its own path that gathers per-device send results (today's `receive()` returns only
`'accepted'`); `fannedTo` counts peers whose fan-out POST came back ok:

- `InfoSubject = 'unanswered-message'` lives in its own table, `INFO_SUBJECT_TEXT`. It is NOT in
  `SUBJECT_TEXT`, so it skips the approval-only filters (`admittedAtComputer`, Android
  `canApprove`). Only the outgoing notice carries `instar.subject: "unanswered-message"` so the
  phone can choose a destination. The trigger keeps its approval subject empty. No conversation
  identifier or message text travels in this field. Older Android builds open the Needs page
  for any notice. The iPhone alert text is set server-side. On Android the payload is
  data-only and the app may show its generic notice text; making the app show the info text is a
  follow-up for the app project (§8). <!-- tracked: CMT-2078 -->
- It returns `eligible` (owner phones after `receivesNotices`), `accepted` (phones for which
  Apple/Google accepted it now), `queued` (phones where it was folded into the device's pending
  batch under the existing budgets), and a `reason` when neither: `push-off`, `no-credentials`,
  `no-eligible-phone`, `state-unreadable`.
- It fans out to peers like `onHubPost`, so a phone paired on another machine hears it, and
  returns `fannedTo` (peers it was handed to). The whole dispatch has a 20-second deadline: local results known by then are kept, and peer
fan-outs or device sends still unresolved count as `unconfirmed`. A hanging peer can never hold up
the sweep. It is late-bound: never-silent is built before `AgentServer` creates `MobilePushService`, so the
dep resolves the service at call time and returns `unrouted: push-not-ready` until it exists. Per
device, `accepted` counts the send labels that mean Apple/Google returned success; `queued` counts
devices where the trigger was folded into the pending batch. A peer running an older build renders
the generic notice text for a fanned trigger. `notifyOwner` maps the result: `accepted ≥ 1` ⇒
  `accepted`; else `queued ≥ 1` ⇒ `queued`; else `fannedTo ≥ 1` ⇒ `fanned` (handed to a peer whose
  phones may hear it, not confirmed); else `unrouted` with the reason. `deduped` maps to `unconfirmed` (2.3, replay) and `off` to `push-off`. `pushReadiness()` counts peers as well as local
  phones.
- The iPhone text needs a field: `PushPayloadInput` gains `infoSubject`, and `bodyText()` renders
  `INFO_SUBJECT_TEXT[infoSubject]`. A push folded into a phone's pending batch is later sent as
  the existing aggregate ("N more things need you"), so the info wording is lost in that case; the
  outcome is recorded as `queued`, not `told`.

**A machine stops speaking for a conversation only when another machine has clearly taken it.**
Before each retry and push (the first attempt is unchanged), the watcher asks a new dep,
`handedOff(platform, key)`, under the lock. It is true only when all hold:

- the ownership record (`_ownershipReadForDrain(key)`) is `active` and names another machine;
- this machine holds no queued inbound message for that conversation
  (`_inboundQueue.hasQueued(key)` is false). A message queued here for another machine is exactly
  the `waiting-for-machine` case (server.ts `awaitingMachineFor`), and this machine is then the one
  that must speak.

Otherwise (no record, `released`, `transferring`, this machine's own record, or a message still
queued here) this machine keeps the notice. When `handedOff` is true, the machine closes its
pending notices for that conversation with the outcome `handed-off` (2.4) and sends nothing: the
owning machine received the inbound record through the existing transfer and runs its own notices
(parent §8). The default is to speak, so the rule can never silence a waiting message; its only
cost is a possible duplicate notice during a transfer. Slack: the ownership registry is keyed by
topic id; a Slack channel is looked up under its synthetic id (`slackChannelToSyntheticId`), and
with no record the default (speak) applies.

**One push per sweep, crash-safe.** Notices that become push-bound during one sweep are collected
into one batch. Before sending, the watcher persists the batch: a stable `dispatchId`, its member
`noticeKey`s, and each member conversation's 6-hour record marked `pending:<dispatchId>`. The push's
dedupe key is `never-silent:<dispatchId>`. After the result it records the outcome on each member.
On restart, a batch with no recorded result is sent again with the same `dispatchId`; the push
service's persisted dedupe drops it if the first one already went inside its 10-minute window, and
otherwise the owner may get a second buzz, the accepted cost of not losing the push (§9,
decision 1). A replay that comes back `deduped` cannot say what the first send achieved (the
dedupe entry is saved before the send), so its result is `unconfirmed`, counted like `fanned`,
never upgraded to `accepted`. `push-not-ready` (the service not built yet after a boot) is not an
outcome at first: the batch stays pending and is tried on the next sweep. If it is still not ready
10 minutes after the notice became push-bound, the notice's outcome is `notice-unrouted` (reason
`push-not-ready`), and a later acceptance only bumps `lateTold`. So no notice stays out of the
measurement. So several conversations failing in the same sweep, before the brake trips,
buzz the phone once.

**One push per conversation per 6 hours, enforced by the incident store.** Before calling
`notifyOwner` the watcher checks, under the lock, a persisted per-conversation record
`secondRouteAt[platform:key]` in the store (not only the 10-minute push dedupe). That record
survives a new incident and a restart, so a revision that flips, a new incident, or a
waiting-then-status pair in one outage cannot buzz the phone twice. The outage push counts toward the daily ceiling and is the sweep's one batch (its members are the
platform's affected notices). During a per-channel brake
(2.2) the watcher sends one push for the platform (`never-silent:outage:<platform>`, same 6-hour
record keyed by platform), not one per conversation.

The batch is sent outside the per-conversation locks, so a reply landing between the 6-hour
check and the send can still cause one buzz: an accepted cost.

**Suppressed by an earlier push.** A notice that parks while its conversation (or platform, during
the brake) already had a push within 6 hours does not push again. Its phone state is `suppressed`
and it records the earlier `dispatchId`. An earlier push cannot have described a message that had
not arrived yet, so a suppressed notice is never credited to it: its outcome is
`held: notice-owner-suppressed`, counted as unconfirmed at graduation (§3). (Notices that were
members of the batch itself get the batch's own result.) If the earlier push was `unrouted`, this
notice is `unrouted` too and joins the readiness re-check.

**A daily ceiling per machine.** At most 6 second-route pushes per machine per UTC day, counted in
the store so it survives a restart (with N machines owning conversations, up to 6×N for the
agent); beyond that, push-bound
notices are recorded `over-ceiling` and counted (outcome
`notice-unrouted`, so the ceiling cannot hide harm). It exists because people who can create
conversations (forum topics, Slack channels) could otherwise cause one push per conversation.

**`working-slow` waiting notices never take the second route.** A slow but working session is
not something to buzz a phone about (parent §3.4: "working-slow sends nothing new"). Such a
notice still retries on the conversation and can park, but if it ends parked its outcome is
`held: slow-not-routed`.

**Unrouted, then reconsidered.** If `notifyOwner` returns `unrouted`, the notice's state is
`unrouted`. Each sweep, for an `unrouted` notice whose obligations are still open, the watcher
asks a cheap `pushReadiness()` (enabled, credentials, at least one eligible phone). When that turns
true (a phone paired, push turned on) it tries the second route once more, still under the 6-hour
record. This closes the loop without a timer.

### 2.4 Exactly one outcome row per notice

Evidence (`monitoring.neverSilent`) is written once per `noticeKey`, when its outcome is first
determined. One atomic store write records the immutable `outcome` together with an evidence
outbox entry holding the exact row (`subject: <noticeKey>`); the row is then appended and the
outbox entry cleared. On restart a leftover outbox entry is appended verbatim. A stored outcome
never changes afterwards (a replayed batch that returns `deduped` cannot rewrite it), and the
measurement counts rows by distinct `subject` (2.4, §3), so a crash can repeat a row but never lose
or contradict one. (The incident's `pending` is cleared on close only after its outcome is stored, so a close cannot
drop an outcome that is due.) Everything after the outcome (a late
conversation success after a push, a later push for an `unrouted` notice) goes only to the
incidents log and to the summary counters `lateDelivered` and `lateTold`. Intermediate steps go only
to the incidents log (`logs/never-silent.jsonl`).

The outcome is determined when the notice becomes push-bound and its push result (or the
10-minute readiness cutoff, or the earlier batch's result for a suppressed notice) arrives,
whichever is later; no notice can sit open and unmeasured (an `unrouted` notice is a harm row at
that moment, not when its obligations close).

| End state | Evidence kind | reason |
|---|---|---|
| Delivered in the conversation (first try, retry, or late from parked) | `fired` | `notice-sent` (`attempts`, `late`) |
| Not delivered in the conversation, push accepted by Apple/Google for an owner phone | `held` | `notice-owner-told` (`lastReason`) |
| Not delivered in the conversation, push queued in a phone's pending batch (not yet accepted) | `held` | `notice-owner-queued` (`lastReason`) |
| Not delivered in the conversation, push handed to a peer machine only, or a replay whose first result is unknown | `held` | `notice-owner-fanned` (`lastReason`) |
| Conversation now owned by another machine before an outcome | `held` | `notice-handed-off` |
| Not delivered in the conversation, no push because one went for this conversation in the last 6 hours | `held` | `notice-owner-suppressed` (unconfirmed) |
| Push over the daily ceiling | `error` | `notice-unrouted` (reason `daily-ceiling`) |
| Not delivered in the conversation and the push reached no phone or peer | `error` | `notice-unrouted` (`lastReason`, `routeReason`) |
| Conversation gone (`target-gone`) | `held` | `notice-target-gone` |
| `working-slow` notice parked (no standby line covered it) | `held` | `notice-slow-not-routed` (unconfirmed) |
| Answered or released before any end state | none | (incidents log `notice-dropped`) |

A notice whose obligations close while it is still `retrying` (before any outcome) writes no
evidence row: nobody was failed yet, and the attempts are in the incidents log.
`handle-failed` and `sweep-failed` stay `error` rows as today; they are watcher faults, not
notices, and the measurement in §3 excludes them.

`GET /never-silent/incidents` gains `pending` and `secondRoute` per incident, and a summary block:
notices by end state over 14 days, first-attempt failures, and the current per-platform brake.

### 2.5 Close the empty-inbound-id gap

`sendNotice` for Telegram uses the newest open obligation that has a non-empty
`inboundMessageId`. An obligation can be stored with `''` (`accept` allows it), and the floor only
checks that the field is non-empty. If no open obligation has an id, the send goes without the
envelope id and a `held-quiet` result is reported as the bug it is (2.2).

### 2.6 What does not change

Notice wording in the conversation, which notices are sent and when, the judge, actions, the
one-tap ask, restore. `ConversationPlatform` is `telegram | slack`; both go through the same
record. App conversations are not watched by this feature today and are not added here.

## 3. Measurement

The historical 53% is a row rate over attempts; no per-notice baseline exists for the window
before the labels shipped, so the first 14 days after this ships are the baseline.

Two figures, both counted once per distinct `subject` (notice key) from the §2.4 rows:
**untold** = `error: notice-unrouted` / all outcome rows, the evidence harm row; and
**unconfirmed** = untold plus `notice-owner-fanned`, `notice-owner-queued`,
`notice-owner-suppressed` and `notice-slow-not-routed` (nothing confirmed delivered on either
route), the graduation figure. The figures are computed by the maturation-ladder metric for
`monitoring.neverSilent`, which reads the evidence log with `dedupe: "subject"` (tested). Owner-told (`held: notice-owner-told`)
is reported beside it as its own rate, because the conversation route failing is still worth
seeing even when the owner was reached.

Symbols and what they prove (Verify the State, Not Its Symbol):

| Symbol | Claimed state | Corroboration | When unmeasurable |
|---|---|---|---|
| `notice-sent` (platform message id returned) | the notice is in the conversation | the platform returned a message id for that chat | no id ⇒ `no-message-id`, retried; never counted as sent |
| `notice-owner-told` (push `accepted ≥ 1`) | the owner's phone was asked to show it | Apple/Google returned success for an eligible owner phone | accepted ≠ seen; stated as "asked to show". Only queued ⇒ `notice-owner-queued`; neither ⇒ `unrouted` |
| `notice-target-gone` | nobody can read that conversation | Telegram returned thread-not-found / TOPIC_DELETED for this exact topic; closed/archived and chat-not-found are excluded | any other error ⇒ not gone |
| per-platform brake | sends on this platform are failing broadly for this watcher (not proof of an outage) | 3 failures from different conversations in 2 minutes | the brake skips first attempts and retries on that platform; every affected notice still reaches the second route, and is tried at once when the brake clears |

Replaying the 2026-11-20 incident under this design: 1 end-state row (owner told, or unrouted if
no phone), not 33. Since the labels shipped (v1.3.2163) the Studio has had 2 notices, both sent;
the window is too short to say the old rate is gone.

Graduation (for the maturation ladder): over 14 days, at least 20 notices (the ladder's sample
floor), the unconfirmed figure at or under 5%, and every outcome row other
than `notice-sent` carries a reason.

## 4. Decision points touched

| Decision point | Classification | Floor / justification |
|---|---|---|
| Is a failed send retryable on the conversation? | invariant; basis: enumerable-domain; evidence: the closed reason set in §2.2 (each label comes from one code path in the sender) | Unknown reasons are treated as retryable (the conservative side: try again rather than give up). |
| How many conversation attempts, and when | judgment-candidate | Floor: at most 3 quick attempts (at 0 s, 30 s and 150 s) per notice, kept across revisions; arbiter: channel evidence: the per-platform brake skips retries when the channel is shown down, and a parked notice is re-tried only on evidence the channel is back (a successful send). Ladder ends at the deterministic rung: park + second route. |
| Re-try a parked notice | judgment-candidate | Floor: spacing 10 min doubling to 6 h, sooner (never under 10 min) on a successful platform send; at most 5 per platform per sweep; ends when the obligations close or the conversation moves. Arbiter: the recorded channel evidence (`onPlatformSendOk`). Deterministic last rung: stay parked at 6-hour spacing. |
| Stop speaking for a conversation (hand off) | invariant; basis: irreversible-consequence; evidence: silencing a waiting message is the harm this feature exists to prevent, so the rule may only stop a machine when another machine has provably taken the conversation | `handed-off` only when the ownership record is `active` for another machine AND no inbound message is queued here; every other state speaks. |
| Daily push ceiling (6 per machine per day) | judgment-candidate | Floor: overflow is counted as `notice-unrouted` (harm), never hidden; arbiter: none needed beyond the count, since the ceiling only bounds abuse by people who can create conversations. Deterministic last rung: record and count. |
| Send the second-route push | judgment-candidate | Floor: only for a parked or non-retryable notice, never for `working-slow`, at most one per conversation (and one per platform outage) per 6 hours via the store record; arbiter: the recorded reason class and push readiness. Conservative default: no push and `unrouted` with a reason, reconsidered when readiness changes. |
| Per-platform brake (3 failures from different conversations in 2 minutes; clears on a send success or after 10 minutes; covers first attempts too; 15 s send deadline) | judgment-candidate | Floor: the brake can only speed a notice to the second route, never block it; arbiter: send evidence (`onPlatformSendOk`). Deterministic last rung: every affected notice is parked and pushed as usual. |
| Count as harm | invariant; basis: enumerable-domain; evidence: the §2.4 end-state table | `notice-unrouted` is the harm row; graduation also counts `notice-owner-fanned` and `notice-owner-queued` as unconfirmed (§3); `target-gone` is limited to two exact Telegram answers. |
| Drop a pending notice | invariant; basis: enumerable-domain; evidence: the obligation states (answered, released) the store already records | Dropped only when no obligation it covers is open. |


## 5. Tests

- **Unit** (`tests/unit/neverSilent-notice-delivery.test.ts`):
  first failure writes no evidence row and records a pending notice written before the send;
  retries at 30 s and 150 s after the first, then park and push; a flipping status revision and a waiting class
  change keep `attempts`; a message arriving during backoff is covered by the retry and one
  answered is not; reply between sweeps drops the retry; parked notice re-tried once after a
  successful send on the same platform and not on another platform; the per-platform brake after
  3 failures, cleared by one success; each reason in §2.2 goes the way the table says; topic-closed
  and chat-not-found are not `target-gone`; `working-slow` never pushes; the 6-hour record blocks a
  second push across a new incident and a store reload; `unrouted` is re-tried when readiness turns
  true; exactly one end-state row per notice in every path; the 2026-11-20 shape (status notice
  failing for 30 sweeps) yields one row; empty-id obligation skipped for the floor; the served
  route carries no nonce.
  Also: push accepted then a late conversation success writes one row and bumps `lateDelivered`;
  a crash on either side of the evidence append yields one logical row (distinct `subject`), never
  zero; `handedOff` true (ownership active elsewhere, nothing queued here) closes the notice as
  `handed-off`; a `waiting-for-machine` notice (message queued here for another owner) is still
  sent and retried; `released`/`transferring`/no record speaks; a crash after persisting a push
  batch and before its result re-sends with the same `dispatchId`; a notice parked inside a
  conversation's 6-hour window is `owner-suppressed` and counts as unconfirmed (or `unrouted` when
  the earlier push was);
  the daily ceiling counts overflow as `unrouted`; `notifyOwner` returns `push-not-ready` before
  `MobilePushService` exists, the batch stays pending and no outcome row is written;
  `no-adapter` waits one +60 s retry before the push; parked notice on an idle platform is tried at
  10 and 20 minutes without any other send; an `onPlatformSendOk` brings a late attempt forward
  but not under 10 minutes; `accepted=0, queued=1` and `fannedTo=1` outcomes through the
  production `notifyOwner` mapping.
  Also: a standby line delivered during backoff cancels the waiting retry; a replay that returns
  `deduped` records `unconfirmed`, not `accepted`; a suppressed notice inheriting a `fanned` result
  is `notice-owner-fanned`; with the brake tripped, a backlog of first attempts goes straight to
  one push without per-conversation send timeouts.
  Also: three deleted or closed topics do not trip the brake and a healthy fourth conversation
  sends normally; a notice parked only by the brake is tried at once when the brake clears; a push
  service that never becomes ready ends the notice `unrouted` after 10 minutes and a later
  acceptance bumps `lateTold`; a crash after the atomic outcome write and before the evidence
  append replays the stored row verbatim, and a replayed `deduped` batch never changes a stored
  outcome; a suppressed notice whose earlier batch has no result yet waits for it.
- **Unit** (`tests/unit/mobile-push-notify-info.test.ts`, `tests/unit/mobile-push-fcm.test.ts`): `unanswered-message` is not filtered by
  `admittedAtComputer` or `canApprove`, carries the fixed information subject on both platforms, is not sent to team phones,
  returns `eligible`/`accepted`/`reason` for push-off, no credentials and no phone.
- **Unit** (`tests/unit/topicGone.test.ts`): real Telegram 400 bodies for each class; the two
  existing callers behave as before.
- **Integration**: `GET /never-silent/incidents` shows `pending`, `secondRoute` and the summary,
  without nonces.
- **E2E** (production wiring as in `server.ts`): the watcher is built with a real `notifyOwner`
  bound to `MobilePushService.notifyInfo` (not a no-op) and a sender that classifies a real
  Telegram error body.
- **Live proof** (Live-User-Channel Proof, before calling it done): on a throwaway agent using the
  Telegram live-test demo bot and group, a deleted topic and a closed topic with a waiting message:
  the closed topic yields an owner push on a paired test phone and `notice-owner-told`; the
  deleted topic yields `notice-target-gone` and a push. A Slack archived channel in the test
  workspace yields the same as closed.

## 6. Migration parity

No config, hook, skill or template change, and no LLM decision. The store reads incidents without the new fields as
before. The new push is an ordinary `notice` to the app; no app release is required for it to
buzz.

## 7. Rollout

Ships live with the feature (it changes only what happens after a send fails; success paths are
untouched). Rollback = revert; older builds carry the new fields untouched and return to
re-sending every sweep.

## Multi-machine posture

- Pending notices and second-route records: `unified`, routed by who holds the waiting message.
  The machine holding the obligation speaks for it until another machine has provably taken the
  conversation (ownership `active` there and nothing queued here, 2.3); then it closes its pending
  notices as `handed-off` and the new owner, which received the inbound record through the existing
  transfer, opens its own (parent §8). The rule defaults to speaking, so state is never stranded
  silent; the bounded cost is a possible duplicate during a transfer.
- The 6-hour push record is part of the owner's incident store. When the conversation moves
  the new owner does not have it, so it could send one more push for the same conversation.
  Bounded at one extra push per ownership change; accepted (§9, decision 4).
- The push fans out to peers through the existing `MobilePushService` fan-out, so an owner phone
  paired on another machine is reached, and that outcome is recorded as `fanned`.
- `GET /never-silent/incidents` is per machine. The parent's claim of a `?scope=pool` read is not
  built; this spec does not add it and corrects the parent's as-built note.

## 8. Follow-ups (each with an owner) <!-- tracked: CMT-2078 -->

The tracking commitment, as recorded when this was written:

> **CMT-2078** — "Filed to the fix pipeline as fb-c986f344-ad3; Both reviewers (Claude Opus 5.5 and GPT-6 Astra) chose improve. Opus: Count and retry each incident once with backoff, not every 30s. After N failed deliveries of the 'waiting-for-machine' notice, fall back to another channel or a dashboard card. Measure error-rate per incident. GPT: Deduplicate notices by incident, bound retries with backoff, and prov"


- Android shows its generic notice text for this push until the app reads the info subject:
  handed to the Instar app project session as a brief with the payload shape, tracked on CMT-2078.
- Parent spec §3.4 says notices are "persisted and retried with the existing delivery retry" and
  §8 claims a pool read; both are corrected in the parent's as-built section in this PR.

## 9. Frontloaded Decisions

1. **A rare duplicate beats silence.** After a crash between provider acceptance and the local
   record, or a timeout that actually landed, the notice may be posted again (once per attempt:
   3 quick attempts, then late attempts at widening spacing). The person seeing "still working on it" twice is better than not seeing it.
2. **Retry schedule: 0 s, 30 s and 150 s, then park and push; late attempts every 10 minutes
   doubling to 6 hours.** Basis: the parent's notice is
   already sent at the obligation's deadline; a further 2.5 minutes on a failing route is the most
   that keeps the push timely. It is not cheap-to-change-after (it decides when a phone buzzes),
   so it is decided here.
3. **The second route is a push to the owner's phones with third-person wording, never a
   Needs-you card.** A Needs-you card asks the owner to act, and this push has no action: the agent
   keeps handling the conversation, and a card would sit there needing dismissal. (Separately,
   the agent's own records note an owner preference that Needs-you hold only real asks; this
   decision does not rest on that note.) The wording is fixed in §2.3.
4. **One push per sweep, at most one per conversation per 6 hours, one per platform outage.**
   Basis: the push says only that something was not answered; a second one within hours adds no
   information, and the incidents route shows the rest. A lease change may add one.
5. **`working-slow` notices never push.** Parent §3.4 already decided that a slow but working
   session sends nothing beyond the standby line.
6. **Tap opens the app** (its default screen for a generic notice). A deep link to the
   conversation needs an app change and is part of the app follow-up. <!-- tracked: CMT-2078 -->
7. **Why buzz the owner at all for something the agent is still handling (Near-Silent
   Notifications).** The push goes only when the conversation itself could not be reached: the
   person waiting has been told nothing, and the most common writer is the owner. A conversation
   the agent cannot post in is also often a fault only the owner can fix (the bot removed from a
   group, a topic closed). The bounds above keep it to one buzz per incident window.
8. **Before pushing, only the cheap self-heals run** (one wait for a missing adapter; the
   retries). This push is the user-facing notice taking another road, not an operator escalation:
   parent §3.4 already excludes the user notice from the Self-Heal-Before-Notify gate. The watcher
   does not reopen closed topics (2.2).
9. **No phone paired, or push off: no third route.** Such an install records `notice-unrouted` for
   every notice that cannot reach its conversation, and that is the honest outcome: there is no
   other channel the person is known to read. A fallback inside Telegram or Slack (for example the
   owner's own topic) would usually share the failing transport, so it is not added here.

## Maturation plan

- **test-agent-live:** the §5 live proof on a throwaway agent with the Telegram live-test demo bot
  and group (closed topic, deleted topic, waiting message) and a paired test phone, plus a Slack
  archived channel in the test workspace.
- **dev-agent-live:** live on Echo from merge (the feature is already live there; this changes only
  the failure path). The incidents summary shows outcomes per notice from the first day.
- **fleet:** ships with the feature to every agent that has it on; no separate switch, since it
  only changes what happens after a notice fails.
- **graduation criterion:** §3: over 14 days, at least 20 notices, the unconfirmed figure at or
  under 5%, and every non-`notice-sent` row carries a reason.
- **dark-window:** none (ships live); if graduation is not met within 30 days of merge, the reason
  and a new date are recorded on CMT-2078.
- **ladder:** monitoring.neverSilent

## Open questions

*(none)*

## Related work

```related-work-json
{
  "observedAt": "2026-11-30T19:50:00Z",
  "paths": [
    "src/monitoring/neverSilent",
    "src/core/MobilePush.ts",
    "src/monitoring/sentinelConsolidatedSend.ts"
  ],
  "keywords": [
    "never-silent",
    "notice-undelivered",
    "isTopicGone"
  ],
  "semanticScope": "delivery of never-silent notices: retry, second route, gone-chat classification",
  "mergedLookbackHours": 336,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on the Studio: 64 projects, none mention never-silent or notices",
      "locator": "https://localhost:4042/projects",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "grep of docs/specs for never-silent: parent spec never-silent-conversation.md (approved, as-built) and agent-always-reachable.md (unrelated reachability)",
      "locator": "repo:docs/specs/never-silent-conversation.md",
      "matchCount": 2,
      "matches": [
        {
          "ref": "repo:docs/specs/never-silent-conversation.md",
          "decision": "extend",
          "reason": "parent spec; this changes only what happens after a notice send fails (§3.4)"
        },
        {
          "ref": "repo:docs/specs/agent-always-reachable.md",
          "decision": "set-aside",
          "reason": "about the agent's own reachability, not per-notice delivery"
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state open --search never-silent: #3934 counts credential-capacity holds as incidents (opening side), #3937 unrelated local-verify",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 1,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3934",
          "decision": "set-aside",
          "reason": "changes which silences open incidents; touches no notice delivery code"
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state merged since 2026-11-16: #4025 labels why a notice failed; #4032 keeps Telegram refusal reasons in the log",
      "locator": "https://github.com/JKHeadley/instar/pull/4025",
      "matchCount": 2,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4025",
          "decision": "reuse",
          "reason": "its reason labels are the input to the retry/route classification"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4032",
          "decision": "set-aside",
          "reason": "origin-ledger logging; no change to never-silent"
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "commitment CMT-2078 (externalKey maturation:monitoring.neverSilent) is the tracking record for this work",
      "locator": "evidence:CMT-2078",
      "matchCount": 1,
      "matches": [
        {
          "ref": "evidence:CMT-2078",
          "decision": "extend",
          "reason": "this build is the redesign step recorded on it"
        }
      ]
    }
  }
}
```
