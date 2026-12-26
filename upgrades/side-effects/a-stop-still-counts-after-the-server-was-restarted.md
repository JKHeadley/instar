# A stop given in Telegram still counts after the server was restarted: side effects

**Change class:** correction — corrects: observed: on 26 December 2026, in the code, the shared question about a stop asked only the memory of the running server, so a restart forgot every stop — surface: POST /autonomous/sessions/:topic/stop and every start the server makes by itself

Tier 1. Runtime file: src/messaging/wakeForMessage.ts, src/commands/server.ts, src/server/routes.ts, src/core/ChiefOfStaffStore.ts, src/core/ChiefOfStaffLoop.ts. Test file: tests/e2e/saved-stop-after-restart.test.ts.

- **Harm removed.** A stop was kept in a file, but only the start by a message asked that file. Everything else that starts work by itself asked the memory of the running server. After a restart of the server that memory is empty, so an overdue order, the Chief of Staff, the restart of a died session, the watch for a run without a session and the revival queue could start the stopped conversation again. Read on 26 December 2026 in the code, not seen in use.
- **Smallest change.** The one shared question now asks the saved stops too, so every caller has the same answer. This holds for Telegram conversations; for the app and Slack the memory answers alone, as before. A later message of the person lifts the stop, as before. For the Chief of Staff a resume or a reopening by the owner lifts it as well. Beside it, the route that ends one run recorded a stop of everything when its key was no number, for example the key of a Slack thread; it no longer does.
- **Left out on purpose.** What counts as a stop and who may give one; the start by a message; the file and its form; stops that name everything; the time limit after which old stops are dropped; every switch.
- **Over-block and under-block.** Over-block: a start that is right is held if the person stopped the conversation and then allowed it to go on in a way the server does not read as such, for example in the phone app only. Writing in the conversation lifts it. Under-block: work that began after the stop is not held, because the question is always asked for a time; and when the saved record cannot be read, only the memory answers.
- **Failure.** If the saved record or the logged messages cannot be read, the memory of the running server answers alone, as before this change, and the problem is reported once per server life.
- **Does the server wait?** No new wait. The question reads one small saved file and the logged messages of one conversation, as the start by a message does already.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A stop is saved on the machine that received it, and is asked there. A conversation that moves to another machine does not take its saved stop along; that is as before. The resume of a project by the owner is read from the record all machines share.
- **External surfaces.** None of its own. A stopped Telegram conversation stays quiet after a restart. An unreadable record appears once in the list of reduced functions.
- **Rollback.** Revert the commit. The saved file keeps its form, so nothing has to be converted.

## Seen before

- **Searched:** every place that records a stop, every caller of the shared question, the saved record and what lifts it, the owner's pause and resume, open pull requests and waiting changes.
- **Found:** the saved record (OperatorStopTimes, S1248) and the rule that a later message of the person lifts a stop exist, in the start by a message. The change moves that rule into one function and lets the shared question use it. No new store and no new switch.
- **Set aside:** a second store for stops, and asking the file separately in each of the callers. Also set aside: refusing every start when the file cannot be read; one bad file would then stop all work.
- **Differs:** docs/specs/reaper-open-work-revival-cmt2813.md names a stop that survives a restart as something it does not do. This change closes that gap for every caller; the text of that design describes its own state and stays.

## Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named five points; all are answered here.

- **Always a Multi-Machine Entity.** True and not new: a stop is saved where it is received, and a conversation that moves does not take it along. This change makes the machine that has the record use it after its own restart. A stop shared by all machines is a piece of its own and is named here as open, not as solved.
- **A Directive Holds Until Superseded or Done.** The age limit of the saved record comes from the change that built it and is not touched. Until today the same stop was forgotten with the next restart, so it now holds longer than before, never shorter.
- **Intelligence Infers, Keywords Only Guard.** That a later message of the person starts the conversation again is the rule already in force there: the message itself needs a session that reads it. The shared question now follows the same rule, so two parts of the server cannot give two answers. What the message means is judged by the session that reads it.
- **Channel Parity.** For Slack and app conversations a stop holds within one server life, as before. After a restart it does not count, because the later message that would lift it stands in another record; without that, a conversation could stay closed for weeks although the person wrote. Reading that record is a change of its own. What goes is the false record of a stop of everything.
- **Verify the State, Not Its Symbol.** An unreadable record is not taken as proof that nobody stopped anything: it is reported, and the memory answers, which is all the server had before this change. Refusing every start would let one broken file stop all work on the machine until somebody repairs it.

## Framework generality

The same for every engine: the server answers the question whether a person stopped a conversation, before any session is started.
