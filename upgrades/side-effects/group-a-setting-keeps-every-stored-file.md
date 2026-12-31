- **Harm:** the server clears stored files of the app conversations by itself: those a person removed, and those nothing has used for seven days. There was no way to pause only that. Whoever wanted to look at the store in peace had to switch off all files in the app.
- **Smallest change:** both places that delete a stored file ask one setting right before they do it. The health answer reads the same setting from the store itself, so it speaks of the running server and not of a line in a file.
- **Left out on purpose:** without the setting everything is cleared as before. Uploads that were broken off, temporary files and the working copies for sessions are cleared in both cases. Nothing changes for the person in the app.

# Side-Effects Review — Group: one setting keeps every stored file of the app conversations

**Version / slug:** `group-a-setting-keeps-every-stored-file`

**Change class:** capability — ladder: not applicable: one setting for a lasting choice that is off by default, no rollout switch, no model decides and nothing is sent

## Summary of the change

AppMediaStore asks keepStoredFiles before it deletes a removed file in applyReferences and an unused one in reclaimOrphans. healthCounts gives out the same value. The two places that build the service hand it the running configuration.

## Composition

The single member is upgrades/side-effects/a-setting-keeps-every-stored-file.md, with its plain record upgrades/side-effects/a-setting-keeps-every-stored-file.eli16.md and its release fragment upgrades/next/a-setting-keeps-every-stored-file.md.

## Decision-point inventory

Whether a stored file is deleted. The setting only ever holds a deletion back. It never causes one.

## 1. Over-block

While the setting is on, files that a person removed for good stay on the machine as well. That is what the setting is for. They are no longer shown in the conversation, and they go at the first pass of a start without it.

## 2. Under-block

The setting does not protect against somebody who deletes a file by hand on the disk, and not against a broken disk. It only holds back the server.

## 3. Level-of-abstraction fit

Simplest sound route: the two deletions are in the store itself, so the question stands there and no other way can go past it.

## Framework generality

The setting belongs to the file store of the server, so it is the same for claude-code, codex-cli, gemini-cli or another framework.

## 4. Signal and authority

It gives no new authority. The configuration of a machine can only be written by who may write it today. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The size limit of the store and the free space on the disk count as before. The file checks, the moves between the folders and the copying to other machines go on.

## 6. External surfaces

The file store of the app conversations on one machine, and the part about files in the health answer.

## 7. Multi-machine posture

The setting counts for the one machine whose configuration holds it. Another machine of the same agent clears its own store by its own setting, and each one says its own state. Each machine has its own copies and its own disk, so the agent sets it on every machine where files are to be kept.

## 8. Rollback cost

Reverting the commit brings back the clearing as before. An older version does not know the setting and does not keep the files, so the agent does not go back to one while the files are still wanted.

## Conclusion

Whoever wants to look through the store can now do so without anything disappearing meanwhile. To be looked at after the installation: the health answer of every machine that uses the setting must say true after the start.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is stored. The setting is one line in the configuration of a machine and is read when the server starts.

## Evidence pointers

tests/unit/app-media-store.test.ts, tests/e2e/mobile-native-media-alive.test.ts. To be looked at after the installation: the health answer of every machine that uses the setting must say true after the start.

## Seen before

- **Without the setting:** everything is as before. The health answer says false.
- **With the setting:** a file a person removes still leaves the conversation at once. Its stored copy stays on the machine.
- **A file nothing uses any more** stays as well, however old it is.
- **From the first moment:** a server that starts with the setting keeps everything in its very first pass, and so after every restart.
- **When it counts:** the setting is read when the server starts. A change of the file counts from the next start.
- **Switched off again:** after a start without it the next pass deletes everything that was due meanwhile. Whoever switches it off looks at the store first.
- **Limit:** the store grows while the setting is on. Its size limit and the free space on the disk still count, and new files are refused with the same words as before.
- **Limit:** right after a start the health answer can still lack the part about files. Missing does not mean on.
- **What the owner has to do:** nothing. The agent writes the setting and reads the health answer.

## Constitution check

One completed run on the record on 31 December 2026 at 11:39 Pacific, 113 standards, 7 possible points, all answered here:

- **Seven days without use (Judgment Within Floors):** the seven days stand in the program today and this change does not touch them. New is only that they can be put on hold, so that a person or an agent can look at the case before anything goes.
- **Somebody has to look before it is switched off (No Manual Work):** the agent writes the setting and looks through the store, not the person. A pause that nobody had to end on purpose would be no pause. The text says now who does it.
- **The owner writes a setting (The Person Decides; the Agent Does the Rest):** the sentence was wrong and is corrected. The person says that everything is to be kept, and the agent does the rest.
- **Off by default without a path to on (Maturation Path):** the setting is no ability that is being tried out. It holds back the removal a person has asked for. Switched on everywhere, files that people remove for good would stay for ever, so off is the right state for as long as nobody asks for more.
- **Each machine by itself (Always a Multi-Machine Entity):** right that it has to be set on each machine. Every machine keeps its own copies on its own disk, and one of them can be short of space. The text names this, and the health answer of each machine says its own state, so a machine without the setting can be seen.
- **Files that other people removed (An Instar Agent Always Serves a Team):** they leave the conversation at once and nobody is shown them. Only the copy on the machine waits. Who may write the configuration of a machine is unchanged, and the text for people says plainly that the copy stays.
- **No count of deletions held back (Observability):** the health answer already gives the size of the stored files, the size of those set aside and the number of unused ones. The growth can be read from them. A counter of its own would add nothing that anybody decides by.

## Second-pass review

**Reviewer:** Identity and Security Levels (code) and Claude Builder Four (tests), not the author

**Verdict:** CODE PASS on 31 December 2026, read on 5d9b69a8966e3867bd8ced74ac7ede88cab5d48b by both. After that only words changed, in two documents and one comment, in f3c78e976d861328ca5227cb4ef344e9b5ed8ed9.

1. The code reviewer looked at both places that delete a stored file. Both ask the setting, and the health answer reads the same value.
2. The health answer is a sample. Right after a start the part about files can be missing, and missing counts as unconfirmed. The change says so as a limit.
3. The first form did not say anywhere whether the setting is on in the running server. The yes or no in the health answer was added for that.
4. The test reviewer asked for a start with the setting already on, with both kinds of file due before that start, and for a last start without it. The case has all of that.
5. Both found one damaged word in the design document. It was put back before this head, and only the paragraph about the setting is new there.
6. The test reviewer found that the text called the setting live, while the server reads it when it starts. The words say so now.
7. This is a reading. The test runs are listed apart.
