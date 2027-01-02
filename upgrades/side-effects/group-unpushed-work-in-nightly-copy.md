- **Harm:** A computer was lost together with code that had never been pushed and had no copy anywhere else. Since then the agent lists such work and sends one backup a night to a second computer, but that backup holds the files of the agent and not this work. A second loss would cost the same again.
- **Smallest change:** The pack that already travels every night gets one more folder: a Git bundle with the commits that no remote has as far as this computer knows, one patch for the unsaved changes of each work copy, and a sheet that names what was left out and why. The same worker, the same way to the other computer, the same newest three copies.
- **Left out on purpose:** No new timer, setting, message or store, and nothing is fetched or pushed. The content of files Git does not track is not copied, only name and size, because such files are often keys. Drafts kept outside the branches are not copied; they have their own number.

# Side-Effects Review — Group: the nightly copy on a second computer also holds work that was never pushed

**Version / slug:** `group-unpushed-work-in-nightly-copy`

**Change class:** correction — corrects: observed: a computer was lost together with code that had no copy anywhere else, and the nightly copy to a second computer, built after that, did not hold such work. — surface: the nightly backup copy between computers of the same agent.

## Summary of the change

addUnpushedTo() runs in the second-copy worker before the list of files is written. It freezes the local tips, asks Git once which of them no remote has, checks every object and change that would travel, and writes bundle, patches and index.json into the folder unpushed. Git runs without hooks, filters, prompts and network; the bundle is written from a temporary repository.

## Composition

The single member is upgrades/side-effects/unpushed-work-in-nightly-copy.md, with its plain record upgrades/side-effects/unpushed-work-in-nightly-copy.eli16.md and its release fragment upgrades/next/unpushed-work-in-nightly-copy.md.

## Decision-point inventory

None by a model. Fixed rules decide: who owns the repository, where its folders lie, what the existing credential check says, sizes and time.

## 1. Over-block

A branch stays out whole if one of its commits holds something that looks like a credential, an excluded name or a file over 10 MB. Other branches travel. The work stays on its own computer as before, and the count says so.

## 2. Under-block

Three kinds of work are still not saved: the content of a new file nobody has added to Git yet, drafts kept outside the branches, and a commit this computer believes is at a remote that has lost it since the last contact, because nothing is asked over the network. The check knows the common forms of keys and tokens. An ordinary password, a disguised value or an encoded one can pass it. The copy goes only to another computer of the same agent, over the sealed way the backup already uses.

## 3. Level-of-abstraction fit

Simplest sound route: the one place where the nightly pack is filled. The receiver checks every file of the pack against its list already and needs no change.

## Framework generality

The copy runs in the server and does not depend on the AI program behind a session. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.

## 4. Signal and authority

No new right over the repositories: they are only read. Two Git commands that only read, for-each-ref and rev-list, join the list of reads allowed on the source of Instar itself. bundle counts as writing, in the program and in the code rule that checks for such commands, and runs only in the temporary folder. See docs/signal-vs-authority.md. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made by a model. No model call is added.

## 5. Interactions

The limit for one check of an outgoing message stays 1 MB; only this step may check up to 10 MB at once. The list of repositories must be on, and a second computer must be paired; otherwise the pack is the same as before.

## 6. External surfaces

No new route, setting or button. GET /backups shows under secondCopy.unpushed how many repositories with such work the last pack held, how many were left out, and the reasons as counts.

## 7. Multi-machine posture

Each computer packs only the repositories it owns itself and sends them to one other computer of the same agent, by the existing way. With one computer there is no such copy, as before.

## 8. Rollback cost

Revert the commit. The nightly copy is then made without this folder, and copies already stored stay readable.

## Conclusion

Work that exists on one computer only is no longer lost with it, as far as the check lets it travel, and what stays behind is counted. Before this change twenty-one cases failed. Eighteen of them look for the saved work in the pack and do not find it, one looks for the counts in the answer of the server, and two hold the lists of Git commands that count as pure reading or as writing.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One pass a night, inside the copy that runs anyway. It tries nothing again by itself, keeps nothing between two nights, and the newest three copies replace the older ones.

## Evidence pointers

tests/unit/backup-unpushed.test.ts (new), tests/unit/SafeGitExecutor-sourceTreeReadOk.test.ts, tests/unit/SafeGitExecutor-verb-classifier.test.ts, tests/integration/backup-second-copy-routes.test.ts, tests/e2e/owned-repos-alive.test.ts. Before this change twenty-one cases failed. Eighteen of them look for the saved work in the pack and do not find it, one looks for the counts in the answer of the server, and two hold the lists of Git commands that count as pure reading or as writing.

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

## Second-pass review

**Reviewer:** echo-identity-and-security-levels and echo-machine-stewardship, two sessions that did not write the code, on 31 December 2026

**Verdict:** PASS on the code

1. The first version left a whole repository out for one refused commit. Now each branch is judged by itself, with everything it needs. A commit shared by two branches is checked once, and if it is refused, both stay out.
2. Tried on a real agent home, the first version copied nothing: the history was cut off at an old point, the guard for the source of Instar refused the reading, and large files could not be checked. All three causes are repaired, each with a case.
3. Files over 1 MB are checked whole, up to 10 MB. The reviewer refused checking in pieces, because a credential can lie across the border. The limit for outgoing messages did not change.
4. Only named reads are allowed on the source of Instar. Writing the bundle stays a guarded write and runs in a temporary repository.
5. A version between asked Git once for each branch and ran out of time. Now one question comes first, and only branches with work of their own go through the checks. If that question fails, each branch is asked singly as before.
6. A repository where only names were left out counted as copied. It now stands in no total and only in the sheet.
7. A copied index that looked newer than the files could hide a change made in the same second. The copy now keeps the time of the original.
8. The way back was tried twice with an earlier version, the one with the single question and without point 7: on an invented repository with every guard on, and read only on a real agent home. There every saved branch came back at the same commit in an empty repository that had received only the named bases. The final version was not run on the real home again; its results are the cases named under Evidence.
9. The long run found one list that had not followed: the code rule for writing Git commands did not know bundle. One word was added after the other runs, and the ten test files that read this rule ran again on the final version. The tenth ran on a Linux computer and again on a Mac: one case about the release history is skipped on Linux only and passed on the Mac, and one case that needs the GitHub program is skipped on both.
10. Identity read the source and the cases and ran no suite.
