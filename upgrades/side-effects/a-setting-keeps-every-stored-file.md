# One setting keeps every stored file of the app conversations: side effects

**Change class:** capability — ladder: not applicable: one setting for a lasting choice that is off by default, no rollout switch, no model decides and nothing is sent

Tier 1. Runtime file: src/commands/server.ts, src/core/AppConversationService.ts, src/core/AppMediaStore.ts, src/core/types.ts, src/server/AgentServer.ts. Test file: tests/unit/app-media-store.test.ts, tests/e2e/mobile-native-media-alive.test.ts.

- **Harm removed.** The server clears stored files of the app conversations by itself: those a person removed, and those nothing has used for seven days. There was no way to pause only that. Whoever wanted to look at the store in peace had to switch off all files in the app.
- **Smallest change.** Both places that delete a stored file ask one setting right before they do it. The health answer reads the same setting from the store itself, so it speaks of the running server and not of a line in a file.
- **Left out on purpose.** Without the setting everything is cleared as before. Uploads that were broken off, temporary files and the working copies for sessions are cleared in both cases. Nothing changes for the person in the app.
- **Over-block and under-block.** Over-block and under-block: which files are kept and which are cleared.
- **Failure.** Only the clear value true switches it on. Anything else means: cleared as before. That is why the health answer says what really counts in the running server.
- **Does the server wait?** No waiting. One value is read before a deletion.
- **Layer and authority.** It gives no new authority. The configuration of a machine can only be written by who may write it today. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The setting counts for the one machine whose configuration holds it. Another machine of the same agent clears its own store by its own setting, and each one says its own state. Each machine has its own copies and its own disk, so the agent sets it on every machine where files are to be kept.
- **External surfaces.** The file store of the app conversations on one machine, and the part about files in the health answer.
- **Rollback.** Reverting the commit brings back the clearing as before. An older version does not know the setting and does not keep the files, so the agent does not go back to one while the files are still wanted.
- LIVE: on with the installation; the setting itself is off until the configuration of a machine holds it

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

## Framework generality

The setting belongs to the file store of the server, so it is the same for claude-code, codex-cli, gemini-cli or another framework.
