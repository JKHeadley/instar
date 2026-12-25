- **Harm:** every starting session, and every session whose memory was shortened, asks the server what happened recently. The server then looks at every session folder on its only thread. On 24 December 2026 twelve such requests held one server for 1.0 to 5.2 seconds each, 25.9 seconds together. Its own log splits the time: the searches took 0 to 13 thousandths of a second, the look for recent activity took the rest. That agent has 879 session folders.
- **Smallest change:** before the answer is put together, the route looks at the same folders in a way that does not hold the server, 32 at a time, and takes the digests of the last day that are new into the index that exists. Then the answer is put together exactly as before, from folders the system has just seen.
- **Left out on purpose:** the two other routes that put together the same answer, which appear in no record of slow calls; a store without one folder per session; and the slow disk itself.

# Side-Effects Review — Group: a starting session no longer makes the server wait for the disk

**Version / slug:** `group-recent-activity-is-looked-up-in-the-background`

**Change class:** correction — corrects: observed: on 2026-12-24 twelve requests for the working memory of a starting session held an agent server for 1.0 to 5.2 seconds each, 25.9 seconds together, almost all of it in the look for recent activity in 879 session folders — surface: GET /context/working-memory

## Summary of the change

The route waits for a look at the session folders that does not hold the server, then puts the answer together as before. Tier 1, three runtime files, about 55 lines.

## Composition

The single member is upgrades/side-effects/recent-activity-is-looked-up-in-the-background.md, with its plain record upgrades/side-effects/recent-activity-is-looked-up-in-the-background.eli16.md and its release fragment upgrades/next/recent-activity-is-looked-up-in-the-background.md.

## Decision-point inventory

None changed. Which digests are shown is decided by the same code as before.

## 1. Over-block

Nothing is blocked.

## 2. Under-block

The ten digests that are shown, and older ones that match a search word, are still read on the main thread.

## 3. Level-of-abstraction fit

Simplest sound route: look first without holding the server, then answer as before, instead of a second copy of the answer or a timer that keeps the index fresh. Start: a request. End: one pass over the folders. No folder is left out: 32 is the size of a group, not a cap, and the pass ends when all folders were looked at. Requests that arrive together share one pass.

## Framework generality

The change is framework-agnostic: it reads the same digests whatever program ran the session and has no branch on claude-code, codex-cli or gemini-cli.

## 4. Signal and authority

No authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The boot warm-up fills the same index and may run at the same time. Both keep a listing only if the folder and the index entry did not change while they read it. All other queries of the store are unchanged. Up to 32 looks share the few file threads of the process, so on a slow disk other background file work waits behind them for that time. Before, everything waited.

## 6. External surfaces

GET /context/working-memory answers in the same form with the same content.

## 7. Multi-machine posture

Machine-local by design: the change concerns how one server reads folders on its own disk, and another machine cannot do that for it. Where the digests are kept and what is shared between machines is not touched.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The server goes on working while the disk is asked. Measured read only on the 879 folders of a real agent on 24 December 2026, by a separate program. A first look in one piece took 244 thousandths of a second. At 17:25, after eight minutes of rest, the look in the background took 3.4 seconds in all, as long as the stops in the log, and its longest single hold was 60 thousandths. In calm minutes the background look takes longer in all than a look in one piece at folders just seen (36 to 383 against 5 to 10 thousandths). Not measured: a look in one piece in the same bad minute. Whether the long stops are gone is to be read in the log of the running server after the next installation.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; one pass per request at most.

## Evidence pointers

tests/integration/working-memory-background-look.test.ts, and the times measured read only on real folders.

## Seen before

- **Searched:** the history of the episode store and the route, open changes that touch them, and the notes of earlier repairs of server stops.
- **Found:** earlier repairs stopped the reading of every digest, added the index, filled it in the background after a start, and dropped search words that say nothing. The look at every folder stayed on the main thread. An investigation on the same day found that an unrelated folder is as slow in the same minutes, and proposed no repair.
- **Differs:** this change does not try to make the look faster. It lets the server go on while the disk answers.

## Constitution check

One run, completed, two possible findings.

- **Always a Multi-Machine Entity.** Right that the reason was missing. The record now gives it: the change concerns how one server reads folders on its own disk. What is shared between machines is not touched.
- **Autonomous Throughput Floor, 32 folders side by side.** The number is the size of a group and limits nothing: every folder is looked at, and requests that arrive together share the one pass because they would read the same. It is there so that a busy server is waited for once per group, 28 times for 879 folders, and not once per folder. The record now says so.

## Second-pass review

**Reviewer:** Ladder Operations, not the author, 24 December 2026, 17:05 Pacific. **Verdict:** pass for the code, read as a whole; the runs were not started by the reviewer.

- The new index object on saving is right. It also closes the same gap in the boot warm-up, which compares the object too: with the old change in place it could store a listing over a fresh digest.
- The small gap for a first digest saved within one clock tick is not widened, because the second look at the folder stands behind the read.
- No time limit is acceptable: one request waits instead of the whole server, and both hooks that ask have their own answer when nothing comes.
- Asked for and added: up to 32 looks share the few file threads of the process.
- Every test that gives the route a memory gives the real class, so nothing lacks the new method.
