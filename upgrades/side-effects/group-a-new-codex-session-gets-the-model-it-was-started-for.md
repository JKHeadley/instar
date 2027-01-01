# Side-Effects Review — A new Codex session gets the model it was started for

**Version / slug:** `group-a-new-codex-session-gets-the-model-it-was-started-for`

**Change class:** correction — corrects: observed: after a pause of the server, new Codex sessions started on an older model than the one asked for, although the installed program runs the newer one — surface: the model of a new Codex session

## Three questions

1. **Harm removed, and how often:** before a start the server asks the Codex program for its version, because an old program cannot run the newest models. The question has two seconds. When the server itself stood still meanwhile, the answer lay there unread, the time was called over, and the version counted as unknown. The session then got an older model. Seen in use; the log also named a wrong model where none was wrong.
2. **Smallest change:** an answer that has arrived is read before the time is called over. If a look fails, the last answer of the same program file stays. A session start asks once more before it takes an older model.
3. **Left out on purpose:** the two seconds for the question stay as they are, and so does the choice of an older model for a program that is really older.

## What is known and what is inferred

- A program that never answers still ends the question. A session start then waits up to four and a half seconds, two looks of two and a quarter seconds each, and takes the older model. That holds also for a program that can run the newest models but needs longer than that to answer; before, it held for every answer after two seconds.
- The program file is recognised by its number on the disk, its size and its time. A small starter script that stays the same while the program behind it is replaced can keep the version of before until the next look that succeeds. After a failed look the server asks again once 60 seconds are over and somebody needs the version.
- If the very first look at a program fails, a topic shows the model that was asked for until the version is known. The start of a session decides with its own look.

## What changes

- **Reading late** (`src/core/codexCapabilities.ts`): when the two seconds are over, the server waits a quarter of a second more, so that an answer already there is read.
- **A failed look** (same file): it keeps the last version read from the same program file and asks again after 60 seconds. A replaced file is asked anew.
- **A session start** (same file): asks a second time when the first look brought nothing. Single questions to the model do not; they repeat with another model by themselves, as before.
- **The model of a topic** (`src/core/TopicProfileResolver.ts`): an unknown version no longer names an older model there. With no program at all it still does.

## 1. Over-block

None. Nothing is refused by this change.

## 2. Under-block

A starter script that stays the same, as named under the known limits.

## 3. Level-of-abstraction fit

The version is asked, kept and read in one file; the repair stands there. The topic only stops drawing a conclusion from an unknown version.

## 4. Signal vs authority compliance

No permission is touched. Which model a person or a topic asked for stays their choice; this change follows it more faithfully.

## 4b. Judgment-point check

None is added. Whether a program can run a model is a comparison of two version numbers. The limits: a quarter of a second is the time to read an answer that is already there, not time for the program; it has to be long enough for one round of the server and short enough not to be noticed at a start. Sixty seconds is the existing time after which an unknown version is asked again, now used for a kept version too. Measure for both: a test lets the server stand still past the two seconds while the answer is there, and a test moves the clock past 60 seconds and expects a new question.

## 5. Interactions

Single questions to the model use the same version. They keep the model that was asked for when the version is unknown, as before. The tests of this file already allow slow computers more time; that stays.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

The session you start runs on the model you chose.

## Self-action
unbounded-self-action: bounded. A session start asks for the version at most twice. Outside a session start, a failed look is repeated only when somebody needs the version again, 60 seconds later at the earliest. Questions at the same moment share one look. With a program that stays silent, each session start costs these two looks and then goes on with the older model. No session, message or notice is started by it.

## Simplest robust route
simplestRobustRoute: The change rests on the standard Verify the State, Not Its Symbol: a passed time limit was the symbol, the version of the program is the state. Required outcome: a new session gets the model it was asked for whenever the installed program can run it. Failure prevented: an older model after a pause of the server, with nothing wrong in the program. Guard: tests for a late answer, a failed first look, a failed later look, a replaced program, an older program and a program that never answers. When the version stays unknown, a session start takes the older model, which every supported program can run.

## 7. Multi-machine posture
machine-local BY DESIGN: Each computer asks the Codex program installed on it and keeps the answer in memory. Reason: the programs on two computers can have different versions, so an answer from another computer would be wrong here. Nothing is shared and nothing has to be brought into step.

## Team posture
Who may see: nobody new; the model of a session is shown where it was shown before. Who may act: the same people as before choose the model. Default: on with the installation. Shared: nothing; each computer asks its own program.

## 8. Rollback cost
Revert the commit. Nothing is stored on the disk. The version is kept in memory and asked anew after a restart of the server.

## Seen before

- **Searched:** the landed changes, orders and notes about the version of the Codex program and the model of a session
- **Nearest record:** the change that made the question for the version run beside the server instead of stopping it
- **Found:** it kept the two seconds and treated a missed answer like an unreadable program
- **Differs:** a missed answer is read late, and one failed look no longer erases what was known

## Constitution check

One run was completed on 31 December 2026, 21:04, with 113 standards checked. Five remarks:

- **Judgment Within Floors (two seconds, a quarter of a second, two looks):** kept, and named. The two seconds were there before and are not changed here. The program answers in a small part of that time; what was missed were answers already there. A program that can run the newest models and needs longer than two looks allow gets the older model. That now stands under the known limits.
- **Judgment Within Floors (60 seconds, ten minutes):** kept. Both times were there before. A replaced program file is noticed at the next look, whatever was kept.
- **Verify the State, Not Its Symbol:** kept and named. A starter script that stays the same can hide a replaced program. The kept version is used only after a failed look, and a look that succeeds ends it.
- **Framework-Agnostic, and Framework-Optimizing:** kept. The place in the shared file already decided about the older Codex models. It now decides less there: an unknown version changes nothing any more.
- **No Unbounded Loops:** kept, and the paper is more exact now. One session start asks at most twice and then goes on. Questions at the same moment share one look. Nothing repeats by itself.

No line of the program changed after the run.

## Second-pass review

**Reviewer:** Reader: Token Pacing, a session that did not write this change. PASS on the code, 30 December 2026, with one line asked for: the first look, which waits for the answer, also notes the program file before it asks. That line is in. Since then the change was moved to a newer main version; compared line by line, that line is the only difference.
