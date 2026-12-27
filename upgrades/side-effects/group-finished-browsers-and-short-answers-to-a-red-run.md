# Side-Effects Review — Group: every agent closes the browsers it finished with, and a red file at GitHub asks only for itself

**Version / slug:** `group-finished-browsers-and-short-answers-to-a-red-run`

**Change class:** correction — corrects: observed: on 26 November 2026 a computer was overloaded, with browsers nobody managed among the causes, and on 26 December 2026 a page with text typed into a frame was read as holding no unsent text; on 27 December 2026 at 05:04 a red run at GitHub named one test file and started a full check of main by day — surface: the browser clean-up of agents other than the development agent, and its check for unsent text and the check of main on the coordinating machine

1. **Harm, one per member:** (1) On 26 November 2026 a computer was massively overloaded, with browsers nobody managed among the causes, and had to be restarted. Since 25 December one development agent closes the browsers it finished with; every other agent only takes a note. On 26 December a trial on a real page showed that text typed into a frame was not seen, so that browser could have been closed and the text lost. (2) GitHub tests main about once an hour. When it names a red file, our machine should run that file. Instead it ran a full check of main, which keeps a machine fully busy for 20 to 35 minutes. Seen on 27 December 2026; two such reds came within one hour.
2. **Smallest change:** (1) The clean-up no longer asks whether this is a development agent. The check for unsent text also reads the frames of the page, open page components, and fields whose starting value moves along with the text. A frame of another site cannot be read, so it keeps the browser open. LIVE: on with the installation. (2) The question keeps its few files while the clock brings the full check, once a day at night. It does not count as a request for that check and does not use up its place in front. LIVE: on with the installation.
3. **Left out:** (1) Other programs than the browsers the agent opened, the time limits, browsers found without a note, Linux and Windows, and everything about restarting a computer. (2) The full check itself, and everything that follows when the named files fail here too.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Only a finished browser of the agent itself is asked to quit, and unsent text keeps it open | group-finished-browsers-and-short-answers-to-a-red-run.md | upgrades/side-effects/finished-browsers-and-short-answers-to-a-red-run.eli16.md |
| A question about named files stays small while the clock brings the full check | group-finished-browsers-and-short-answers-to-a-red-run.md | upgrades/side-effects/finished-browsers-and-short-answers-to-a-red-run.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the browsers `machineMaintenance.browserCare.dryRun: true` makes the round only take notes, as before this change. For the red files a revert does.

## Side-effects questions

1. **Over-block:** A page with a frame of another site, for example an advertisement, keeps its browser open even if nothing was typed. That is the safe side.
2. **Under-block:** Text that a page keeps only in its own drawing, or in a closed page component, is not seen, as before. A person who only reads in a window of the agent and is away for more than five minutes can find it closed; the page can be opened again. If the clock is off or cannot be read, or main is suspect, a red file still starts the full check, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. The round for browsers follows the same rules as on the development agent, and what it cannot read keeps a browser open. A pass of a few files is told as a pass of those files and never as a green main. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. If the list of programs, the time since the last key press, a sign-in repair or the download folder cannot be read, no browser is closed. A run of a few files moves no record that proves main, and the full check still comes at its hour.
6. **External surfaces:** Browser windows that an agent opened itself and finished with disappear by themselves on a Mac; At GitHub nothing is different.
7. **Multi-machine posture:** each computer cares for its own browsers, from the day it is updated. Only the machine that leads the line reads the runs at GitHub and answers with its own tests.
8. **Rollback cost:** revert the commit, or one member's files. Agents other than the development agent then only take notes again. One sentence in the guide of an agent stays until a later update corrects it. Nothing stored has to be put back.

## Framework generality

Both changes are the same for claude-code, codex-cli and gemini-cli: one is about browsers an agent opened, the other about test runs of our own.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The browser clean-up: without the change, with the new tests, 5 of 59 unit cases fail and none was skipped; with it, joined with main, the 323 named files pass: 20092 of 20105 unit cases, 352 integration and 373 end to end. The 13 left out need a helper script or a voice program that the test machine does not have.
- The red files of GitHub: without the repair 4 of 6 new cases pass and exactly the two planned ones fail; with it, joined with main, all 4482 cases of the 209 named files pass, none skipped.

## 6b. Operator-surface quality

No new button or page. The guide of an agent now says that it asks a finished browser to quit.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: guard. The round for browsers already runs every 15 minutes; it checks at most five, asks each one once and never forces it (tests/unit/machine-maintenance-browser-care.test.ts). A red run at GitHub starts one run of its own files and nothing more when they pass (tests/unit/localVerify/hostRedOwnFiles.test.ts).

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run each), every run completed; every point is answered in the member's record: seven possible points for the browser clean-up, each answered in the record, two possible points for the red files of GitHub, both answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Every agent closes the browsers it opened and finished

- **Harm removed.** On 26 November 2026 an owner found a computer massively overloaded, with browsers nobody managed among the causes, had to restart it, and asked that the improvement goes to all agents. Since 25 December one development agent closes the browsers it finished with; every other agent only takes a note. And on 26 December a trial on a real page showed a gap: text typed into a form inside a frame was not seen once the cursor stood elsewhere, so that browser could have been closed and the text lost.
- **Smallest change.** The clean-up no longer asks whether this is a development agent. The check for unsent text also reads the frames of the page, open page components, and fields whose starting value a page program moves along with the text. A frame of another site cannot be read, so it keeps the browser open, however small or hidden; only two known pages without any field do not count.
- **Left out on purpose.** Other programs than the browsers the agent opened, the time limits, browsers found without a note, Linux and Windows, and everything about restarting a computer.

### Over-block and under-block

A page with a frame of another site, for example an embedded advertisement, keeps its browser open, even if nothing was typed and even if the frame is hidden. Two known technical pages without any field do not count. Of the two real pages looked at for this, one stays open for this reason. So does a field that the page filled by itself, unless the page marks it as out of reach for people, and an untouched slider or colour field. That is the safe side; the list names the reason. Text that a page keeps only in its own drawing, not in a field, is not seen; that was so before. A closed page component cannot be seen either. Browsers found without a note are listed and never closed. A person who reads in a window of the agent without typing, and is away for more than five minutes, can find it closed; the page can be opened again.

### Failure modes

If the list of programs, the time since the last key press, the sign-in repair or the download folder cannot be read, nothing is closed. Three failed rounds in a row pause the clean-up for a day.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, bounded. The round that already runs every 15 minutes checks at most five browsers, asks each one once and never forces it; tests/unit/machine-maintenance-browser-care.test.ts holds that.

### Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

### Multi-machine posture

Each computer cares for its own browsers. It takes effect on a computer when that computer is updated.

### Team posture

There is no new permission. On a computer shared by several agents each one closes only the browsers from its own profile folder.

### Rollback cost

Revert the commit. The other agents then only take notes again. No setting and no stored record has to be put back. The update rewrites one sentence in the guide of an existing agent; after going back that sentence still says that the agent asks finished browsers to quit, until a later update corrects it. A browser that was already closed can be opened again; its sign-in is kept.

### Seen before

- **Searched:** the change that let the development agent close its browsers, its design text, and open changes that touch the same files.
- **Found:** the change of 25 December 2026 that made the clean-up act on a development agent and left every other agent with notes only.
- **Differs:** that one stopped at one agent and did not read frames.

### Constitutional review

One run on this record on 26 December 2026, completed, seven possible findings.

- **Verify the State, Not Its Symbol.** Right about the blind spots, and they are named above. The reading before this change saw fewer of them; three more kinds are now found. Closing also needs a reason of its own: the agent said it is finished, its declared time is over, or its session is gone. "No text found" alone never closes a browser.
- **Judgment Within Floors, a person who only reads.** Known and named. It concerns a window the agent opened, after five minutes without any key or mouse; the page can be opened again. A person's own browser is never looked at.
- **Judgment Within Floors, the interval, the number per round and the pause of a day.** These limits stood before and are not changed here. They only make the clean-up slower; a sixth browser is looked at in a later round.
- **Judgment Within Floors, the veto for frames and filled fields.** On purpose. Keeping a browser costs memory, closing one can cost somebody's text. The number of pages kept for this reason is being counted.
- **An Agent Always Serves a Team.** The clean-up knows browsers, not people. Everybody who uses a window of the agent has the same protection: unsent text and the last five minutes.
- **Attributed Statements Trace to Their Source.** The owner's message is kept with its number in our private record; this public text names the day only.

### Second-pass review

**Reviewer:** Ladder Operations, which did not write the change

Read in four versions on 26 December 2026, the last one at head 1bfa6b7d. Result: PASS for the code. On 27 December it was put on a newer main; the changed lines are the same, and one comment line now stands beside a new setting of another change. The reader looked at that place again: PASS stays. The runs are read separately.

What the reading changed on the way:

1. Text in a field whose starting value a page program moves along with it, and text in an open page component, was read as "nothing typed". Both are found now, tried in a real browser.
2. The kind of a field is read only from fields. A drawing in the page, or a form with a field named "type", would otherwise have kept its browser open for good.
3. A second reader, Project Momentum, asked that a frame of another site counts however small or hidden it is. That is so now; only two known pages without any field are left out.

### Framework generality

The change is framework-agnostic: it is about browsers an agent opened and has no branch on claude-code, codex-cli or gemini-cli.

## Member: A red run at GitHub asks only for its own files

### What this change holds

Harm. GitHub tests main about once an hour. When it reports a red file, our own machine should run that file. Instead it ran a full check of main, which keeps the Studio fully busy for 20 to 35 minutes. By day this could happen again with every such red.
Smallest change. The question keeps its few files while the clock brings the full check of main, once a day at night. It no longer counts as a request for that check and does not use up its place in front.
Left out. The full check itself stays as it is, and so does everything that follows when the files fail here too. No setting is added.

### Decision points

One: whether a question about the red files of GitHub becomes the full check that is due. It does not while the clock brings that check: this machine has checked main itself before, the daily clock is on, and main is healthy. In every other case it does, as before.

### Over-block and under-block

None for the answer itself: the named files run on the newest main, and if they fail the full check follows at once.

### Failure modes

If the clock is off, cannot be read, or main is suspect, the question becomes the full check, as before. A run of a few files moves no record that proves main.

### Self-action

One run of the named files for each red at GitHub, as before. It starts less than before, never more.

### Class-Closure Declaration

`unbounded-self-action`: guard, a red at GitHub starts one run of its own files and nothing more when they pass (tests/unit/localVerify/hostRedOwnFiles.test.ts).

### Signal vs authority

Unchanged. A pass of the named files is told as a pass of those files and never as a green main.

### Multi-machine posture

machine-local BY DESIGN: only the machine that leads the line reads the runs of GitHub and answers with its own tests.

### Team posture

There is no new permission.

### Rollback cost

Reinstall the previous version. Nothing is stored.

### Seen before

- **Searched:** the rules for a due full check since October, the daily clock and the reader of the runs at GitHub.
- **Found:** at one place the clock already stopped a due check from starting by day. The start of a run did not ask the clock.
- **Differs:** the same condition is now one function, used at each of these places.

### Constitutional review

One run on 27 December 2026, 113 standards, two possible findings, each answered:

- **Repeated reds for the same unchanged main could start runs again and again.** They cannot. The workflow at GitHub never tests the same commit twice, only one of its runs goes at a time, and one takes about 26 minutes. Our machine asks once for each of these runs, and only while no other check of main waits or runs. So a main that stays red costs at most one short run of the named files for each new commit tested there. The change makes each of these runs smaller and adds none.
- **Who may see the results is not said.** Nothing changes there. The answer goes to the log and to the session that runs the merge line, as before.

### Second-pass review

**simplestRobustRoute** Outcome: a red at GitHub costs a minute, not half an hour. Failure prevented: a full check of main by day for each red. Simpler route: never turning a small run into the full one would also change our own reds, where the full check is wanted. Guard: only questions from GitHub, only while the clock brings the full check, and a small run proves nothing about main.

**Reviewer:** No Security Stalls, who did not write it, read the whole change on 27 December 2026: CODE PASS on 72f5a7d5, carried to dab8b83f, where only the test file had grown by the case right after a server start.
