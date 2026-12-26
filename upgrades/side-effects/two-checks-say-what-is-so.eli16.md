# The state check and the look at earlier backups say what is so

**Change class:** correction — corrects: observed: reports of 24 and 25 December 2026 that the state check called expected archives, live stores and caches a problem because of their size alone; shown on 25 December 2026 with a made-up folder: the new rules for a Git backup say nothing to an owner about a backup made before them — surface: the instruction of the state check and the Git backup of the agent folder and the list of open points

These two small changes share no file and are tested together.

A large file is not automatically a problem. The state check of your agent now says that archives, databases, bounded logs, caches and models can be expected. It reports growth without a limit and removes nothing during the check. A text you have edited yourself stays as it is.

After updating, Instar checks earlier Git backup history using file names only. If it confirms that settings, machine keys or the secret store reached a backup destination, it adds a private notice for the owner. The check leaves backups and keys unchanged.

To undo both, revert the change.

## A large file alone is no fault

A state check is meant to find files that grow without a limit. The old instruction used a simpler rule. It called every state file larger than one megabyte a bloat signal and told the agent to prune files where that seemed safe. On 24 December, a report described expected operational archives, a live database, caches and pending patches being flagged for their size alone. On 25 December, another report described live stores and browser caches being treated the same way. The reports said that the instruction produced noise and did not provide a safe basis for removing anything.

The built-in instruction now explains that large archives, databases, logs with their own limits, browser caches, binaries and models are expected. Size alone is insufficient. The check reports only evidence of growth without a limit and never prunes files during this step. The separate cleanup for an orphaned active-job file remains the only automatic action named there.

New agents receive the corrected instruction. Existing installed copies are changed only when they still contain the two old stock texts. An edit in another section is preserved, while the stock size section is corrected. A copy whose first migration was interrupted can finish on the next run, and a second run makes no further change. A person who edited the size wording itself keeps that edit. The check can therefore distinguish a retention question from evidence of uncontrolled growth without losing local changes.

To undo the change, revert it.

## Earlier Git backup history is checked by file names

An agent can keep a backup of its folder with Git. Since the last change some files never go into it: the settings, the keys of the machine and the store with the secrets. But what about a backup that was made before?

Think of moving house. From today the house keys are no longer packed into the boxes. Good, but somebody should also look at the list of the boxes that have already left. This change reads that list once. It reads only the names on it and opens no box.

A name on the list is not enough. The agent also wants proof that the box was really sent. Git keeps such proof: a note of an upload, or a note of what it found at the address. Without proof nobody is alarmed.

If there is proof, the owner gets a private notice. It says what kind of files it was and whether others can see the place, as far as that is known. When Git records identify a matching GitHub repository containing those files, Instar may ask GitHub about its current visibility using the repository name, without signing in. An inconclusive answer leaves visibility unknown. The notice then says so. Then it asks whether the agent should help to replace the keys. Nothing is replaced without a yes. The look leaves backups and keys unchanged; it saves only its own status on the machine. Instar retries incomplete checks. A completed check covers the Git records available at that time.

If an agent runs on several machines, only one of them speaks, and the others hand it what they found: the kinds of files and the visibility, no names and no addresses.

It was tried with made-up folders only.

To undo the change, revert it.
