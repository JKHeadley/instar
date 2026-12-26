# Side-Effects Review — Which repository operations a session may perform

**Version / slug:** `group-which-repository-operations`
**Change class:** correction — corrects: observed: on 26 December 2026 a reading of the command guard showed that it let a session run some direct changes to the repository that cannot be taken back or that only another program may make — surface: command guard, commands to the code host

- Harm and count: the command guard stops commands whose effect cannot be taken back, but it did not know such commands when they go to the code host. Found by reading on 26 December 2026; no loss has been counted.
- Smallest change: one more question in the existing reader of the guard. It refuses four kinds of written-out commands: deleting a published release or a version tag, deleting the repository, changing the protection or the rules of a branch, and setting a check result by hand.
- Left out: every other write, the contents of scripts that a command only starts, and any new setting.

## Decision-point inventory

One new question in one existing hook: does a command that really runs do one of the four things? The reader that finds the commands is the one the root and home rules already use.

## 1. Over-block

Deleting a branch whose name begins like a version, for example `v1.2`, is refused when it is written without `refs/heads/`. With the full name it passes, and a case holds that. A session that has a good reason to delete a release is refused too, and so is a stricter rule on a side branch. If the owner wants it, a reviewed program does it.

## 2. Under-block

Only plain forms are meant: the command line program of the code host, its interface call, and a push that deletes a tag. A script that a command only starts is not opened, as before. A tag with a free name counts only when it is written with `refs/tags/`, because it cannot be told from a branch otherwise.

## 3. Level-of-abstraction fit

The question stands in the existing reader, beside the rules for the root and the home folder. The guard starts it only when a command names one of the two programs and one of five words, so other commands cost nothing more.

## 4. Signal vs authority compliance

The hook keeps its existing authority to refuse. See docs/signal-vs-authority.md. No model takes part.

## 5. Interactions

The checks of a merge, of forced pushes, removals, databases and secrets are untouched. The programs that report a check result run as scripts and are not meant. The same text stands in the source for new and for updated agents; the tests run both copies.

## 6. External surfaces

Five new reasons can stand in the refusal: a release, a tag or the repository is deleted, the protection is changed, or a check result is set by hand. Each says what to do instead. The reason for the protection names the main branch as the example that matters most.

## 7. Multi-machine posture

Each machine writes the hook at its own update. Until then it behaves as before.

## 8. Rollback cost

Revert the commit and update. Nothing is stored.

## Class-Closure Declaration

`unbounded-self-action`: n/a, no loop, timer or retry is added.

## Seen before

The rule for the merge check was turned round just before this change, and that made the question of the neighbouring commands visible. No earlier change names these four.

## Constitution check

One run at 09:41 Pacific on 26 December on the side-effects record and the patch, by the session for constitutional alignment, 113 standards, five possible findings. After it three sentences of the papers were made more exact; the code is the one that was checked.

- **"Signal vs. Authority":** true of the hook as a whole, and older than this change: it refuses by the text of a command. A branch that is named like a version is refused when it is written short; with its full name it passes, and the record says so.
- **"Judgment Within Floors":** true, a harmless change can be refused too, for example a stricter rule on a side branch. These changes are rare and no session makes them in its daily work. What the floor costs is seen in the refusals the hook writes down.
- **"Boundaries Come From Governance, Not Self-Declaration":** the boundary was set by the project's own coordination for these four kinds and nothing more. It is lifted the same way, by a reviewed change.
- **"Verify the State, Not Its Symbol":** a fair finding for the words. The papers said "the protection of the main branch"; the check refuses a write to the protection or the rules of any branch, because it reads the command and does not ask the code host. The papers say that now.
- **"The Person Decides; the Agent Does the Rest":** a fair finding for the words. The papers sent the owner to a web page. The owner only decides; the agent then has it done by a reviewed program or by a change of this rule. What is refused is the command typed in a session.

## Second-pass review

**Reviewer:** the session for identity and security levels, which did not write the change. Code read on 26 December 2026; pass on the code for the agreed plain forms, by reading the difference, without running a command.

1. A variable release name is covered, because the operation itself is refused.
2. A tag is enough when it is written with its full name, also when the name is a variable. A name that could be a branch stays apart, and the deletion of ordinary branches goes on. Cases for a variable under the full tag name and for a branch with its full name are in the test.
3. A branch whose short name looks like a version can be refused too. That is written in the record.

After that reading one line in an older test helper was changed: it counts the refusals of the hook and did not know the new one. The hook itself is the one that was read.

## Framework generality

The guard hook is the same for claude-code and codex-cli; it reads the text of a command and has no branch for one program.
