# Side-Effects Review — Group: a shorter startup section stays, and the Gemini guide names who is told

**Version / slug:** `group-a-kept-section-and-a-true-guide`

**Change class:** correction — corrects: observed: An update replaces edits inside the generated part of CLAUDE.md. A section that was shortened there grew back each time.; The guide promised an alert for long Gemini pauses. The monitor has been reporting them to the agent instead. An old reader of job records had no user any more. — surface: the generated core of CLAUDE.md and its reference files and the description of the Gemini monitor, and the reading of job records

1. **Harm, one per member:** (1) A short reminder that somebody had written by hand was lost with the next update. (2) Whoever read the guide could wait for an alert that the standard monitor never sends.
2. **Smallest change:** (1) When the core is made, a local text for a matching heading is used, and the current original goes into a reference file of its own. (2) The descriptions say who gets the report. The unused reader, its output and its own limits are gone.
3. **Left out:** (1) No local text is supplied, so without one every file stays as it is. The full layout ignores local sections, and AGENTS.md and GEMINI.md keep the full wording. (2) The report itself, the lookup of the records, the emails of jobs, the fields of older jobs and the monitor stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| An agent can keep a shorter section of its startup instructions across updates | group-a-kept-section-and-a-true-guide.md | upgrades/side-effects/a-kept-section-and-a-true-guide.eli16.md |
| Instar explains who receives reports about long Gemini pauses | group-a-kept-section-and-a-true-guide.md | upgrades/side-effects/a-kept-section-and-a-true-guide.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both make a text that an agent relies on say what is really there, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the startup text no setting is added. No setting is changed by the Gemini guide.

## Side-effects questions

1. **Over-block:** A file that begins with an invisible mark in front of its heading is not recognised. No new condition stands before a job or a call to Gemini.
2. **Under-block:** Nobody checks whether a shorter text leaves out an important rule. Whoever writes one must read it for that. The existing limits and the rules for delivering reports still decide what arrives.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No new right. Whoever can put a text there can already write into CLAUDE.md beside it. No new right. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The lookup table names the file with the full text, and the row of the old topic no longer names that section. The reader in use shares the lookup of records with the old one, and that lookup stays.
6. **External surfaces:** A section of the core can be shorter. Its full text stands in a reference file that the table names; The guide names the agent as the one who receives the report. The emails of jobs are the same.
7. **Multi-machine posture:** Each computer writes its own file from what lies there. Without the local text it shows the full section. Each computer shows its own guide. Older ones keep the former sentence until they are updated.
8. **Rollback cost:** revert the commit, or one member's files. For the startup text: revert. The next update then restores the full section. For the Gemini guide: revert. Nothing stored has to be repaired.

## Framework generality

It applies to CLAUDE.md in its short form. Files for other programs are written from the full text as before. The removed reader knew only records of Claude jobs. The guide concerns calls to Gemini.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the repair exactly five of the 48 cases in its test file fail. With it all 26272 cases of the 670 named files pass, none skipped.
- Without the repair exactly one of the 37 cases in its three test files fails. With it all 22814 cases of the 282 named files pass.

## 6b. Operator-surface quality

No page shows the startup text. No page changes for the Gemini guide.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The local text is read when an update writes the file. Nothing repeats. The monitor keeps its rhythm.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - An agent can keep a shorter section of its startup instructions across updates: Earlier landed changes: none near. Words searched: shorter, heading, instructions, startup, headings, updates, sections, generated.
  - Instar explains who receives reports about long Gemini pauses: Earlier landed changes: none near. Words searched: descriptions, pauses, explains, monitor, guide, unused, recipient, receives.
- **Differs:** The update already rebuilds the core and removes old reference files. Now a local text changes both together. Only tests used the removed reader, and the server already reports to the agent.

## Constitution check

Checked for each change by 1 January 2027 (one check for the startup text; one check for the Gemini guide), every run completed; every point is answered in the member's record: One completed check for the startup text with six possible points, all answered, and two texts of the record corrected, One completed check for the Gemini guide without a finding.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: An agent can keep a shorter section of its startup instructions across updates

- **Harm:** An update replaces edits inside the generated part of CLAUDE.md. A section shortened there grows back each time.
- **Smallest change:** During conversion or refresh, use a local copy for a matching core heading and put the current original in a separate reference file.
- **Left out on purpose:** The full layout ignores local sections. The original document, AGENTS.md and GEMINI.md keep the full wording. Even important rules can be shortened. Only the local wording then appears at startup. This change supplies no local text. Notes written below the header of a generated reference can be replaced by an update, as before.

### Summary of the change

The updater builds the complete document first. It then substitutes the chosen sections and indexes each original with its following bold paragraphs.

### Decision-point inventory

The first valid file in filename order wins for each eligible heading. Empty bodies, outside links and unknown headings are skipped.

### 1. Over-block

A leading byte order mark keeps the first line from matching the heading format.

### 2. Under-block

Extra headings and unclosed code blocks can affect the following sections. The updater does not check whether a reminder preserves a rule.

### 3. Level-of-abstraction fit

Simplest sound route: Choosing the text when rendering keeps the original available to the registry and the steps that add missing rules.

### Framework generality

The replacement applies to CLAUDE.md in reference layout. Other generated instruction formats retain their original source.

### 4. Signal and authority

Who can write into the agent home can write a local section, as they can already write into CLAUDE.md beside it. No message, sender or route can place such a file. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

Heading matching chooses the text. No model checks what the shorter version leaves out.

### 5. Interactions

The table gets a row for the section with its own file, and the row of its old topic no longer names it. Name the file in the reminder as well.

### 6. External surfaces

The generated core, its lookup table and the local reference index show the result.

### 7. Multi-machine posture

Each installation reads its own agent home, as it writes its own CLAUDE.md. This change does not copy the files. Without one a computer shows the full section, so a difference means a longer text and never a missing rule.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The reminder can stay short while its reference follows the installed version. Without the change, five planned comparisons fail. Conversion misses the short section and its indexed original. Multiple choices are ignored. A later revision cannot refresh the separate original. Repeated updates leave the long rules in place. The edit and withdrawal case fails before withdrawal because the local text never appears.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Refresh reads the local choice again. Removing it restores the current section and retires the generated reference on the next successful refresh. No further refresh is scheduled.

### Evidence pointers

tests/unit/claude-md-reference-layout.test.ts. Without the change, five planned comparisons fail. Conversion misses the short section and its indexed original. Multiple choices are ignored. A later revision cannot refresh the separate original. Repeated updates leave the long rules in place. The edit and withdrawal case fails before withdrawal because the local text never appears.

### Seen before

- **Searched:** The conversion, refresh and section splitting code.
- **Found:** The updater already rebuilds the core and removes obsolete generated references.
- **Difference:** Local choices now affect both outputs together.

### Constitution check

One completed run, 113 standards, six possible points, answered here. The code stays; two texts of this record were corrected.

- **Somebody must remember to check a shortened section.** Nobody has to shorten one. Whoever does writes rules for the own agent, as with any line in CLAUDE.md, and a program cannot say whether a shorter sentence still carries a rule. The full text stays in its own file, named in the lookup table.
- **Only CLAUDE.md can have a local section.** True and said in the record. Only there does the updater split the document into a short core and reference files. AGENTS.md and GEMINI.md are written as one whole from the full document, which this change leaves alone.
- **Each computer has its own local sections.** True. CLAUDE.md, too, is written on each computer from what lies there. Without the local file a computer shows the full section, so the worst difference is a longer text and never a missing rule.
- **Anyone who can put a file there can change the rules.** The first text made this sound new. Whoever can write into that folder can already write into CLAUDE.md beside it. No sender, message or route can place such a file. The record says so now.
- **Two files for one section: only the first counts.** On purpose: two texts that were not written for each other are not put together without somebody reading them. The second file is named in the result of the update, so it is not lost unseen.
- **An open code block or further headings can reach into the next section.** True and said in the record. The same happens when somebody writes that into CLAUDE.md by hand today. Removing the file restores the former text byte for byte at the next refresh.

### Second-pass review

**Reviewer:** Context Budget, another session than the builder. The code was drafted by a Codex builder of Increasing Throughput after a design of the reviewer. Claude Builder Two read it as well.

**Verdict:** PASS on the code, on 1 January 2027.

1. The reviewer read the whole source difference and the tests, and tried the updater on a copy of a real CLAUDE.md. Claude Builder Two tried it in throwaway folders with invented texts, for each of the 31 core headings.
2. Does an agent without a local section get anything else than before? No. CLAUDE.md and every reference file are the same byte for byte; a case compares them.
3. Can the full text of a section get lost? No. It is written into a reference file of its own, and the lookup table and the index name that file. On the copy all parts of the section stood in that file and none stood twice.
4. Does a second update change anything? No, nothing is written. A later version of the product's text reaches the reference file while the local text stays.
5. Can the local text be taken back? Yes. After its file is removed the next refresh restores the file of the day before, byte for byte.
6. What happens to a hand-made note at the name of the reference file? It is kept, the local section is not used, and the result names the reason. A note written below the header of a generated file can be replaced, as before this change.
7. Repaired after the first reading: exactly one empty line follows the local section, and the general row of the lookup table no longer sends the reader to the old place.
8. A limit that stays: the updater does not judge the local text. A rule left out there is missing at the start of every session, also an important one. Who writes such a text must check it.

Tier 1. Runtime file: src/core/PostUpdateMigrator.ts, src/scaffold/claudeMdLayout.ts. Test file: tests/unit/claude-md-reference-layout.test.ts.

- **Harm removed.** An update replaces edits inside the generated part of CLAUDE.md. A section shortened there grows back each time.
- **Smallest change.** During conversion or refresh, use a local copy for a matching core heading and put the current original in a separate reference file.
- **Left out on purpose.** The full layout ignores local sections. The original document, AGENTS.md and GEMINI.md keep the full wording. Even important rules can be shortened. Only the local wording then appears at startup. This change supplies no local text. Notes written below the header of a generated reference can be replaced by an update, as before.
- **Over-block and under-block.** An ambiguous heading or an existing personal reference at the chosen name can prevent a replacement.
- **Failure.** The updater records skipped files. If writing the references reports an error with a replacement selected, it leaves CLAUDE.md alone. Earlier reference writes may already have happened.
- **Does the server wait?** The updater reads local files during refresh. No extra service starts.
- **Layer and authority.** Who can write into the agent home can write a local section, as they can already write into CLAUDE.md beside it. No message, sender or route can place such a file. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each installation reads its own agent home, as it writes its own CLAUDE.md. This change does not copy the files. Without one a computer shows the full section, so a difference means a longer text and never a missing rule.
- **External surfaces.** The generated core, its lookup table and the local reference index show the result.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after the installation: an update without a local section file leaves the start rules unchanged

### Seen before

- **Searched:** The conversion, refresh and section splitting code.
- **Found:** The updater already rebuilds the core and removes obsolete generated references.
- **Difference:** Local choices now affect both outputs together.

### Constitution check

One completed run, 113 standards, six possible points, answered here. The code stays; two texts of this record were corrected.

- **Somebody must remember to check a shortened section.** Nobody has to shorten one. Whoever does writes rules for the own agent, as with any line in CLAUDE.md, and a program cannot say whether a shorter sentence still carries a rule. The full text stays in its own file, named in the lookup table.
- **Only CLAUDE.md can have a local section.** True and said in the record. Only there does the updater split the document into a short core and reference files. AGENTS.md and GEMINI.md are written as one whole from the full document, which this change leaves alone.
- **Each computer has its own local sections.** True. CLAUDE.md, too, is written on each computer from what lies there. Without the local file a computer shows the full section, so the worst difference is a longer text and never a missing rule.
- **Anyone who can put a file there can change the rules.** The first text made this sound new. Whoever can write into that folder can already write into CLAUDE.md beside it. No sender, message or route can place such a file. The record says so now.
- **Two files for one section: only the first counts.** On purpose: two texts that were not written for each other are not put together without somebody reading them. The second file is named in the result of the update, so it is not lost unseen.
- **An open code block or further headings can reach into the next section.** True and said in the record. The same happens when somebody writes that into CLAUDE.md by hand today. Removing the file restores the former text byte for byte at the next refresh.

### Framework generality

The replacement applies to CLAUDE.md in reference layout. Other generated instruction formats retain their original source.

## Member: Instar explains who receives reports about long Gemini pauses

- **Harm:** The capability guide could leave someone waiting for an alert that the standard monitor never sends. The job reporting module also retained an unused reader for a retired audit.
- **Smallest change:** Correct the descriptions and remove the unused reader, its renderer and their private limits.
- **Left out on purpose:** The active report, transcript lookup, email delivery, old job fields, monitor and capacity policy stay in place.

### Summary of the change

Keep the job report path and describe the standard monitoring path accurately.

### Decision-point inventory

The installed monitor sends an internal report. The job scheduler uses the final reply when preparing an email.

### 1. Over-block

The change introduces no new condition for running a job or making a Gemini call.

### 2. Under-block

Existing capacity limits and report delivery rules still apply.

### 3. Level-of-abstraction fit

Simplest sound route: The unused audit reader has no live decision to make. The separate capacity monitor still reports long pauses.

### Framework generality

The retired reader parsed Claude job transcripts. No other framework used it. The capacity description concerns Gemini calls.

### 4. Signal and authority

The agent gains no authority to resume calls early or change report recipients. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The change adds no model judgment or automatic action.

### 5. Interactions

The active reader shares transcript lookup with the old audit. That lookup remains available. Older job definitions keep their fields.

### 6. External surfaces

The capability guide describes the recipient of an internal report. The report itself and job emails are unchanged.

### 7. Multi-machine posture

Each installation reads its own guide. Older machines keep their previous descriptions until updated.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The guide reflects the standard recipient and the active report keeps its previous behavior. The capability test checks the named recipient. The report tests exercise a missing transcript, a damaged first line and a long final reply following a tool call.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Reverting this change restores the old reader and descriptions. No stored transcripts or settings need restoration.

### Evidence pointers

tests/unit/CapabilityIndex.test.ts, tests/unit/JobScheduler-email.test.ts and tests/unit/jobTranscriptEvidence.test.ts. The capability test checks the named recipient. The report tests exercise a missing transcript, a damaged first line and a long final reply following a tool call.

### Seen before

- **Searched:** Job transcript consumers, email delivery, job definitions and capacity monitor wiring.
- **Found:** Only tests used the old reader. The server uses the agent report by default.
- **Differs:** The guide identifies the recipient and the obsolete reader is gone.

### Constitution check

The conformance check ran on January 1. It checked 113 standards and found no issues.

### Second-pass review

**Reviewer:** Small Failures reviewed the code independently. Simplify Instar wrote the change.

**Verdict:** PASS on the code. The reviewer found one more description of the old alert in the development settings. The revised change corrects it and the reviewer passed that revision as well. This review covers the code only.

The job scheduler and the server still use the shared transcript lookup. The reference to the retired reader in the backup email design describes the earlier implementation. No live caller depends on it.

Tier 1. Runtime file: src/config/ConfigDefaults.ts, src/core/devGatedFeatures.ts, src/core/types.ts, src/monitoring/GeminiCapacityEscalationMonitor.ts, src/scheduler/jobTranscriptEvidence.ts and src/server/CapabilityIndex.ts. Test file: tests/unit/CapabilityIndex.test.ts, tests/unit/JobScheduler-email.test.ts and tests/unit/jobTranscriptEvidence.test.ts.

- **Harm removed.** The capability guide could leave someone waiting for an alert that the standard monitor never sends. The job reporting module also retained an unused reader for a retired audit.
- **Smallest change.** Correct the descriptions and remove the unused reader, its renderer and their private limits.
- **Left out on purpose.** The active report, transcript lookup, email delivery, old job fields, monitor and capacity policy stay in place.
- **Over-block and under-block.** A custom caller importing the retired internal audit functions must stop using them. The built-in job reporter has its own reader.
- **Failure.** An absent transcript still yields an empty report from the reader. Reporting a pause leaves the original retry time intact.
- **Does the server wait?** The monitor keeps its polling interval and threshold. No extra check runs during a job.
- **Layer and authority.** The agent gains no authority to resume calls early or change report recipients. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each installation reads its own guide. Older machines keep their previous descriptions until updated.
- **External surfaces.** The capability guide describes the recipient of an internal report. The report itself and job emails are unchanged.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

- **Searched:** Job transcript consumers, email delivery, job definitions and capacity monitor wiring.
- **Found:** Only tests used the old reader. The server uses the agent report by default.
- **Differs:** The guide identifies the recipient and the obsolete reader is gone.

### Constitution check

The conformance check ran on January 1. It checked 113 standards and found no issues.

### Framework generality

The retired reader parsed Claude job transcripts. No other framework used it. The capacity description concerns Gemini calls.
