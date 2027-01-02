# The nightly copy on a second computer also holds work that was never pushed: side effects

**Change class:** correction — corrects: observed: a computer was lost together with code that had no copy anywhere else, and the nightly copy to a second computer, built after that, did not hold such work. — surface: the nightly backup copy between computers of the same agent.

Tier 1. Runtime file: src/core/backupUnpushed.ts (new), src/core/BackupSecondCopy.ts, src/core/BackupManager.ts, src/core/SafeGitExecutor.ts, src/core/jobFilesForBackup.ts, src/commands/server.ts, src/messaging/outbound-credential-guard.ts, src/data/awareness/no-data-loss.md, docs/specs/backup-off-machine-copy.md, scripts/lint-no-direct-destructive.js. Test file: tests/unit/backup-unpushed.test.ts (new), tests/unit/SafeGitExecutor-sourceTreeReadOk.test.ts, tests/unit/SafeGitExecutor-verb-classifier.test.ts, tests/integration/backup-second-copy-routes.test.ts, tests/e2e/owned-repos-alive.test.ts.

- **Harm removed.** A computer was lost together with code that had never been pushed and had no copy anywhere else. Since then the agent lists such work and sends one backup a night to a second computer, but that backup holds the files of the agent and not this work. A second loss would cost the same again.
- **Smallest change.** The pack that already travels every night gets one more folder: a Git bundle with the commits that no remote has as far as this computer knows, one patch for the unsaved changes of each work copy, and a sheet that names what was left out and why. The same worker, the same way to the other computer, the same newest three copies.
- **Left out on purpose.** No new timer, setting, message or store, and nothing is fetched or pushed. The content of files Git does not track is not copied, only name and size, because such files are often keys. Drafts kept outside the branches are not copied; they have their own number.
- **Over-block and under-block.** Over-block: a branch with one refused step stays out whole, also if the check was wrong about it. Under-block: an ordinary or encoded password can pass the check, and a new file that Git does not know yet is named but not copied.
- **Failure.** If this step fails, the ordinary backup is made and sent without it. A repository or branch that fails is counted with a fixed reason.
- **Does the server wait?** The history has 90 seconds and the unsaved changes have ten minutes together, in the worker of the nightly copy. The sender waits for that worker; the server itself does not.
- **Layer and authority.** No new right over the repositories: they are only read. Two Git commands that only read, for-each-ref and rev-list, join the list of reads allowed on the source of Instar itself. bundle counts as writing, in the program and in the code rule that checks for such commands, and runs only in the temporary folder. See docs/signal-vs-authority.md. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer packs only the repositories it owns itself and sends them to one other computer of the same agent, by the existing way. With one computer there is no such copy, as before.
- **External surfaces.** No new route, setting or button. GET /backups shows under secondCopy.unpushed how many repositories with such work the last pack held, how many were left out, and the reasons as counts.
- **Rollback.** Revert the commit. The nightly copy is then made without this folder, and copies already stored stay readable.
- LIVE: on for agents with a second paired computer and the list of repositories; nothing to set.

## Seen before

- **Searched:** the list of repositories without a copy, the nightly copy to a second computer, the credential check of the backup and of outgoing messages, and older helpers that copied a repository by hand.
- **Found:** a list that reports such work, and a nightly pack without it. An older helper did this for one agent home only.
- **Reused:** that list, the existing pack, worker and receiver, the path rules of the backup, and the existing credential check.
- **Not a repeat:** earlier changes showed the risk or copied the files of the agent. None copied the work itself.
- **Honest limit:** the check knows the common forms of keys and tokens. An ordinary password or an encoded one can pass it.

## Constitution check

One completed run on 31 December 2026 at 22:31 Pacific, 113 standards, 6 possible points. Two changed the text, four are kept:

- **"No remote has it" is known only from the last contact (Verify the State, Not Its Symbol):** changed. The paper now says it: the step asks nobody over the network. A commit this computer believes is at a remote, and which the remote has lost since, is not saved. Asking every remote each night would need its sign-in inside a worker that is kept without any.
- **The content of new files that Git does not know, and drafts outside the branches (Boundaries Come From Governance):** changed in the text. Both are still not saved, and the paper, the guide and the note for people now say so plainly. Such files are where keys usually lie, often without a form the check knows, so the content stays at home and the name and size are written down. The drafts have their own number, and that change is being built.
- **A branch with something that looks like a credential stays out (Signal vs. Authority):** kept. It stops nothing the agent does: the work stays where it is, the other branches travel, and the count says what is missing. The harm of the other way was seen: keys in old commits once had to be taken out of a stored history, and the copies of that agent stopped for weeks. In a trial of an earlier version on a real agent home most branches with work of their own travelled and a few stayed out.
- **The limit of 10 MB for one file (Judgment Within Floors):** kept. Each object is read whole into memory to be checked whole, several together up to 30 MB, beside a running server. The largest source file of Instar has 3.3 MB, three times below the limit. A larger file is counted as "size", so the number shows if the limit is ever wrong.
- **The newest three copies (Judgment Within Floors):** kept. That is how the nightly copy already works; this change neither adds nor moves it. The work is packed anew every night as long as it is on the computer, so it does not vanish from the copies after three days.
- **A second computer of the same agent as the place (An Instar Agent Always Serves a Team):** kept. Only repositories the agent owns itself, inside its own folders, are taken; a folder of a person or of another agent never. They go sealed to the computer that already holds the backup of the same agent, under the same owner.

## Framework generality

The copy runs in the server and does not depend on the AI program behind a session. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.
