# Answers given while a session starts are written down: side effects

**Change class:** capability — ladder: not applicable: the answers are given today already and none of them changes, the change only writes them down on the same machine, so there is no rollout to widen

Tier 1. Runtime file: src/monitoring/PermissionPromptAutoResolver.ts, src/core/SessionManager.ts, src/core/codexHookArm.ts, src/server/fileRoutes.ts and src/data/awareness/startup-answers.md. Test file: tests/unit/session-manager-account-owner-dialog.test.ts, tests/integration/file-routes-never-served-walk.test.ts and tests/e2e/permission-prompt-floor-alive.test.ts.

- **Harm removed.** When a session starts, Instar answers some questions of the program by pressing keys, for example whether a folder is trusted. Of the question, the choice and the reason nothing lasting was kept. If Instar takes one question for another, nobody can see it afterwards. No such mix-up was observed; that nothing is written was read in the code and is shown by the failing cases.
- **Smallest change.** The four places that press such a key now hand what they saw and what they chose to one small writer. It adds one file and no setting.
- **Left out on purpose.** Which keys are pressed, in which order, and when. No new question is answered, no additional look at the screen is taken, and the log of the watcher for open menus is as it was. The answers to Gemini and to the login menu of Antigravity are not written down here, see Framework generality.
- **Over-block and under-block.** Each line costs a short write to disk after the answer. The file is turned over when it is larger than 8 MB, and one older copy is kept. If the program ends in the middle of a start, the lines of that start can be lost. A question with more than seven lines to keep is left out whole, and the line says so.
- **Failure.** If the cleaning fails or is not certain, the line says "shown text left out". If the file cannot be written, the line is lost, the keys are the same and the session goes on.
- **Does the server wait?** No wait is added before a key. The lines are written after the exchange, one after the other, so a slow disk can hold the start up for the time of the write. When the Codex hooks are armed, the session is ended before the file is touched.
- **Layer and authority.** No authority changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The file stays on the machine where the session started. The sync between machines already leaves this folder out, and the backup does not take it in by default.
- **External surfaces.** One new file on the machine and one note for the agent that says where it is. No page, no message and no setting.
- **Rollback.** Revert the commit, but keep its two lines in the never-shown list of src/server/fileRoutes.ts. Then no new line is written, nothing reads the old file, and the file page goes on refusing it. The lines do no harm when no such file exists.
- LIVE: on with the installation

## Seen before

- **Searched:** every place in the source where Instar presses a key in a session, every existing log of answers, and the standard docs/specs/decision-replayability-standard.md.
- **Found:** the watcher for open menus keeps a log of its own answers in running sessions. It promises never to hold words of the screen, and the file page may show it. The standard asks that a choice made by Instar can be looked at again: what was offered, what was taken and why.
- **Differs:** the answers at the start of Claude Code and Codex were not in that log. They get a file of their own, because they hold a few cleaned lines of the question.

## Constitution check

One run on 1 January 2027, completed on this record against 113 standards, five possible points. Two of them changed the record, three are answered here.

- **Taking the change back would open the file to the file page.** Right. The way back now keeps the two lines that refuse the file, so nobody has to remember to remove it.
- **The closing sentence promised that every answer can be reviewed.** Right. It now says what a line holds when the screen could not be read safely: the question as the code understood it, the choice and the rule, and that the shown text was left out.
- **The limit of seven lines.** The questions that are supported have a heading, at most one folder line and at most four choices. A longer one is not cut, because a cut question could mislead. It is left out whole, and the line says so. The consent question keeps its two known warning sentences.
- **The file page refuses everything that begins with this name.** The name belongs to this record and its older copy. A file of another kind with the same beginning would be refused for reading on the file page only, and stays on the disk. The neighbouring private logs are listed in the same way.
- **No stages of a rollout.** The change gives no new answer and sends nothing. It is a local note about keys that are pressed today. A stage in which the note is not written would only keep the gap.

**Simplest route.** One writer, one file, four callers and no setting. The first draft used the existing log of the watcher. That log promises never to hold words of the screen, and the file page can show it, so the answers got a file of their own.

## Framework generality

claude-code: the consent question, the account question with its confirmation, the folder question and the browser offer. codex-cli: the folder question and the hooks question when its hooks are armed. gemini-cli: not covered. Its known questions, one of them about the trust in a folder, are answered by the helper for prompts when that helper is switched on, and this leaves a line in the server log only. antigravity-cli: not covered. Its menu for the kind of login is answered during a sign-in, with a line in the server log.
