# Side-Effects Review — Group: New sessions start without paid keys and the guide says what providers allow

**Version / slug:** `group-no-paid-keys-provider-terms`

**Change class:** correction — corrects: observed: on 28 December 2026 the code of every session start was read: it emptied two paid keys of one provider and let the keys for Gemini, Google and OpenRouter pass from the server into the new session; and the earlier guide could leave an owner unsure which uses the providers permit when adding a second account — surface: the start of sessions and helpers, and three pages of the guide and the text agents read when an account is added

1. **Harm, one per member:** (1) A paid key for Gemini, Google or OpenRouter that stands in the environment of the server reached every new session. A program in it could use the key and cause a bill nobody chose. Found by reading the code; no cost was seen. (2) An owner who thought about a second account could stay unsure which uses the providers permit.
2. **Smallest change:** (1) One list names five paid keys, and every start of a session sets these names empty from that list. LIVE: with the installation, for sessions that start after it; one that runs keeps what it was started with. (2) The guide explains the limits of the providers before a second account is added, and the update brings the same words to existing agents. LIVE: the words with the installation, the pages with the next build of the site.
3. **Left out:** (1) The environment and the checks of the server itself, two windows that run a sign-in command, and the short internal questions to Claude. (2) The choice of accounts, signing in and the limits of use stay as they are. An older description in devGatedFeatures.ts and old design notes are unchanged.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| New sessions start without paid keys of other providers | group-no-paid-keys-provider-terms.md | upgrades/side-effects/no-paid-keys-provider-terms.eli16.md |
| The guide says what providers allow before a second account | group-no-paid-keys-provider-terms.md | upgrades/side-effects/no-paid-keys-provider-terms.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each makes clear what an account or a key may be used for, before it costs somebody something, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the keys a revert does. For the guide a revert does.

## Side-effects questions

1. **Over-block:** A conversation of Pi that lives only on a key inherited from the server can no longer use it; the key belongs into the settings of Pi. Nothing is refused. A paragraph that somebody changed by hand is left alone.
2. **Under-block:** A key under a name that is not in the list still passes. A computer with an older version goes on as before until it is updated. If the heading for accounts and the line about adding one are both missing, the update leaves the section as it is.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** For the keys no permission is added; a possible way to spend money is taken from sessions. For the guide no permission changes. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Signing in by account works as before, and the rules for the keys of Claude and Codex are unchanged. A second run of the update finds the words and stops.
6. **External surfaces:** Conversations, jobs, helpers and pipe replies start with five names empty; Three pages of the guide and the instructions of agents.
7. **Multi-machine posture:** Each computer empties the names for the sessions it starts itself. Each installation updates its own copy; nothing about accounts moves.
8. **Rollback cost:** revert the commit, or one member's files. New sessions inherit the keys again; nothing is stored. Later updates bring the earlier words; a copy that has the new ones keeps them until somebody restores it.

## Framework generality

Claude, Codex, Gemini, Grok and Pi all start with the five names empty; Pi needs an inherited key in its own settings. The instructions of every engine get the same words.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The keys: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 125 of 143 cases of the eight test files pass and exactly eighteen fail. With the repair, joined with main, on the Mac mini and the MacBook Pro on 29 December 2026, taken over two runs: all 5412 cases of the 387 named files pass (4275 unit, 627 integration, 510 end to end), 6 more are switched off in main itself, before this change.
- The guide: without the repair but with the new test, joined with main, on the Mac mini on 29 December 2026: 7 of 8 cases of the test file pass and exactly one fails. With the repair, joined with main, on the MacBook Pro on 29 December 2026: all 1665 cases of the 237 named files pass (1592 unit, 70 integration, 3 end to end), none skipped.

## 6b. Operator-surface quality

No page changes for the keys. Three pages of the guide change their words.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The keys add no loop or timer. The guide adds no loop or timer.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The starts emptied two names by hand; now one list holds five. The guide described how accounts are used; now it also says what the providers allow.

## Constitution check

Checked for each change by 29 December 2026 (one check for the keys; one check for the guide), every run completed; every point is answered in the member's record: One completed check for the keys on 29 December 2026 against 113 standards with four points, each answered in its record, One completed check for the guide on 29 December 2026 against 113 standards with two points, each answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: New sessions start without paid keys of other providers

- **Harm:** A paid key for Gemini, Google or OpenRouter that stands in the environment of the server, or of the terminal program tmux, reached every new session. A program in that session could then use it and cause a bill that nobody chose. It was found by reading the code; no cost was seen.
- **Smallest change:** one list with the names of five paid keys, and every session start sets these names empty from that list. This is the simplest way that holds: the lines written by hand at each start are gone, and a next key is added in one place.
- **Left out on purpose:** the server's own environment and its own checks, the two windows that run a sign-in command, and the short internal questions to Claude. The last two are no sessions; they are a task of their own, S2364, planned for 4 January 2027.

### Summary of the change

Every start of a session or helper takes the names of paid keys from one list and sets them empty.

### Decision-point inventory

None. No case is judged; the five names are always empty.

### 1. Over-block

A Pi conversation that lives on a key inherited from the server needs that key in Pi's own settings. Any other program in a session that relied on such an inherited key needs its own setting too.

### 2. Under-block

A paid key under another name still passes until its name is on the list. The two windows that run a sign-in command, and the short internal questions to Claude, still copy the server's environment. A session that already runs keeps what it has.

### 3. Level-of-abstraction fit

Simplest sound route: the start command of each session, because tmux hands its own environment to every new session unless the start says otherwise.

### Framework generality

Claude Code: conversations, jobs, helpers and pooled workers start with the five names empty, and its own rule for Claude's key is unchanged. Codex: the same, also for the short helper that confirms its hooks, and its own rule for OpenAI's key is unchanged. Gemini signs in by account and goes on doing so. Grok already emptied its two names. Pi: a conversation that lives on a key inherited from the server needs that key in Pi's own settings.

### 4. Signal and authority

None is added. The change takes a possible way to spend money away from sessions. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

Gemini's own start file names the same keys itself, because it belongs to the certified set for message delivery and may not take a new import; a test keeps both lists equal. A caller that hands one of the five keys to a headless Claude session has it left out, as already happens with Claude's own paid key.

### 6. External surfaces

Sessions, resumed sessions, jobs, triage helpers, project rounds, the helper that repairs the server, pooled and headless workers, and pipe replies.

### 7. Multi-machine posture

Each computer empties the names for the sessions it starts itself. A computer with an older version goes on as before until it is updated. Nothing is sent between computers.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

A new session no longer receives any of the five named keys from the server or from tmux, and there is one place to add the next name. A paid key under another name is not covered until it is listed. Before the change a helper started by a real, private tmux server that held five invented keys received all five; after it, none.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, start or repeat is added.

### Evidence pointers

tests/unit/session-manager-telemetry-env.test.ts, tests/unit/ProjectRoundExecution.test.ts, tests/unit/metered-key-adapter-factories.test.ts, tests/unit/providers/adapters/openai-codex/agenticSessionHeadless-env.test.ts, tests/unit/pipeSessionSpawnerFrameworkPortability.test.ts, tests/unit/gemini-cli-adapter.test.ts, tests/unit/grok-build-round17-security.test.ts, tests/integration/codex-arm-self-destruct-real-tmux.test.ts. Before the change a helper started by a real, private tmux server that held five invented keys received all five; after it, none.

### Seen before

- **Searched:** every place in the source that starts a session or a helper, and every place that reads one of the five names.
- **Found:** six starts and one shell line that emptied only the two older names, and five helpers that emptied none or only some of them. No place reads one of the five keys from the environment in order to use it.
- **Differs:** there is one list now, and a test fails when a start that empties any key does not use it.

### Constitution check

One completed run on 29 December 2026, 113 standards, four possible points, all answered.

- **Does it also take away a key that the owner has approved?** Not one that the owner has set up. No setting of the program hands one of the five keys to a session, and an engine's own settings and sign-in files are not touched. What goes is only the silent way, where a key reaches a session because it happens to stand in the server's environment. That is no approval, so there is nothing to check at the start. Pi's short calls have removed the same names from their environment before this change.
- **Are parts put off without a record?** The two windows that run a sign-in command and the short internal questions to Claude are recorded as a task of their own, S2364, with a builder, a reader and a day: 4 January 2027. They start no agent that works by itself, and the reviewer asked to keep them apart.
- **Does the conclusion claim more than is tested?** It did, and it is corrected: it now speaks of the five named keys only and says that a key under another name is not covered.
- **Can it break a Pi conversation that works today?** Yes, one that lives on an inherited key alone. It is named in the release note, together with the way back: the key goes into Pi's own settings, and the agent does that for the person. Keeping the inherited way for Pi would keep open exactly the gap that is closed here, because the start cannot see whether somebody meant the key for Pi.

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. The scope is right: new sessions, resumed sessions, helpers and pooled workers. The list is applied only to what a new session receives; the server keeps its own environment and checks.
2. An engine that the owner has set up with its own sign-in or its own settings keeps them.
3. The two windows that run a sign-in command, and the short internal questions to Claude, stay out of this change and are to follow separately, the windows first.
4. No billed use was demonstrated, and the papers say so. They also say that a Pi conversation on an inherited key needs that key in Pi's own settings.
5. This is a reading. The type check and the test runs are listed apart.

Tier 1. Runtime file: src/core/credentialEnvNames.ts, src/core/SessionManager.ts, src/core/codexHookArm.ts, src/lifeline/TelegramLifeline.ts, src/threadline/PipeSessionSpawner.ts, src/providers/adapters/anthropic-headless/transport/agenticSessionHeadless.ts, src/providers/adapters/anthropic-interactive-pool/pool.ts, src/providers/adapters/gemini-cli/transport/geminiSpawn.ts, src/providers/adapters/openai-codex/transport/agenticSessionHeadless.ts. Test file: tests/unit/session-manager-telemetry-env.test.ts, tests/unit/ProjectRoundExecution.test.ts, tests/unit/metered-key-adapter-factories.test.ts, tests/unit/providers/adapters/openai-codex/agenticSessionHeadless-env.test.ts, tests/unit/pipeSessionSpawnerFrameworkPortability.test.ts, tests/unit/gemini-cli-adapter.test.ts, tests/unit/grok-build-round17-security.test.ts, tests/integration/codex-arm-self-destruct-real-tmux.test.ts.

- **Harm removed.** A paid key for Gemini, Google or OpenRouter that stands in the environment of the server, or of the terminal program tmux, reached every new session. A program in that session could then use it and cause a bill that nobody chose. It was found by reading the code; no cost was seen.
- **Smallest change.** One list with the names of five paid keys, and every session start sets these names empty from that list. This is the simplest way that holds: the lines written by hand at each start are gone, and a next key is added in one place.
- **Left out on purpose.** The server's own environment and its own checks, the two windows that run a sign-in command, and the short internal questions to Claude. The last two are no sessions; they are a task of their own, S2364, planned for 4 January 2027.
- **Over-block and under-block.** None is refused. A session starts as before; only the five names are empty in it.
- **Failure.** The names are fixed text in the start command. There is nothing to read, so nothing can be missing.
- **Does the server wait?** None. It is part of the start command.
- **Layer and authority.** None is added. The change takes a possible way to spend money away from sessions. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer empties the names for the sessions it starts itself. A computer with an older version goes on as before until it is updated. Nothing is sent between computers.
- **External surfaces.** Sessions, resumed sessions, jobs, triage helpers, project rounds, the helper that repairs the server, pooled and headless workers, and pipe replies.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: with the installation, for every session that starts after it; a session that already runs keeps what it was started with

### Seen before

- **Searched:** every place in the source that starts a session or a helper, and every place that reads one of the five names.
- **Found:** six starts and one shell line that emptied only the two older names, and five helpers that emptied none or only some of them. No place reads one of the five keys from the environment in order to use it.
- **Differs:** there is one list now, and a test fails when a start that empties any key does not use it.

### Constitution check

One completed run on 29 December 2026, 113 standards, four possible points, all answered.

- **Does it also take away a key that the owner has approved?** Not one that the owner has set up. No setting of the program hands one of the five keys to a session, and an engine's own settings and sign-in files are not touched. What goes is only the silent way, where a key reaches a session because it happens to stand in the server's environment. That is no approval, so there is nothing to check at the start. Pi's short calls have removed the same names from their environment before this change.
- **Are parts put off without a record?** The two windows that run a sign-in command and the short internal questions to Claude are recorded as a task of their own, S2364, with a builder, a reader and a day: 4 January 2027. They start no agent that works by itself, and the reviewer asked to keep them apart.
- **Does the conclusion claim more than is tested?** It did, and it is corrected: it now speaks of the five named keys only and says that a key under another name is not covered.
- **Can it break a Pi conversation that works today?** Yes, one that lives on an inherited key alone. It is named in the release note, together with the way back: the key goes into Pi's own settings, and the agent does that for the person. Keeping the inherited way for Pi would keep open exactly the gap that is closed here, because the start cannot see whether somebody meant the key for Pi.

### Framework generality

Claude Code: conversations, jobs, helpers and pooled workers start with the five names empty, and its own rule for Claude's key is unchanged. Codex: the same, also for the short helper that confirms its hooks, and its own rule for OpenAI's key is unchanged. Gemini signs in by account and goes on doing so. Grok already emptied its two names. Pi: a conversation that lives on a key inherited from the server needs that key in Pi's own settings.

## Member: The guide says what providers allow before a second account

- **Harm:** The earlier instructions could leave an owner unsure which uses the providers permit when adding a second account.
- **Smallest change:** The guide now explains provider limits before an owner adds a second account. The updater replaces the original paragraph only when its wording still matches.
- **Left out on purpose:** Account selection, sign-in and usage limits are unchanged. The older description in devGatedFeatures.ts and historical design notes remain as they were.

### Summary of the change

The guide now explains provider limits before an owner adds a second account. The updater replaces the original paragraph only when its wording still matches.

### Decision-point inventory

- The guide now explains provider limits before an owner adds a second account. The updater replaces the original paragraph only when its wording still matches.
- Account selection, sign-in and usage limits are unchanged. The older description in devGatedFeatures.ts and historical design notes remain as they were.

### 1. Over-block

The fallback reads consecutive one-line bullets. A wrapped bullet ends that search. The normal enrollment line takes precedence.

### 2. Under-block

If the account heading and enrollment line are both absent, the updater leaves the section alone. A second run leaves the inserted guidance in place.

### 3. Level-of-abstraction fit

Simplest sound route: Replacing the earlier paragraph alone would leave existing copies without the new guidance before enrollment. Where the enrollment line is absent, walking consecutive bullets keeps the device warning directly under the account heading.

### Framework generality

The same updater runs for the main and framework instruction files.

### 4. Signal and authority

Account selection, sign-in and usage limits are unchanged. The older description in devGatedFeatures.ts and historical design notes remain as they were. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

If the account heading and enrollment line are both absent, the updater leaves the section alone. A second run leaves the inserted guidance in place.

### 6. External surfaces

This change updates three guide pages and the instructions agents consult when adding an account.

### 7. Multi-machine posture

Each installation updates its own copies. No account information moves between machines.

### 8. Rollback cost

Reverting stops future updates. For existing copies, compare the inserted guidance against the shipped text and restore only unchanged passages from the earlier version. Retain local edits.

### Conclusion

Account selection, sign-in and usage limits are unchanged. The older description in devGatedFeatures.ts and historical design notes remain as they were. The guidance was checked against the Claude Code legal page, Anthropic’s consumer terms and OpenAI’s terms of use

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A second pass finds the existing guidance and stops.

### Evidence pointers

tests/unit/PostUpdateMigrator-codexDeviceLimitAwareness.test.ts. The guidance was checked against the Claude Code legal page, Anthropic’s consumer terms and OpenAI’s terms of use

### Seen before

The earlier instructions could leave an owner unsure which uses the providers permit when adding a second account.

### Constitution check

On 29 December 2026 at 11:35 Pacific, one completed review checked 113 standards and identified two points, each answered in the record.

Reverting the updater leaves existing instructions on disk. The rollback procedure now covers those copies and preserves local edits.

The earlier paragraph and the guidance before enrollment are separate. In older copies without an enrollment bullet, inserting directly below the heading displaced the device warning. The existing fallback test caught this. Following the consecutive bullets preserves their order.

The full run on 29 December covered the additional updater tests. The combined release repeats the indirect checks listed in the manifest.

### Second-pass review

**Reviewer:** Claude Builder Two

**Verdict:** PASS on the code and wording

The reviewer compared the original paragraph with the template and updater, checked preservation of customized text, and checked the provider statements against the saved pages. The revised fallback keeps the device warning immediately below its heading. A wrapped bullet ends the fallback scan. The enrollment line, when present, determines placement.

Tier 1. Runtime file: src/core/PostUpdateMigrator.ts, src/scaffold/templates.ts and the three account guide pages. Test file: tests/unit/PostUpdateMigrator-codexDeviceLimitAwareness.test.ts.

- **Harm removed.** The earlier instructions could leave an owner unsure which uses the providers permit when adding a second account.
- **Smallest change.** The guide now explains provider limits before an owner adds a second account. The updater replaces the original paragraph only when its wording still matches.
- **Left out on purpose.** Account selection, sign-in and usage limits are unchanged. The older description in devGatedFeatures.ts and historical design notes remain as they were.
- **Over-block and under-block.** The fallback reads consecutive one-line bullets. A wrapped bullet ends that search. The normal enrollment line takes precedence.
- **Failure.** If the account heading and enrollment line are both absent, the updater leaves the section alone. A second run leaves the inserted guidance in place.
- **Does the server wait?** No network request or timer is added.
- **Layer and authority.** Account selection, sign-in and usage limits are unchanged. The older description in devGatedFeatures.ts and historical design notes remain as they were. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each installation updates its own copies. No account information moves between machines.
- **External surfaces.** This change updates three guide pages and the instructions agents consult when adding an account.
- **Rollback.** Reverting stops future updates. For existing copies, compare the inserted guidance against the shipped text and restore only unchanged passages from the earlier version. Retain local edits.
- LIVE: on installation and when the account guide is opened

### Seen before

The earlier instructions could leave an owner unsure which uses the providers permit when adding a second account.

### Constitution check

On 29 December 2026 at 11:35 Pacific, one completed review checked 113 standards and identified two points, each answered in the record.

Reverting the updater leaves existing instructions on disk. The rollback procedure now covers those copies and preserves local edits.

The earlier paragraph and the guidance before enrollment are separate. In older copies without an enrollment bullet, inserting directly below the heading displaced the device warning. The existing fallback test caught this. Following the consecutive bullets preserves their order.

The full run on 29 December covered the additional updater tests. The combined release repeats the indirect checks listed in the manifest.

### Framework generality

The same updater runs for the main and framework instruction files.
