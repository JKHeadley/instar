# Side-Effects Review — Never-Silent notice delivery: bounded retry, a second route, one outcome per notice

**Version / slug:** `never-silent-notice-delivery`
**Date:** `2026-11-30`
**Author:** `echo`
**Second-pass reviewer:** `independent reviewer subagent (see Second-pass review below)`

## Summary of the change

The change implements docs/specs/never-silent-notice-delivery.md (converged in 6 rounds, agent-approved; CMT-2078). Before it, a never-silent notice that failed to post was re-sent on every 15-second sweep with no backoff, and each attempt wrote its own evidence error row. One incident wrote 33 rows. The only route was the chat that was failing. Now:

- A failed notice gets a durable record on its incident (`pending`), holding render inputs only.
- It gets three quick attempts (0 s, 30 s, 150 s). It is then parked, with late attempts spaced 10 minutes, doubling to 6 hours, brought forward by a successful send on the same platform.
- It takes one push to the owner's phones (information subject `unanswered-message`, third-person wording), batched once per sweep. That push is capped at one per conversation per 6 hours and six per machine per day, and is crash-safe through a persisted batch with a stable dispatch id.
- It ends in exactly one measured outcome row, keyed by notice (`subject`), written through an atomic evidence outbox.

Send errors are classified at the sender: deleted topic, closed topic or archived channel, chat not found. A per-platform brake, counting transport failures only, routes a backlog straight to the push.

Files touched:
- `src/monitoring/neverSilent/{NeverSilentWatcher,NeverSilentStore,neverSilentWiring}.ts`
- `src/server/neverSilentRoutes.ts`
- `src/commands/server.ts` (sender classification; `handedOff`, `notifyOwner`, `pushReadiness`; the success hook)
- `src/core/MobilePush.ts` (`notifyInfo`, `InfoSubject`), `src/server/AgentServer.ts` (counted fan-out), `src/server/mobilePairingRoutes.ts` (peer pass-through)
- `src/messaging/{topicGone,platformSendOk}.ts` (new), `src/messaging/telegram-egress.ts`, `src/messaging/slack/SlackApiClient.ts` (success hook)
- `src/monitoring/{sentinelConsolidatedSend,BurnAlertDelivery}.ts` (shared regex, behaviour unchanged)
- Tests and specs.

## Decision-point inventory

- Retry a failed notice on the conversation — **add**. Bounded by a closed reason set: transport failures retry, per-chat answers do not.
- Park, and the late attempts — **add**. Bounded spacing, at most 5 per platform per sweep.
- Per-platform brake — **add**. Only speeds a notice to the push; never blocks it.
- Send the second-route push — **add**. Only for a parked or non-retryable notice, never for `working-slow`, with a 6-hour per-conversation window and a daily ceiling.
- Stop speaking for a conversation (`handedOff`) — **add**. Defaults to speaking; true only when ownership is active on another machine and nothing is queued here.
- Count as harm — **modify**. One row per notice instead of per attempt; only `notice-unrouted` is an error row.
- Which notices are sent, and when — **pass-through** (parent §3.4 unchanged).

---

## 1. Over-block

No block/allow surface on messages: nothing here stops an agent reply or a user message. The closest thing is the brake. While it is set, first attempts on that platform are skipped and the notice goes to the push. A conversation that would have worked then gets its notice by push and a late attempt, not on the first try. Mitigation: only transport failures from 3 different conversations trip it. It clears on any successful reader-visible send or after 10 minutes, and brake-parked notices are tried the moment it clears.

## 2. Under-block

- A push that Apple or Google accepted is not proof the owner saw it. It is recorded as "owner told" (accepted), never "sender told".
- When the writer is not the owner (a team member, a Slack user), that writer still hears nothing if their chat is broken. Recorded honestly; listed in the spec's Left behind.
- An install with no paired phone has no second route: such notices are `notice-unrouted` (spec decision 9).
- A Telegram send that timed out but actually landed can be posted again. That is at most once per attempt, accepted as cheaper than silence (spec decision 1).

## 3. Level-of-abstraction fit

The retry and outcome logic lives in the watcher, which already owns notices, deadlines and incidents. Classification of send errors lives at the sender in `server.ts`, the only place that sees the real error before the watcher's `threw:<Name>` reduction, with the regex in one shared helper. The push goes through the existing `MobilePushService`: its budgets, folding, dedupe and fan-out, plus a result-returning entry point. The success signal is emitted at the two existing egress doors, not by each caller.

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface.

Nothing here gates a message, a reply, or an action. The brake and the hand-off rule only decide *which route* a notice takes and *when*; every path ends with the person told, or a recorded `unrouted` row. `handedOff` is deliberately biased to speak: a duplicate is the failure mode, never silence.

## 4b. Judgment-point check

New fixed limits are declared in the spec's `## Decision points touched`: the retry schedule, the parked spacing, the brake, the 6-hour window and the daily ceiling. Each is either a judgment-candidate with a deterministic floor and a named evidence arbiter, or an invariant with basis and evidence. None decides at a competing-signals point with blocking authority; each only routes.

## 5. Interactions

- **PresenceProxy standby lines.** A waiting retry is cancelled when a standby line covered its messages, as the first send already was.
- **The one-tap ask.** The button is re-rendered from `incident.ask` at each attempt, so a tap still works on a retried notice. The incidents route no longer serves the nonce, which it did before.
- **Mobile push budgets.** The push uses the existing per-device fold, so a busy phone may get it inside "N more things need you", which is recorded as `queued`. Peers on older builds render the generic notice text.
- **Lifeline sentinel and burn alerts.** These now import the shared regex; the pattern is byte-for-byte the old one, and their tests run unchanged.
- **Feature-evidence ladder.** `monitoring.neverSilent` now gets `held` rows and `subject` keys. The ladder's error rate falls because attempts are no longer counted, not because failures are hidden: unrouted notices are still `error`.

## 6. External surfaces

- A new push alert text on owner iPhones: "A message in one of your conversations hasn't been answered, and I couldn't post an update there." Android shows the app's generic notice text until the app reads `infoSubject`. That follow-up goes to the app project, tracked on CMT-2078.
- `GET /never-silent/incidents` gains a `delivery` block (outcomes over 14 days, counters, today's pushes, unfinished batches) and a `pending` field per incident. `ask.nonce` is now served as an empty string.
- The persisted store file gains optional fields. Older builds carry them through untouched.
- Operator-facing actions: none.

## 6b. Operator-surface quality

No operator surface — not applicable (no dashboard, approval page or form changed).

## 6c. Delight the user

No screen a person sees in the dashboard or site is changed — not applicable. The one new user-visible string is the push text above, written in plain words.

## 7. Multi-machine posture

Unified, routed by who holds the waiting message (spec "Multi-machine posture"). The machine holding the obligation speaks until another machine provably holds the conversation; then it closes its pending notices as `handed-off`. Pushes fan out to peers, so an owner phone paired on another machine is reached, and that outcome is recorded as `fanned`. The 6-hour record is per machine, so an ownership change can add one push. `GET /never-silent/incidents` stays per machine.

**Status surfaces:** `GET /never-silent/incidents` (`delivery` block, `pending` per incident). The awareness text for the capability is unchanged in substance.

## 8. Rollback cost

Revert the PR. The store's extra fields are ignored by the older build, which returns to re-sending every sweep. No data migration and no agent state repair are needed. Pushes already sent cannot be unsent, but they are bounded at six per machine per day.

## Second-pass review

**Reviewer:** independent Claude reviewer subagent with no author context, reading the staged tree statically (no runs), four passes on trees 40f0b890, 2269c48c, 1e7fb547 and b692a0b2.

**Concerns raised and resolved:**
1. A restart mid-sweep could strand a notice routed to the phone with no push and no outcome. Fixed: the retry pass re-routes any `dispatching` notice that has no live batch.
2. The "phone ready again" re-check could push every sweep while push looked ready but routed nowhere. Fixed: it fires only on a not-ready to ready change.
3. A fresh `deduped` push result was recorded as accepted. Fixed: it is `unconfirmed`.
4. The pending record was written after the first send. Fixed: it is written before.
5. Deleted topics kept getting late attempts. Fixed: terminal `gone` state.
6. A status notice that ended `gone` or handed off was started again by the regular sweep every 15 s. Fixed: the finished record is kept until its messages close.
7. A hand-off record never undid itself when the owner went dark. Fixed: re-checked each pass; when it is no longer handed off, the messages are uncovered and the record cleared, so this machine speaks.

The reviewer also confirmed `receive()` behaviour is unchanged for existing callers, the Telegram egress return value is unchanged, and the shared topic-gone regex is identical for the lifeline sentinel and burn alerts.

**Changed existing test** (`tests/unit/neverSilent-watcher.test.ts`, "a failed notice send … next tick retries" → "… retried after its 30-second backoff"): (a) replacing the next-tick retry with the 30 s / 150 s schedule matches the approved spec §2.2; (b) the updated test still asserts that a failed notice IS retried and sent, and also that it is not re-sent on the very next sweep.

**Verdict:** CONCUR (pass 4, tree b692a0b24947421003874216fd4ee15b256b4b26).
