# A new agent clears the download cache from the start; build files and old transcripts have their own switch: side effects

**Change class:** correction — corrects: observed: read in the source on 26 December 2026, the automatic cleanup was off for every agent where nobody had switched it on, so the npm download cache grew without a limit and the disk report could only offer to clear it — surface: monitoring.diskSteward.prune and the disk report

Tier 1. Runtime file: src/config/ConfigDefaults.ts, src/core/PostUpdateMigrator.ts, src/core/devGatedFeatures.ts, src/data/feature-ladders.json, src/monitoring/diskSteward/pruneRunner.ts, src/monitoring/diskSteward/wiring.ts, src/monitoring/diskStewardMain.ts. Test file: tests/unit/diskSteward-ownSwitches.test.ts, tests/unit/PostUpdateMigrator-diskSteward.test.ts, tests/unit/lint-dev-agent-dark-gate.test.ts.

- **Harm removed.** Read in the source on 26 December 2026: the automatic cleanup was off on every agent where nobody had switched it on. The npm download cache grew there without a limit. On 7 November 2026 it had reached 13 GiB on a computer whose disk was 95 percent full. One switch held four kinds together, so nobody could have the harmless part without the rest.
- **Smallest change.** The existing switch is on by default and stands for the two kinds that can always be fetched again. The two other kinds each get a switch of their own, off by default. An agent whose cleanup already runs gets both written as on by the update, so nothing changes for it.
- **Left out on purpose.** How each kind is cleared and when it is left alone; the limits; the pause between two runs; the cleanup somebody asks for, except that it now leaves old transcripts unless their switch is on; work copies, which have their own switch.
- **Over-block and under-block.** Over-block: nothing is blocked. An agent with the earlier default written in its settings stays off although nobody chose it. Under-block: the existing checks before each removal are unchanged.
- **Failure.** If the settings cannot be read, both switches count as off and the two kinds are left alone. If clearing one kind fails, the others go on and the record says so, as before.
- **Does the server wait?** None. The cleanup runs in its own program at low priority, at most once in the usual pause, and stops when its time is over.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine clears its own disk by its own settings. Nothing is sent to another machine. A cleanup asked for from another machine clears what it cleared before.
- **External surfaces.** Two new settings next to the existing one. The disk report no longer has to offer the clearing on a new agent, because it was done. The text for agents says which kinds are on and which have their own switch.
- **Rollback.** To switch it off, set monitoring.diskSteward.prune.enabled to false. To revert the change: first set that value to false wherever prune.oldTranscripts or prune.xcodeBuildFiles is false, then go back. The earlier program does not know the two switches and would clear all four kinds. A cleared cache fills again with what is needed.
- LIVE: on with the installation.

## Seen before

- **Searched:** the switch and everything that reads it, the update steps, the program that clears, the design, the text for agents, the list of features that are still on trial, and open pull requests.
- **Found:** one switch held four kinds: the npm cache, leftovers of interrupted updates, Xcode build files and the oldest superseded transcripts. The first two are fetched again when needed. Build files cost a slow build. Transcripts do not come back.
- **Found in the text for agents:** it said that cleanup is off by default. It is corrected for new agents, and once in files that carry the sentence unchanged.
- **Reused:** the program that clears, its checks and its record. No new cleaner, no timer, no message.
- **Honest limits:** an agent that carries a written "false" stays off, also when this is only the earlier default, because the file does not show whether a person chose it. The clearing of old transcripts has never yet had anything to clear in our own record, because the limit of 2 GiB was not reached; where it was on it stays on, as unproven as before. With the switch for Xcode off, the disk notice no longer names the size of the build files; whoever wants to know it asks for a plan, which looks at every kind.
- **Found by the reader and repaired:** a new agent would have stayed off until its first update, and if somebody had switched it on by hand, that update would have taken it for an agent that clears everything and switched the transcripts on. A new agent now has all three values in its first settings.

## Constitution check

One completed run, 113 standards, five possible points, all answered.

- **Old transcripts can still be deleted?** Only where that already happens today, or where somebody switches it on. Before this change one switch stood for all kinds; now this kind is off for every new agent. The change therefore lowers the number of agents that ever delete one. Taking it away from an agent that has it today would be a different decision, about a rule this change did not make
- **Is one cleanup in the usual pause a limit without a reason?** It is older than this change and stays. It only holds back the run nobody asked for; whoever asks for a cleanup gets one at once
- **Is the way back complete?** The check was right. The record named only the transcripts. It now says: set the main switch to off wherever either of the two switches is off, then go back. The design still names the transcripts alone, the one kind that does not come back
- **Does a switch prove that space is freed?** No, and the last sentence said too much. It is corrected. What the first runs really free is read in the record of the cleaner after the installation
- **Whose transcripts are these?** They belong to the conversations of the agent on that machine, whoever took part. The change gives nobody a new right to remove them; it only makes the default "keep"

## Framework generality

The change is in the server and its update. It is the same for sessions of claude-code, codex-cli, gemini-cli and every other framework.
