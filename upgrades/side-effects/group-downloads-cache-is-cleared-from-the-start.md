- **Harm:** read in the source on 26 December 2026: the automatic cleanup was off on every agent where nobody had switched it on. The npm download cache grew there without a limit. On 7 November 2026 it had reached 13 GiB on a computer whose disk was 95 percent full. One switch held four kinds together, so nobody could have the harmless part without the rest.
- **Smallest change:** the existing switch is on by default and stands for the two kinds that can always be fetched again. The two other kinds each get a switch of their own, off by default. An agent whose cleanup already runs gets both written as on by the update, so nothing changes for it.
- **Left out on purpose:** how each kind is cleared and when it is left alone; the limits; the pause between two runs; the cleanup somebody asks for, except that it now leaves old transcripts unless their switch is on; work copies, which have their own switch.

# Side-Effects Review — Group: a new agent clears the download cache from the start; build files and old transcripts have their own switch

**Version / slug:** `group-downloads-cache-is-cleared-from-the-start`

**Change class:** correction — corrects: observed: read in the source on 26 December 2026, the automatic cleanup was off for every agent where nobody had switched it on, so the npm download cache grew without a limit and the disk report could only offer to clear it — surface: monitoring.diskSteward.prune and the disk report

## Summary of the change

One default changed, two switches added, two update steps. Tier 1, the lightest of the review levels: it adds no code that removes anything, existing agents keep what they have, and it is undone by one setting.

## Composition

The single member is upgrades/side-effects/downloads-cache-is-cleared-from-the-start.md, with its plain record upgrades/side-effects/downloads-cache-is-cleared-from-the-start.eli16.md and its release fragment upgrades/next/downloads-cache-is-cleared-from-the-start.md.

## Decision-point inventory

One: is this kind cleared by itself? The npm cache and update leftovers when the cleanup is on; build files and transcripts only when their own switch is on as well.

## 1. Over-block

Nothing is blocked. An agent whose settings carry the earlier default stays off, although perhaps nobody chose it.

## 2. Under-block

The cleanup removes nothing that it could not remove before. New is only that it runs by itself on a new agent, for the two kinds that are fetched again.

## 3. Level-of-abstraction fit

Simplest sound route: the server knows the settings and tells the cleaning program which kinds to leave alone; the program itself reads no settings, as before.

## Framework generality

The change is in the server and its update. It is the same for sessions of claude-code, codex-cli, gemini-cli and every other framework.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

An update also removes the cached downloads of old releases with its own code; both can run, one after the other finds less. The cleaner of work copies has its own switch and is not touched.

## 6. External surfaces

Two new settings next to the existing one. The disk report no longer has to offer the clearing on a new agent, because it was done. The text for agents says which kinds are on and which have their own switch.

## 7. Multi-machine posture

Each machine clears its own disk by its own settings. Nothing is sent to another machine. A cleanup asked for from another machine clears what it cleared before.

## 8. Rollback cost

To switch it off, set monitoring.diskSteward.prune.enabled to false. To revert the change: first set that value to false wherever prune.oldTranscripts or prune.xcodeBuildFiles is false, then go back. The earlier program does not know the two switches and would clear all four kinds. A cleared cache fills again with what is needed.

## Conclusion

A new agent clears what can be fetched again without waiting for an answer, and leaves the rest alone until somebody wants it. How much space that frees is seen in the record of the first runs after the installation. The size of the npm cache on the day of the report was measured then: 13 GiB on 7 November 2026. Whether the cleanup is on without anybody doing something is a yes or no, and the source says no.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or loop is added. The existing look at the disk starts the cleanup at most once in the usual pause.

## Evidence pointers

tests/unit/diskSteward-ownSwitches.test.ts, tests/unit/PostUpdateMigrator-diskSteward.test.ts, tests/unit/lint-dev-agent-dark-gate.test.ts. The size of the npm cache on the day of the report was measured then: 13 GiB on 7 November 2026. Whether the cleanup is on without anybody doing something is a yes or no, and the source says no.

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

## Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole code on 26 December 2026.

**Verdict:** PASS on the code, after one round of repairs

1. The reader found that a new agent stayed off until its first update. Repaired: its first settings carry all three values.
2. The reader found that such an agent, once switched on by hand, would have been taken by the update for one that clears everything, transcripts too. Repaired with the same change, and with a case.
3. The keeper of the cleaner confirmed the split: what is fetched again is cleared from the start, build files and transcripts each on their own switch.
4. The way back was read with care: the earlier program does not know the two switches, so the record says what to set first.
