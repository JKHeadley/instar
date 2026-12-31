# Side-Effects Review — Group: project checks read less, say why they wait and name their rule, and six web pages are right

**Version / slug:** `group-clearer-project-checks-and-web-pages`

**Change class:** correction — corrects: observed: With a copied history above 32 MiB, each repeated project check read every unchanged file again, twice.; A project check returned an explanation of the missing evidence, but its retry record kept only the verdict and the time of the next attempt.; A reviewer could read the measurement rule but repeatedly could not tell whether the proposed check really used it.; The configuration guide listed settings that the program ignores. — surface: the project checks on a computer that holds a long history and the record of a project step that has to be checked again and the review of a project step that is proven by a measurement and a reader of the public website

1. **Harm, one per member:** (1) Each repeated project check could read the entire copied history twice after the files together passed 32 MiB. One new entry also made the local reader go through unchanged archives again. (2) When a project check could not decide, the record kept only that fact and the next attempt. A gap in the evidence, an unreadable answer and a failed call looked the same, so whoever looked into a delay had to search elsewhere. (3) The question to the reviewer showed the rule and the name of the check side by side and did not say that they belong together. The reviewer answered several times that this was unclear, and the step waited. (4) The configuration guide listed settings that had no effect. The list of tools for talking to other agents left out three of them, and a case study said more than its experiment had shown.
2. **Smallest change:** (1) The server remembers in memory which files it has verified, looks at their size, times and file number on each read, and reads a changed file together with its completeness check. LIVE: to be looked at after the installation, the repeated reads before and after a new entry, and that no new incomplete status appears. (2) The record keeps up to 600 characters of the explanation when the reviewer says that it cannot decide, and a short fixed code for an unreadable answer or a failed call. LIVE: to be looked at after the installation, the next undecided entry with its reason and its next attempt. (3) When the server has found the rule for the step, the question says so in one sentence, for a proposed check and for a finished step. LIVE: to be looked at after the installation, the next review of a measured step, and that a check without a rule keeps its question. (4) Six pages are corrected: configuration, hooks, safety parts, skills, Threadline and the Meridian case study. LIVE: after the publication of the site each of the six pages is opened and compared with the version that was read.
3. **Left out:** (1) The files on disk, their copying between computers, the order of local entries, the choice of the peer record that wins, and the read limits stay the same. (2) The step stays open while the evidence is unclear, and the times of the attempts, the limits and the rules for finishing a step stay. The raw answer and the error text are left out of the record. (3) What counts as proof stays the same. The reviewer still decides whether the rule measures the right thing. (4) The program, its installer, signing in and permissions stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Repeated project checks reuse unchanged journal files | group-clearer-project-checks-and-web-pages.md | upgrades/side-effects/clearer-project-checks-and-web-pages.eli16.md |
| Keep the reason a project check was inconclusive | group-clearer-project-checks-and-web-pages.md | upgrades/side-effects/clearer-project-checks-and-web-pages.eli16.md |
| Explain which measurement rule a project check uses | group-clearer-project-checks-and-web-pages.md | upgrades/side-effects/clearer-project-checks-and-web-pages.eli16.md |
| Correct six website guides and reference pages | group-clearer-project-checks-and-web-pages.md | upgrades/side-effects/clearer-project-checks-and-web-pages.eli16.md |

S2674 returns the reason of an undecided answer, and S2676 adds one sentence to the two questions; they change different functions of the file. The joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each is a small correction, three of them for the checks of projects, and only two touch the same file, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** The reason of an undecided check is kept with or without the added sentence, and the sentence changes no verdict by itself.
- **Which setting removes it?** For the journal files no setting is added. For the kept reason no setting is added. For the linked rule no setting is added. For the website no setting is added; the pages name settings that exist.

## Side-effects questions

1. **Over-block:** An archive that is replaced during a read makes that one reading incomplete until the next check. A long explanation is cut at 600 characters, possibly in the middle of a sentence. None is added; the sentence refuses nothing. None; the pages restrict nothing.
2. **Under-block:** A change to a file that keeps its size, times and file number is not noticed. The memory for peer records holds 32 MiB; what does not fit is read again. The reason is a hint for the search and never proof of what is wrong. A rule that was found can still measure the wrong thing. The reviewer can refuse it or ask for clearer proof. A page can fall behind again when a default or a tool changes later.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The remembered files decide nothing; the same records lead to the same results. The reason closes no step and opens none. It is a hint for the person or session that looks into a delay. The sentence gives no authority to text of a project. The same passing readings are needed before a step can close. Reading the website pages gives no right to use a tool or to change a setting. See docs/signal-vs-authority.md.
5. **Interactions:** The reason of an undecided check is kept with or without the added sentence, and the sentence changes no verdict by itself. The dashboard keeps its own combined limit, and the local reader its limit of 64 MiB. The kept reason uses the field that the record already has. The sentence stands outside the text that a project supplies itself. The pages describe what the program does and change nothing in it.
6. **External surfaces:** None; the files are read less often and are never rewritten; None; no page and no message shows the reason by itself; One more sentence in the question to the reviewing model; Six pages of the public website read differently.
7. **Multi-machine posture:** Local entries keep their order. A copy from another computer supplies only its newest record for each origin and key, as before. The reason travels with the project record that the computers share already, to the same readers. The computer that reviews the project step writes the sentence itself; nothing new is copied between computers. The website pages are published once for everybody and are not copied between paired computers.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the files are read in full again. The memory is gone with a restart, and no file has to be converted. After a revert new records keep only the verdict; the reasons already written stay readable. After a revert the questions stand without the sentence. Nothing is stored. After a revert the website shows the older text.

## Framework generality

The project history is read by the server and is the same for every agent program. The kept reason is plain text of the project record and the same for every agent program. The linked rule is one sentence of plain text in the question, the same for every model. The website pages are the same for every agent program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the four planned cases fail. With it all 21135 cases of the 266 named files pass; two more are switched off in main itself, before this change. The byte counts come from invented files, not from a running server.
- Without the change exactly the three planned cases fail. With it all 19844 cases of the 167 named files pass; ten more are switched off, because they need a script or a machine the test does not have.
- Without the change exactly the two planned cases fail. With it all 19843 cases of the 167 named files pass; ten more are switched off, because they need a script or a machine the test does not have. In a separate trial with invented library orders ten fitting rules were accepted and ten that measure something else were refused; that says something about one model and two questions only.
- No test file changes. All 19143 cases of the 126 named files pass, none skipped. The site was built with 156 pages and 13967 links inside it, none of them broken; the download for the Mac lies outside that look.

## 6b. Operator-surface quality

No page for the journal files changes. No page for the kept reason changes. No page for the linked rule changes. Six pages of the public website change; no page of the dashboard does.

## 6c. Delight the user

A project step that waits says why, and the website names only settings that work.

The pictures come from a real browser with invented content.

Six pages of the website, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/correct-six-website-pages/before-configuration-390.png
- After: upgrades/side-effects/shots/correct-six-website-pages/after-configuration-390.png

- Before: upgrades/side-effects/shots/correct-six-website-pages/before-configuration-1280.png
- After: upgrades/side-effects/shots/correct-six-website-pages/after-configuration-1280.png

- Before: upgrades/side-effects/shots/correct-six-website-pages/before-exo3-case-study-meridian-390.png
- After: upgrades/side-effects/shots/correct-six-website-pages/after-exo3-case-study-meridian-390.png

- Before: upgrades/side-effects/shots/correct-six-website-pages/before-exo3-case-study-meridian-1280.png
- After: upgrades/side-effects/shots/correct-six-website-pages/after-exo3-case-study-meridian-1280.png

- Before: upgrades/side-effects/shots/correct-six-website-pages/before-hooks-390.png
- After: upgrades/side-effects/shots/correct-six-website-pages/after-hooks-390.png

- Before: upgrades/side-effects/shots/correct-six-website-pages/before-hooks-1280.png
- After: upgrades/side-effects/shots/correct-six-website-pages/after-hooks-1280.png

- Before: upgrades/side-effects/shots/correct-six-website-pages/before-safety-git-audit-components-390.png
- After: upgrades/side-effects/shots/correct-six-website-pages/after-safety-git-audit-components-390.png

- Before: upgrades/side-effects/shots/correct-six-website-pages/before-safety-git-audit-components-1280.png
- After: upgrades/side-effects/shots/correct-six-website-pages/after-safety-git-audit-components-1280.png

- Before: upgrades/side-effects/shots/correct-six-website-pages/before-skills-390.png
- After: upgrades/side-effects/shots/correct-six-website-pages/after-skills-390.png

- Before: upgrades/side-effects/shots/correct-six-website-pages/before-skills-1280.png
- After: upgrades/side-effects/shots/correct-six-website-pages/after-skills-1280.png

- Before: upgrades/side-effects/shots/correct-six-website-pages/before-threadline-390.png
- After: upgrades/side-effects/shots/correct-six-website-pages/after-threadline-390.png

- Before: upgrades/side-effects/shots/correct-six-website-pages/before-threadline-1280.png
- After: upgrades/side-effects/shots/correct-six-website-pages/after-threadline-1280.png

- Before: upgrades/side-effects/shots/correct-six-website-pages/before-threadline-390-start.png
- After: upgrades/side-effects/shots/correct-six-website-pages/after-threadline-390-start.png

- Before: upgrades/side-effects/shots/correct-six-website-pages/before-threadline-390-registry.png
- After: upgrades/side-effects/shots/correct-six-website-pages/after-threadline-390-registry.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. For the journal files no timer and no new request is added; the memory is filled by reads that happen anyway. The kept reason changes no time of a next attempt. The linked rule adds no question and no further attempt. The website pages add no job.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Repeated project checks reuse unchanged journal files: 2026-12-31 #5742 "A long project journal stays readable on another computer".
  - Keep the reason a project check was inconclusive: Earlier landed changes: none near. Words searched: inconclusive, explanation, codes, parsed, project, save, completion, distinct.
  - Explain which measurement rule a project check uses: Earlier landed changes: none near. Words searched: explain, reviewing, measurement, explanation, project, tell, completion, vary.
  - Correct six website guides and reference pages: 2026-12-31 #5750 "The website lists its blog posts again and describes what people really see".
- **Differs:** The local reader kept a whole result only for a small history, and the peer reader read the files again for the completeness check. The explanation was thrown away on the way to the retry record; now it is kept. The reader of the measurements had checked the match already, but the question did not say so. The pages were written before some settings and tools changed; now they were compared with the program.

## Constitution check

Checked for each change by 31 December 2026 (one check for the journal files; one check for the kept reason; one check for the linked rule; two checks for the website pages), every run completed; every point is answered in the member's record: One completed check for the journal files with three points, all answered in the record, One completed check for the kept reason without a finding, One completed check for the linked rule without a finding, Two completed checks for the website pages; a table that had to be moved sideways on a phone became two lists, and a question about who may change the pages was answered.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/correct-six-website-pages/before-configuration-390.png, upgrades/side-effects/shots/correct-six-website-pages/after-configuration-390.png, upgrades/side-effects/shots/correct-six-website-pages/before-configuration-1280.png, upgrades/side-effects/shots/correct-six-website-pages/after-configuration-1280.png, upgrades/side-effects/shots/correct-six-website-pages/before-exo3-case-study-meridian-390.png, upgrades/side-effects/shots/correct-six-website-pages/after-exo3-case-study-meridian-390.png, upgrades/side-effects/shots/correct-six-website-pages/before-exo3-case-study-meridian-1280.png, upgrades/side-effects/shots/correct-six-website-pages/after-exo3-case-study-meridian-1280.png, upgrades/side-effects/shots/correct-six-website-pages/before-hooks-390.png, upgrades/side-effects/shots/correct-six-website-pages/after-hooks-390.png, upgrades/side-effects/shots/correct-six-website-pages/before-hooks-1280.png, upgrades/side-effects/shots/correct-six-website-pages/after-hooks-1280.png, upgrades/side-effects/shots/correct-six-website-pages/before-safety-git-audit-components-390.png, upgrades/side-effects/shots/correct-six-website-pages/after-safety-git-audit-components-390.png, upgrades/side-effects/shots/correct-six-website-pages/before-safety-git-audit-components-1280.png, upgrades/side-effects/shots/correct-six-website-pages/after-safety-git-audit-components-1280.png, upgrades/side-effects/shots/correct-six-website-pages/before-skills-390.png, upgrades/side-effects/shots/correct-six-website-pages/after-skills-390.png, upgrades/side-effects/shots/correct-six-website-pages/before-skills-1280.png, upgrades/side-effects/shots/correct-six-website-pages/after-skills-1280.png, upgrades/side-effects/shots/correct-six-website-pages/before-threadline-390.png, upgrades/side-effects/shots/correct-six-website-pages/after-threadline-390.png, upgrades/side-effects/shots/correct-six-website-pages/before-threadline-1280.png, upgrades/side-effects/shots/correct-six-website-pages/after-threadline-1280.png, upgrades/side-effects/shots/correct-six-website-pages/before-threadline-390-start.png, upgrades/side-effects/shots/correct-six-website-pages/after-threadline-390-start.png, upgrades/side-effects/shots/correct-six-website-pages/before-threadline-390-registry.png, upgrades/side-effects/shots/correct-six-website-pages/after-threadline-390-registry.png. Before, the configuration page lists maxConcurrent, timeoutMinutes and other settings that nothing reads, and at 390 points the column with the explanations lies outside the screen. After, it lists maxSessions with the usual limit of ten and says below which settings are not read. The case study says what its trials showed and no more. The Threadline tools stand in two lists that fit the phone. The hooks, safety and skills pages differ in one passage each.

## Member: Repeated project checks reuse unchanged journal files

- **Harm:** each repeated project check could read the entire copied history twice after the files together passed 32 MiB. An append also made the local reader parse unchanged archives again.
- **Smallest change:** remember verified files in server memory, check their attributes on each read and read a changed file together with its completeness check.
- **Left out on purpose:** the files on disk, replication, the order of local entries, which peer record wins, scheduling and the existing read limits stay the same.

### Summary of the change

Reusing results for unchanged files saves work while keeping the decisions based on the same records.

### Decision-point inventory

The reader compares names, lengths, modification times, change times and file numbers. It checks again after reading. The reader retains all local rows but only the latest peer records.

### 1. Over-block

A concurrent replacement can produce an incomplete result until the next check. The local reader still has a 64 MiB total limit. The dashboard keeps its own combined limit. The peer cache budgets 32 MiB of serialized selected records. When those do not fit, files can be read again. Parsed objects can take more memory.

### 2. Under-block

If file contents change without a change to any observed attribute, a remembered result can remain stale. A complete read covers the files present here. It cannot prove the sender delivered every row.

### 3. Level-of-abstraction fit

Simplest sound route: keep the validated result in memory and discard it on restart. No new files are required.

### Framework generality

The server reads project history for all session frameworks. No provider code or prompts change.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A pending local write follows the existing flush policy. The dashboard still reads peer coverage in its separate worker without flushing the writer. No earlier assessment is recovered from a newer peer record.

### 6. External surfaces

No screen, message, setting or public interface changes.

### 7. Multi-machine posture

Local entries stay in their original order. A peer copy supplies only the newest record for each origin and key. It cannot reconstruct earlier assessments. Equal clocks keep the first record, as before. A complete local read uses copies from other computers only for the peer part.

### 8. Rollback cost

Revert the change and restart the server. The remembered rows disappear. The original journal files need no conversion.

### Conclusion

The repeated read avoids opening unchanged files while the selected records fit in memory. On each path four disposable archives held 32 MiB and the current file held 523 bytes. An unchanged repeat read zero file bytes. After an append each reader read only the 1,046 bytes of its current file.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The reader runs on request. It creates no background work or additional attempts.

### Evidence pointers

tests/unit/project-momentum-archive-reads.test.ts. On each path four disposable archives held 32 MiB and the current file held 523 bytes. An unchanged repeat read zero file bytes. After an append each reader read only the 1,046 bytes of its current file.

### Seen before

The local reader already kept a whole result for smaller histories. The peer reader kept a selection up to a size limit but read the files again to check completeness.

### Constitution check

One completed run checked 113 standards and raised three points.

1. An unchanged stamp is evidence of file identity under the journal writer's operations. The reader checks names, sizes, file numbers and both times. It checks again after a read and lists the directory again. Same-name replacement, corruption and repair were exercised on disposable files. Undetectable changes that preserve every attribute remain a limit. Checking every byte on every call would restore the measured extra reads.
2. The existing local 64 MiB cap still counts every original byte, including cached data. A caller asking for a smaller limit still gets an incomplete reading when the data exceeds it. A separate change is assigned to raise the project and dashboard limits together before the projected crossing. This change introduces no lower limit.
3. The 32 MiB peer allowance measures serialized records. It is not a heap guarantee. Objects and indexes use additional memory. Selection keeps only the latest record per origin and key in each file. Records over budget are read again. Local archive and complete lists share row objects. Only their enclosing lists differ.

### Second-pass review

**Reviewer:** Small Failures reviewed the code. Project Momentum checked the results on disposable journal files.

**Verdict:** PASS on the revised code, subject to the expected failing cases on the old version and passing results on the repair.

The first version still read the current file on an unchanged check. The revision reuses both the complete local result and verified current peer files. Small Failures reviewed the whole difference without running the tests. Project Momentum exercised equal clocks, same-name replacements, local ordering, damage, repair and a smaller caller limit on the first version. The builder measured the larger reads again on the revision. Earlier assessments are not reconstructed from the latest peer record.

The new base also keeps a separate history of peer records. The history reader and the project reader retain their own caches. The builder compared the test and source changes against the earlier review, file by file. All added and removed lines match.

Tier 1. Runtime file: src/core/CoherenceJournal.ts, src/core/ProjectMomentumUnion.ts, src/core/ReplicatedPeerStreamReader.ts. Test file: tests/unit/project-momentum-archive-reads.test.ts.

- **Harm removed.** Each repeated project check could read the entire copied history twice after the files together passed 32 MiB. An append also made the local reader parse unchanged archives again.
- **Smallest change.** Remember verified files in server memory, check their attributes on each read and read a changed file together with its completeness check.
- **Left out on purpose.** The files on disk, replication, the order of local entries, which peer record wins, scheduling and the existing read limits stay the same.
- **Over-block and under-block.** The local reader still has a 64 MiB total limit. The dashboard keeps its own combined limit. The peer cache budgets 32 MiB of serialized selected records. When those do not fit, files can be read again. Parsed objects can take more memory.
- **Failure.** A changed stamp, missing file during the read or change in the list of archives can make the read incomplete. Damaged entries cannot become a successful cached result.
- **Does the server wait?** The first read still waits for the local disk. Later checks look at file metadata. No network wait is added.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Local entries stay in their original order. A peer copy supplies only the newest record for each origin and key. It cannot reconstruct earlier assessments. Equal clocks keep the first record, as before. A complete local read uses copies from other computers only for the peer part.
- **External surfaces.** No screen, message, setting or public interface changes.
- **Rollback.** Revert the change and restart the server. The remembered rows disappear. The original journal files need no conversion.
- LIVE: To be looked at after the installation: compare repeat project reads before and after an append and check that no new incomplete status appears.

### Seen before

The local reader already kept a whole result for smaller histories. The peer reader kept a selection up to a size limit but read the files again to check completeness.

### Constitution check

One completed run checked 113 standards and raised three points.

1. An unchanged stamp is evidence of file identity under the journal writer's operations. The reader checks names, sizes, file numbers and both times. It checks again after a read and lists the directory again. Same-name replacement, corruption and repair were exercised on disposable files. Undetectable changes that preserve every attribute remain a limit. Checking every byte on every call would restore the measured extra reads.
2. The existing local 64 MiB cap still counts every original byte, including cached data. A caller asking for a smaller limit still gets an incomplete reading when the data exceeds it. A separate change is assigned to raise the project and dashboard limits together before the projected crossing. This change introduces no lower limit.
3. The 32 MiB peer allowance measures serialized records. It is not a heap guarantee. Objects and indexes use additional memory. Selection keeps only the latest record per origin and key in each file. Records over budget are read again. Local archive and complete lists share row objects. Only their enclosing lists differ.

### Framework generality

The server reads project history for all session frameworks. No provider code or prompts change.

## Member: Keep the reason a project check was inconclusive

- **Harm:** A project check returned an explanation of the missing evidence, but its retry record kept only the verdict and next attempt time.
- **Smallest change:** Save the parsed explanation in the existing reason field for check approval, removal and completion. Use distinct fixed codes for a malformed answer and a failed call.
- **Left out on purpose:** No page, route, access rule, budget, retry interval or completion threshold changes.

### Summary of the change

Save the parsed explanation in the existing reason field for check approval, removal and completion. Use distinct fixed codes for a malformed answer and a failed call.

### Decision-point inventory

Only an explicit inconclusive reply with a nonblank reason supplies text. Other invalid replies use unparseable-answer. Call failures use judge-call-failed. Skipped calls stay skipped.

### 1. Over-block

A check can remain open if the available evidence is insufficient. The retry schedule stays unchanged.

### 2. Under-block

A project cannot close a step on an inconclusive answer. The recorded evidence requirement remains in force.

### 3. Level-of-abstraction fit

Simplest sound route: Save the parsed explanation in the existing reason field for check approval, removal and completion. Use distinct fixed codes for a malformed answer and a failed call.

### Framework generality

The service applies the same logic across supported agent frameworks. Model answers can vary.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The changes to the question and to the retry record affect separate functions and merge cleanly. Neither changes when the judge runs.

### 6. External surfaces

The change is internal. No dashboard or notification text changes.

### 7. Multi-machine posture

The change uses the existing project journal and replication path. Team access stays the same. Existing project permissions govern the records. No additional reader receives project text.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

When a project check needs another try, its internal record now explains why. No action is required from you. On the base, three new assertions failed, one for each judgment path. The other 45 cases passed. The cases cover long explanations, invalid verdicts, broken replies and thrown errors.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing judge still makes the decision. The change adds no calls, wake requests or automatic approvals.

### Evidence pointers

tests/unit/MomentumJudgeService.test.ts. On the base, three new assertions failed, one for each judgment path. The other 45 cases passed. The cases cover long explanations, invalid verdicts, broken replies and thrown errors.

### Seen before

- **Searched:** The judgment service, prompt builders, parsers and server wiring.
- **Found:** The retry branches discarded the explanation. The separate provenance record retained only an excerpt.
- **Difference:** Save the parsed explanation in the existing reason field for check approval, removal and completion. Use distinct fixed codes for a malformed answer and a failed call.

### Constitution check

The constitution check run on December 31, 2026 covered 113 standards and returned no findings.

### Second-pass review

**Reviewer:** Project Momentum, December 31, 2026.
**Verdict:** PASS on the code at 5863b84c against 0e6afaf7.

Project Momentum traced all three retry writes to the journal and exercised the two parsers on explicit, blank, malformed and unknown replies. The proposed check and removal use the same parser. The completion check still requires recorded passing evidence. The status response and dashboard continue to omit judgment prose.

The reviewed patch reproduced the candidate tree. The baseline carries the new tests alone. Package review is separate.

Tier 1. Runtime file: src/core/MomentumJudgment.ts and src/core/MomentumJudgeService.ts. Test file: tests/unit/MomentumJudgeService.test.ts.

- **Harm removed.** A project check returned an explanation of the missing evidence, but its retry record kept only the verdict and next attempt time.
- **Smallest change.** Save the parsed explanation in the existing reason field for check approval, removal and completion. Use distinct fixed codes for a malformed answer and a failed call.
- **Left out on purpose.** No page, route, access rule, budget, retry interval or completion threshold changes.
- **Over-block and under-block.** A reason can end mid-sentence at the length limit. Treat it as a diagnostic clue. It cannot change the verdict.
- **Failure.** A reason can end mid-sentence at the length limit. Treat it as a diagnostic clue. It cannot change the verdict.
- **Does the server wait?** No additional wait is introduced.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The change uses the existing project journal and replication path. Team access stays the same. Existing project permissions govern the records. No additional reader receives project text.
- **External surfaces.** The change is internal. No dashboard or notification text changes.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: To be looked at after the installation: check the next inconclusive journal entry for a reason and a retry time. Confirm the step remains open.

### Seen before

- **Searched:** The judgment service, prompt builders, parsers and server wiring.
- **Found:** The retry branches discarded the explanation. The separate provenance record retained only an excerpt.
- **Difference:** Save the parsed explanation in the existing reason field for check approval, removal and completion. Use distinct fixed codes for a malformed answer and a failed call.

### Constitution check

The constitution check run on December 31, 2026 covered 113 standards and returned no findings.

### Framework generality

The service applies the same logic across supported agent frameworks. Model answers can vary.

## Member: Explain which measurement rule a project check uses

- **Harm:** A reviewer could read the measurement rule but repeatedly could not tell whether the proposed check actually enforced it.
- **Smallest change:** After the server resolves a rule, tell the reviewer that the reference and step match that rule. Use the same explanation when reviewing completion.
- **Left out on purpose:** No page, route, access rule, budget, retry interval or completion threshold changes.

### Summary of the change

After the server resolves a rule, tell the reviewer that the reference and step match that rule. Use the same explanation when reviewing completion.

### Decision-point inventory

The server statement sits outside the quoted data. The rule remains untrusted. Without a resolved rule both questions retain their previous bytes.

### 1. Over-block

A check can remain open if the available evidence is insufficient. The retry schedule stays unchanged.

### 2. Under-block

A project cannot close a step on an inconclusive answer. The recorded evidence requirement remains in force.

### 3. Level-of-abstraction fit

Simplest sound route: After the server resolves a rule, tell the reviewer that the reference and step match that rule. Use the same explanation when reviewing completion.

### Framework generality

The service applies the same logic across supported agent frameworks. Model answers can vary.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The changes to the question and to the retry record affect separate functions and merge cleanly. Neither changes when the judge runs.

### 6. External surfaces

The change is internal. No dashboard or notification text changes.

### 7. Multi-machine posture

The change uses the existing project journal and replication path. Team access stays the same. Existing project permissions govern the records. No additional reader receives project text.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A project review now explains which measurement rule the server matched to a step. The reviewer still checks whether that rule proves the requested result. On the base, exactly the two new prompt assertions failed and the other 18 cases passed. In a separate trial with invented library orders, ten arrival rules were accepted and ten shipping rules were rejected. These results concern one model and two prompts.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing judge still makes the decision. The change adds no calls, wake requests or automatic approvals.

### Evidence pointers

tests/unit/MomentumJudgment.test.ts. On the base, exactly the two new prompt assertions failed and the other 18 cases passed. In a separate trial with invented library orders, ten arrival rules were accepted and ten shipping rules were rejected. These results concern one model and two prompts.

### Seen before

- **Searched:** The judgment service, prompt builders, parsers and server wiring.
- **Found:** Both questions displayed a rule and a reference separately. The reader of the metric already verifies the reference and the step.
- **Difference:** After the server resolves a rule, tell the reviewer that the reference and step match that rule. Use the same explanation when reviewing completion.

### Constitution check

The constitution check run on December 31, 2026 covered 113 standards and returned no findings.

### Second-pass review

**Reviewer:** Project Momentum, December 31, 2026.
**Verdict:** PASS on the code at c954fb49 against 0e6afaf7.

Project Momentum verified both prompt paths with and without a resolved rule and checked a simulated closing tag. A subscription trial alternated two invented acceptance questions in twenty fresh contexts. All ten arrival checks passed and all ten shipping checks were rejected. No calls failed, were excluded or returned an unclear answer. The completion question was checked locally only.

The reviewed patch reproduced the candidate tree. The baseline carries the new tests alone. Package review is separate.

Tier 1. Runtime file: src/core/MomentumJudgment.ts. Test file: tests/unit/MomentumJudgment.test.ts.

- **Harm removed.** A reviewer could read the measurement rule but repeatedly could not tell whether the proposed check actually enforced it.
- **Smallest change.** After the server resolves a rule, tell the reviewer that the reference and step match that rule. Use the same explanation when reviewing completion.
- **Left out on purpose.** No page, route, access rule, budget, retry interval or completion threshold changes.
- **Over-block and under-block.** A resolved rule can still measure the wrong outcome. The reviewer can reject it or request clearer evidence.
- **Failure.** A resolved rule can still measure the wrong outcome. The reviewer can reject it or request clearer evidence.
- **Does the server wait?** No additional wait is introduced.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The change uses the existing project journal and replication path. Team access stays the same. Existing project permissions govern the records. No additional reader receives project text.
- **External surfaces.** The change is internal. No dashboard or notification text changes.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: To be looked at after the installation: compare a measured step with its next judgment and verify that an unrelated check keeps its original question.

### Seen before

- **Searched:** The judgment service, prompt builders, parsers and server wiring.
- **Found:** Both questions displayed a rule and a reference separately. The reader of the metric already verifies the reference and the step.
- **Difference:** After the server resolves a rule, tell the reviewer that the reference and step match that rule. Use the same explanation when reviewing completion.

### Constitution check

The constitution check run on December 31, 2026 covered 113 standards and returned no findings.

### Framework generality

The service applies the same logic across supported agent frameworks. Model answers can vary.

## Member: Correct six website guides and reference pages

- **Harm:** The configuration guide listed settings that had no effect. The tool reference omitted three tools, and the case study overstated what its experiment showed.
- **Smallest change:** Correct the session and scheduler examples, describe the hooks and safety components, update the skills and Threadline references, and limit the Meridian conclusions to the trials.
- **Left out on purpose:** The agent, installer, login flow and permissions stay unchanged. A live check follows publication.

### Summary of the change

The configuration guide listed settings that had no effect. The tool reference omitted three tools, and the case study overstated what its experiment showed.

### Decision-point inventory

The pages explain existing behavior. All runtime decisions remain in the existing code.

### 1. Over-block

No new gate or permission is introduced.

### 2. Under-block

A narrow screen may wrap long tool names. The browser check measured all fourteen list items at phone width.

### 3. Level-of-abstraction fit

Simplest sound route: Correct the session and scheduler examples, describe the hooks and safety components, update the skills and Threadline references, and limit the Meridian conclusions to the trials.

### Framework generality

The site build is independent of the agent framework and model.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The agent, installer, login flow and permissions stay unchanged. A live check follows publication.

### 6. External surfaces

The configuration guide now explains how to set the usual session limit with maxSessions. The Threadline guide explains how to create a one-time link to request a secret.

### 6b. Operator-surface quality

The configuration table pairs each setting with its default. The tool reference groups the ten standard tools separately from the four that require a persistent registry. Each group has a heading above the list.

### 6c. Delight the user

The old phone table placed the last column off screen. In the revised guide all fourteen entries fit the width of a 390-pixel phone viewport. The examples show both group headings, the new secret request entry and the other revised passages.

Before: upgrades/side-effects/shots/correct-six-website-pages/before-configuration-1280.png
After: upgrades/side-effects/shots/correct-six-website-pages/after-configuration-1280.png

Before: upgrades/side-effects/shots/correct-six-website-pages/before-configuration-390.png
After: upgrades/side-effects/shots/correct-six-website-pages/after-configuration-390.png

Before: upgrades/side-effects/shots/correct-six-website-pages/before-exo3-case-study-meridian-1280.png
After: upgrades/side-effects/shots/correct-six-website-pages/after-exo3-case-study-meridian-1280.png

Before: upgrades/side-effects/shots/correct-six-website-pages/before-exo3-case-study-meridian-390.png
After: upgrades/side-effects/shots/correct-six-website-pages/after-exo3-case-study-meridian-390.png

Before: upgrades/side-effects/shots/correct-six-website-pages/before-hooks-1280.png
After: upgrades/side-effects/shots/correct-six-website-pages/after-hooks-1280.png

Before: upgrades/side-effects/shots/correct-six-website-pages/before-hooks-390.png
After: upgrades/side-effects/shots/correct-six-website-pages/after-hooks-390.png

Before: upgrades/side-effects/shots/correct-six-website-pages/before-safety-git-audit-components-1280.png
After: upgrades/side-effects/shots/correct-six-website-pages/after-safety-git-audit-components-1280.png

Before: upgrades/side-effects/shots/correct-six-website-pages/before-safety-git-audit-components-390.png
After: upgrades/side-effects/shots/correct-six-website-pages/after-safety-git-audit-components-390.png

Before: upgrades/side-effects/shots/correct-six-website-pages/before-skills-1280.png
After: upgrades/side-effects/shots/correct-six-website-pages/after-skills-1280.png

Before: upgrades/side-effects/shots/correct-six-website-pages/before-skills-390.png
After: upgrades/side-effects/shots/correct-six-website-pages/after-skills-390.png

Before: upgrades/side-effects/shots/correct-six-website-pages/before-threadline-1280.png
After: upgrades/side-effects/shots/correct-six-website-pages/after-threadline-1280.png

Before: upgrades/side-effects/shots/correct-six-website-pages/before-threadline-390-registry.png
After: upgrades/side-effects/shots/correct-six-website-pages/after-threadline-390-registry.png

Before: upgrades/side-effects/shots/correct-six-website-pages/before-threadline-390-start.png
After: upgrades/side-effects/shots/correct-six-website-pages/after-threadline-390-start.png

Before: upgrades/side-effects/shots/correct-six-website-pages/before-threadline-390.png
After: upgrades/side-effects/shots/correct-six-website-pages/after-threadline-390.png

### 7. Multi-machine posture

The change travels with a checkout of the site. It neither reads nor changes records shared by paired computers. Team access is unchanged. Anyone can read the published documentation. Contributors propose edits through the repository, and only maintainers with merge and publication rights can release them. The examples contain no team records.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The configuration guide now explains how to set the usual session limit with maxSessions. The Threadline guide explains how to create a one-time link to request a secret. The local Astro build produced 156 HTML files. The scanner checked 13,967 internal links and found no broken static targets. The Mac download uses a server route outside this check.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change runs no autonomous actions and introduces no new approval path.

### Evidence pointers

Local Astro builds of both revisions, a static link check and browser comparisons at two widths. No test files changed.. The local Astro build produced 156 HTML files. The scanner checked 13,967 internal links and found no broken static targets. The Mac download uses a server route outside this check.

### Seen before

- **Searched:** Configuration defaults, session timing, tool registration, hooks and the case study.
- **Found:** The configuration guide listed settings that had no effect. The tool reference omitted three tools, and the case study overstated what its experiment showed.
- **Difference:** Correct the session and scheduler examples, describe the hooks and safety components, update the skills and Threadline references, and limit the Meridian conclusions to the trials.

### Constitution check

The constitution check ran on December 31 and covered 113 standards in each of two revisions. The first run flagged a column that required sideways scrolling on a phone. The revised guide groups tools under two headings. The browser measured zero horizontal overflow for all fourteen entries at 390 pixels, and an independent reader verified the views.

The second run asked who can see or change the pages. The published documentation is public. Edits follow the existing repository review and publishing permissions. Reading a guide grants no permission to use the tools it describes or to change a team's settings.

### Second-pass review

**Reviewer:** Easy Setup for New People, December 31, 2026.
**Verdict:** PASS on documentation and local views for 02335c68787670b3c545e76bda01c3d0eb6d2e81 against 0e6afaf766. The independent reader compared the pages with the source. The first review led to corrections to session limits and timing, the secret request link, changes in trust and the scope of the Meridian comparison. The reader confirmed all five findings were resolved and verified that grouping the tools preserved all fourteen names, descriptions and availability conditions.

**Visual review.** Easy Setup for New People opened all 28 pictures by 07:15:07 Pacific on December 31. The two headings and all fourteen entries fit at phone width without horizontal scrolling. The configuration and hook tables wrap within the phone viewport. The review covered the captured passages in two local builds.

- after-configuration-1280.png
- after-configuration-390.png
- after-exo3-case-study-meridian-1280.png
- after-exo3-case-study-meridian-390.png
- after-hooks-1280.png
- after-hooks-390.png
- after-safety-git-audit-components-1280.png
- after-safety-git-audit-components-390.png
- after-skills-1280.png
- after-skills-390.png
- after-threadline-1280.png
- after-threadline-390-registry.png
- after-threadline-390-start.png
- after-threadline-390.png
- before-configuration-1280.png
- before-configuration-390.png
- before-exo3-case-study-meridian-1280.png
- before-exo3-case-study-meridian-390.png
- before-hooks-1280.png
- before-hooks-390.png
- before-safety-git-audit-components-1280.png
- before-safety-git-audit-components-390.png
- before-skills-1280.png
- before-skills-390.png
- before-threadline-1280.png
- before-threadline-390-registry.png
- before-threadline-390-start.png
- before-threadline-390.png

Tier 1. Runtime file: site/src/content/docs/features/exo3-case-study-meridian.md, site/src/content/docs/features/skills.md, site/src/content/docs/features/threadline.md, site/src/content/docs/reference/configuration.md, site/src/content/docs/reference/hooks.md, site/src/content/docs/reference/safety-git-audit-components.md. Test file: Local Astro builds of both revisions, a static link check and browser comparisons at two widths. No test files changed..

- **Harm removed.** The configuration guide listed settings that had no effect. The tool reference omitted three tools, and the case study overstated what its experiment showed.
- **Smallest change.** Correct the session and scheduler examples, describe the hooks and safety components, update the skills and Threadline references, and limit the Meridian conclusions to the trials.
- **Left out on purpose.** The agent, installer, login flow and permissions stay unchanged. A live check follows publication.
- **Over-block and under-block.** The change adds no restrictions. The usual session limit can be exceeded by sessions started directly.
- **Failure.** Documentation can drift when defaults or tool registrations change. Compare future changes with the implementation.
- **Does the server wait?** No. This change is confined to the website files.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The change travels with a checkout of the site. It neither reads nor changes records shared by paired computers. Team access is unchanged. Anyone can read the published documentation. Contributors propose edits through the repository, and only maintainers with merge and publication rights can release them. The examples contain no team records.
- **External surfaces.** The configuration guide now explains how to set the usual session limit with maxSessions. The Threadline guide explains how to create a one-time link to request a secret.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: After publication, open each of the six pages and compare the revised passages with the reviewed build.

### Seen before

- **Searched:** Configuration defaults, session timing, tool registration, hooks and the case study.
- **Found:** The configuration guide listed settings that had no effect. The tool reference omitted three tools, and the case study overstated what its experiment showed.
- **Difference:** Correct the session and scheduler examples, describe the hooks and safety components, update the skills and Threadline references, and limit the Meridian conclusions to the trials.

### Constitution check

The constitution check ran on December 31 and covered 113 standards in each of two revisions. The first run flagged a column that required sideways scrolling on a phone. The revised guide groups tools under two headings. The browser measured zero horizontal overflow for all fourteen entries at 390 pixels, and an independent reader verified the views.

The second run asked who can see or change the pages. The published documentation is public. Edits follow the existing repository review and publishing permissions. Reading a guide grants no permission to use the tools it describes or to change a team's settings.

### Framework generality

The site build is independent of the agent framework and model.
