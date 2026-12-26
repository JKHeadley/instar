# Side-Effects Review — Group: a notice says which criticism it means, the command guard reads folder names correctly, and five checks are announced for retirement

**Version / slug:** `group-a-notice-names-its-criticism`

**Change class:** correction — corrects: observed: on 25 December 2026 one server held 41 such notices, none closed by the program, 10 of them expired by age; between 21 and 25 December 2026 the command guard refused three clean-up commands on named folders whose names begin with a dot; five optional checks are planned to go, and nobody outside the project had been told — surface: the notice about a criticism that is not repaired and the command guard, removal of folders and the release notes

1. **Harm, one per member:** (1) 41 notices that the last automatic attempt at a criticism had begun were counted on 25 December 2026 on one server. None named its criticism, none was ever closed by the program, and 10 expired after 14 days while the case was unrepaired. (2) between 21 and 25 December 2026 the guard refused three commands that removed named folders of the session, because it read the dot as the current folder. This happens only when the same command also starts another program. (3) people who rely on one of five optional checks could lose a result without a warning, if a check were removed without notice.
2. **Smallest change:** (1) The notice carries the one-line summary of the criticism, stays open while the case is unrepaired and closes once the repair is proven. (2) Names that are written out in full are judged one by one, also beside another program. In return five folders that hold everything are refused as a whole wherever they lie. (3) One release notice that names the five checks, says how to report a use, and gives at least seven full days.
3. **Left out:** (1) The title of the notice, the number of attempts, the 14 and 30 days, and the notices that exist already. (2) Hard resets, names with a star or a variable, and an exception for scratch folders. (3) Every removal, every change of a default or a setting, and every migration.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The notice about a criticism that is not repaired yet names it and stays until the repair is proven | group-a-notice-names-its-criticism.md | upgrades/side-effects/a-notice-names-its-criticism.eli16.md |
| The command guard no longer takes a named folder that begins with a dot for the current folder | group-a-notice-names-its-criticism.md | upgrades/side-effects/a-notice-names-its-criticism.eli16.md |
| A release notice announces the retirement of five optional checks at least seven full days ahead | group-a-notice-names-its-criticism.md | upgrades/side-effects/a-notice-names-its-criticism.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** The guard now also refuses one of the five folders as a whole when a path stands in front of it, for example the project history of a throwaway copy; the whole copy can still be removed.
2. **Under-block:** The notices that exist already name no criticism and still expire by age. A name with a star, a variable or a quote beside another program is still refused, and a removal inside a script that the command only starts is not seen, both as before. People who never read release notes may miss the notice; silence does not prove that nobody uses a check.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. For every notice, a producer that answers that the condition still holds now stops the expiry. The rules for the root, the home folder, hard resets, forced pushes and databases are untouched; the two copies of the guard stay equal by a test. The release assembler takes the notice in; no scheduler and no sign-in path changes.
6. **External surfaces:** The text of the notice begins with the criticism.; The notice text of the guard is the same.; The release notes name the five checks and the way to report a use..
7. **Multi-machine posture:** machine-local by design, as in each record.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The notice and the command guard do not depend on the program that runs a session; claude-code, codex-cli and gemini-cli are treated alike by the notice, and the guard hook is the same for claude-code and codex-cli.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The notice: on the old code exactly the three planned cases fail; with the change, joined with main, all tests of this change pass on a Mac (626 unit, 264 integration and 76 end to end), none skipped, and the wider run on two machines is described in its record.
- The guard: on the old code exactly the 50 planned of 1076 cases fail; with the change, joined with main, all 2315 cases of the 21 files that name the guard or its installers pass (2236 unit, 54 integration, 25 end to end), none skipped.
- The notice: only texts are added, so there is no failing case without the change; the tests that read release notes run in the joined run.

## 6b. Operator-surface quality

No new button. The notice begins with the criticism.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all three runs completed; every point is answered in the member's record: one for the notice, 112 standards, one remark that is answered in its record, one for the guard, 112 standards, four possible findings that are answered in its record, one advisory for the notice with two findings, both answered in its record and commit text.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The notice about an unrepaired criticism says which one

### Three questions

1. **Harm removed, and how often:** counted on 25 December 2026 on one server: 41 notices "A failure investigation has reached its last automatic attempt" since 4 December. None names its criticism, none was ever closed by the program; 10 expired after 14 days while the case was unrepaired, 31 are open.
2. **Smallest change:** the notice carries the one-line summary of the criticism; it stays open while the case is unrepaired and closes once the repair is proven. For that the hourly pass uses an answer that it already asks for.
3. **Left out on purpose:** the title of the notice, the number of attempts, the 14 and 30 days, and the notices that exist already: they name no criticism and still expire by age.

### What is known and what is inferred

- Known: notices that expired before this change stay closed; their cases are still in the list of cases.
- Known: a new occurrence of the same criticism raises a new notice, as today. Only the newest is held; the older one expires by age.
- Known: this notice is raised only where Telegram is set up, as before; the list of cases is there on every agent, and this change takes nothing away.

### What changes

- `src/server/routes.ts`: the text of the notice begins with "The criticism: " and the stored one-line summary (at most 300 characters), which is already free of private details.
- `src/monitoring/CorrectionLedger.ts`: `resolveFailureInvestigationNotice` answers for a notice of this kind: proven repaired = cleared; unrepaired = active, but only for the newest occurrence and only if the notice names its criticism; everything else = unknown.
- `src/server/AgentServer.ts`: registers that answerer where the store of cases is opened.
- `src/messaging/TelegramAdapter.ts`: the hourly pass remembers which producers answered "active" and does not let those notices expire.
- Three tests, one per lane: the store, the text through the server route, and the whole life of a notice through the real server class.

### 1. Over-block

A notice whose producer says "still active" stays open for as long as that is true, also beyond 14 or 30 days. That holds for the other producers that answer (device limits, sign-in repair, held replies, the store of conditions). For held replies "still active" also means "not counted yet": if their store can never be read, such a notice now stays instead of ending by age, which is right, since nobody knows then.

### 2. Under-block

A producer that does not answer is not covered: its notices still expire by age.

### 3. Level-of-abstraction fit

In the hourly pass that already closes and expires notices. It is the one place that sees every notice.

### 4. Signal vs authority compliance

No blocking power. A notice stays visible or is closed; nothing else depends on it.

### 4b. Judgment-point check

Whether a case is repaired is read from its stored state (invariant): "verified" is only stored with a repair, a repeat of the failing case and a repeat of an allowed one.

### 5. Interactions

The notice of a repaired case closes at the next hourly pass. A person can close it by hand at any time, as before.

### 6. External surfaces

None.

### 6b. Operator-surface quality

The text of one notice in the list of open notices gets a first line; its place, its title and its buttons stay. After the installation the next notice of this kind is read in the real list.

### 6c. Delight the user

A person who reads the list sees which of their criticisms is still open, in one line.

### Self-action
none new: the pass runs as often as before and does less, not more.

### Simplest robust route
simplestRobustRoute: Required outcome: an unrepaired criticism is not lost silently. Marking the notice as one that only a person may close was left out: then it would stay open after the repair too. Putting the criticism into the title was left out: the lifecycle reads titles, and a word like "security" would make the notice one that never closes by itself. Failure prevented: ten open criticisms vanished from the list by age. Guard: the case that follows a notice through 200 days, beside an older one and one without text that do expire, and then through the proven repair.

### 7. Multi-machine posture
machine-local BY DESIGN: a notice belongs to the machine that made the last attempt, because only that machine holds the attempt, and the answer is read from the same place. The list of cases is read over all machines, as before; this change alters nothing there.

### Team posture
Who may see: whoever sees the notices today; the summary is the one that the list of cases already shows to the same readers. Who may act: nobody gains a right.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** pull requests of all states, the history of both files, every producer that answers the hourly pass, the design of the notice lifecycle, and all notices of this kind on one server
- **Found:** the change that introduced the cases and this notice, and the design under which notices close when their cause clears
- **Differs:** the design lets a producer say "still active", but the pass used only "cleared"; this change uses both.

### Constitution check

Constitution check, one run on this text, 25 December 2026 16:14: completed, 112 standards, one remark. Always a Multi-Machine Entity: cases and notices are kept per machine, and no reason was given why they cannot be one. Answer: this change neither splits nor joins them. The cases already have their way between machines, and the list of cases is read over all of them. The notice belongs to the machine that made the last attempt, because only that machine holds the running attempt; the paper now says so.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), verdict PASS on the code, by reading, without a run of its own. A first reading asked for two corrections, both made: only the newest notice of a case is held, and a notice that names no criticism still expires. The four other producers that answer were read too. 25 December 2026.

## Member: A named folder that begins with a dot is not the current folder

- Harm and count: between 21 and 25 December the command guard refused three commands that removed named folders of the session's own, such as `./lr1` or `.side-x`. It read the dot as "the current folder". This happens only when the same command also starts another program.
- Smallest change: names that are written out in full are judged one by one, also beside another program. In return `.git`, `.instar`, `.claude`, `.ssh` and `.config` are refused as whole folders wherever they lie.
- Left out: hard resets, names with a star or a variable, and an exception for scratch folders.

### Decision-point inventory

One existing check in one hook: whether a removal names the current folder or something above it. No new check and no new permission.

### 1. Over-block

The three refused shapes pass: a name with `./` in front, a name with its error output muted, and a list removed at low priority. New refusals: one of the five folders as a whole with a path in front, for example the `.git` of a throwaway copy. Until now that passed in a plain command. The whole throwaway copy can still be removed, and so can a named folder inside one of the five. A variable is read as possibly empty, so `.git/$NAME` and `$NAME.git` count as the whole folder; until now this held for the first form, for three of the five, directly in the current folder. An exception for scratch folders was weighed and left out: a link inside a scratch folder can lead to a real project. Tried with made-up folders on macOS on 25 December: with a slash at the end, or through a linked parent folder, the real `.git` was removed. The guard reads text and cannot see a link.

### 2. Under-block

Beside another program, only names made of letters, digits, dots, dashes, underscores, plus, at and slashes are read. A star, a brace, a variable, a quote, a step upwards or a home sign keeps the old word match and is refused as before. One refused name keeps the whole command refused. A removal inside a script that is only started by the command is not seen, as before.

### 3. Level-of-abstraction fit

The check already reads the command as the shell does. The change stands in that reader and removes two narrower special cases that it replaces.

### 4. Signal vs authority compliance

The hook keeps its existing authority to refuse. See docs/signal-vs-authority.md. No model takes part.

### 5. Interactions

The rules for the root, the home folder, hard resets, forced pushes and databases are untouched. The same text stands in the source for new and updated agents and in the setup template; a test keeps the two equal.

### 6. External surfaces

None. The notice text is unchanged.

### 7. Multi-machine posture

Each machine writes the hook at its own update. Until then it refuses as before.

### 8. Rollback cost

Revert the commit and update. Nothing is stored.

### Class-Closure Declaration

`unbounded-self-action`: n/a, no loop, timer or retry is added.

### Seen before

Two earlier corrections let single paths through in the same place: a full path, and a path inside a hidden folder. Each covered one shape. This change replaces both with one rule for all names written out in full.

### Constitution check

One run at 17:57 Pacific on 25 December on the side-effects record and the patch, by the session for constitutional alignment, 112 standards, four possible findings. Two small corrections to the code came after it, from the security review; they are named in the record.

- **"Structure Decides Alone Only on an Exact Match":** the five are a written list and compared exactly, apart from letter case. The old word match stays only for text the guard cannot read with certainty. This change makes that part smaller.
- **"Judgment Within Floors" (five names, scratch copies):** three of the five were protected before. The two others hold keys and the settings of other programs, which cannot be made again. A scratch copy can still be removed as a whole. If harmless removals are stopped by this three times in a week, it is looked at again.
- **"Verify the State, Not Its Symbol" (links):** true, the guard reads text and does not follow links. A differently named link to such a folder is not seen, as before. The guard is kept free of disk reads on purpose, because it runs before every command.
- **"Boundaries Come From Governance" (Rule 103):** cited without the text of the rule at hand. The five names were set by the sessions that answer for coordination and for security, not by the author of the change.

### Second-pass review

**Reviewer:** the session for identity and security levels, which did not write the change. Code read in three steps on 25 December 2026; pass at 92754bd2, by reading.

1. First reading: with an empty variable below one of the five folders, the whole folder was meant and no longer refused. Repaired.
2. Second reading: the same with a variable in front of the name. Repaired. A variable is now always read as possibly empty.
3. Third reading: both copies equal, written-out names and named folders inside one of the five still pass.

### Framework generality

The guard hook is the same for claude-code and codex-cli; it reads the text of a command and has no branch for one program.

## Member: Five optional checks are announced for retirement

Harm: People relying on any of five optional checks could lose a result without warning.
Smallest change: Publish one notice with at least seven full days for feedback and review each feature separately.
Left out: All removals, changes to defaults, migrations and runtime changes.

**Date:** 2026-12-25
**Author:** Instar Agent (Echo)

### Summary of the change
The upgrade guide names five optional features, the feedback route and the minimum notice period.

### Decision-point inventory
No new runtime decision. Each later removal needs its own dependency review.

### 1. Over-block
Nothing is rejected. A report of use pauses only the affected proposal.

### 1b. Simplest robust route
One notice gives all installations the same warning. Keep.
Separate runtime notifications would repeat the guide. Cut.

### 2. Under-block
People who miss updates may miss the notice. Silence cannot prove lack of use.

### 3. Level-of-abstraction fit
The existing upgrade guide reaches installations through their ordinary update process.

### 4. Signal vs authority compliance
Under [signal vs authority](../../docs/signal-vs-authority.md), this notice informs readers and grants no authority to remove a feature.

### 4b. Judgment-point check
No heuristic or policy code changes.

### 5. Interactions
The release assembler includes the fragment. No scheduler or account recovery path changes.

### 6. External surfaces
The guide tells users what to report. Publication starts the seven days. January 2, 2027 remains the earliest possible removal date even if the week ends sooner.

### 7. Multi-machine posture (Cross-Machine Coherence)
The released guide travels with each installation. Existing delivery controls apply. There is no new sender, machine state or status endpoint.

### 8. Rollback cost
Withdraw the fragment before publication or issue a corrected notice and restart the affected notice period. No data repair is needed.

### Constitution check
Constitutional Alignment checked the scope, availability period, settings and feedback path. The separate advisory is recorded in constitution-check.json. No removal is authorized by this notice.

### Second-pass review
**Reviewer:** Constitutional Alignment reviewed the notice wording on December 25 (ed47f132). The review covered the notice alone.

### Evidence pointers
The patch adds three Markdown files. Net removal is zero source lines, zero test files and zero worker seconds.
