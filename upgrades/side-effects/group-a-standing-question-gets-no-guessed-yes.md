- **Harm:** a part of Instar could say yes to a permission question of Claude Code because two known sentences stood on the screen. Those words do not show what would be allowed. And nobody could read in the log how long a session stood at a question.
- **Smallest change:** the part that pressed yes for Claude Code is taken out. The watcher stays, and also writes when a menu is gone and after how many seconds. While a menu stands, the session record says so, and the next run of a job is told. Every automatic answer writes down the choices, the answer and why. The entry in the list for the owner is gone.
- **Left out on purpose:** an answer that judges each case. Twenty refused cases are read by 6 January to see whether the work reached its goal another way. Before Grok is switched on anywhere, a question about deleting or overwriting must not get a yes by itself; that condition stands in the file and in its document.

# Side-Effects Review — Group: claude Code gets no yes from the words on its screen, and a standing question is written down from start to end

**Version / slug:** `group-a-standing-question-gets-no-guessed-yes`

**Change class:** correction — corrects: observed: the watcher for open menus could press yes on a permission question of Claude Code because of two sentences on the screen, and wrote no line when a menu was gone, found on 28 December while its log was read — surface: running sessions, the instructions of every agent, and the next run of a job.

## Summary of the change

PermissionPromptAutoResolver loses the entry of claude-code and the way that confirmed the marked row with Enter. evaluate() is called for every readable screen of a running session, with null when no menu is seen, and returns what the session record should say; SessionManager saves it as openQuestion. A menu counts as gone after two looks without it. After a restart the open menus are read from the end of the log. JobScheduler adds a note for the next run when the ended session has openQuestion. The hook for permission questions appends one line for its no. The section in the instructions of existing agents is replaced once.

## Composition

The single member is upgrades/side-effects/a-standing-question-gets-no-guessed-yes.md, with its plain record upgrades/side-effects/a-standing-question-gets-no-guessed-yes.eli16.md and its release fragment upgrades/next/a-standing-question-gets-no-guessed-yes.md.

## Decision-point inventory

The watcher loses the right to say yes to Claude Code. For Grok and Antigravity its right is unchanged. No other check changes.

## 1. Over-block

Nothing is refused by this change. A question of Claude Code that the hook leaves undecided stays open until the program closes it.

## 2. Under-block

A menu that no pattern knows is not seen, as before. The menus of Grok belong to these in a running server; the table of known gaps now says so, it called them covered. For Grok and Antigravity "this one time" does not tell what the step does; that is why the condition stands before Grok is switched on.

## 3. Level-of-abstraction fit

Simplest sound route: the one loop that reads every running session, and the hook Claude Code asks.

## Framework generality

claude-code: no key any more. grok-build and antigravity-cli: still "yes, this one time", chosen by its label, nothing when the menu is unclear; in a running server the menus of grok-build do not reach that part yet, as before. codex-cli and gemini-cli: nothing is answered, as before. The watcher sees the menus whose shape the first check of the loop knows.

## 4. Signal and authority

The watcher may no longer answer Claude Code. For Grok and Antigravity nothing is added. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Messages wait while a menu is open; when it is gone they go in, and the log line shows how long that was. The standby notices stay quiet about such a question, as before.

## 6. External surfaces

Running sessions, the next run of a job, and the instructions of every agent.

## 7. Multi-machine posture

Each machine watches its own sessions and writes its own log, because the screen is on that machine. The note for the next run of a job goes the way of every handoff note: a run on another machine does not get it and starts as before this change. For a team: record and log name the session, the kind and the time, never a person, and nobody may read more than before.

## 8. Rollback cost

Revert the commit. The old text returns to the instructions of an agent only by hand; the lines in the log stay and harm nothing.

## Conclusion

No key goes to a question of Claude Code. Every standing question has a beginning and an end in the log, and an unattended job tells its next run. Without the change exactly 24 cases fail, each on its own check. The old watcher sends the key for this one time without writing why, still lists Claude Code among the menus that get an answer, and puts entries into the list for the owner. It cannot take a look without a menu, so no end of a question is written.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The record is cleared when the menu is gone. If the session ends first, the log line says so and the next run of the job is told.

## Evidence pointers

tests/integration/permission-prompt-resolver-wiring.test.ts (rewritten), tests/unit/permission-prompt-auto-resolver.test.ts (rewritten), and cases in permission-question-hook and the tests of the menus. One case that came with another change, "is quiet by default: agent-health lane, with the reason that names the session", is taken out: it read the entry in the list for the owner, and that entry no longer exists. Other cases check that nothing goes into that list any more. Without the change exactly 24 cases fail, each on its own check. The old watcher sends the key for this one time without writing why, still lists Claude Code among the menus that get an answer, and puts entries into the list for the owner. It cannot take a look without a menu, so no end of a question is written.

## Seen before

- **Searched:** every place that answers a permission question or reads the watcher, and the words of the owner about automatic answers.
- **Found:** the owner asked for automatic answers in the conversation about Grok on 16 August; the message is on record with us, its words stay private. So that part stays. His words do not name Antigravity: its same step was there before, and leaving it unchanged is our own choice.
- **Differs:** the hook for permission questions gives Claude Code a valid no. It came with an earlier change and now also writes its line.
- **Same line of work:** messages wait while a menu is open; that change came just before.

## Constitution check

The check was completed on this record on 28 December 2026, against 113 standards. The run named seven points.

- **The request of the owner stood here without a source, and was stretched to Antigravity.** Right, and changed: the message is on record with us and was about Grok. For Antigravity the record now says that keeping it is our own choice.
- **No word about a team, and none about another machine.** Right, both stand here now. The note for the next run of a job stays on the machine of the run, like every handoff note.
- **Two looks without a menu do not prove that it is gone.** Right as a limit, and written down now: the line can come too early. For Claude Code no key hangs on it.
- **"This one time" is chosen by its label.** True, and unchanged by this change. That is why a condition stands before Grok is switched on: a question about deleting or overwriting must not get a yes by itself.
- **A harmless step of Claude Code gets no yes either.** Intended. Two known sentences do not show whether a step is harmless. It does not wait for ever: the hook says no to a command it cannot read, and other questions stay with the program. Twenty refused cases are read by 6 January.
- **Messages wait while a menu is open.** Not part of this change; an earlier one brought it, with a word to the inside after some minutes.

**Simplest route.** Taking the key away is less code than teaching it to judge. What the screen cannot show, the watcher does not guess.

## Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** PASS on the code

- The first reading found that the end of a session could be lost: the record was written back whole after the watcher had waited. Now it is read again right before the write, and only this field is written, only while the session still runs. A case shows it.
- It found that two texts told the agent to reach the same aim another way after a no. Now they say: do not repeat the step, finish the rest, and say what the step was meant to do and on which exact target.
- It found that a question could stay in a record for ever, and that two kinds of log lines came at every look. Both are closed.
- Accepted: a session that did not come from a job has no recorded starter inside the house, so nobody is picked by guess. Its record says since when it stands.
- Grok keeps the yes for one time because the owner asked for it; Antigravity keeps it unchanged, as our own choice. The condition before Grok is switched on stands in the file.
