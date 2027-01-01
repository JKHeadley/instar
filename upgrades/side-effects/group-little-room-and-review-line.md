# Side-Effects Review — Group: Work copies save room, and the daily review leaves a line

**Version / slug:** `group-little-room-and-review-line`

**Change class:** correction — corrects: observed: On 31 December 2026 each new work copy of the program was written in full, about half a gigabyte, and a new one was still made when the disk of the computer was nearly full.; The progress board counts the finished daily reviews from a log file that no part of the program wrote. — surface: the command that makes a work copy, and the copy a conversation gets when it starts and the record behind the progress board of features

1. **Harm, one per member:** (1) Nothing looked at the free room before the next copy was made, and a disk had filled up with such copies. A full disk stops everything that runs on the computer. (2) The board showed zero reviews although a full review had finished the evening before. It could never say whether the review runs reliably, and a feature that works looked as if it had never run.
2. **Smallest change:** (1) On a Mac, files that are the same as in the repository share their room with it. Before a copy is made, the free room is measured against the floor an update already uses. Below it, the oldest finished copies go first, one at a time, and if that is not enough, the command refuses and names both numbers. LIVE: on with the installation. (2) Each pass of the review that already exists writes one line when it ends: the time, whether it was the light or the full pass, and whether it succeeded. The shared log writer does it.
3. **Left out:** (1) Git still makes the checkout. Which copy counts as finished, the limit on their number and the way packages are shared stay as they are. The regular clean-up stays switched off where it is off, and a copy of a conversation is never removed by this. (2) The review itself, its timing, its model calls, its summary, the thresholds of the board and the seven checks by hand stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A new work copy takes almost no room on a Mac, and makes room first when the disk is short | group-little-room-and-review-line.md | upgrades/side-effects/little-room-and-review-line.eli16.md |
| The daily review of open requests writes one line for the progress board after each pass | group-little-room-and-review-line.md | upgrades/side-effects/little-room-and-review-line.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both look after work nobody watches: the room a work copy takes, and whether the daily review really ran, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** No setting is added for the work copies. For the line no setting is added.

## Side-effects questions

1. **Over-block:** Below the floor no new copy is made, although a small one might still have fitted. None. It refuses nothing.
2. **Under-block:** Where the free room cannot be read, the copy is made as before. Old copies with a package folder of their own are kept, so the refusal can come although they are there. A pass whose line cannot be written is not counted. The board then shows one review too few, never one too many.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Below the floor the command may remove a finished copy by the rule of the regular clean-up, also where that clean-up is switched off. A line is a signal; the move to the next stage is decided elsewhere, as before. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. It uses the floor and the measuring of the update, and the whole rule for removing a copy as it stands. The board already reads this file name and these values, and nothing else reads the file.
6. **External surfaces:** One new sentence when there is too little room for a work copy; The record behind the progress board. No page and no message changes.
7. **Multi-machine posture:** Each computer looks at its own disk and its own copies; only on a Mac do files share their room. Each computer writes the passes it ran itself, and its board reads its own file. After a change of the computer that speaks for the agent the count starts lower there.
8. **Rollback cost:** revert the commit, or one member's files. Copies that share their room stay whole and usable after a revert; a removed copy can be made again from its branch. After a revert the file may stay, nothing else reads it.

## Framework generality

The program makes the copy itself, no model takes part, so it is the same for every engine. The line is written by the server after the pass and is the same for every program behind a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the four planned cases of 22 fail on a Mac. With it all 19300 cases of the 131 named files pass, and none is skipped.
- Without the change exactly the six planned cases of 128 fail. With it all 20868 cases of the 170 named files pass, and 5 more are switched off in main itself.

## 6b. Operator-surface quality

No page changes for the work copies. The line has no screen.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. Finished copies are removed one at a time and only until the floor is reached; then it stops or refuses. Each pass ends with one line, also when it failed. Older lines leave by rotation.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A new work copy takes almost no room on a Mac, and makes room first when the disk is short: 2026-12-31 #5794 "An update waits when the disk is too full for it, and the status says why"; 2026-12-31 #5794 "Group: an update waits when the disk is too full for it, and the status says why".
  - The daily review of open requests writes one line for the progress board after each pass: 2026-12-26 #5309 "The daily summary lists older requests without a verified result in a part of their own"; 2026-12-28 #5617 "The maturation board reads six logs where they are written"; 2026-12-29 #5636 "A request can also end as replaced, or because its moment has passed".
- **Differs:** The floor and the rule for removing copies existed already; they are now used before a copy is made. The review passed the same event only to its console line, never to the file.

## Constitution check

Checked for each change by 1 January 2027 (one check for the work copies; one check for the line of the daily review), every run completed; every point is answered in the member's record: One completed check for the work copies with four points, all answered in the record, One completed check for the line of the daily review with three points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A new work copy takes almost no room on a Mac, and makes room first when the disk is short

- **Harm:** each new work copy wrote every file of the program anew, about half a gigabyte. On 31 December 2026 a disk had filled up with such copies. Nothing looked at the free room before the next one was made. A full disk stops everything that runs on the computer.
- **Smallest change:** on a Mac, files that are the same as in the repository the copy comes from share their room with it. Before a copy is made, the free room is measured against the floor an update already uses. Below it, the command first removes the oldest finished copies by the rule that exists today, one at a time. A copy younger than a day is never one of them. If that is not enough, it refuses and says how much is free and how much is needed.
- **Left out on purpose:** Git still makes the checkout, with its hooks, links and modes. Which copy counts as finished, the limit on the number of copies and the way packages are shared stay as they are. The regular clean-up stays switched off where it is off. A copy of a conversation is never removed by this.

### Summary of the change

src/core/InstarWorktreeManager.ts measures the free room before a copy is made, clears finished copies below the floor by the existing rule, and lets equal files share their room on a Mac. src/core/WorktreeManager.ts does the measuring and the sharing for the copy of a conversation, but never removes one.

### Decision-point inventory

Two. Is there enough room: a comparison of two numbers. May a copy go: the existing removal rule decides, which reads the state of Git, the running programs and the files. This change adds only stricter conditions to it: no Git store inside the copy, and older than a day.

### 1. Over-block

Less than 1.50 GB free and nothing finished to remove means no new copy. The message names both numbers. A conversation that needs its own copy then does not get one either.

### 2. Under-block

Free room that cannot be read stops nothing. The size of the new copy itself is not added to the floor.

### 3. Level-of-abstraction fit

Simplest sound route: the two places that make a copy, because only they know that one is about to be made.

### Framework generality

The program itself makes the copy, no model takes part. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.

### 4. Signal and authority

The command may now remove a finished copy below the floor, also where the regular clean-up is switched off. It uses the same rule and the same removal as that clean-up. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The floor is the one below which an update is refused. The lock that lets only one copy be made at a time also covers the clearing. The regular clean-up, where it is on, works as before.

### 6. External surfaces

The command that makes a work copy and the copy of a conversation. One new sentence when there is too little room. No page changes.

### 7. Multi-machine posture

Each computer looks at its own disk and its own copies. Nothing is sent to another computer. Files share their room only on a Mac. On Linux and Windows a copy is as large as before, but the free room is looked at there too.

### 8. Rollback cost

Revert the commit. Copies that share their room stay whole and usable. A removed copy can be made again from its branch, which stays.

### Conclusion

A new work copy on a Mac takes almost no room of its own, and the disk is looked at before one is made. On a Mac every file that is the same is read and compared once after the checkout. The command gives each step at most five minutes. Below the floor it also has to look through the old copies, which can take some minutes where very many lie. A conversation that starts gives each step at most twenty seconds, and up to about 100 seconds more in all where Git hardly answers. No model call, no network and no timer.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each copy on the list is looked at once, and the clearing ends as soon as there is enough room. Nothing repeats by itself.

### Evidence pointers

tests/integration/instar-worktree-create.test.ts. On a Mac every file that is the same is read and compared once after the checkout. The command gives each step at most five minutes. Below the floor it also has to look through the old copies, which can take some minutes where very many lie. A conversation that starts gives each step at most twenty seconds, and up to about 100 seconds more in all where Git hardly answers. No model call, no network and no timer.

### Seen before

- **Searched:** both places that make work copies, the removal rule, the shared package folders, the floor for updates, earlier changes and open pull requests.
- **Found:** the copy functions of Node say that they share the room, but on a Mac they can quietly write everything in full. So the system call itself is used, and a case measures that the room is really shared.
- **Reused:** the floor and the measuring of the update, and the whole removal rule as it stands.
- **Not a repeat:** four planned cases fail without the change on a Mac, two of them on Linux as well.
- **Honest limit:** the removal rule keeps every copy with a package folder of its own that Git ignores. Such copies are often the large ones, and this change does not touch them. So on a full disk the refusal can come although old copies are there.

### Constitution check

One completed run on 31 December 2026 at 20:49 Pacific, 113 standards, four possible points, all answered. None of them asks for another change of the code.

- **Is a fixed floor of 1.50 GB right for a work copy (Judgment Within Floors)?** Kept, for a harm that was seen: on 31 December 2026 a disk had filled up with such copies. A copy needs about half a gigabyte while it is made, so above the floor about one gigabyte stays for everything else that runs. Below the floor the program does not simply refuse. It looks at the copies and removes finished ones first. The floor is the one below which an update is refused, so there is one number and not two.
- **Can the time limits stop honest work on a slow disk (Judgment Within Floors)?** No. When a limit is reached, the files that Git wrote stay and the copy is complete. Only the saving of room is lost. The short limit for a conversation is there so that a person does not wait for it.
- **Can a copy still fill the disk, because its full size is not counted and an unreadable measurement lets it pass (Verify the State, Not Its Symbol)?** The full size is covered by the floor, as said above. Where the free room cannot be read, nothing is known that would speak against the copy, and nothing may be removed on a guess. That is the same rule as for an update, and the record names it under under-block.
- **Is a folder name enough to call something a Git store (Verify the State, Not Its Symbol)?** Here it only ever protects. A wrong match keeps a copy that could have gone. Asking Git about every folder would take longer and could miss a damaged store, and then the last copy of somebody's work could be lost.

### Second-pass review

**Reviewer:** Machine Stewardship, on 31 December 2026. It wrote none of the code, the cases or this record.

**Verdict:** PASS, after one round of repairs.

1. In the first draft the clearing would have freed nothing for a copy whose own packages hold a folder named "objects". A Git store is now recognised by "objects" and "HEAD" side by side, or by a folder named .git. One case holds both sides.
2. A helper that was stopped at its time limit left a folder in the new copy, which then counted as edited. It now cleans up when it is stopped.
3. On a Mac without the developer tools the helper could have opened an installation window. The program now asks for the tools first and otherwise leaves the ordinary files.
4. A conversation that starts could have waited too long, or failed because Git gave no answer. Its steps now have twenty seconds each, and only a difference that Git reports stops the start.
5. It accepted that Git writes the files first and the room is shared afterwards. The harm was copies that stay, and not a need of a few seconds.
6. A look at real copies, without removing any, and a try in a throwaway repository found one more case. A copy just made has no commit of its own, so the old rule called it finished, and it would have gone first. A copy younger than a day now stays, and a case holds it.

Tier 1. Runtime file: src/core/InstarWorktreeManager.ts, src/core/WorktreeManager.ts. Test file: tests/integration/instar-worktree-create.test.ts.

- **Harm removed.** Each new work copy wrote every file of the program anew, about half a gigabyte. On 31 December 2026 a disk had filled up with such copies. Nothing looked at the free room before the next one was made. A full disk stops everything that runs on the computer.
- **Smallest change.** On a Mac, files that are the same as in the repository the copy comes from share their room with it. Before a copy is made, the free room is measured against the floor an update already uses. Below it, the command first removes the oldest finished copies by the rule that exists today, one at a time. A copy younger than a day is never one of them. If that is not enough, it refuses and says how much is free and how much is needed.
- **Left out on purpose.** Git still makes the checkout, with its hooks, links and modes. Which copy counts as finished, the limit on the number of copies and the way packages are shared stay as they are. The regular clean-up stays switched off where it is off. A copy of a conversation is never removed by this.
- **Over-block and under-block.** Over-block: below the floor no new copy is made, although a small one might still have fitted. Under-block: where the free room cannot be read, the copy is made as before and nothing is removed. While the copy is being made it needs its full size for a short time, the room is shared only afterwards.
- **Failure.** If files cannot share their room, the ordinary files of Git stay. Each file is compared byte by byte before it takes the place of the other. If Git says afterwards that something differs, the making of the copy fails. If Git gives no answer, the copy counts, because every file was compared. A removal that fails leaves that copy alone.
- **Does the server wait?** The command waits for the sharing, and below the floor for the look through the old copies. A conversation that starts waits for it too, with at most twenty seconds for each step.
- **Layer and authority.** The command may now remove a finished copy below the floor, also where the regular clean-up is switched off. It uses the same rule and the same removal as that clean-up. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer looks at its own disk and its own copies. Nothing is sent to another computer. Files share their room only on a Mac. On Linux and Windows a copy is as large as before, but the free room is looked at there too.
- **External surfaces.** The command that makes a work copy and the copy of a conversation. One new sentence when there is too little room. No page changes.
- **Rollback.** Revert the commit. Copies that share their room stay whole and usable. A removed copy can be made again from its branch, which stays.
- LIVE: on with the installation.

### Seen before

- **Searched:** both places that make work copies, the removal rule, the shared package folders, the floor for updates, earlier changes and open pull requests.
- **Found:** the copy functions of Node say that they share the room, but on a Mac they can quietly write everything in full. So the system call itself is used, and a case measures that the room is really shared.
- **Reused:** the floor and the measuring of the update, and the whole removal rule as it stands.
- **Not a repeat:** four planned cases fail without the change on a Mac, two of them on Linux as well.
- **Honest limit:** the removal rule keeps every copy with a package folder of its own that Git ignores. Such copies are often the large ones, and this change does not touch them. So on a full disk the refusal can come although old copies are there.

### Constitution check

One completed run on 31 December 2026 at 20:49 Pacific, 113 standards, four possible points, all answered. None of them asks for another change of the code.

- **Is a fixed floor of 1.50 GB right for a work copy (Judgment Within Floors)?** Kept, for a harm that was seen: on 31 December 2026 a disk had filled up with such copies. A copy needs about half a gigabyte while it is made, so above the floor about one gigabyte stays for everything else that runs. Below the floor the program does not simply refuse. It looks at the copies and removes finished ones first. The floor is the one below which an update is refused, so there is one number and not two.
- **Can the time limits stop honest work on a slow disk (Judgment Within Floors)?** No. When a limit is reached, the files that Git wrote stay and the copy is complete. Only the saving of room is lost. The short limit for a conversation is there so that a person does not wait for it.
- **Can a copy still fill the disk, because its full size is not counted and an unreadable measurement lets it pass (Verify the State, Not Its Symbol)?** The full size is covered by the floor, as said above. Where the free room cannot be read, nothing is known that would speak against the copy, and nothing may be removed on a guess. That is the same rule as for an update, and the record names it under under-block.
- **Is a folder name enough to call something a Git store (Verify the State, Not Its Symbol)?** Here it only ever protects. A wrong match keeps a copy that could have gone. Asking Git about every folder would take longer and could miss a damaged store, and then the last copy of somebody's work could be lost.

### Framework generality

The program itself makes the copy, no model takes part. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.

## Member: The daily review of open requests writes one line for the progress board after each pass

- **Harm:** the progress board counts the finished daily reviews from a log file that no part of the program wrote. On 31 December 2026 it showed zero reviews and the word no-data, although a full review had finished the evening before. So the board could never say whether the review runs reliably, and a feature that works looked as if it had never run.
- **Smallest change:** each pass of the review that already exists writes one line when it ends: the time, whether it was the light or the full pass, and whether it succeeded. The shared log writer does it.
- **Left out on purpose:** the review itself, its timing, its model calls, its summary, the thresholds of the board and the seven checks by hand stay as they are.

### Summary of the change

src/intentAlignment/IntentReview.ts reports each finished pass once. src/intentAlignment/runtime.ts gives it the shared log writer. src/data/state-coherence-registry.json names the new file with its size limit.

### Decision-point inventory

None. The board reads the lines and proposes nothing by itself.

### 1. Over-block

None. The change refuses nothing.

### 2. Under-block

A pass whose line cannot be written is not counted. The board then shows one review too few, never one too many.

### 3. Level-of-abstraction fit

Simplest sound route: the review itself, the one place that knows that a pass has ended and how.

### Framework generality

The line is written by the server after the pass. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.

### 4. Signal and authority

No new authority. A line is a signal, and the move to the next stage is decided elsewhere as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The board already reads this file name and these values. Nothing else reads the file.

### 6. External surfaces

The record behind the progress board of features. No page and no message changes.

### 7. Multi-machine posture

Each machine writes the passes it ran itself, and its board reads its own file. The file is not copied to other machines. The full review runs on the machine that speaks for the agent. After a change of that machine the count starts lower there, so a feature moves on later, never too early.

### 8. Rollback cost

Revert the commit. The file may stay, nothing else reads it.

### Conclusion

The board counts the passes that really ran. A finished pass says that the review ran to its end, not that its judgments were right. One short line for each pass. The file is rotated at 16 MiB with four older parts. No model call, no new timer and no network.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each pass ends with one line, also when it failed. Older lines leave by rotation.

### Evidence pointers

tests/unit/intent-alignment-review.test.ts, tests/integration/intent-alignment-routes.test.ts, tests/e2e/intent-alignment-alive.test.ts. One short line for each pass. The file is rotated at 16 MiB with four older parts. No model call, no new timer and no network.

### Seen before

- **Searched:** the board and its list of measurements, the review, the shared log writers, the registry of state files, earlier changes and open pull requests.
- **Found:** the board names the file, the event and the two values it counts. The review passed the same event only to its console line, never to the file.
- **Reused:** the log writer of the repository monitor, which adds the time and keeps the file small.
- **Not a repeat:** six planned cases fail without the change.
- **Honest limit:** reviews from before the installation are not counted afterwards.

### Constitution check

One completed run on 31 December 2026 at 17:27 Pacific, 113 standards, three possible points, all answered. None of them asks for another change of the code.

- **Is a review lost when its line cannot be written (Nothing That Mattered Is Silently Lost)?** No. The review stores its own record of every pass first, with time, kind and result, and that record is read by `GET /intent/review/latest`. The line is a second note for the board. If it is missing, the board shows one review too few, so a feature is moved on later and never too early. Before this change every line was missing.
- **Does one machine show nothing while another one did the review (Always a Multi-Machine Entity)?** Yes, and that is how the board counts every feature: each machine reads its own files. The full review runs on the machine that speaks for the agent, and the same machine decides about the next stage. After a change of that machine the count starts lower there, so the next stage comes later and never too early.
- **Can the size limit throw away lines the board still needs (Judgment Within Floors)?** No. A line has about a hundred characters, so one file of 16 MiB holds more than a hundred thousand passes, and four older files are kept. The board looks back 21 days at most, and a pass can start at most once in ten minutes, which is about 3,000 lines in that time. The limit is the one the shared log writer already has.

### Second-pass review

**Reviewer:** Claude Builder Three read the code, Jobs and Projects read the fields the board counts, both by 28 December 2026. Neither wrote any of the code, the cases or this record, and neither ran the tests.

**Verdict:** PASS

1. The board reads the file name, the event, the kind and the success exactly as they are now written.
2. The line holds no text of a request, no count and no error text.
3. A line that cannot be written changes nothing in the result of the review.
4. What they asked to be said here: the board starts counting with the first review after the installation, and earlier passes stay uncounted. A finished review says nothing about whether its judgments were right. The seven checks by hand remain separate.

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

### Seen before

- **Searched:** the board and its list of measurements, the review, the shared log writers, the registry of state files, earlier changes and open pull requests.
- **Found:** the board names the file, the event and the two values it counts. The review passed the same event only to its console line, never to the file.
- **Reused:** the log writer of the repository monitor, which adds the time and keeps the file small.
- **Not a repeat:** six planned cases fail without the change.
- **Honest limit:** reviews from before the installation are not counted afterwards.

### Constitution check

One completed run on 31 December 2026 at 17:27 Pacific, 113 standards, three possible points, all answered. None of them asks for another change of the code.

- **Is a review lost when its line cannot be written (Nothing That Mattered Is Silently Lost)?** No. The review stores its own record of every pass first, with time, kind and result, and that record is read by `GET /intent/review/latest`. The line is a second note for the board. If it is missing, the board shows one review too few, so a feature is moved on later and never too early. Before this change every line was missing.
- **Does one machine show nothing while another one did the review (Always a Multi-Machine Entity)?** Yes, and that is how the board counts every feature: each machine reads its own files. The full review runs on the machine that speaks for the agent, and the same machine decides about the next stage. After a change of that machine the count starts lower there, so the next stage comes later and never too early.
- **Can the size limit throw away lines the board still needs (Judgment Within Floors)?** No. A line has about a hundred characters, so one file of 16 MiB holds more than a hundred thousand passes, and four older files are kept. The board looks back 21 days at most, and a pass can start at most once in ten minutes, which is about 3,000 lines in that time. The limit is the one the shared log writer already has.

### Framework generality

The line is written by the server after the pass. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.
