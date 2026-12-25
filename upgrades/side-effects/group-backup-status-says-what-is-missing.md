# Side-Effects Review — The backup status says when no copy goes out

**Version / slug:** `group-backup-status-says-what-is-missing`

**Change class:** correction — corrects: observed: on 24 December 2026 the built-in backup of one agent was switched on and refused to start at both server starts of that day, and its status answer said nothing about it — surface: the git status answer of the server

1. **Harm, with its count:** on 24 December 2026 the built-in backup of one agent was switched on, but it refused to start at both server starts of that day, because the agent's folder is a source checkout. The status answer gave no hint. A setup that stops after the sign-in or before a repository exists is silent in the same way; no count of that case is known.
2. **Smallest change:** the existing status route adds one sentence when backup is switched on and one of three things is missing. Nothing else changes.
3. **Left out:** a message to the owner when the last copy that arrived is older than a day, and the record of the last push. Both are a separate piece of work.

## Decision points

- No decision is taken for anybody. The route reports; it starts, stops and repairs nothing.
- The three sentences: git tracking is not set up; no remote repository is connected; the built-in backup does not run in a source checkout. The last one does not say that there is no backup, because another copy may exist.

## Side-effects questions

1. **Over-block:** none. A project repository with a remote gets no sentence.
2. **Under-block:** a remote that exists but refuses the push is not noticed here; that belongs to the separate work on the last copy that arrived. A failed local read says nothing, because it is no evidence that the backup is missing.
3. **Level of abstraction:** the route that already answers the question about the state of the copy.
4. **Signal vs authority:** a signal only. See docs/signal-vs-authority.md.
5. **Interactions:** the route also reads the setting `gitBackup` when `git` is not set. The local read goes through the one door for git calls and ends after four seconds.
6. **External surfaces:** the answer of `GET /git/status` has one more optional field, `backupWarning`. It names no path, address or credential.
7. **Multi-machine posture:** machine-local by design. Each machine reports its own folder.
8. **Rollback cost:** revert the commit. Nothing is stored.

## Framework generality

No branch on claude-code, codex-cli or gemini-cli. The route is the same for every agent.

## Self-action

unbounded-self-action: no controller, timer, retry or job is added. One short local read happens when somebody asks for the status.

## 6b. Operator-surface quality

No screen, button or message changes. An agent that reads the status can now say in plain words why no copy goes out.

## 6c. Delight the user

Somebody who believes that a backup runs learns that it does not before the copy is needed.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added.

## Seen before

- **Searched:** the route, the class that manages the state repository, the class that pushes, their tests, and the records of the outage of 24 December 2026.
- **Found:** the pushing class refuses a source checkout on purpose and writes that only into the server's log.
- **Differs:** the refusal stays; it is now also said where somebody asks.

## Tests

- On the code before, 3 of the 4 route cases fail as expected; the fourth is the case that must stay silent.
- With the change all 4 pass; 124 unit, 121 integration and 59 end-to-end cases passed around it, none was left out.

## Constitution check

24 December 2026, 17:32 PT, one run on the final code, completed, 112 standards, ONE POINT (Verify the State, Not Its Symbol): when the local git read fails, the answer carries no warning, and somebody could take that for a working backup. ANSWER: the point is right as a limit, and it is left as it is. The answer never says that a backup is connected; without the new field it says no more than before. A failed read of the local folder is no evidence that the remote is missing, and a warning about it would be wrong in the ordinary case. Whether a copy really arrived cannot be seen from a remote's name at all; the separate work on the last copy that arrived answers that.

## Second-pass review

**Reviewer:** Echo's session No Security Stalls, not the author.

Concur with the review, at head d3b361bc of the code: the three cases and the silent case were read and tried through the real route. The sentence for the source checkout was changed on that reader's word, so that it does not claim that no backup exists.
