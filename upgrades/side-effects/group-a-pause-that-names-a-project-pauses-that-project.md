- **Harm:** a message of the owner with "pause" or "stop" in it goes to the judge of stops, and that judge knows one act: end the session of the conversation the message stands in. So an order to pause project X, written in the conversation of project Y, could end the work on Y, while X ran on and was not entered as paused. Found on 26 December 2026 in the code of both Telegram roads.
- **Smallest change:** before a stop is judged, the server reads whether the message is a plain pause that names exactly one tracked project. If so, that project is entered as paused at once and its session ends; the conversation the owner wrote in goes on. If the name fits several projects or none, nothing is ended and the message reaches the session at once as a possible stop. If another project is only mentioned, a judged stop interrupts and ends nothing.
- **Left out on purpose:** exact stops such as "stop" or "stop everything"; the judge of stops itself; a bare "pause"; closing, resuming and reopening, which still go through the session or a button; who counts as the owner; the switch for pause asks, which turns this off too.

# Side-Effects Review — Group: a pause that names a project pauses that project, and not the conversation it was written in

**Version / slug:** `group-a-pause-that-names-a-project-pauses-that-project`

**Change class:** correction — corrects: observed: on 26 December 2026, in the code, a pause that names another project was judged as a stop of the conversation it stands in — surface: POST /internal/telegram-forward and the direct Telegram road

## Summary of the change

readOwnerOrder finds a plain pause and whom it names, compared with all conversation names. ChiefOfStaffLoop.ownerOrder enters it through the existing route of the written word and ends the work of a project named from elsewhere. ownerOrderBeforeStop turns the result into the decision both Telegram roads act on. Tier 2, the middle review level: it changes what a message of the owner ends.

## Composition

The single member is upgrades/side-effects/a-pause-that-names-a-project-pauses-that-project.md, with its plain record upgrades/side-effects/a-pause-that-names-a-project-pauses-that-project.eli16.md and its release fragment upgrades/next/a-pause-that-names-a-project-pauses-that-project.md.

## Decision-point inventory

Two. A plain pause is carried out without the judge: a closed list of words, exact names, the owner's id and the logged row. A judged stop beside the name of another project interrupts instead of ending: it takes away an effect and adds none.

## 1. Over-block

A real emergency that mentions another project interrupts the session and does not end it. This is meant, and the exact word "stop" still ends it.

## 2. Under-block

A session of the paused project that runs on another machine is not ended; the line says so. A message from the phone app is judged as before, because the proof of the owner used here exists only for Telegram.

## 3. Level-of-abstraction fit

Simplest sound route: directly before the judge of stops, on both Telegram roads, after the owner is proved and exact stops are handled.

## Framework generality

The same for every engine: the server reads the message before any session sees it, and ends a session the way a stop does.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

S1352 delivers a possible stop; this change only returns that result. A pause carried out elsewhere is a decision, so no missing judgment interrupts the conversation that goes on. The judge of stops, the agent's own call for a pause and the buttons work as before.

## 6. External surfaces

Telegram: one line where the owner wrote and one in the conversation of the project. The Projects page and the Chief of Staff read the pause like every other one.

## 7. Multi-machine posture

The machine that receives Telegram reads the message and writes the pause into the shared record, so every machine sees it. It can end only a session on the same machine. If the project works on another one, the owner is told in the same line that this session goes on until it ends.

## 8. Rollback cost

Turn off chiefOfStaff.ownerPause.asks, or revert the commit. Pauses already entered stay and can be resumed.

## Conclusion

A pause reaches the project it names, and nothing is ended by guess. Trials with invented projects on 26 December 2026: thirteen situations through the entry, and sixty invented sentences of the stop judge, thirty of them real stops, none of which the reader took for a pause. After the installation the first plain pause can be checked in the project record and in the two lines the owner gets.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer that stays. A pause stands until the owner resumes it; each message counts once.

## Evidence pointers

tests/unit/cos-owner-word.test.ts, tests/unit/keyword-intent-decision-ratchet.test.ts, tests/integration/telegram-forward-sentinel-intercept.test.ts, tests/integration/operator-channel-sacred-wiring.test.ts, tests/e2e/owner-pause-by-message-lifecycle.test.ts. Trials with invented projects on 26 December 2026: thirteen situations through the entry, and sixty invented sentences of the stop judge, thirty of them real stops, none of which the reader took for a pause. After the installation the first plain pause can be checked in the project record and in the two lines the owner gets.

## Seen before

- **Searched:** both Telegram roads up to the judge of stops, the reader of the owner's written word, the entry of a pause with its source check, the steps of an emergency stop, every caller of these, open pull requests and waiting changes.
- **Found:** the entry, the source check, the rule that each message counts once and the reader of plain words exist (docs/specs/cos-owner-pause-record.md). The change asks them before the judge and adds the search for a name. The steps that end a session are those of an emergency stop. The way a possible stop is delivered comes from S1352, the change before this one.
- **Set aside:** a model that finds out which project is meant. It would add a second wait and a second doubt before every stop. Also set aside: telling the judge of stops about projects; it would still know only one act.
- **Differs:** a pause may now stand in another conversation, but only if its own words name this project and no other. Every other act from elsewhere is refused there as before.

## Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named seven points; all are answered here.

- **Intelligence Infers, Keywords Only Guard.** Words decide here only in one narrow form: every word of the sentence is known, and the name fits exactly one tracked project. That is the same kind of exact order as the stop words, which also act without a model. A quoting sentence has words the reader does not know ("he wrote", quotation of a longer text), and a forwarded or agent-written one is refused by the logged row. Everything that is not plain goes to the model judge or to the session.
- **Judgment Within Floors.** "Pause X and Y" is not lost. It is no plain order for one project, so the judge is asked, and at most the session gets the message at once and can enter both pauses with the call it already has.
- **Structure Decides Alone Only on an Exact Match.** This is the cost of the change, and the design names it. A judged stop beside the name of another project interrupts the session and puts the message in front of it; it no longer ends it. The other way round, the wrong session was ended. "Stop" and "stop everything" as whole messages still end the session without a judge.
- **Cross-Machine Coherence.** The pause itself reaches every machine, and no machine starts new work on the project. Only the running session on another machine goes on until it ends, and the owner reads that in the same line. Ending it from here is not part of this change.
- **Channel Parity.** The projects of the Chief of Staff are bound to Telegram conversations, and the source check needs the logged Telegram message. A message from the phone app is judged as before. Slack is unchanged.
- **Live-User-Channel Proof Before Done.** A live trial before the installation would pause a real project. One case therefore goes through a real server with the real adapter, its real log and the real source check. The first real pause is checked in the record and in both lines.
- **An Instar Agent Always Serves a Team.** The line where the owner wrote names only the project they named themselves there. The line in the conversation of the project says only that this project is paused, and quotes nothing from the other conversation.

## Second-pass review

**Reviewer:** echo-ladder-operations for the code, echo-jev for the meaning of the sentences, echo-jobs-projects-and-one-source-of-truth for the project record, echo-identity-and-security-levels for the stop path; none of them the author
**Verdict:** PASS on the code

- Read on 26 December 2026. All four PASS stand on head 7e4b552b.
- The first head read a denied stop and a complaint about a stop as a pause, and searched long texts too slowly for a project name. Both are repaired, with invented sentences as tests.
- One message that could pause two projects is no longer carried out for either; it goes the ordinary way.
- An order about the conversation's own project that cannot be entered is judged as before this change.
- A sentence that only names another conversation is a mention, not an order.
- The final head on slot A differs from the head read only in one comment: it gives the reason why a logged error there is no silent fallback, as the package check asked.
