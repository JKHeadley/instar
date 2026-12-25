When the online backup of an agent stops, nobody hears of it: a failed push returns the same value as "nothing to do". On 24 December one agent's own online backup did not run, and it was found by hand.
The server now looks once an hour at what arrived; when the last copy is older than 24 hours it writes one message to the owner's main conversation, and one more when it works again.
Left out: a retry, a repair, a setting, and an alarm for a commit that itself fails.

# The owner is told once when the online backup has stopped

**Change class:** capability — ladder: not applicable: no switch, at most two messages for each stopped backup, and it only speaks where a backup is set up (on 24 December an agent's online backup did not run and nobody was told)

## Summary of the change

Tier 1. One new module, `src/monitoring/OnlineBackupWatch.ts`, and one hourly timer in `src/commands/server.ts`. It reads `.instar/state/online-backup.json` if a backup of the agent's own keeps that file; without it, it asks git for commits of the agent's state that are on no remote. It follows the page "Backup status", which shows the same problem to somebody who looks.

## Decision-point inventory

One: is the online copy more than 24 hours behind? Yes, no, or cannot tell. On "cannot tell" nothing is said and nothing is taken back.

## 1. Over-block

It blocks nothing. A false alarm is possible in one case: the state is pushed by hand to a place this folder does not know as a remote. When a remote is connected to an agent with older commits and the first copy has not gone out within two looks, the message comes too; it is true then, only its "since" names the age of the oldest unsent state.

## 1b. Simplest robust route

A look at the last push was the first idea; it reports every agent that has nothing new. A flag in every place that pushes was the second; there are several, and a new one would be forgotten. Git knows which commits no remote has, and answers locally.

## 2. Under-block

Not reported: a commit that itself fails, so that the files are never committed; an agent without a remote, which the status page names; an agent without Telegram; a copy that arrived but cannot be read back.

## 3. Level-of-abstraction fit

The module decides, the server gives it the conversation and the delivery. The git question goes through the existing safe reader and does not hold the server.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md this is a signal. It changes no setting and stops no work.

## 4b. Judgment-point check

No model judges here. The limit is one fixed number.

## 5. Interactions

Automatic messages are kept in the quiet feed by default, so this one carries the class for lost data, as the disk warning carries its own. The delivery gate limits that class as before. The reviewed list of messages that reach a person names it with its reason.

## 6. External surfaces

Two messages in the owner's main conversation at most for each failure. One small file, `.instar/state/online-backup-notice.json`, exists while the owner has been told and it does not work yet.

## 6b. Operator-surface quality

"My online backup has not worked since Tuesday, December 23 at 2:05 PM. The data is still on this computer; only the online copy is old. There is nothing you need to do. I will write here when it works again." Then: "My online backup works again."

## 6c. Delight the user

They hear of a lost backup before they need it, and without a task.

## 7. Multi-machine posture

Each machine looks for itself, and only the one that speaks for the agent writes. What the owner was told is remembered on that machine: if another one takes over in between, "works again" is not written, and a backup that is still down can be told a second time.

## 8. Rollback cost

A revert. The small file that may be left over is read by nothing else.

## Self-action

One timer, once an hour. It writes one message for each failure and then stays silent until the backup works. A message that could not be delivered is tried again an hour later. If the note about the message cannot be written, for example on a full disk, the running server still remembers it; only a restart can then send it once more.

## Related work

The page that shows the backup status is the first part.

## Seen before

A failed push has been silent since the first version of the git backup.

## Class-Closure Declaration

unbounded-self-action, closure: guard, by `tests/unit/online-backup-watch.test.ts` ("tells once after two looks, stays silent, and tells once when it works again"). Steady-state bound: the timer has a fixed rhythm, the message is bound to one remembered state, and a case checks that five more looks send nothing.

## Tests

Unit, with real repositories, a real remote and the real delivery gate: told once and once again, the limit of 24 hours, a computer that was off, a restart, a message that failed, a note that cannot be written, a machine that does not speak, an unreadable file, nothing new for ten days, unsent work outside the agent's state, the three cases without a backup, and a source checkout. The start of the real server runs in the focused list. No integration case is added, because no route changes.

## Constitution check

One run at 19:30 Pacific on 24 December on the side-effects record and the patch, by the session for constitutional alignment, 112 standards, five advisory findings, answered here.

- **"No Unbounded Loops" and "Capacity Safety — No Unbounded Self-Action":** a message that cannot be delivered is tried again once an hour, without a growing pause. One attempt an hour is the ceiling, it is one short text, and it ends when the message is delivered or the backup works. A growing pause would only make the owner hear of a lost backup later. A delivered message is never repeated by the running server.
- **"An Instar Agent Is Always a Multi-Machine Entity":** the note that the owner was told stays on the machine that wrote it, because the arrival of copies is also seen per machine. If another machine speaks in between, "works again" is not written, or a backup that is still down is told a second time. That is one message too many or too few at a takeover, and the record says so.
- **"Judgment Within Floors":** the 24 hours were chosen by the session that leads this work; the built-in backup and the agent's own copy run every hour, so 24 hours is a full day of missed copies and not one short fault. Two looks an hour apart give one hourly copy the time to arrive after a start. No model could decide this better than a fixed number.
- **"Live-User-Channel Proof Before Done":** the cases use the real delivery gate and real repositories, but no real conversation. The change is therefore not called done with its landing: after the install, a test agent with a stopped backup has to show both messages in its own test conversation.

## Second-pass review

**Reviewer:** Echo's session for operations, not the author, 19:29 on 24 December. It passed the code: the start of the server cannot be stopped by the new block, the git question does not hold the server, and no agent with a working backup was found that would be reported. It named one more case: an owner connects a remote to an agent with older commits, and the first copy has not gone out yet. Echo's session for constitutional alignment read it as well and asked what happens when the note cannot be written; a case answers that.
