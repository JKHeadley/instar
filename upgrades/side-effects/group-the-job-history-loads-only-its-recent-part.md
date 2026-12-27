- **Harm:** the history of scheduled jobs is permanent and only grows. Every start of the server read the whole file, held up everything else while it did, and kept every run in memory for good. Seen on 26 December 2026 on a copy of a real history: more than two thirds of the file was older than 14 days, and nothing had asked for it.
- **Smallest change:** a large history is loaded from about 15 days ago on. Older runs stay in the file and are read only when somebody asks for them. Nothing is deleted.
- **Left out on purpose:** the file itself, which does not become smaller; the pages, which show the newest runs as before; and the histories of other machines, which arrive as before.

# Side-Effects Review — Group: the server loads only the recent part of the job history

**Version / slug:** `group-the-job-history-loads-only-its-recent-part`

**Change class:** correction — corrects: observed: on 26 December 2026, on a copy of a real job history, every start read the whole file and kept all of it in memory, although the pages show only the newest runs — surface: the history of scheduled jobs in the server

## Summary of the change

JobRunHistory finds the start of the recent part by a binary search over small reads and loads from there. Questions with a range read the older part from the file; questions about one job use one pass that keeps the newest runs, the count and the newest note of every job. The clean-up at the start copies the older part unread. The rule for the file names its real place and no limit. Tier 1.

## Composition

The single member is upgrades/side-effects/the-job-history-loads-only-its-recent-part.md, with its plain record upgrades/side-effects/the-job-history-loads-only-its-recent-part.eli16.md and its release fragment upgrades/next/the-job-history-loads-only-its-recent-part.md.

## Decision-point inventory

One: whether an answer needs the older part. It does when a range reaches back that far, or when a question about one job finds fewer recent runs than were asked for.

## 1. Over-block

None. Nothing is refused.

## 2. Under-block

A row written late carries the old start time of its run; the search therefore also looks at the time the run ended. Only a long unbroken stretch of old rows written again with neither time new could still hide recent runs before it. The scheduler writes no such stretch.

## 3. Level-of-abstraction fit

Simplest sound route: the one class through which the server and the command read this file.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli: the history has the same form for each.

## 4. Signal and authority

None is taken. The history informs; it decides nothing. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The clean-up replaces the file. It compares the size directly before the replacement and gives up when another process has written meanwhile. Between that look and the replacement a very small gap remains; before, the whole clean-up was such a gap.

## 6. External surfaces

The command "instar job history" says "in the last 14 days" instead of "total" when that is what it counted. The answer of the job history routes carries a new field, since, in the same case. The pages show lists, not totals, and stay as they are.

## 7. Multi-machine posture

Each machine reads its own file, as before.

## 8. Rollback cost

Revert the commit. The file has the same form; the older version reads all of it again.

## Conclusion

A permanent history no longer costs every start its whole length. Measured on 26 December 2026 on a copy of a real history, old code against new: the first read takes about a third of the time, and the loaded runs about a third of the memory. The first question about a job with few recent runs reads the older part once, which takes about as long as the first read did before; the answer is kept. The lists the server makes of its own runs were compared with the whole file for every job: no difference.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new timer and no new loop.

## Evidence pointers

tests/unit/JobRunHistory-recent-part.test.ts, tests/unit/JobRunHistory-dedupe-once.test.ts, tests/e2e/job-run-history-lifecycle.test.ts. Measured on 26 December 2026 on a copy of a real history, old code against new: the first read takes about a third of the time, and the loaded runs about a third of the memory. The first question about a job with few recent runs reads the older part once, which takes about as long as the first read did before; the answer is kept. The lists the server makes of its own runs were compared with the whole file for every job: no difference.

## Seen before

- **Searched:** every place that reads the job history, the rules for how long files are kept, the tests, what has landed on these files, and open changes.
- **Found:** an earlier change already stopped reading the file again at every question. The first read and the memory stayed. The rule for this file named a place where the file is not, and a size limit that contradicts "permanent".
- **Differs:** the limit never worked, because the place was wrong. Correcting only the place would have brought it to life, so the limit goes at the same time.

## Constitution check

One completed run, 113 standards, three possible points. One was right and changed the code; two are answered here.

- **Can an old block hide recent runs before it?** Yes, it could, and that is repaired. The search looked only at start times. When many old runs were closed at once, as the scheduler does after a break, their rows carry old start times, and the search could take that place for the old part. It now also looks at the time a run ended. A new case holds it; the first version fails there.
- **Can a row be lost during the clean-up at the start?** The clean-up was there before, with a much longer gap: from reading the file to replacing it. Now it compares the size right before the replacement and leaves the file alone if anything was added. What stays is an addition in the moment between these two steps, by another process. Closing that too would need a lock in every program that writes this file.
- **Is there a firm upper limit for the memory?** No, and none is claimed. Before, every run ever made was loaded; now it is those of the last days. A limit by number would make a busy day look like the whole history. The file itself is permanent by an earlier decision that stays.

## Second-pass review

**Reviewer:** No Security Stalls, which did not build the change and read the code, after it had read the plan and set conditions for it.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The search for the start takes the newest start or end in a block, so rows written late do not hide newer ones. A block without a time counts as recent.
2. The clean-up copies the older part byte for byte and compares the size directly before the replacement.
3. A run that is in memory wins over an older row of the same run.
4. A failed pass over the older part is not remembered as an answer.
5. One pass serves all jobs, and there is only one place left that reads the whole file.
6. Every caller gives a range, a number, or gets the date from which was counted.
7. The first version took the kept older runs as enough for the list of this machine's own runs. When the newest of them came from another machine, the list was short. Found by the builder, corrected, with a case for it.
8. The passed version looked only at start times. Many old runs closed at once could then hide the recent runs before them. Found by the constitution check, corrected, with a case for it.
