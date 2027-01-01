# The daily review of open requests writes one line for the progress board after each pass: side effects

**Change class:** correction — corrects: observed: on 31 December 2026 the progress board showed no data and zero finished reviews for this feature, although a full review had finished the evening before — surface: the progress board of features (GET /maturation/ladder)

Tier 1. Runtime file: src/intentAlignment/IntentReview.ts, src/intentAlignment/runtime.ts, src/data/state-coherence-registry.json. Test file: tests/unit/intent-alignment-review.test.ts, tests/integration/intent-alignment-routes.test.ts, tests/e2e/intent-alignment-alive.test.ts.

- **Harm removed.** The progress board counts the finished daily reviews from a log file that no part of the program wrote. On 31 December 2026 it showed zero reviews and the word no-data, although a full review had finished the evening before. So the board could never say whether the review runs reliably, and a feature that works looked as if it had never run.
- **Smallest change.** Each pass of the review that already exists writes one line when it ends: the time, whether it was the light or the full pass, and whether it succeeded. The shared log writer does it.
- **Left out on purpose.** The review itself, its timing, its model calls, its summary, the thresholds of the board and the seven checks by hand stay as they are.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: if the line cannot be written, that one pass is missing on the board.
- **Failure.** If writing fails, the result of the review stays exactly as it was and the pass is missing on the board.
- **Does the server wait?** Nothing waits for it.
- **Layer and authority.** No new authority. A line is a signal, and the move to the next stage is decided elsewhere as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine writes the passes it ran itself, and its board reads its own file. The file is not copied to other machines. The full review runs on the machine that speaks for the agent. After a change of that machine the count starts lower there, so a feature moves on later, never too early.
- **External surfaces.** The record behind the progress board of features. No page and no message changes.
- **Rollback.** Revert the commit. The file may stay, nothing else reads it.
- LIVE: on with the installation.

## Seen before

- **Searched:** the board and its list of measurements, the review, the shared log writers, the registry of state files, earlier changes and open pull requests.
- **Found:** the board names the file, the event and the two values it counts. The review passed the same event only to its console line, never to the file.
- **Reused:** the log writer of the repository monitor, which adds the time and keeps the file small.
- **Not a repeat:** six planned cases fail without the change.
- **Honest limit:** reviews from before the installation are not counted afterwards.

## Constitution check

One completed run on 31 December 2026 at 17:27 Pacific, 113 standards, three possible points, all answered. None of them asks for another change of the code.

- **Is a review lost when its line cannot be written (Nothing That Mattered Is Silently Lost)?** No. The review stores its own record of every pass first, with time, kind and result, and that record is read by `GET /intent/review/latest`. The line is a second note for the board. If it is missing, the board shows one review too few, so a feature is moved on later and never too early. Before this change every line was missing.
- **Does one machine show nothing while another one did the review (Always a Multi-Machine Entity)?** Yes, and that is how the board counts every feature: each machine reads its own files. The full review runs on the machine that speaks for the agent, and the same machine decides about the next stage. After a change of that machine the count starts lower there, so the next stage comes later and never too early.
- **Can the size limit throw away lines the board still needs (Judgment Within Floors)?** No. A line has about a hundred characters, so one file of 16 MiB holds more than a hundred thousand passes, and four older files are kept. The board looks back 21 days at most, and a pass can start at most once in ten minutes, which is about 3,000 lines in that time. The limit is the one the shared log writer already has.

## Framework generality

The line is written by the server after the pass. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.
