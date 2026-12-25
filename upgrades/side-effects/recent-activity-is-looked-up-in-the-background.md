# A starting session no longer makes the server wait for the disk: side effects

**Change class:** correction — corrects: observed: on 2026-12-24 twelve requests for the working memory of a starting session held an agent server for 1.0 to 5.2 seconds each, 25.9 seconds together, almost all of it in the look for recent activity in 879 session folders — surface: GET /context/working-memory

Tier 1. Runtime files: src/memory/EpisodicMemory.ts, src/memory/WorkingMemoryAssembler.ts, src/server/routes.ts. Test file: tests/integration/working-memory-background-look.test.ts.

- **Harm removed.** Every starting session, and every session whose memory was shortened, asks the server what happened recently. The server then looks at every session folder on its only thread. On 24 December 2026 twelve such requests held one server for 1.0 to 5.2 seconds each, 25.9 seconds together. Its own log splits the time: the searches took 0 to 13 thousandths of a second, the look for recent activity took the rest. That agent has 879 session folders.
- **Smallest change.** Before the answer is put together, the route looks at the same folders in a way that does not hold the server, 32 at a time, and takes the digests of the last day that are new into the index that exists. Then the answer is put together exactly as before, from folders the system has just seen.
- **Left out on purpose.** The two other routes that put together the same answer, which appear in no record of slow calls; a store without one folder per session; and the slow disk itself.
- **Over-block.** Nothing is blocked.
- **Under-block.** The ten digests that are shown, and older digests that match a search word, are still read on the main thread. If the system forgets the folders again within the same moment, the look is as slow as before.
- **No time limit on the look.** A disk that never answers holds this one request. Before, it held the whole server.
- **Other background file work.** Up to 32 looks share the few file threads of the process, so on a slow disk other background file work waits behind them for that time. Before, everything waited.
- **A digest saved during the look.** Saving now puts a new entry into the index instead of changing the old one. A look that began earlier sees this and drops its listing. The boot warm-up has the same check and gains from it too.
- **Layer and authority.** A read ahead of a read. It decides nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local by design: the change concerns how one server reads folders on its own disk, and another machine cannot do that for it. Where the digests are kept and what is shared between machines is not touched.
- **External surfaces.** GET /context/working-memory answers in the same form with the same content.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the history of the episode store and the route, open changes that touch them, and the notes of earlier repairs of server stops.
- **Found:** earlier repairs stopped the reading of every digest, added the index, filled it in the background after a start, and dropped search words that say nothing. The look at every folder stayed on the main thread. An investigation on the same day found that an unrelated folder is as slow in the same minutes, and proposed no repair.
- **Differs:** this change does not try to make the look faster. It lets the server go on while the disk answers.

## Constitution check

One run, completed, two possible findings.

- **Always a Multi-Machine Entity.** Right that the reason was missing. The record now gives it: the change concerns how one server reads folders on its own disk. What is shared between machines is not touched.
- **Autonomous Throughput Floor, 32 folders side by side.** The number is the size of a group and limits nothing: every folder is looked at, and requests that arrive together share the one pass because they would read the same. It is there so that a busy server is waited for once per group, 28 times for 879 folders, and not once per folder. The record now says so.

## Framework generality

The change is framework-agnostic: it reads the same digests whatever program ran the session and has no branch on claude-code, codex-cli or gemini-cli.
