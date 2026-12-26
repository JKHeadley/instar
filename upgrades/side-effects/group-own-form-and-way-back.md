# Side-Effects Review — Group: a form closes only itself, and a stopped server can go back one version

**Version / slug:** `group-own-form-and-way-back`

**Change class:** correction — corrects: observed: in trials on 25 December 2026 a form that closes itself after its answer closed another form opened in the meantime, and what was typed there was gone; when a new version did not come up at all, nothing could put the version before back, because only a running server can roll back; between 26 November and 2 December 2026 four plain requests for another model were each answered with a request to confirm — surface: the forms on eight dashboard pages and the command line, for going back one version and the instructions of agents

1. **Harm, one per member:** (1) Many forms close themselves 0.7 to 4 seconds after their answer. If another form was opened in that time, that one was closed and what was typed in it was gone. Shown on 25 December 2026 for 28 of the 29 places that work this way; no report of a person about it is known. (2) When a new version did not come up at all, there was no permitted way back: the only rollback lived in the server that did not start. (3) Four plain requests of the operator for another model were answered with a request to confirm, between 26 November and 2 December 2026. Twice the given yes was not recognised, and one change was made only after 98 minutes, not all of it because of the question.
2. **Smallest change:** (1) One shared function: the late step closes a form only if it is still its own. (2) One command, instar server rollback, that calls the rollback that exists already, plus one check of the two versions. It refuses every version older than 1.3.2216. (3) Three sentences of the instructions say that the message itself is the confirmation when it comes from the operator of that conversation; the updater replaces the old sentences on installed agents, exact text only.
3. **Left out:** (1) When forms close, what they say and what they send; the two places that already had their own check. A look at the installed pages is owed. (2) Stopping and starting the server, any use that starts by itself, and a new version so broken that not even its command line loads. No real machine has used the command yet. (3) A new route, a new check in the server and a new switch. A request about another conversation, from another person or refused by the server still goes through the proposal.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The late step closes a form only if it is still the one that asked for it | group-own-form-and-way-back.md | upgrades/side-effects/own-form-and-way-back.eli16.md |
| One command that calls the existing rollback; nothing calls it by itself | group-own-form-and-way-back.md | upgrades/side-effects/own-form-and-way-back.eli16.md |
| Three sentences of the instructions, exact old text only; no route or setting changes | group-own-form-and-way-back.md | upgrades/side-effects/own-form-and-way-back.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A version older than 1.3.2216 is refused even where it could have been put back, and a port held by another program is taken for a running server.
2. **Under-block:** A form that is left open closes itself as before, also while its answer is still being read. A server that is still starting does not answer yet and is not seen; whoever runs the command makes sure that the server and its launcher are stopped. An agent can take an idea for a request; the text names that case and says to ask there, and one more write undoes a wrong change. The record of a direct write names the agent and not the person who asked.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority over a running agent: the command can only do what the existing rollback allows, or less, and nothing calls it. The word for a model change stays with the operator of the conversation; only the second question goes. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. If the late step no longer finds its form, it closes nothing and only brings the page up to date. The copy beside the install is used up by it, as by the existing rollback; the check under the swap lock stops it if the installs change meanwhile. The server still waits for an idle moment and still refuses a value it does not know.
6. **External surfaces:** The forms on Agents, What I may do, Development, Permission slips, Promises, Schedule, Passwords & keys and Sessions keep what is typed in them; One new command and one note for agents; A plain request for another model gets no second question.
7. **Multi-machine posture:** machine-local by design: the forms live in the open page, and each machine has its own install, kept copy and instruction files.
8. **Rollback cost:** revert the commit, or one member's files. The updater rewords three sentences in the instructions of installed agents, exact old text only; reworded files keep the new text after a revert. No other stored data changes.

## Framework generality

No difference: the dashboard and the command for going back are the same for an agent on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added. The new command runs only when somebody runs it.

## Tests

- The forms: with the old code exactly nine of 18 cases of the new test file fail; with the change, joined with main, 1,568 of 1,568 cases of 74 files pass (1,542 unit, 12 integration, 14 end to end), none skipped.
- The way back: without the command its new test file cannot load; with it 359 of 359 cases of 21 files pass (349 unit, 9 integration, 1 end to end), none skipped. That it opens no vault is known from reading the code, not from a test.
- The instructions: with the old text exactly the four new cases of 18 fail; with the change 552 of 552 cases of 19 files pass (511 unit, 29 integration, 12 end to end), none skipped.

## 6b. Operator-surface quality

No new button; one new command, and one question less to answer.

## Agent proposes, operator approves

This change touches dashboard/console/mandates.js, the page of the permission slips. It changes only what happens after a successful answer: the form closes itself (closeSheetOf(panel)) and no longer another form that was opened meanwhile. That holds for four forms: declining a request, letting a person act, ending a slip, and writing a slip by hand.

1. **Does the operator approve a pre-filled request rather than construct one?** For a request of an agent, yes, as before: the operator approves or declines the request that is there. The forms in which the operator writes a slip by hand or lets a person act existed before and are the operator's own act, with the PIN. This change adds no form, no field and no way for an agent to fill one in.
2. **Is the authority text authored by the server from structured data?** Unchanged. No text on the page, no request to the server and no field of one is changed.

## 6c. Delight the user

What somebody types stays, and a version that does not start is not the end of the road.

Before: upgrades/side-effects/shots/a-form-closes-only-itself/before-390.png
After: upgrades/side-effects/shots/a-form-closes-only-itself/after-390.png
Before: upgrades/side-effects/shots/a-form-closes-only-itself/before-1280.png
After: upgrades/side-effects/shots/a-form-closes-only-itself/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The late step of a form keeps its time; the command runs once.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all three runs completed; every point is answered in the member's record: one for the forms, 112 standards, one possible point that is answered in its record, one for the way back, 112 standards, six possible points that are answered in its record, one for the instructions, 112 standards, five possible points that are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built none of these changes):** upgrades/side-effects/shots/a-form-closes-only-itself/before-390.png, upgrades/side-effects/shots/a-form-closes-only-itself/before-1280.png show the page after the late step, the form that was just opened is gone; upgrades/side-effects/shots/a-form-closes-only-itself/after-390.png, upgrades/side-effects/shots/a-form-closes-only-itself/after-1280.png show that form still open, with the text typed in it.

## Member: A form in the dashboard closes only itself

- **Harm:** many forms close themselves 0.7 to 4 seconds after their answer. If you close such a form yourself and open another one in that time, the other one is closed, and what you typed in it is gone. Shown on 25 December 2026 for 28 of the 29 places that work this way. No report of a person about it is known.
- **Smallest change:** the late step closes a form only if it is still the one that asked for it.
- **Left out on purpose:** when forms close, what they say and what they send; the two places that already had their own check (one on Messages, one on Agents).

### Summary of the change

ui.js gets one small function, closeSheetOf, which closes the open form only if it contains the given line. The late steps of eight pages use it. Tier 1, the lightest of the review levels: page behaviour only, undone by a revert.

### Decision-point inventory

None. It decides only whether a form that is already finished may still be closed.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A form left open closes itself as before, also while you still read its answer.

### 3. Level-of-abstraction fit

Simplest sound route: the one shared file for forms; every page asks it instead of checking by itself.

### Framework generality

No difference: the pages are the same for an agent on any framework, claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The change to the line under a session message (1171) lies under this one on Sessions. The page behind the form is read again as before; that never closes a form.

### 6. External surfaces

Forms on the pages Agents, What I may do, Development, Permission slips, Promises, Schedule, Passwords & keys and Sessions. No route, request format or stored data changes.

### 6b. Operator-surface quality

No control is moved or added, and no text changes. The primary action of every form stays the same. No raw values or ids are added. At 390 pixels nothing runs off the side.

### 6c. Delight the user

You can go on at once, and nothing you type is taken away.

1. Clear visual hierarchy: unchanged.
2. One obvious next action: the form you are in stays open.
3. Calm spacing and type: unchanged.
4. No internal ids or raw formatting: none.
5. Polish matched across surfaces: the same on phone and computer, and on all eight pages.

The pictures show both versions with made-up entries, at 390 by 844 and 1280 by 728 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone.

A new request is being typed while the form before it closes itself. Phone

- Before: upgrades/side-effects/shots/a-form-closes-only-itself/before-390.png

![Before: A new request is being typed. Phone](shots/a-form-closes-only-itself/before-390.png)

- After: upgrades/side-effects/shots/a-form-closes-only-itself/after-390.png

![After: A new request is being typed. Phone](shots/a-form-closes-only-itself/after-390.png)

A new request is being typed while the form before it closes itself. Computer

- Before: upgrades/side-effects/shots/a-form-closes-only-itself/before-1280.png

![Before: A new request is being typed. Computer](shots/a-form-closes-only-itself/before-1280.png)

- After: upgrades/side-effects/shots/a-form-closes-only-itself/after-1280.png

![After: A new request is being typed. Computer](shots/a-form-closes-only-itself/after-1280.png)

### 7. Multi-machine posture

No state. Everything lives in the open page.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

A form closes itself and nothing else. The page Passwords & keys of both versions in Chrome on 25 December 2026, made-up entries, at both sizes: cancel a request, close that form, open "Ask someone for one" and type. Before, the new form is gone with its text after 1.6 seconds; after, it is still open with its text. The same with one form on each of the eight pages in a trial without a browser window.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/console-late-close.test.ts. The page Passwords & keys of both versions in Chrome on 25 December 2026, made-up entries, at both sizes: cancel a request, close that form, open "Ask someone for one" and type. Before, the new form is gone with its text after 1.6 seconds; after, it is still open with its text. The same with one form on each of the eight pages in a trial without a browser window.

### Seen before

- **Searched:** the eight pages, the shared file for forms, the tests, open pull requests and waiting changes.
- **Found:** one place, on Messages, already checks that its own form is still open; 28 others closed whatever was open.
- **Differs:** that check looks at one form on one page. This change puts the same rule into one shared function.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is it called done without a look at a live dashboard?** No. The record says that the trials and pictures show made-up entries, and not a live dashboard. The shipped pages of both versions were driven from the click to the answer, one form on each of the eight pages, and one page in Chrome at both sizes. A look at the installed pages stays owed, and is written down as such.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of 4e87196b on 25 December 2026, with the four pictures opened. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. The shared function closes only when the given piece of the page lies in the open form. The reader looked at all 28 places: the piece lies in the form, or on the page behind it. In the second case the form that asked for the PIN has closed by itself before, so nothing stays open by mistake.
2. `done` of the shared button now receives the box of the button. Only promises.js hands a function straight in, and that one takes no argument.
3. On Passwords and Sessions the late step asks about the box and not about the status line: "Keep it" pressed during the request takes the line away. One case covers it.
4. Sessions leaves the page only when no other form is open; otherwise the change of page would take that form away again.
5. The test holds the late step itself and waits for no clock. The planned red run was accepted: exactly nine of 18.

**Pictures reviewed (Ladder Operations):** before-390.png, after-390.png, before-1280.png and after-1280.png. All four were opened by the reviewer.

Tier 1. Runtime file: dashboard/console/ui.js, agents.js, allowed.js, development.js, mandates.js, promises.js, schedule.js, secrets.js and sessions.js. Test file: tests/unit/console-late-close.test.ts.

- **Harm removed.** Many forms close themselves 0.7 to 4 seconds after their answer. If you close such a form yourself and open another one in that time, the other one is closed, and what you typed in it is gone. Shown on 25 December 2026 for 28 of the 29 places that work this way. No report of a person about it is known.
- **Smallest change.** The late step closes a form only if it is still the one that asked for it.
- **Left out on purpose.** When forms close, what they say and what they send; the two places that already had their own check (one on Messages, one on Agents).
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: a form that you leave open closes itself as before, also if you are still reading its answer.
- **Failure.** If the late step finds its form no longer there, it closes nothing and only brings the page up to date.
- **Does the server wait?** No. This runs in the browser.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. Everything lives in the open page.
- **External surfaces.** Forms on the pages Agents, What I may do, Development, Permission slips, Promises, Schedule, Passwords & keys and Sessions. No route, request format or stored data changes.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the eight pages, the shared file for forms, the tests, open pull requests and waiting changes.
- **Found:** one place, on Messages, already checks that its own form is still open; 28 others closed whatever was open.
- **Differs:** that check looks at one form on one page. This change puts the same rule into one shared function.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is it called done without a look at a live dashboard?** No. The record says that the trials and pictures show made-up entries, and not a live dashboard. The shipped pages of both versions were driven from the click to the answer, one form on each of the eight pages, and one page in Chrome at both sizes. A look at the installed pages stays owed, and is written down as such.

### Framework generality

No difference: the pages are the same for an agent on any framework, claude-code, codex-cli or gemini-cli.

## Member: Going back to the previous version also works with the server stopped

Tier 1 by size, read by two people because it decides about a downgrade. Files: src/commands/serverRollback.ts (new), src/core/UpdateChecker.ts, src/cli.ts, src/data/awareness/server-rollback.md (new), tests/unit/server-rollback.test.ts (new), tests/whole-src-scan-tests.json, upgrades/next/server-rollback.md.

- **Harm removed.** When a new version did not come up, there was no permitted way back: the only rollback lived in the server that did not start.
- **Smallest change.** One command that calls the existing rollback, plus one check of the version pair. No guard is rebuilt: below the version from which every guard agrees, the command refuses.
- **Left out on purpose.** Stopping and starting the server, and any use that starts by itself.

### Review

- **Over-block.** A target older than 1.3.2216 is refused even where the guards of a running server would have agreed. A port held by some other program is taken for a running server.
- **Under-block.** A server that is still starting does not answer yet and is not seen. Whoever runs the command makes sure that the server and its launcher are stopped. If the installs change meanwhile, the check under the swap lock stops the rollback.
- **Not helped.** The command is part of the installed version. A new version so broken that not even its command line loads has no way back through it; the installation program must know that case and say so.
- **The guards.** Two hooks and a guard for Antigravity, one hook and one guard for the pairing policy. At the limit each says yes and changes nothing; just below its own limit each acts. The test asks the real ones, and it turns red when a guard or hook is registered anywhere else in the program.
- **The pair.** The installed version must be readable and the one the command belongs to, and the copy must be strictly older. This is asked before any guard, because the updater does not ask guards about a target that is not older.
- **No download.** Only the local copy may take over, also without live delivery records.
- **Settings.** Only the port and the address are read, straight from the file. The usual loader opens the vault and may write the file, so it is not used here. Unreadable settings refuse.
- **What stays.** Minimum build, custody, capability check, comparison with live records and the swap lock are the ones of the existing rollback.
- **Layer and authority.** See docs/signal-vs-authority.md. No new authority over a running agent; the command can only do what the existing rollback allows, or less.
- **What is written.** The same as by the existing rollback: the two install folders, their generation, the cleared rollback record, and the start helper if it lacks the recovery step.
- **Interactions.** The version that did not come up is removed after the swap, as in the existing rollback. The copy beside the install is used up by it.
- **External surfaces.** One new command and one note for agents. No route.
- **Multi-machine posture.** Machine-local by design: each machine has its own install and copy.
- **Migration.** None. The note reaches existing agents with their next update.
- **Rollback cost.** Revert the commit; the command is gone, nothing it wrote stays.

### Seen before

- **Searched:** the commands of the server, the places that restore an install, the registrations of guards.
- **Found:** the start helper restores the kept copy when the install folder is empty or cannot start as a program. It does not help when the program starts and the server then fails.
- **Differs:** this command is for that second case, and a person or an installation program decides it.

### Constitution check

One run on the full text, 112 standards, six findings.

- **Changed because of it.** The refusal no longer claims that the server answers. It says that something may be listening there, names the port and says that nothing was changed.
- **Verify the State (a refused connection is no proof of a stopped server).** Right, and named above. The command does not claim it either, and its note says to stop the launcher first and to make sure that no start is under way. The swap itself happens under the swap lock.
- **No Manual Work; The Person Decides.** Stopping and starting belong to the installation program, which does both today and is run by the agent. This command is the step that was missing in it.
- **Judgment Within Floors.** A target below the limit might pass in single cases. Finding that out needs the data of a running server, and the kept copy is the version before, not one that is hundreds of releases old.
- **Maturation Path.** The class line gives the reason now: nothing calls the command, so there is no behaviour to switch on step by step.

### Framework generality

The command is about the installed program and is the same for every engine; it starts no session.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: A plain request for another model is carried out without a second question

Four times the operator plainly asked for another model in a conversation and was asked to confirm the same thing again. Twice the "yes" was not recognised, and one change took 98 minutes.
The instructions now say that the message itself is the confirmation when it comes from the operator of that conversation, and installed agents get the new wording.
Left out: a new route, a new check in the server and a new switch. The direct route exists and is used already.

### Summary of the change

Three sentences in the Topic Profile section of `src/scaffold/templates.ts` and in the matching text of `src/core/PostUpdateMigrator.ts` are reworded. The updater replaces the three old sentences on installed agents, exact text only. No route, setting or program behaviour changes.

### Decision-point inventory

One, and it is the agent's: is this a plain request of the operator about this conversation? If yes, write. If something is missing, ask. Otherwise propose.

### 1. Over-block

Less is held than before. Nothing new is blocked.

### 1b. Simplest robust route

Removing the second question is the change. A check in the server would add a part and would not know better than the agent whether a sentence was a request.

### 2. Under-block

- An agent can misread an idea as a request. The text names that case and says to ask there. A wrong change is undone by one more write.
- The direct route does not know whose message led to the write. In Telegram it checks only that the conversation has a bound operator. An app or Slack conversation has none; there the conversation's own record decides, and the proposal route refuses such a conversation, so the direct write is the only way there. That is so today, and this change does not alter it. The rule that the message must come from the operator stands in the text only.
- The record of a direct write names the agent's token as the writer and not the operator. A confirmed proposal names the operator. So the record alone no longer shows who asked; the conversation does.

### 3. Level-of-abstraction fit

The needless question came from the instructions, so the instructions are changed.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the authority stays with the operator. The message is the operator's own act; a second message adds no authority.

### 4b. Judgment-point check

The judgment is the agent's in the conversation, with the case for a question named. No word list decides it.

### 5. Interactions

A change of model or engine can start a new conversation with the recent history only. That was so after a "yes" too. The server still waits for an idle moment and still refuses a value it does not know. The sentence about direct owner model orders now says that other requests about another conversation use the proposal.

### 6. External surfaces

None.

### 6b. Operator-surface quality

One message less for the operator to answer.

### 6c. Delight the user

A person who says "use Fable here" gets it, and hears when it is running.

### 7. Multi-machine posture

Each machine rewords its files at its own update. Until then its agents may ask as before.

### 8. Rollback cost

A revert. Files that were already reworded keep the new text, because the updater has no way back; a further rewording would be needed.

### Framework generality

The wording is the same for every engine. The updater writes it to CLAUDE.md, AGENTS.md and GEMINI.md where they exist.

### Self-action

None.

### Related work

The proposal route and its "yes" stay for the cases named above.

### Seen before

Yes, four times, as said above. The question was not the only cause of the lost time: practice mode, a busy session and a "yes" read by the wrong machine had their share, and this change does not touch those.

### Class-Closure Declaration

unbounded-self-action: n/a, no loop, timer or retry is added.

### Tests

Four new cases in `topicProfileMigrations.test.ts`: the template carries the rule and the updater has nothing to change there; an agent without the section gets the new rule; the old wording is replaced once and the agent's own lines stay; AGENTS.md and GEMINI.md are reworded too.

Results on 25 December, joined with the main line of that hour: without the change exactly these four cases fail and the other 14 of that file pass; with it 19 test files pass, 552 cases, none skipped.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code. PASS, by reading only, read at 1c91e6ca and d35f7041: before and after the two small changes that followed the constitution check (below). No change of code was asked. It confirmed the exact replacement in all three files, that nothing later in the update brings the old text back, and the statement in section 2, to which its note on app and Slack conversations was added.

### Constitution check

One run at 20:58 Pacific on 25 December on this record and the patch, by the session for constitutional alignment, 112 standards, five advisory findings. Two led to a change.

- **"Verify the State, Not Its Symbol":** right. The case named Codex and Gemini and looked at AGENTS.md only. It now writes and reads GEMINI.md as well.
- **"Judgment Within Floors":** right about the wording. "Ask one question only when something is missing" could be read as a limit of one question. It now says "Ask only when something is missing".
- **"Know Your Principal" (Rule 28):** so today and unchanged, named in section 2. The rule that the message must come from the operator stands in the text, and a request from anyone else goes through the proposal.
- **"Attributed Statements Trace to Their Source":** so today for every direct write, named in section 2. The conversation keeps the operator's words. A pointer in the record would be a change of the route and is left out here.
- **"Every Authorization Is a Candidate Standing Grant" (Rule 104):** a request about another conversation keeps the way it has today, because a mistaken target would change a conversation the operator is not looking at. The four observed cases were all about the conversation itself.
