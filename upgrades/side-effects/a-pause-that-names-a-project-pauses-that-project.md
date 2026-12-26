# A pause that names a project pauses that project, and not the conversation it was written in: side effects

**Change class:** correction — corrects: observed: on 26 December 2026, in the code, a pause that names another project was judged as a stop of the conversation it stands in — surface: POST /internal/telegram-forward and the direct Telegram road

Tier 1. Runtime file: src/core/cosOwnerWord.ts, src/core/ChiefOfStaffLoop.ts, src/core/ownerOrderBeforeStop.ts, src/commands/server.ts, src/server/routes.ts. Test file: tests/unit/cos-owner-word.test.ts, tests/unit/keyword-intent-decision-ratchet.test.ts, tests/integration/telegram-forward-sentinel-intercept.test.ts, tests/integration/operator-channel-sacred-wiring.test.ts, tests/e2e/owner-pause-by-message-lifecycle.test.ts.

- **Harm removed.** A message of the owner with "pause" or "stop" in it goes to the judge of stops, and that judge knows one act: end the session of the conversation the message stands in. So an order to pause project X, written in the conversation of project Y, could end the work on Y, while X ran on and was not entered as paused. Found on 26 December 2026 in the code of both Telegram roads.
- **Smallest change.** Before a stop is judged, the server reads whether the message is a plain pause that names exactly one tracked project. If so, that project is entered as paused at once and its session ends; the conversation the owner wrote in goes on. If the name fits several projects or none, nothing is ended and the message reaches the session at once as a possible stop. If another project is only mentioned, a judged stop interrupts and ends nothing.
- **Left out on purpose.** Exact stops such as "stop" or "stop everything"; the judge of stops itself; a bare "pause"; closing, resuming and reopening, which still go through the session or a button; who counts as the owner; the switch for pause asks, which turns this off too.
- **Over-block and under-block.** Over-block: a real emergency that mentions another project no longer ends the session by the judge's yes; it is interrupted and gets the message at once. The exact words "stop" and "stop everything" still end it. Under-block: a pause in words the reader does not know is judged as before; a part of a name, or a name of one common word, needs the word "project" beside it; without it the message is judged as before. The name in short form after "pause", with nothing else in the message, counts as a mention: a judged stop then only interrupts.
- **Failure.** If the source check, the record or the names cannot be read, or it takes longer than two seconds, nothing is entered. An order for a project of another conversation is then a possible stop; one for the project of this conversation is judged as before. If the session of the paused project cannot be ended, the owner reads that in the line.
- **Does the server wait?** At most two seconds, and only for a message that is a plain pause. After that nothing new is entered, and the message is handled as a possible stop or judged as before. Every other message waits for nothing new.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that receives Telegram reads the message and writes the pause into the shared record, so every machine sees it. It can end only a session on the same machine. If the project works on another one, the owner is told in the same line that this session goes on until it ends.
- **External surfaces.** Telegram: one line where the owner wrote and one in the conversation of the project. The Projects page and the Chief of Staff read the pause like every other one.
- **Rollback.** Turn off chiefOfStaff.ownerPause.asks, or revert the commit. Pauses already entered stay and can be resumed.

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

## Framework generality

The same for every engine: the server reads the message before any session sees it, and ends a session the way a stop does.
