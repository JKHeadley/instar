# The server loads only the recent part of the job history: side effects

**Change class:** correction — corrects: observed: on 26 December 2026, on a copy of a real job history, every start read the whole file and kept all of it in memory, although the pages show only the newest runs — surface: the history of scheduled jobs in the server

Tier 1. Runtime file: src/scheduler/JobRunHistory.ts, src/commands/job.ts, src/data/state-coherence-registry.json. Test file: tests/unit/JobRunHistory-recent-part.test.ts, tests/unit/JobRunHistory-dedupe-once.test.ts, tests/e2e/job-run-history-lifecycle.test.ts.

- **Harm removed.** The history of scheduled jobs is permanent and only grows. Every start of the server read the whole file, held up everything else while it did, and kept every run in memory for good. Seen on 26 December 2026 on a copy of a real history: more than two thirds of the file was older than 14 days, and nothing had asked for it.
- **Smallest change.** A large history is loaded from about 15 days ago on. Older runs stay in the file and are read only when somebody asks for them. Nothing is deleted.
- **Left out on purpose.** The file itself, which does not become smaller; the pages, which show the newest runs as before; and the histories of other machines, which arrive as before.
- **Over-block and under-block.** The first question about a job with few recent runs takes longer than before, once after each start. A list of this machine's own runs can read the older part again when most runs of that job were made on another machine.
- **Failure.** If the older part cannot be read, the answer holds the recent runs, the history reports that its read was not healthy, and the next question tries again. A broken line in the older part is no longer repaired at a start; it is passed over, as before.
- **Does the server wait?** At the start less than before. The first question that needs the older part waits for one pass over it.
- **Layer and authority.** None is taken. The history informs; it decides nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads its own file, as before.
- **External surfaces.** The command "instar job history" says "in the last 14 days" instead of "total" when that is what it counted. The answer of the job history routes carries a new field, since, in the same case. The pages show lists, not totals, and stay as they are.
- **Rollback.** Revert the commit. The file has the same form; the older version reads all of it again.
- LIVE: on with the installation

## Seen before

- **Searched:** every place that reads the job history, the rules for how long files are kept, the tests, what has landed on these files, and open changes.
- **Found:** an earlier change already stopped reading the file again at every question. The first read and the memory stayed. The rule for this file named a place where the file is not, and a size limit that contradicts "permanent".
- **Differs:** the limit never worked, because the place was wrong. Correcting only the place would have brought it to life, so the limit goes at the same time.

## Constitution check

One completed run, 113 standards, three possible points. One was right and changed the code; two are answered here.

- **Can an old block hide recent runs before it?** Yes, it could, and that is repaired. The search looked only at start times. When many old runs were closed at once, as the scheduler does after a break, their rows carry old start times, and the search could take that place for the old part. It now also looks at the time a run ended. A new case holds it; the first version fails there.
- **Can a row be lost during the clean-up at the start?** The clean-up was there before, with a much longer gap: from reading the file to replacing it. Now it compares the size right before the replacement and leaves the file alone if anything was added. What stays is an addition in the moment between these two steps, by another process. Closing that too would need a lock in every program that writes this file.
- **Is there a firm upper limit for the memory?** No, and none is claimed. Before, every run ever made was loaded; now it is those of the last days. A limit by number would make a busy day look like the whole history. The file itself is permanent by an earlier decision that stays.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli: the history has the same form for each.
