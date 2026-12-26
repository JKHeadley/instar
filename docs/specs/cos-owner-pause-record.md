---
title: "Chief of Staff owner-pause record: the owner can pause a tracked project, and only the owner"
slug: cos-owner-pause-record
author: echo
parent-principle: "Signal vs. Authority"
eli16-overview: docs/specs/cos-owner-pause-record.eli16.md
origin: "fb-c35a437b-e9c; brief .instar/state/autonomous-briefs/cos-owner-pause-record.md from echo-chief-of-staff (maintainer), 2026-11-16 01:50 PST. Trigger: Justin paused Instar 2.0 in chat [source: telegram 102965/142745 2026-11-13] and nothing could record it."
tier: 2
approved: true
approved-by: echo-chief-of-staff (maintainer, not constitution text)
approved-at: "2026-11-16T17:30:00Z"
approval-source: "agent message 4788db0b-e484-4c57-8a7e-b527f6ea59a6 from session echo-chief-of-staff, 2026-11-16 09:30 PST: 'Approved as maintainer (not constitution text)', with the condition that unknown lifecycle events are counted and surfaced by name (now in Multi-machine posture)"
review-convergence: "2026-11-16T17:26:30.599Z"
review-iterations: 6
review-completed-at: "2026-11-16T17:26:30.599Z"
review-report: "docs/specs/reports/cos-owner-pause-record-convergence.md"
cross-model-review: "codex-cli:gpt-6-astra"
single-run-completable: true
frontloaded-decisions: 11
cheap-to-change-tags: 0
contested-then-cleared: 0
related-work-review-sha256: 326705901318ee1245d0913667cb177de127abd2e44af12c2751d98a3bb64d29
---

# Chief of Staff owner-pause record

## 1. Problem

Justin wrote "lets pause the Instar 2.0 work again until we get our throughput issues solved" [source: telegram 102965/142745 2026-11-13]. The Chief of Staff tracks 102965 as a bound project, and its state has no way to record a pause. So the loop keeps checking it on cadence. When it reads `stalled` it restarts or redirects the project's session, which works against the owner's decision. The Projects view (work-front-doors stage 2a, PR 3231) already reads a pause (`ownerPause()` in `ChiefOfStaffLoop.ts`, both `BindingState.pausedBy` and `binding.pausedBy`) and shows "Paused", but nothing writes one.

`parked` is not a pause. `parked` means the loop gave up after restarts without progress, and the loop asks "Unpark?". A pause is the owner's own choice, and the loop must leave the project alone until the owner resumes it.

## 2. What already exists

- `ChiefOfStaffStore.ts`: immutable `binding-lifecycle` records (`closed`, `reopened`, `unpark`) with `by: 'owner-tap' | 'chief-of-staff'`. `foldBindingState` folds them by HLC. `reopened`/`unpark` count only when `by === 'owner-tap'`.
- `ChiefOfStaffLoop.ts`: `planDue` (which projects are checked this tick), `checkProject` (judge + restart/redirect), `derivedNeeds` (Needs-you items, including "parked … Unpark?"), `projectsSummary`, `projectsOverview` (already returns `pausedBy`), `ownerTap` (PIN tap for unpark / confirm-done).
- `routes.ts`: `POST /chief-of-staff/projects/:key/tap` (PIN-gated owner tap).
- Attribution paper trail (`src/core/attribution/`): `parseMarkers`, `SourceResolver.resolve` (outcomes `found | pinned-copy | not-found | unverifiable | unreachable | removed`, plus the ASP `authorship`), `checkEligibility` (Telegram: inbound, `provenance: 'user'`, not forwarded, not agent-authored), `quoteIsInRecord` (whitespace / curly-quote / case normalised), `AttributionIdentity` (owner uid from `resolveApprovalOwner`).

## 3. Design

A decision about a tracked project is the owner's alone. Since 25 December 2026 there are two ways to it: their clear written word that nothing later touches (§3.2a), and, for everything else, their tap.

The tap: a Telegram button in the Chief of Staff conversation that only the verified owner can press (the same check the existing Unpark / Confirm-done buttons use: `query.from.id === getVerifiedOwner()` in `TelegramAdapter`). The agent may only *ask*, and only when it can cite the owner's own logged words asking for it. The tap is the authority; the cited message is the reason shown.

Why a tap and not "the cited message is enough" (round 1 of review; for clear words that nothing later touches, §3.2a answers each of these points): a cited message proves who wrote the words, not that they still mean this action on this project now. An older "pause" message can be re-cited after the owner said "go again" in chat; a model judge reading one message cannot see that, and a PIN path is reachable by any session that can read the config. One tap from the owner, in the conversation they already read, proves who, what and now, with no judge, no replay window and no clock comparison.

### 3.1 Store

Two new values in `COS_LIFECYCLE_EVENTS`: `owner-pause` and `owner-resume`, on the existing immutable `binding-lifecycle` record (key `lifecycle:<conversationKey>:<hlc>`). Extra fields `who`, `quote`, `messageRef` and `askId` (the ask's nonce) are added to `KNOWN_FIELDS` and to the validator's return object. The validator accepts `owner-pause`/`owner-resume` only with `by: 'owner-tap'` (never `chief-of-staff`) and non-empty `who`/`quote`/`messageRef` within §3.5's bounds. `bindingHlc` carries the current winning binding's HLC (the validator requires one); the fold ignores it for these two events.

`foldBindingState` adds `pausedBy: { who, at, quote, messageRef } | null` to `BindingState`: among valid `owner-pause`/`owner-resume` events the newest by record HLC wins; an event whose `askId` already appeared on an earlier event is ignored (one ask can decide once, even if a crash or a redelivered callback writes it twice) — the same ordering every lifecycle event in this store uses. A pause sets `pausedBy`; a resume clears it. A pause belongs to the conversation, not one binding version: it survives an owner edit of the binding.

### 3.2 The ask (agent → owner) and the tap (owner → record)

**Ask.** `POST /chief-of-staff/projects/:key/pause-ask`, bearer auth, body `{ action: 'pause' | 'resume', marker }`. Before anything is sent, a deterministic floor (exact logged facts, in code, `src/core/cosOwnerPauseSource.ts`) must hold, else 422 with the named reason and nothing sent:
- `marker` parses as exactly one attribution marker on channel `telegram` (`marker-malformed` / `channel-not-supported`). Owner messages sent from the Instar app are Telegram rows with `via: 'mobile-device'`; they pass only if their ASP verdict is `human`, otherwise `not-human`.
- `resolve(ref)` returns outcome `found` (any other outcome is refused under its own name).
- The resolved `authorship` is `human` (`not-human`).
- `String(row.telegramUserId) === String(<verified owner uid>)`, the same principal the `cos:` button check uses (`not-owner`; no owner: `owner-unknown`). This is the real owner gate (name matching alone would pass a team member who shares the owner's first name) and is tested with that case.
- `checkEligibility` passes for that row (its reasons pass through: `not-inbound`, `unproven-provenance`, `forwarded`, `agent-authored`, …).
- The key is a confirmed, open binding for a pause; for a resume, a confirmed binding that is paused, open or closed (a pause survives close, so it must be resumable after close) (`no-project` / `not-paused`).

`ownerText` is the full stored row text from the resolver (never a history reader that cuts text). There is no agent-chosen quote: the ask shows, and the record keeps, the owner's WHOLE message text (so a fragment can never be cut out of "don't pause 2.0 yet"). The cited message may be in any conversation; the ask names where it was written.

Order: make the nonce, send, take the chat and message id from the send, then write the ask record; a tap that arrives before the record is written (or after a failed write) finds no ask and answers "That action no longer applies." The route runs only on the machine that receives Telegram button presses (it polls Telegram itself, or its own lifeline polls and forwards the callbacks); anywhere else it returns 503 `not-callback-machine` (call it on the awake machine, which holds the agent's lease and receives the presses) (a standby has a send-only adapter, so an ask from it could never be answered). No verified owner → 503 `owner-unknown`. The route then writes an **ask record** on this machine (`state/cos-pause-asks.json`: a random nonce → `{ key, action, marker, ownerText, writtenIn, sentAt, chatId, askMessageId }`) and sends ONE message with a button through a send that returns the `{ chatId, messageId }` of the chat actually used (the forum group chat for a topic send, the owner's own id for a private-chat send; a held or unknown private-chat send refuses the ask with 503 `send-unconfirmed` and a failed topic send with 503 `send-failed`, and neither writes an ask record — a late copy of such a message answers "That action no longer applies.") (`sendOfferList` to the Chief of Staff topic, or `sendOwnerDMWithButton` when the Chief of Staff's notes go to the owner's private chat because the topic has more than one reader or the count is unknown); the ask record keeps that chat and message id, never the configured group id: `<project>: you wrote in <conversation name> on <date>: “<owner's message>” <marker>. Pause it? Until you resume it I won't check it, restart it or nudge it. A session already running keeps going until it ends, and runs you started yourself are not affected.` (plus, when any machine reports an older build, `Not enforced on <machine> until it updates.`) with one button `Pause: <short title>` → callback `cos:p:<nonce>` (resume: `Resume it?` / `cos:r:<nonce>`). The owner's whole message is always shown: when the ask would not fit Telegram's 4096-character limit, the owner's message is sent whole first as its own message, and the ask then says `you wrote (above)` instead of repeating it. The nonce keeps callback data far under Telegram's 64-byte limit for any key. At most one open ask per project, whichever action: a new ask replaces any open ask for that project (its buttons are removed, best-effort), and once the owner's decision is recorded every open ask for that project is removed, so an old button can never act later on a stale context. The ask record is machine-local by design: it lives where Telegram is polled, which is where the tap arrives. If Telegram polling moves to another machine before the owner taps, the open asks are lost (the tap answers "That action no longer applies.") and the agent asks again. The response lists, as a warning only, any machine whose reported build is older than this one (numeric version compare); see Multi-machine posture. Attribution not running → 503 `attribution-unavailable`.

**Tap.** The adapter's owner check is unchanged; the tap it hands on now also carries `query.message.chat.id` and `query.message.message_id` (the `onChiefOfStaffTap` signature grows by these two fields, including on the lifeline-forwarded path). `ownerTap` accepts `cos:p:<nonce>` / `cos:r:<nonce>`, loads the ask record, and requires the tapped message id and chat to equal the ask's `askMessageId` / `chatId` (so a button on any other message, even one carrying a real nonce, does nothing). Before writing, it checks the union for an event already carrying this ask's `askId`; if one exists, the tap returns that result and writes nothing (the check and the write run without an await between them, so two callbacks cannot both pass). It then writes the lifecycle event with `by: 'owner-tap'`, `askId` = the nonce, `at` = now, `who` = the owner's name (or "owner"), `quote` = the owner's whole message exactly as verified when the ask was written, `messageRef` = the cited marker, and deletes the ask record (a redelivered callback then finds no ask and does nothing) — only after the journal reports the write accepted AND durable (`awaitDurable` on its sequence, as the action protocol does before acting). When the write is refused, the ask is kept and the owner sees a plain failure line ("Couldn't save that; tap again in a minute."), never "Done." On success the owner sees "Paused. I won't start, restart or nudge it from here on; anything already under way may still finish." (or "Resumed."). Before writing, the tap re-runs the source floor on the ask's marker (attributed words are verified when they are enforced, not only when cited). A CONTRADICTION refuses: the message now resolves with different text (edited) or as removed, or no longer as the owner's own human-written message; nothing is written, the ask is kept, and the owner sees "Your original message changed or can't be confirmed as yours, so nothing changed; ask me again." UNAVAILABILITY does not refuse (the row rotated out, the resolver or a peer is unreachable): the words were verified when the ask was written and the tap proves who and now, so a degraded detector never strands a pause or a resume. After the re-check (the only await), the tap reloads the asks and requires this nonce to still be the project's current ask, so a replaced ask's slow tap cannot land after its replacement. Nothing is substituted: what is recorded is exactly what the owner was shown and tapped under. The tap applies the same binding rule as the ask (a resume works on a closed, paused project). No ask record or a mismatched message → `ignored` ("That action no longer applies."). A pause or resume is always recorded when the ask matches, even when the local fold already agrees, so a decision made before replication arrives is never lost. The tap also counts as a check-in, as every Chief of Staff tap does.

The dashboard PIN tap route stays limited to `unpark` and `confirm-done` (tested): the dashboard PIN, and the console operator session it unlocks, are readable by any session with the bearer token, so they cannot prove the owner chose a pause. A device-signed owner control in the Instar app would be a stronger proof and a path for agents without Telegram; it is tracked as fb-0ac4fffb-148, together with a review of the parent spec's console-session renewal proof, which rests on the same PIN.

Why not an owner command (`/pause <project>` in the Chief of Staff topic): it would prove who and now with one action, but the owner speaks in plain words in the project's own topic ("lets pause the Instar 2.0 work again until …"), and turning those words into a command needs either the owner learning a syntax or a model reading meaning; the ask turns the owner's own words into one button. Why an on-demand ask and not a standing Pause button on every project line: the note already carries up to eight buttons for things that need the owner, and a standing button needs the same per-message ask record to be safe; the ask appears only when the owner has asked for it.

The ask floor is a display-honesty check (a "you wrote" shown to the owner must be their own logged words), not approval: a cited "ok" passes it. For an ask, only the tap decides.

### 3.2a The owner's written word (25 December 2026)

Harm seen: the owner was asked again, more than once, about projects they had already decided in writing. Their written yes is the decision; a second tap adds nothing when the words are clear and still their last.

The same route takes `action: pause | resume | close | reopen` and one of two sources: their message (`[source: telegram TOPIC/MESSAGE DATE]`) or their comment on a document (`[source: document DOCUMENT/COMMENT version NUMBER]`). The source floor of §3.2 is unchanged for a message. For a comment the server's own record must name the author `owner` (only a row signed by their own phone or browser has that), and the comment must stand on the version cited. 

**Who judges the meaning: the agent's session, not the server.** Nothing in this section listens to messages by itself (the one order the server does hear is in §3.2b). The session that serves the conversation reads the message in its context, takes it to mean this act for this project, and calls the route. The rules below are only a guard on that call. They can start nothing; all they can do is send the button instead (*Intelligence Infers, Keywords Only Guard*). So a lone "pause" about something else pauses nothing unless the session misreads it, and then the owner sees it in the line they get and undoes it with one word.

The word decides at once, without a button, only if ALL of these hold:

1. **It stands in the right place.** A message: in the project's own conversation, compared by number. Only a pause may stand in another one, and only when its own words name this project and no other (§3.2b); a close, a resume and "pause work here" from elsewhere get the button. A comment: the line they marked begins with the project's exact name, a colon and the act.
2. **Every word is known** (`src/core/cosOwnerWord.ts`). This does not say what a sentence means; it says when the session's reading may skip the button. A list of forbidden words would not do: "the pause button looks wrong" has none of them. So a message may hold one act word, a few filler words and words of the project's name, and nothing else. A pause may add a reason after "until", "because", "while" or "for now"; the other acts only after "because". The reason is the rest of that one sentence: a second sentence, or a word that takes it back ("actually", "keep it open"), means the button. A question mark anywhere, or one unknown word, means the button. A comment must only agree ("agreed", "yes", "ok", "approved"), and the rest of the marked line may name no other act and no condition. "Merge with another project" is a close: the project ends as one of its own, and an optional `note` says where the rest went.
3. **Nothing later may change it.** Every later message of theirs in the project's conversation, and every later entry of theirs on the same document line, is looked at. A take-back usually stands right behind the word, in words no list can hold ("hmm, let me think"). So the very next message after a message, and any later entry on the line after a comment, means the button unless it is a clear word for the same act, plain agreement or thanks. Among all other later messages, one that speaks of pausing, resuming, closing, going on, stopping or taking back (also "wait", "ok, no", "I changed my mind", "keep it running") means the button, unless it is itself a clear word for the same act. The search reads the log of the machine that receives Telegram, where the route runs. A log that is missing, or begins after the word, means the button, never "nothing later". Accepted: a later word that lies only in another machine's log is not seen. The owner reads their own sentence and its date in the line they get, one word undoes it, and nothing is deleted.
4. **It is their newest decision.** Older than the last recorded pause, resume, close or reopening, by tap, phone or word, or than the last goal they confirmed: the button. The record's `at` is when they wrote it, so any decision they made after that counts as the newer one.

Anything else sends the button of §3.2 with its reason in the answer (`why`). `close` and `reopen` have a button too; its tap writes the `closed` or `reopened` event every version knows.

**Once only.** The key is the message or comment with the act. Two calls at the same moment write one record; a repeat, also after they have undone it, changes and sends nothing.

**What they see.** One line in the project's own conversation: the act, their sentence (or that they agreed in a comment) and its date, and the word that undoes it ("resume", "reopen"), which goes the same way. A document's text is not quoted there, because others may read that conversation. With `quiet: true` the line is returned and not sent, for several projects at once that one message names together. The answer says whether they have been told, and names any machine too old to know the decision yet; the line does not, because the owner can do nothing about it.

**A close is not "done".** It writes only the closing with their words: no `done-verified` check, no "completed" on a linked initiative. A closed project is not checked, restarted or asked about, and leaves the lists; the phone list built from the projects registry leaves it out too, so it does not come back as a project nobody tracks. A new goal that they confirm opens it again, as before. A linked initiative keeps its own state: "completed" would claim too much, and none of the projects this was made for has one.

**The record** has its own names: `owner-word-pause`, `-resume`, `-close`, `-reopen`, written `by` `owner-message` or `owner-comment`, never `owner-tap`. A new writer on the known names would not do: an older version refuses a known event from a writer it does not know, and one refused record stops that machine's whole stream of project records. An event NAME it does not know it stores and ignores. So an older machine goes on and shows the project as before; it keeps only the base fields, and after its update the name alone still decides. Every reader sees such a record as the same act by the owner (`ownerDecisionView`), so one set of rules decides what a pause or a close does.

### 3.2b A plain pause is carried out at once (26 December 2026)

Harm seen in the code: a message with "pause" or "stop" in it goes to the judge of stops (`MessageSentinel`), and that judge knows one act: end the session of the conversation the message stands in. So an order to pause project X, written in the conversation of project Y, could end Y's session and leave X running and unpaused.

Now the owner's own message is read once before a stop is judged, on both Telegram roads (`onSentinelIntercept`, and the lifeline's forward in `routes.ts`), by code and without a model (`readOwnerOrder`, `ChiefOfStaffLoop.ownerOrder`, `ownerOrderBeforeStop`):

| The message | What happens |
|---|---|
| A plain pause or stop that names exactly one tracked project | That project is entered as paused at once and its session ends. Written in another conversation, that conversation goes on. Nobody is asked, no judge runs. |
| A plain pause without a name that points here ("pause work here", "please pause this project") | The same for the project of this conversation. Without a tracked project here: judged as before. |
| A plain pause whose name fits several conversations, or another conversation that is no tracked project | Nothing is entered or ended. The message reaches the session at once as a possible stop. |
| Another project is only mentioned beside "pause" or "stop", in no plain order, or a pause holds nothing but a part of another conversation's name ("pause paper lantern") | Judged as before, but a yes is not surely about this session: it interrupts and ends nothing. A no is an ordinary message. |
| Everything else: "Stop.", "Stop the deploy", a bare "pause", this conversation's own project mentioned | As before. |

*What this costs, openly.* A real emergency that mentions another project ("STOP, you are deleting the Garden Planner folder!", written in another conversation) no longer ends the session by the judge's yes; it interrupts it and puts the message in front of it. Exact stops ("stop", "stop everything") are untouched and end the session without any judge.

**Plain** has the meaning of §3.2a, rule 2: every word is known. "Stop" counts as a pause only together with a project's name.

**A name** must really stand in the sentence, before any reason ("until …"). It is compared with ALL conversation names, tracked or not. A whole name wins, the longest if one holds another; a part of a name, or a name of one common word, counts only with the word "project" beside it, and only if it fits exactly one of all of them. Otherwise any two words would name some conversation: "do not stop" and "STOP. Wrong topic" are no names. A part without "project" beside it therefore pauses nothing; the message is judged, and only a pause with two or more words of another conversation's name and nothing else counts as a mention of it. The search runs only for a message with "pause" or "stop" in it, and no part longer than the longest name is tried.

**Who may do it** is unchanged: the road has proved the owner, and the logged row is checked again by the source floor of §3.2, so a forwarded, quoted or agent-written sentence enters nothing. All rules of §3.2a hold, with later words read in both conversations. One message pauses one project: words that name another project, or fit several, get the button in any conversation, also through the agent's call. Each message counts once: a repeat neither enters, ends nor tells again. What the road needs takes at most two seconds; after that nothing is entered any more: an order for another conversation's project is then a possible stop, one for this conversation is judged as before. (The checks read the message log a few times; where that takes longer than two seconds, the warning comes instead of the pause.) A write that had already begun is finished, with its line and the end of the work. An error anywhere in here means that the stop is judged as before.

**What ends** is what a stop written in that conversation ends: its session, its autonomous run and its queued work. A session on another machine is not reached; the line says that it goes on until it ends.

**What they see.** Where they wrote: the line of §3.2a with the project's name. In the project's own conversation: that it is paused, by a message from another conversation, without quoting it, because others may read there.

`chiefOfStaff.ownerPause.asks: false` switches this off with the asks; every message is then judged as before.

### 3.3 What a pause stops

- `planDue` skips a paused project: no gather, no judge spend, no restart, no redirect.
- **Execution fence:** `actionGate` gains `paused: boolean`; the action protocol re-checks it on the ownership machine inside the conversation lock, just before the durable `executing` record, and refuses with `owner-paused` (a new `CosRejectReason`, recorded, not a pre-auth reason). A restart/redirect claimed before the pause, or by a holder whose fold lagged, does not run. The cutoff is that in-lock check: an action that passes it before the pause has reached the ownership machine's own fold (the pause write does not take that machine's conversation lock; replication normally takes seconds) may start. Accepted: no acknowledgement barrier is added, because the pause stops every later check, restart and respawn, and the owner was told a running session keeps going.
- The Liveness Reconciler / silence backstop treat a `cosNoRespawn` run whose project is paused like an expired lease (`cos-owner-paused`): a run that ends is not respawned. Runs are keyed by Telegram topic id, mapped to `telegram:<topicId>`; Chief of Staff runs are Telegram-topic runs today. A pause by the button or by the agent's call does not kill a run already in progress; one the server heard itself (§3.2b) ends it.
- `derivedNeeds` skips a paused project (transient note lines are only created by checks, which a paused project no longer gets), and the dashboard's `chiefOfStaffNeedRows` (`dashboard/console/needs-model.js`) skips rows with `pausedBy`. The wording never says just "paused": it says "Paused by you" for a project (the lease state keeps its own "Your Chief of Staff is paused until you check in").
- Resurfacing: each note that is sent lists paused projects in one line ("Paused by you: <title> since <date>"); a paused project alone never triggers a note.
- `projectsSummary` and `projectDetail` gain `pausedBy`; `projectsOverview` already returns it.
- `ownerTap` unpark / confirm-done still work on a paused project.

### 3.4 Awareness

`src/data/awareness/chief-of-staff-owner-pause.md`: when the owner asks in chat, or agrees on a document, to pause, resume, close or reopen a tracked project, call the route with the marker; clear words decide at once (§3.2a), otherwise the owner taps the button; never pause on your own judgement; before asking, find the owner's message yourself (`/attribution/find` or the conversation history) and cite it; on a 422 fix the citation yourself, and only if no owner message asks for this, tell the owner plainly that you need them to say so in chat. `CapabilityIndex` entry for the ask route.

### 3.5 Bounds

- `quote` ≤ 4096: Telegram's own message length limit, so any real owner message fits whole. The merged reader `ownerPause()` refuses fields over 2000 today; its `quote` bound rises to 4096 so a long quote never reads back as "no pause".
- `who`, `messageRef` are server-produced (owner name, parsed marker or tap reference); they keep the reader's 2000 bound.

### 3.6 Threat model

In scope: a session holding the bearer token, the dashboard PIN or the bot token, acting through the API or Telegram. It cannot pause, resume, close or reopen by itself: the record is written only from an owner-verified callback that matches a server-written ask on the exact message the server sent, or from the owner's own logged message or signed comment that passes §3.2a. What such a session can still do is cite a clear word of theirs late. The rules on later words and on the newest decision stop most of that, and the session reads what came after: a plain new order ("please build the export next") is not one of the later words. Each word counts once, and they get the line with the word that undoes it. Out of scope: a hostile process with shell access on a paired machine, which can write the journal or the ask file directly (true of every Chief of Staff record today).

## Multi-machine posture

Replicated (unified). Pause events ride the `chief-of-staff-record` store; the fold is order-independent (record HLC). The ask record is machine-local by design (machine-local-justification: physical-credential-locality — it is bound to the Telegram bot's polling machine, the only machine that receives the owner's callback for that message).

Mixed-version window (checked in `JournalSyncApplier`): an older build refuses the new event as `store-schema-rejected`, does not advance its pull cursor for that peer's Chief of Staff stream, and re-pulls and accepts it once it updates (unless the sender rotated the entry out first). Until then that older machine's view of Chief of Staff records from that peer is frozen. This is accepted, not blocked: the owner's decision outranks a temporary freeze on a machine that auto-updates; the ask response names any machine reported older so the agent can say so; and the execution fence stops a stale holder's action on an updated ownership machine. To keep this from recurring, **this build's validator stops rejecting unknown lifecycle events**: an event value it does not know (lower-case words joined by '-', within the store's usual 200-character short-field bound) with any short `by` is accepted and stored, and the fold ignores it. So every later addition, and a rollback from this build (§6), no longer stalls a stream. Such events are never silent: `GET /chief-of-staff` reports `unknownLifecycleEvents` (count per event name), so an older machine skipping a newer machine's events is visible (maintainer approval condition). It is not lossless: the store keeps only fields it knows, so a later event that needs new fields must be readable from the fields kept, or ship its reader first.

## Decision points touched

| Decision point | Classification | Basis |
|---|---|---|
| Ask floor (may the agent ask the owner at all) | invariant; basis: external-constraint; evidence: the constitution's Attributed Statements Trace to Their Source — a "you wrote" shown to the owner must be their own logged words, which is a field fact of the record (hard-invariant validation), not a judgement | exact logged fields (`authorship`, `telegramUserId`, `provenance`, `forwarded`, conversation id) and normalised containment; it only gates whether the owner is asked, never the pause itself |
| A plain pause is carried out before a stop is judged (§3.2b) | invariant; basis: enumerable-domain; evidence: a closed list of words, exact conversation names, the owner's id and the logged row | what is not plain is never decided here: it goes to the model judge, to the session, or to the button |
| Their written word is enough (§3.2a) | invariant; basis: enumerable-domain; evidence: a closed list of words, their id or signed comment, and the time order of their own messages; the session has judged the meaning before it calls, this only guards the call, and every doubt goes to the tap | their own words are the authority |
| Pause / resume by tap | invariant; basis: external-constraint; evidence: Telegram's callback `from.id` equals the verified owner (the proof the existing Unpark / Confirm-done buttons and lease renewal use), on the exact message of a server-written ask | the owner's tap is the authority |
| Fold: newest owner decision wins | invariant; basis: enumerable-domain; evidence: two event values ordered by record HLC, as every lifecycle event in this store | order-independent merge |
| Loop skip, execution fence, no respawn | invariant; basis: irreversible-consequence; evidence: a restart, redirect or respawn of work the owner paused acts against the owner's recorded decision and cannot be taken back once it runs | the owner's record is the authority; nothing to judge |
| Field bounds (`quote` ≤ 4096; `who`/`messageRef` ≤ 2000; unknown event names within the store's 200-character short-field bound) | invariant; basis: external-constraint; evidence: Telegram's 4096-character message limit (a whole owner message always fits); the other two are server-produced values and the store's existing short-field bound, not new numbers | no caller input reaches `who`/`messageRef` |


## Frontloaded Decisions

1. The owner decides by a Telegram tap or by their own clear written word (§3.2a, since 25 December 2026); no PIN path. The session reads the meaning; the server only decides whether the button can be skipped.
2. The ask requires a cited owner message (any conversation) and shows and records the owner's whole message; at most one open ask per project, whichever action (a new one replaces the old).
3. Outcome `pinned-copy`, `UNRESOLVED` and app-sent rows without a `human` verdict are refused for the ask. Non-Telegram agents get no ask path in this change (the Chief of Staff's buttons are Telegram-only today); `not-callback-machine` says to call it on the awake machine.
4. Mixed-version machines are warned about, not blocked; the validator becomes tolerant of unknown lifecycle events.
5. The ask route does not enforce quiet hours; the agent's own no-requests-at-night rule applies.
6. A pause is per conversation; it survives a binding edit and a close / reopen.
7. A pause does not kill a running session; it stops the Chief of Staff from starting, restarting, redirecting or respawning it.
8. Rollback is the `chiefOfStaff.ownerPause.asks` switch (pausing and closing only), never a revert.
9. Unpark and confirm-done remain allowed on a paused project.
10. Who approves this spec: echo-chief-of-staff as maintainer (not a constitution change).

## Open questions

*(none)*

## Maturation plan

- **test-agent-live:** the live-user-channel proof in §5: a throwaway agent with its own bot and demo group, where a user-role session asks, taps Pause and Resume as the throwaway's owner, and a non-owner's tap is refused.
- **dev-agent-live:** live on the development agent (Echo) from the release that carries it, where the Chief of Staff already runs. First use: the Instar 2.0 pause from Justin's 13 November message, asked and tapped; then `GET /chief-of-staff` shows `pausedBy` and no check-event is written for that project while paused.
- **fleet:** follows `chiefOfStaff.enabled`, which is development-agent-gated today; the owner pause ships wherever the Chief of Staff runs, with no separate gate, because a Chief of Staff that cannot be paused by its owner is the defect.
- **graduation criterion:** on Echo, at least one real owner pause tapped and held for a full check cadence with zero check-events, restarts or redirects for that project, and one resume that brings the next check back. A zero count is not a pass.
- **dark-window:** none — live on release. If the criterion is not met within 14 days of the release, the reason and a new date are recorded on the Chief of Staff's own project for this work.
- **ladder:** not applicable: it rides the Chief of Staff gate (chiefOfStaff.enabled)

## 5. Tests

- Unit: store validation (owner-pause with `by: chief-of-staff` refused; missing/oversized fields refused; unknown event names accepted and ignored by the fold; old events unchanged); fold (pause → pausedBy; resume → null; newest HLC wins regardless of arrival order; survives a re-bind); `planDue` skips paused; `derivedNeeds` and the note drop a paused project and list it in the paused line; `actionGate.paused` → `owner-paused` inside the lock; `ownerTap` with `cos:p:` / `cos:r:`: matching ask writes the verified owner text and marker and deletes the ask, mismatched message id or chat ignored, unknown nonce ignored, redelivered callback ignored, a crash between write and ask-delete followed by a resume and a replayed pause callback does not re-pause (askId dedupe in the tap and the fold), `asks` switch off → pause asks 503 `asks-off`, resume asks still work and existing pauses still hold, a new ask of either action replaces the project's open ask and a recorded decision clears them, the ask is deleted and "Done." answered only after the write is durable, resume while locally unpaused still records; an owner message too long for one ask is sent whole first and the ask points to it; a tap whose re-check finds the message edited or no longer the owner's writes nothing and keeps the ask, while an unavailable resolver still records; an old ask's tap that finishes after a replacement ask was sent is ignored; source floor refusals (malformed, non-telegram, not-found, not-human, agent-authored, forwarded, other sender incl. same-first-name member, numeric uid matches, no project) and the success path writes one ask and sends one button message showing the whole owner message; reader accepts a 4096-char quote; `chiefOfStaffNeedRows` skips paused; the PIN tap route refuses `action: pause`.
- Written word (`tests/unit/cos-owner-word.test.ts`): clear words decide at once for all four acts; seventeen unclear sentences, a later word, unreadable later words, another conversation and an older word each send the button; two calls at once and a repeat after an undo; a reason with a second sentence; a comment that names project and act closes, and nine that do not send the button; the shortened copy of an older machine.
- A plain pause (`tests/unit/cos-owner-word.test.ts`, `tests/integration/telegram-forward-sentinel-intercept.test.ts`, `tests/e2e/owner-pause-by-message-lifecycle.test.ts`): orders read and not read; another conversation; several fits; an untracked name; not logged, forwarded; later words in both conversations; a repeat; a session on another machine; "pause work here" and a close reused for another project; too late; a mention with a judged stop.
- Integration: the ask route refuses on a non-callback machine (503 naming the poller); the ask to the owner's private chat records that chat's id and the tap matches it; a refused journal write keeps the ask and does not answer "Done."; the ask route through HTTP (422 sends nothing; success sends one message with the `cos:p:` button and returns the older-machine warning list); a simulated owner tap on that message pauses and `GET /chief-of-staff` shows `pausedBy`; a non-owner tap is refused by the adapter.
- E2E: the ask route is alive (not 404/503) on the production init path.
- Live-user-channel proof (Telegram; the Chief of Staff buttons exist only on Telegram, so Slack is n/a): on a throwaway agent with its own bot and demo group, a user-role session asks, taps Pause as the throwaway's owner, sees the project paused in `GET /chief-of-staff` and the Projects read, taps Resume, and a non-owner account's tap is refused; plus the Studio check: the ask for 102965 is refused for a forged and an agent-authored marker and accepted for Justin's message.

## 6. Rollback

Pausing and closing are switchable: `chiefOfStaff.ownerPause.asks` (default on). Rollback is turning it off in config, not a code revert: the ask route then refuses `action: pause` and `action: close` with 503 `asks-off`, while resume and reopen, taps, the fold, the loop skip and the fences keep working, so existing pauses hold and the owner can still resume any of them. A plain revert is not a rollback path, because older builds reject the pause events (stalling their Chief of Staff stream) and every paused project would silently restart against the owner's decision; a defect in the fold or fences is fixed forward.

## Related work

```related-work-json
{
  "observedAt": "2026-12-26T10:15:00Z",
  "paths": [
    "src/core/ChiefOfStaffLoop.ts",
    "src/core/ChiefOfStaffStore.ts",
    "src/core/cosOwnerPauseSource.ts",
    "src/core/cosOwnerWord.ts",
    "src/core/ownerOrderBeforeStop.ts",
    "src/commands/server.ts",
    "src/server/routes.ts"
  ],
  "keywords": [
    "owner pause",
    "chief of staff",
    "written word",
    "close a project",
    "emergency stop",
    "maybe stop"
  ],
  "semanticScope": "How the owner's decision to pause, resume, close or reopen a tracked project is recorded, and when their own written words are enough.",
  "mergedLookbackHours": 1200,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on the development agent, searched for the Chief of Staff and for pausing.",
      "locator": "evidence:get-projects-20261226",
      "matchCount": 2,
      "matches": [
        {
          "ref": "project:chief-of-staff",
          "decision": "reuse",
          "reason": "The owning project; this change adds to its owner decision record."
        },
        {
          "ref": "project:project-momentum",
          "decision": "set-aside",
          "reason": "Reads the pause so that a paused project gets no wake; it reads the same view and needs no change."
        }
      ]
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "git grep for owner-pause, ownerPause and the emergency stop under docs/specs at the base commit; the matches were read.",
      "locator": "repo:docs/specs",
      "matchCount": 8,
      "matches": [
        {
          "ref": "docs/specs/emergency-stop-forward-path-wiring.md",
          "decision": "reuse",
          "reason": "Both Telegram roads decide a stop the same way; the pause is read in the same place on both."
        },
        {
          "ref": "docs/specs/emergency-stop-model-intent.md",
          "decision": "reuse",
          "reason": "The judge of stops stays as it is; it is only not asked about a plain pause of a project."
        },
        {
          "ref": "docs/specs/cos-owner-decision-delivery.md",
          "decision": "reuse",
          "reason": "Its rule that a marker's date must be the date of the message stays the first check for a written word too."
        },
        {
          "ref": "docs/specs/work-door-project-rows.md",
          "decision": "set-aside",
          "reason": "Buttons on the project rows for the same record; another way in, no other meaning."
        },
        {
          "ref": "docs/specs/cos-measured-done-items.md",
          "decision": "set-aside",
          "reason": "Decides when a finished item is proven; a close by the owner's word never claims that something is done."
        },
        {
          "ref": "docs/specs/project-momentum-registry-additions.md",
          "decision": "set-aside",
          "reason": "Uses the pause as a fact and does not write it."
        },
        {
          "ref": "docs/specs/project-momentum-s10-continuation.md",
          "decision": "set-aside",
          "reason": "Uses the pause as a fact and does not write it."
        },
        {
          "ref": "docs/specs/quota-pacing-project-priority.md",
          "decision": "set-aside",
          "reason": "Orders work by project; a paused project is left out as before."
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "All open pull requests with their changed files, read with the command line tool.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 1,
      "matches": [
        {
          "ref": "PR 5295",
          "decision": "set-aside",
          "reason": "Changes other parts of the same routes file; no shared lines."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "evidence": "Search for the words chief of staff among finished pull requests, and git log of the three Chief of Staff files.",
      "limit": "The search returned its first thirty results; older ones were not looked at.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matchCount": 4,
      "matches": [
        {
          "ref": "PR 5235",
          "decision": "reuse",
          "reason": "A question waits until the agents have done their part; an ask from this route keeps that rule."
        },
        {
          "ref": "PR 5184",
          "decision": "set-aside",
          "reason": "The wording of a project card; the record behind it is the same."
        },
        {
          "ref": "PR 5114",
          "decision": "set-aside",
          "reason": "An answer of Not yet on a project card; not a pause and not a close."
        },
        {
          "ref": "PR 4094",
          "decision": "reuse",
          "reason": "An unknown record name is stored and ignored; the new record names rely on it."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "The same GET /projects read; no other registered project names the owner's pause.",
      "locator": "evidence:get-projects-20261226",
      "matchCount": 0,
      "matches": []
    }
  }
}
```
