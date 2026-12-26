- **Harm:** a stop was kept in a file, but only the start by a message asked that file. Everything else that starts work by itself asked the memory of the running server. After a restart of the server that memory is empty, so an overdue order, the Chief of Staff, the restart of a died session, the watch for a run without a session and the revival queue could start the stopped conversation again. Read on 26 December 2026 in the code, not seen in use.
- **Smallest change:** the one shared question now asks the saved stops too, so every caller has the same answer. This holds for Telegram conversations; for the app and Slack the memory answers alone, as before. A later message of the person lifts the stop, as before. For the Chief of Staff a resume or a reopening by the owner lifts it as well. Beside it, the route that ends one run recorded a stop of everything when its key was no number, for example the key of a Slack thread; it no longer does.
- **Left out on purpose:** what counts as a stop and who may give one; the start by a message; the file and its form; stops that name everything; the time limit after which old stops are dropped; every switch.

# Side-Effects Review — Group: a stop given in Telegram still counts after the server was restarted

**Version / slug:** `group-a-stop-still-counts-after-the-server-was-restarted`

**Change class:** correction — corrects: observed: on 26 December 2026, in the code, the shared question about a stop asked only the memory of the running server, so a restart forgot every stop — surface: POST /autonomous/sessions/:topic/stop and every start the server makes by itself

## Summary of the change

savedStopHolds says whether a saved stop is newer than a given time and not lifted by a later message of the person. The shared question in server.ts asks it after the stops in memory. ownerGoOnTime gives the time of a resume or reopening that is the owner's newest decision; the Chief of Staff's question starts from it. The route that ends one run records a stop only for the number of a conversation. Tier 2, the middle review level: it decides whether the server may start work by itself.

## Composition

The single member is upgrades/side-effects/a-stop-still-counts-after-the-server-was-restarted.md, with its plain record upgrades/side-effects/a-stop-still-counts-after-the-server-was-restarted.eli16.md and its release fragment upgrades/next/a-stop-still-counts-after-the-server-was-restarted.md.

## Decision-point inventory

One. The shared question holds a start back; it did so before, now also after a restart. It rests on a stop a person gave and on nothing guessed.

## 1. Over-block

After a stop, an overdue order of that conversation waits until the person writes there. This is meant: it is what the stop asked for, and before a restart it was already so.

## 2. Under-block

A saved stop does not count for an app or Slack conversation, because the record that would lift it is not read here; the memory answers for it, as before. A resume given from another conversation lifts the stop for the Chief of Staff only, which brings the session back; an overdue order from before the stop does not start by itself. A stop is known on the machine that received it only. The watchdog that ends a run over its time records a stop too when it is switched on; a message of the person lifts that one as well. A stop that could not be written, for example with a full disk, counts as a stop of everything once writing works again; that is on purpose and older than this change.

## 3. Level-of-abstraction fit

Simplest sound route: the one shared question that all these callers already ask, so none of them can be forgotten.

## Framework generality

The same for every engine: the server answers the question whether a person stopped a conversation, before any session is started.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The start by a message uses the same rule as before. The marks of a run stop and of stops in memory are still asked first. Two waiting changes, S1376 and S1377, build on this question; S1376 may be installed only together with this change or after it, because of the repaired route.

## 6. External surfaces

None of its own. A stopped Telegram conversation stays quiet after a restart. An unreadable record appears once in the list of reduced functions.

## 7. Multi-machine posture

A stop is saved on the machine that received it, and is asked there. A conversation that moves to another machine does not take its saved stop along; that is as before. The resume of a project by the owner is read from the record all machines share.

## 8. Rollback cost

Revert the commit. The saved file keeps its form, so nothing has to be converted.

## Conclusion

A stop a person gave in Telegram outlives a restart of the server, for everything that starts work. No live case is counted: the fault was read in the code. After the installation the saved record is read once after the next restart, and a stopped Telegram conversation must have no new start before the person writes there.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer. A stop ends with the next message of the person, or by the existing age limit of the record.

## Evidence pointers

tests/e2e/saved-stop-after-restart.test.ts. No live case is counted: the fault was read in the code. After the installation the saved record is read once after the next restart, and a stopped Telegram conversation must have no new start before the person writes there.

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

## Second-pass review

**Reviewer:** echo-ladder-operations for the code, echo-jev for the meaning; none of them the author
**Verdict:** PASS on the code

- Read on 26 December 2026. Both PASS, on the code and on the meaning, stand on head 1618fba6.
- Stopping one run under a negative number, which stands for an app or Slack conversation, would have recorded nothing. Every whole number except 0 is recorded again.
- A saved stop of such a conversation could not have been lifted by a later message. It does not count there, and the paper names this limit.
- Before that, the author's own reader found that a closing followed by a goal saved again would have lifted a stop, and that a new local name made an old test prove nothing. Both are repaired.
