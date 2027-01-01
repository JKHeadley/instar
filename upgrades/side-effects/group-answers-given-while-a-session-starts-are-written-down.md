- **Harm:** when a session starts, Instar answers some questions of the program by pressing keys, for example whether a folder is trusted. Of the question, the choice and the reason nothing lasting was kept. If Instar takes one question for another, nobody can see it afterwards. No such mix-up was observed; that nothing is written was read in the code and is shown by the failing cases.
- **Smallest change:** the four places that press such a key now hand what they saw and what they chose to one small writer. It adds one file and no setting.
- **Left out on purpose:** which keys are pressed, in which order, and when. No new question is answered, no additional look at the screen is taken, and the log of the watcher for open menus is as it was. The answers to Gemini and to the login menu of Antigravity are not written down here, see Framework generality.

# Side-Effects Review — Group: answers given while a session starts are written down

**Version / slug:** `group-answers-given-while-a-session-starts-are-written-down`

**Change class:** capability — ladder: not applicable: the answers are given today already and none of them changes, the change only writes them down on the same machine, so there is no rollout to widen

## Summary of the change

StartupAudit takes the screen on which the code decided, the key and its rule, and uses the next look that the code takes anyway to say whether the question is gone, still there or unknown. After the last key of some questions no further look exists; then it says unknown. shownDialog picks the lines of the question and its choices, at most seven, cleans them with the shared cleaner and blacks out logins. The writer opens the file for its owner only. This file mode is claimed for macOS and Linux, not for Windows.

## Composition

The single member is upgrades/side-effects/answers-given-while-a-session-starts-are-written-down.md, with its plain record upgrades/side-effects/answers-given-while-a-session-starts-are-written-down.eli16.md and its release fragment upgrades/next/answers-given-while-a-session-starts-are-written-down.md.

## Decision-point inventory

None is added. The fixed words name the rules that exist; they decide nothing.

## 1. Over-block

The file page refuses every file whose path begins with logs/startup-answers or .instar/logs/startup-answers. Nothing else is refused.

## 2. Under-block

The cleaning knows the usual forms of keys and logins. A secret in an unusual form inside the question itself could stay readable in the local file. Only the question and its choices are kept, never the rest of the screen. A screen in an unknown form is left out whole or reduced to its choices.

## 3. Level-of-abstraction fit

Simplest sound route: the four places that press the keys. Only they know the screen on which the decision was taken.

## Framework generality

claude-code: the consent question, the account question with its confirmation, the folder question and the browser offer. codex-cli: the folder question and the hooks question when its hooks are armed. gemini-cli: not covered. Its known questions, one of them about the trust in a folder, are answered by the helper for prompts when that helper is switched on, and this leaves a line in the server log only. antigravity-cli: not covered. Its menu for the kind of login is answered during a sign-in, with a line in the server log.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The watcher for open menus keeps its own log, its own words and its own rules. It does not read the new file, so an answer at a start is never taken for a menu that still stands.

## 6. External surfaces

One new file on the machine and one note for the agent that says where it is. No page, no message and no setting.

## 7. Multi-machine posture

The file stays on the machine where the session started. The sync between machines already leaves this folder out, and the backup does not take it in by default.

## 8. Rollback cost

Revert the commit, but keep its two lines in the never-shown list of src/server/fileRoutes.ts. Then no new line is written, nothing reads the old file, and the file page goes on refusing it. The lines do no harm when no such file exists.

## Conclusion

An answer that Instar gives in one of the four places while Claude Code or Codex starts leaves a local line with the question as the code understood it, the choice and the rule. Where the screen could be read safely, its words stand beside that. Where it could not, the line says so, and that one answer can be judged only by its rule. No answer is different because of the change. On the main branch exactly 14 of the 44 cases in the three test files fail, each on a comparison: no answer at a start leaves a line, and the file page would show such a file. With the change all 44 pass.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No repeat, start or timer is added. One line is written for each key that is pressed today already.

## Evidence pointers

tests/unit/session-manager-account-owner-dialog.test.ts, tests/integration/file-routes-never-served-walk.test.ts and tests/e2e/permission-prompt-floor-alive.test.ts. On the main branch exactly 14 of the 44 cases in the three test files fail, each on a comparison: no answer at a start leaves a line, and the file page would show such a file. With the change all 44 pass.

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

## Second-pass review

**Reviewer:** echo-codex-builder-one, not the author
**Verdict:** PASS on the code, after one finding that is repaired

- The finding: when the Codex hooks are armed, the file was written before the session was ended, so a slow disk could have held up the cleaning up. Now the session is ended first, and a case checks the order.
- echo-identity-and-security-levels looked at the cleaning and at the place of the file and passed both. Its findings are repaired: a display name after two spaces stayed readable, and older text above a short question could be kept. Now only the two known warning sentences or a question that touches the choices are kept.
- Both read the difference and ran nothing. The runs stand below as evidence of their own.
