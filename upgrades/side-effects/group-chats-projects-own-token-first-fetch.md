# Side-Effects Review — Group: chats name their project, accounts can use an own token, a first fetch does not block

**Version / slug:** `group-chats-projects-own-token-first-fetch`

**Change class:** correction — corrects: observed: on 28 December 2026 the list of chats named the project of a chat only below projects with a confirmed binding, so chats below every other project on the Work page looked loose; and on 28 December 2026 the server of a computer that fetched the shared documents for the first time stood still again and again for minutes, and in a trial a stop in the middle of a fetch lost text for good. S1788 is a capability, ladder not applicable: acts only for an account whose entry in the setup says so — surface: the list of conversations in the apps and the dashboard, which sign-in a new Claude session starts with, and the exchange of shared documents between the computers of one agent

1. **Harm, one per member:** (1) The apps and the dashboard put a chat under its project when the list names that project. The list did so only for projects with a confirmed binding, so a chat below any other project of the Work page looked loose, although it had its place. (2) A Claude session starts with the stored sign-in of its account. That sign-in ends after a while, and until a person signs in again the agent cannot use the account, also when it still has room. (3) When a second computer joins, its server fetches all shared documents. It wrote each one to the disk without a pause and answered nobody meanwhile. It also wrote the entry of a document before its text, so after a stop in between the text was never asked for again.
2. **Smallest change:** (1) The list looks a project up in the same project records as the Work page, once per list. A confirmed binding still wins. A second small field says which loose chats the agent placed as an old helper, handoff or test chat. LIVE: on with the installation. (2) An entry in the setup can say that the sessions of an account start with its own long-lived token. If that token cannot be used, only the stored sign-in of the same account steps in. LIVE: off until an account is named. (3) The fetch gives the server its turn between two entries, and the text is written before its entry. A computer that already has an entry without text asks for it again by itself. LIVE: on with the installation.
3. **Left out:** (1) Who may see which chat, the order and pages of the list, the shared graph and every screen stay as they are. No chat is moved or closed. (2) Nothing changes for an account without this entry. Nothing is signed in, bought or accepted by itself, and no stored sign-in is ended. (3) The order of entries and files, the checks of signatures and rights, the size of a page and how often a computer asks stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A chat in the list names the project it stands under | group-chats-projects-own-token-first-fetch.md | upgrades/side-effects/chats-projects-own-token-first-fetch.eli16.md |
| A named Claude account can start its sessions with its own long-lived token | group-chats-projects-own-token-first-fetch.md | upgrades/side-effects/chats-projects-own-token-first-fetch.eli16.md |
| A first fetch of shared documents lets the server work | group-chats-projects-own-token-first-fetch.md | upgrades/side-effects/chats-projects-own-token-first-fetch.eli16.md |

In `src/server/AgentServer.ts` S2294 gives the list of chats the project records, and S2232 gives the exchange of documents its pauses; the lines lie far apart. The joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each ends a state in which something that was there could not be seen, used or reached, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** Neither calls the other. The list of chats reads no document, and the exchange of documents reads no chat.
- **Which setting removes it?** For the chats in the list a revert does. The own token is off until an entry of subscriptionPool.setupTokens says startsSessions; taking the word out ends it. For the first fetch a revert does.

## Side-effects questions

1. **Over-block:** A chat that the agent placed below the wrong project is shown there; it can be moved as before. An account rests when its token and its stored sign-in both fail. A computer whose source has lost a text itself goes on asking for it, at most once a day in the end.
2. **Under-block:** The tree leaves a paused project out, while the list names it. A conversation that moves to a machine without the entry starts there with the stored sign-in, as before. One entry and its texts are still written in one step, so on a very busy disk a single step can take a moment longer.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The project of a row is for display only: it gives no access and no memory, and it is named only to a reader who may see it. None is added. The token comes from the encrypted vault by its exact name and never reaches an argument or a log. None is added. Every entry is checked as before, and only a person who may read a document gets its page and the new field. See docs/signal-vs-authority.md.
5. **Interactions:** Neither calls the other. The list of chats reads no document, and the exchange of documents reads no chat. If the project records cannot be read, the list still answers and names only the confirmed projects. If a token is missing, refused or cannot be looked up, the stored sign-in of the same account is used, never a configured key. If a write fails, the fetch ends as before, is counted for that computer and goes on at the next one. What was written stays.
6. **External surfaces:** The rows of the list of conversations name more projects in the field that exists, and get one new field, `importKind`, for the owner only; One optional word, `startsSessions`, in an entry of `subscriptionPool.setupTokens`; The page of a document gets one new field, `textMissing`, and one new sentence when its text has not arrived yet; no route is new.
7. **Multi-machine posture:** The computer that is asked sets the project and the new field itself on every row, also on rows that only another computer knows. The entry stands in the setup of one machine and the token in the vault of that machine. A computer with the older version keeps sending and answering as before; a missing text is asked for apart from the place in the list of entries.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored; the list names only the confirmed projects again. The next start takes the stored sign-in; a running session keeps the one it started with. Documents and entries stay readable by the version before.

## Framework generality

The list is built in the server, the same for every engine. Claude sessions only; the other engines have their own sign-in and are not changed. The exchange of documents is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The chats in the list, joined with main, on 28 and 29 December 2026: without the repair but with the new tests exactly the seven planned cases of 33 fail. With it, taken over four runs, all 2347 cases of the 143 named files pass; one more is switched off in main itself.
- The own token, joined with main: without the repair but with the new tests exactly the 28 planned cases of 153 fail, on 27 and 28 December 2026. With it all 1597 cases of the 115 named files pass, on 28 and 29 December 2026, none skipped.
- The first fetch, joined with main, on 28 December 2026: without the repair but with the new tests exactly the seven planned cases of 48 fail. With it, on 29 December 2026, all 1960 cases of the 157 named files pass; one more is switched off in main itself.

## 6b. Operator-surface quality

The list of conversations shows more chats inside their project. No page changes for this part. The page of a document says when its text has not arrived yet.

## 6c. Delight the user

A new computer can be used while it still copies.

The pictures come from a real browser with invented content.

The page of an invented document whose text has not arrived yet, 390 points wide:

- Before: upgrades/side-effects/shots/a-text-still-on-its-way/before-390.png
- After: upgrades/side-effects/shots/a-text-still-on-its-way/after-390.png

The same page, 1280 points wide:

- Before: upgrades/side-effects/shots/a-text-still-on-its-way/before-1280.png
- After: upgrades/side-effects/shots/a-text-still-on-its-way/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No loop: the project records are read once per list, not once per chat. No loop. After a refusal the token is asked one second time and then rests until the vault holds another one; a missing answer is asked again at the next reading. The question for a missing text is bounded in how often: the pause doubles from ten minutes to one day, and one look asks another computer at most twenty times. It ends when the text arrives.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The tree took projects from the project records already; the list did not. The long-lived token of an account was known already; no session could start with it. The fetch had no pause, and the entry was written before its text.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the chats in the list; one run for the own token; one run for the first fetch), every run completed; every point is answered in the member's record: One completed run for the chats in the list with three possible points; all are answered in its record, One completed run for the own token on 27 December 2026 with six points; all are answered in its record, One completed run for the first fetch on 28 December 2026 with seven possible points; all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/a-text-still-on-its-way/before-390.png, upgrades/side-effects/shots/a-text-still-on-its-way/after-390.png, upgrades/side-effects/shots/a-text-still-on-its-way/before-1280.png, upgrades/side-effects/shots/a-text-still-on-its-way/after-1280.png. Before, the page says that the document is empty. Now it says that the text is not available on the computer of the agent yet and asks to open it again later.

## Member: A chat in the list names the project it stands under

- **Harm:** The apps and the dashboard put a chat under its project when the list names that project. The list did so only for projects with a confirmed binding. A chat below any other project of the Work page came without it and looked loose, although it had its place.
- **Smallest change:** the list looks a project up in the same project records as the Work page, once per list. A confirmed binding still wins. A second small field says which loose chats the agent placed as an old helper, handoff or test chat, so that they can stand in a folded section. The simplest way that holds: no new address, no new store.
- **Left out on purpose:** who may see which chat, the order and pages of the list, the shared graph and its tree, and every screen. No chat is moved or closed by this change.

### Summary of the change

appCreationHierarchy.ts: the project of a row, first a confirmed binding, then the project records; mobileConversationRoutes.ts: the records are read once per list, the new field, and the parent of a row is asked for in the same way; AgentServer.ts: gives the list the records the Work page uses and the kind the agent noted.

### Decision-point inventory

None. All of it follows records and fixed rules.

### 1. Over-block

Nothing is refused. A chat without the proof that no person wrote in it is never marked for the folded section, so an old chat with an incomplete history stays in the open list.

### 2. Under-block

If the project records cannot be read, a chat of an unconfirmed project looks loose until they can be read again.

### 3. Level-of-abstraction fit

Simplest sound route: the list of conversations, because it already carries the field that the apps and the dashboard use.

### Framework generality

No framework difference. The list is built in the server, the same for claude-code, codex-cli, gemini-cli and any other framework.

### 4. Signal and authority

No change. The project of a row is for display only: it gives no access and no memory. The chat itself is in the list only when the reader may see it. For each chat above it and for the project itself, the server asks the same first. At the first one that the reader may not see, the search ends without a name. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment of a model is involved.

### 5. Interactions

The folded sign and the project exclude each other. The sign of agent work stays as it was; a chat gets the new field only together with it.

### 6. External surfaces

The rows of the list of conversations name more projects in the field that exists, and get one new field, importKind, for the owner only and only beside the sign of agent work. Apps that do not know it ignore it. No new address, no new setting.

### 7. Multi-machine posture

Each computer answers with its own rows. The computer that is asked sets the project and the new field itself on every row, also on rows of chats that only another computer knows, so an older computer in the group changes nothing. If its project records cannot be read, only confirmed projects are named, as before.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

A chat below a project of the Work page is shown there, and nobody sees more than before. To be looked at after the installation: after it the session that built it reads the list once and compares, chat by chat, the project of the row with the project the records give; it also opens the list in the dashboard and in one app and looks whether these chats stand inside their project.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer. The walk up the parents stops at a chat it has already seen.

### Evidence pointers

tests/integration/app-creation-hierarchy.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts, tests/unit/chief-of-staff-surfaces-wiring.test.ts. To be looked at after the installation: after it the session that built it reads the list once and compares, chat by chat, the project of the row with the project the records give; it also opens the list in the dashboard and in one app and looks whether these chats stand inside their project.

### Seen before

- **Searched:** the places that give a list row its parent, its project and the sign of agent work, and the code that builds the Work page and the tree.
- **Found:** the tree already takes projects from the project records; only the list did not.
- **Also found:** all fields that are for the owner only now hang on one and the same question.
- **Honest limit:** the tree leaves a paused project out, and the list names it. The tree stays as it is here.

### Constitution check

One completed run on the final record on 28 December 2026 at 21:51 Pacific, 113 standards, three possible points, all answered here; the last answer comes from a run before:

- **A pinned chat gets no folding sign (Judgment Within Floors):** meant so. Who pins a chat wants to see it at the top; a sign that only serves folding would say the opposite. The kind the agent noted stays in its own record, and the sign comes back when the pin is taken off.
- **A test chat with a person's message is never folded (Judgment Within Floors):** meant so. A folded chat is easy to miss, and a person looks for the place where they wrote. The cost of the rule is small: one test chat more in the open list. The agent can still place such a chat below a project.
- **The look after the installation hangs on one session (No Manual Work):** the look stands in the list of looks that is kept outside the session, and the order for this change is closed only with a letter that names it. It is one comparison for one change, so it gets no automatic run of its own.
- **A match with the records does not prove what is shown (Verify the State, Not Its Symbol):** right, so the look has two parts. The rows of the list are compared with the records, paused projects included, because a chat of a paused project still belongs to it. And the list itself is opened on a phone, to see that such chats stand in the section of their project.

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, read the full difference on 28 December 2026, and the correction after it.

**Verdict:** PASS

1. The project of a row is for display only. Looking it up gives no right to read anything.
2. The first reading found that the new field could stand on a chat before it was proven that no person wrote in it. The field now stands only beside that proof. With an incomplete history, or a message of a person, it is missing.
3. The first reading also asked that every field for the owner hangs on one question. It does now, and a case reads the whole answer for two other kinds of readers and for the owner.
4. A pinned chat never carries the new field, also when the proof is there. That is accepted: a pinned chat is not folded.
5. A question from the session that sorts the chats found one more gap: a chat that only another computer lists got its parent but not its project. It gets the project now, and a case with a second computer covers it.
6. The reviewer found that a chat of a recorded project inside another project named the outer one. The nearest project counts now, confirmed or recorded, and three cases cover the forms.
7. After the reading one older test was changed: it compares the source text and still wanted the former wording of the question whether the reader is the owner. The product code stayed the same. The reviewer read the changed lines on 29 December 2026 and confirmed the pass.

Tier 1. Runtime file: src/server/appCreationHierarchy.ts, src/server/mobileConversationRoutes.ts, src/server/AgentServer.ts. Test file: tests/integration/app-creation-hierarchy.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts, tests/unit/chief-of-staff-surfaces-wiring.test.ts.

- **Harm removed.** The apps and the dashboard put a chat under its project when the list names that project. The list did so only for projects with a confirmed binding. A chat below any other project of the Work page came without it and looked loose, although it had its place.
- **Smallest change.** The list looks a project up in the same project records as the Work page, once per list. A confirmed binding still wins. A second small field says which loose chats the agent placed as an old helper, handoff or test chat, so that they can stand in a folded section. The simplest way that holds: no new address, no new store.
- **Left out on purpose.** Who may see which chat, the order and pages of the list, the shared graph and its tree, and every screen. No chat is moved or closed by this change.
- **Over-block and under-block.** A chat that the agent placed below the wrong project is shown there. It can be moved as before.
- **Failure.** If the project records cannot be read, the list still answers and names only the confirmed projects.
- **Does the server wait?** The project records are read once per list, not once per chat.
- **Layer and authority.** No change. The project of a row is for display only: it gives no access and no memory. The chat itself is in the list only when the reader may see it. For each chat above it and for the project itself, the server asks the same first. At the first one that the reader may not see, the search ends without a name. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer answers with its own rows. The computer that is asked sets the project and the new field itself on every row, also on rows of chats that only another computer knows, so an older computer in the group changes nothing. If its project records cannot be read, only confirmed projects are named, as before.
- **External surfaces.** The rows of the list of conversations name more projects in the field that exists, and get one new field, importKind, for the owner only and only beside the sign of agent work. Apps that do not know it ignore it. No new address, no new setting.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation

### Seen before

- **Searched:** the places that give a list row its parent, its project and the sign of agent work, and the code that builds the Work page and the tree.
- **Found:** the tree already takes projects from the project records; only the list did not.
- **Also found:** all fields that are for the owner only now hang on one and the same question.
- **Honest limit:** the tree leaves a paused project out, and the list names it. The tree stays as it is here.

### Constitution check

One completed run on the final record on 28 December 2026 at 21:51 Pacific, 113 standards, three possible points, all answered here; the last answer comes from a run before:

- **A pinned chat gets no folding sign (Judgment Within Floors):** meant so. Who pins a chat wants to see it at the top; a sign that only serves folding would say the opposite. The kind the agent noted stays in its own record, and the sign comes back when the pin is taken off.
- **A test chat with a person's message is never folded (Judgment Within Floors):** meant so. A folded chat is easy to miss, and a person looks for the place where they wrote. The cost of the rule is small: one test chat more in the open list. The agent can still place such a chat below a project.
- **The look after the installation hangs on one session (No Manual Work):** the look stands in the list of looks that is kept outside the session, and the order for this change is closed only with a letter that names it. It is one comparison for one change, so it gets no automatic run of its own.
- **A match with the records does not prove what is shown (Verify the State, Not Its Symbol):** right, so the look has two parts. The rows of the list are compared with the records, paused projects included, because a chat of a paused project still belongs to it. And the list itself is opened on a phone, to see that such chats stand in the section of their project.

### Framework generality

No framework difference. The list is built in the server, the same for claude-code, codex-cli, gemini-cli and any other framework.

## Member: A named Claude account can start its sessions with its own long-lived token

- **Harm:** A Claude session starts with the stored sign-in of its account. That sign-in ends after a while, and a person has to sign in again. Until then the agent cannot use the account, also when the account still has room. Claude Code knows a second kind of token for each account that is valid for much longer, but no session could start with it.
- **Smallest change:** An entry in the setup can say that the sessions of an account start with its own token. One function decides how a session signs in and what its record says. If the token cannot be used, only the stored sign-in of the same account steps in.
- **Left out on purpose:** Nothing changes for an account without this entry. Sessions with a changed address or a sign-in chosen by hand start as before. Nothing is signed in, bought or accepted by itself, and no stored sign-in is ended.

### Summary of the change

A new Claude session of a named account starts with the long-lived token of this account. If that cannot be used, only the stored sign-in of the same account steps in.

### Decision-point inventory

Which sign-in may step in when the token fails? Only the stored one of the same account. A configured key belongs to somebody else and may cost money, so it never does.

### 1. Over-block

An account whose token is refused for a short time starts with its stored sign-in until the agent restarts or the vault holds another token.

### 2. Under-block

The token can be read inside the session that was started with it and by the programs that session starts, as the stored sign-in can today. Whether a token still works is known only after its first answer since the start of the server.

### 3. Level-of-abstraction fit

Simplest sound route: One function in the part that starts sessions decides the sign-in and the record together, so they cannot differ. The question whether an account can be used stays with the poller.

### Framework generality

Claude sessions only. The other frameworks have their own sign-in and are not changed.

### 4. Signal and authority

No new authority. The token comes from the encrypted vault by its exact name and reaches the session through the private start file, never through an argument or a log. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made by a model. When the stored sign-in of a named account is refused and its token has not answered yet, the small call that reads its level is made once more.

### 5. Interactions

The recovery of a session at the sign-in page asks the token first when the session started with it. The check of a configured key leaves such a session alone and does not tell anybody about a key that the session does not use. The switch of moved sign-ins is not touched.

### 6. External surfaces

None is changed.

### 7. Multi-machine posture

The entry stands in the setup of one machine and the token in the vault of that machine. A conversation that moves to a machine without the entry starts there with the stored sign-in, as before.

### 8. Rollback cost

Take the word out of the entry, or revert the change: the next start of a session takes the stored sign-in. A session that is running keeps the sign-in it started with. A running session that already took the stored sign-in in place of the token is treated as before from that moment on.

### Conclusion

The tests show that a session of a named account starts with its own token and falls back only to its own stored sign-in. That a real account goes on after its sign-in ended is shown by the look after the installation. To be looked at after the installation, one account first: a new session of it works, its record names the own token, and its use counts for the right account. Then the others.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A refused token is remembered until the vault holds another one or the server restarts. An account comes back by itself when its token answers.

### Evidence pointers

tests/unit/account-setup-token.test.ts, tests/unit/ClaudeKeyHealth.test.ts, tests/unit/ProjectRoundExecution.test.ts, tests/unit/credential-env-token-gate.test.ts, tests/integration/subscription-pin-sessions.test.ts, tests/integration/stale-process-login-expired.test.ts, tests/e2e/stale-process-login-expired-alive.test.ts. To be looked at after the installation, one account first: a new session of it works, its record names the own token, and its use counts for the right account. Then the others.

### Seen before

- **Searched:** every start of a Claude session, every reader of the word in the session record that says how it signed in, every handler of a session that stands at the sign-in page, and the tests of all of these.
- **Found:** three starts and the project round wrote the same lines each for itself. They now ask one function.
- **Found in review:** the check of a configured key judged every session at the sign-in page, also one that does not use this key. It now leaves such a session to the recovery of its account.
- **Left as it is on purpose:** the switch of a moved sign-in still counts only sessions that started with a configured key, so one entry does not switch it off for the other accounts.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named six points; all are answered here.

- **Maturation path.** Kept. The ladder leads a judgment from watching to acting. Here nothing is judged: a person names one account in the setup, and only that account's new sessions start in the other way. It is tried with one account first, and taking the entry out leads back at once.
- **Multi-machine.** Right as a limit, and named above. The token lies in the vault of each machine and the entry stands beside it, so that no machine uses a token it was not told to use. A conversation that moves to a machine without the entry starts there as before.
- **Judgment within floors, a refused token.** Kept. A clear refusal means that the token was taken back or has ended; it does not get well by itself. It is forgotten as soon as the vault holds another token. A missing answer is not a refusal and is asked again at the next reading.
- **Judgment within floors, one second try.** Kept. It is there for a refusal only, so that one wrong answer does not rest an account. An outage without an answer never counts as a refusal and needs no retry rule.
- **No deferrals.** The look needs a real session with a real account on the installed server, which no test may use. It is a task with a date and an owner outside this change.
- **No claim of done without evidence.** Right, and changed: the conclusion now says what the tests show and what the look has to show.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole code and then every later difference on 27 December 2026.

**Verdict:** CODE PASS on 27 December 2026 on head 65cc87ccbee0b389dd8db35a2655a5452720403f, and it holds for 163b5efc72ef4e2eba75b1e999e76de42e706791: the same lines on the main of 28 December 2026, only one test line differs

1. The recovery of a session at the sign-in page tested the stored sign-in, although the session had started with its own token. Repaired: the token is asked first. Three cases show the token good, refused and without an answer.
2. The check of a configured key would have taken such a session for one of its own. Repaired: it leaves the session to the recovery of its account, also in the list of stuck sessions.
3. The project round removed every sign-in variable after a session's sign-in had been chosen. Repaired: the token is set after that.
4. The red run ends in "is not a function" where the function comes only with the repair. The reader accepted the two wordings.
5. After that reading the change was carried onto the present base as a96252b7025a243bc02e33c187073f0f5095036f. Compared by program with 163b5efc, one line of one test differs: it no longer waits a fixed twentieth part of a second and goes on as soon as the stand-ins have answered. The product code is the same line by line.

Tier 1. Runtime file: src/core/accountSetupToken.ts, src/core/SessionManager.ts, src/core/QuotaPoller.ts, src/core/ClaudeKeyHealth.ts, src/core/CredentialEnvTokenGate.ts, src/core/types.ts, src/commands/server.ts. Test file: tests/unit/account-setup-token.test.ts, tests/unit/ClaudeKeyHealth.test.ts, tests/unit/ProjectRoundExecution.test.ts, tests/unit/credential-env-token-gate.test.ts, tests/integration/subscription-pin-sessions.test.ts, tests/integration/stale-process-login-expired.test.ts, tests/e2e/stale-process-login-expired-alive.test.ts.

- **Harm removed.** A Claude session starts with the stored sign-in of its account. That sign-in ends after a while, and a person has to sign in again. Until then the agent cannot use the account, also when the account still has room. Claude Code knows a second kind of token for each account that is valid for much longer, but no session could start with it.
- **Smallest change.** An entry in the setup can say that the sessions of an account start with its own token. One function decides how a session signs in and what its record says. If the token cannot be used, only the stored sign-in of the same account steps in.
- **Left out on purpose.** Nothing changes for an account without this entry. Sessions with a changed address or a sign-in chosen by hand start as before. Nothing is signed in, bought or accepted by itself, and no stored sign-in is ended.
- **Over-block and under-block.** A session is refused nothing. An account rests when its token and its stored sign-in both fail.
- **Failure.** A token that is missing, refused or cannot be looked up: the stored sign-in of the same account is used, never a configured key. If that has ended too, the account is marked as signed out, as before.
- **Does the server wait?** No. The start reads one entry of the vault. A session at the sign-in page may wait for one small call, for as long as it waits for the stored sign-in today.
- **Layer and authority.** No new authority. The token comes from the encrypted vault by its exact name and reaches the session through the private start file, never through an argument or a log. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The entry stands in the setup of one machine and the token in the vault of that machine. A conversation that moves to a machine without the entry starts there with the stored sign-in, as before.
- **External surfaces.** None is changed.
- **Rollback.** Take the word out of the entry, or revert the change: the next start of a session takes the stored sign-in. A session that is running keeps the sign-in it started with. A running session that already took the stored sign-in in place of the token is treated as before from that moment on.
- LIVE: on with the installation

### Seen before

- **Searched:** every start of a Claude session, every reader of the word in the session record that says how it signed in, every handler of a session that stands at the sign-in page, and the tests of all of these.
- **Found:** three starts and the project round wrote the same lines each for itself. They now ask one function.
- **Found in review:** the check of a configured key judged every session at the sign-in page, also one that does not use this key. It now leaves such a session to the recovery of its account.
- **Left as it is on purpose:** the switch of a moved sign-in still counts only sessions that started with a configured key, so one entry does not switch it off for the other accounts.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named six points; all are answered here.

- **Maturation path.** Kept. The ladder leads a judgment from watching to acting. Here nothing is judged: a person names one account in the setup, and only that account's new sessions start in the other way. It is tried with one account first, and taking the entry out leads back at once.
- **Multi-machine.** Right as a limit, and named above. The token lies in the vault of each machine and the entry stands beside it, so that no machine uses a token it was not told to use. A conversation that moves to a machine without the entry starts there as before.
- **Judgment within floors, a refused token.** Kept. A clear refusal means that the token was taken back or has ended; it does not get well by itself. It is forgotten as soon as the vault holds another token. A missing answer is not a refusal and is asked again at the next reading.
- **Judgment within floors, one second try.** Kept. It is there for a refusal only, so that one wrong answer does not rest an account. An outage without an answer never counts as a refusal and needs no retry rule.
- **No deferrals.** The look needs a real session with a real account on the installed server, which no test may use. It is a task with a date and an owner outside this change.
- **No claim of done without evidence.** Right, and changed: the conclusion now says what the tests show and what the look has to show.

### Framework generality

Claude sessions only. The other frameworks have their own sign-in and are not changed.

## Member: A first fetch of shared documents lets the server work

- **Harm:** When a second computer joins, its server fetches all shared documents. It wrote each one to the disk without a pause and answered nobody during that time. It also wrote the entry of a document before its text. If the server ended in between, the entry counted as fetched and the text was never asked for again.
- **Smallest change:** the fetch gives the server its turn between two entries, and the text is written before its entry. Computers that already have an entry without text ask for it again by themselves. The simplest way that holds: the writes themselves stay as they are, each safely on the disk before the next. Writing them all without waiting would need a new way to keep their order.
- **Left out on purpose:** the order of entries and files, the checks of signatures and rights, the size of a page, and how often a computer asks. Older versions at the other end answer as before.

### Summary of the change

sync.ts: pauses after 20 milliseconds of work, text before entry, the search for missing texts with a growing pause per computer and entry; store.ts: the re-check of waiting entries in steps, one place that settles a waiting entry, a cut-off last line keeps to itself; backup.ts: a restored entry and its texts in one step; rows.ts: the list of texts an entry names moved here; documentPageRoutes.ts and doc-page.js: a missing text is not called empty.

### Decision-point inventory

None. All of it follows fixed rules.

### 1. Over-block

Nothing new is refused. A text that comes with a refused entry is taken back only when no other entry needs it.

### 2. Under-block

If every computer has lost a text, it stays missing. The page then goes on saying that it is not available yet.

### 3. Level-of-abstraction fit

Simplest sound route: the exchange of documents, because only it knows both the entry and its text.

### Framework generality

No framework difference. The exchange runs in the server, not in a session of claude-code, codex-cli, gemini-cli or any other framework.

### 4. Signal and authority

No change. Every entry is checked as before, also one that is sent again. Only a person who may read a document gets its page and the new field. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment of a model is involved.

### 5. Interactions

A page that is sent by another computer and one that is fetched can now alternate. Each single entry is still taken in whole, and an entry that was decided meanwhile is skipped. The restore of a backup still waits for the re-check of waiting entries of the same minute.

### 6. External surfaces

The page of a document gets one new field when its text is missing. The answer to a sent page comes when the page is stored, as before. No new address, no new setting.

### 6b. Operator-surface quality

One sentence on the page of a document changes, and only when its text is missing. It stands where the text would stand, says what is the case and what to do, and promises nothing that the page cannot know.

### 6c. Delight the user

1. Clear visual hierarchy: title first, then the sentence in the place of the text.
2. One obvious next action: open the document again later.
3. Calm spacing and type: the same style as the existing sentence for an empty document.
4. No internal ids or raw formatting: none is shown.
5. Polish matched across surfaces: phone and computer show the same words.

The pictures show the real page files with an invented document in Chrome on 28 December 2026. They do not show a live document or a physical phone.

Pictures at 390 and 1280 pixels, with an invented document whose text is missing:

- Before: upgrades/side-effects/shots/a-text-still-on-its-way/before-390.png
- After: upgrades/side-effects/shots/a-text-still-on-its-way/after-390.png
- Before: upgrades/side-effects/shots/a-text-still-on-its-way/before-1280.png
- After: upgrades/side-effects/shots/a-text-still-on-its-way/after-1280.png

### 7. Multi-machine posture

This is about several computers of one agent. A computer with the older version keeps sending and answering as before. What a computer reports of a source is only its place in the list of entries, not that each document is complete; a missing text is asked for apart from it.

### 8. Rollback cost

Revert the commit. Documents and entries stay readable by the version before.

### Conclusion

A new computer stays reachable during its first fetch, and an interrupted fetch no longer leaves gaps. The regular record of server standstills shows whether a first fetch still causes one.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The question for a missing text ends when the text is there, when the document is removed, or when that version is pruned. The pause grows from ten minutes to a day.

### Evidence pointers

tests/unit/documents-sync.test.ts, tests/unit/documents-store.test.ts, tests/unit/documents-backup.test.ts, tests/integration/documents-page.test.ts, tests/e2e/team-switches-two-machines.test.ts. The regular record of server standstills shows whether a first fetch still causes one.

### Seen before

- **Searched:** every place that takes in, keeps back, refuses or removes an entry or a text of a shared document.
- **Found:** the same long stretch existed where entries wait for the data that proves them and are then taken in together. It has the same pauses now.
- **Also found:** the list of waiting entries was written anew for each one, and a last line that was cut off spoiled the next line. A new entry is now added at the end, on a line of its own.
- **Also found:** the page of a document said "This document is empty." when its text was missing. It now says that the text is not available yet.
- **Also found:** while a backup is brought back, a page from another computer can arrive in one of the pauses. A refused entry of that page could take away a text that the backup had just written. The restore now brings each text together with its entry.
- **Honest limit:** one entry and its texts are written in one step, each write safely on the disk. On a computer with a very busy disk such a step can take a moment longer.

### Constitution check

One completed run on the final record on 28 December 2026 at 21:51 Pacific, 113 standards, seven possible points, all answered here; other answers come from the runs before:

- **The question for a missing text has no end (No Unbounded Loops):** it is bounded in how often, not in how long. After each answer without the text the pause doubles, from ten minutes to one day. In the end that is one small question a day per missing text and computer, only to a computer that answers. It ends when the text arrives, when the document is removed or when the version is pruned. An end by a count would bring the fault back that this change repairs: a text that nobody asks for again.
- **Fixed pauses from ten minutes to a day (Judgment Within Floors):** a computer cannot know when another one fills its gap. If the other computer gets the text as a new entry, it arrives by the normal fetch at once. The pause only concerns a computer that has just answered without the text. After a restart the question is asked again right away.
- **A document reported as not there although its entry exists (Verify the State, Not Its Symbol):** a real finding. The page called such a document empty. It now says that the text is not available yet, and a really empty document still says that it is empty. A case holds both.
- **The look after the installation has no named owner (No Deferrals):** it has one. The session that looks after the computers of the agent makes the look when the next computer joins, and it stands in the list of looks owed.
- **All questions together (Capacity Safety — No Unbounded Self-Action):** the number is bounded. In one look a computer asks each other computer at most twenty times, whatever is missing, and one answer brings many entries. A restart asks again at once, within the same bound.
- **A pause after 20 milliseconds of work (Judgment Within Floors):** the pause costs almost nothing when nobody else waits: the server looks once and goes on. So a fixed value does no harm on an idle computer. It is far under what a person notices.
- **The person opens the document again (No Manual Work):** nobody has to repair anything. The text arrives without them. Only a page that is already open does not change by itself, as for every other change of a document.
- **Who may see it (An Instar Agent Always Serves a Team):** unchanged. The page and the new field go only to a person who may read that document. The exchange runs between the computers of one agent and gives nobody a new right.
- **At most twenty questions in one look (Judgment Within Floors):** it is the limit the normal fetch already has for its pages, used here too. Nothing is refused by it: a text that is still missing after the twentieth question is asked for at the next look. One answer brings many entries, so the limit is seldom reached.
- **The pictures show an invented document, not a live one (Live-User-Channel Proof Before Done):** true, and the record says so. The sentence appears only while a text is missing, and a live document is not damaged for a picture. The pictures use the real page files. That the page is told of the missing text is shown by a case that asks a real server.
- **The page only says to open the document again later (Every Warning Has a Path):** that is the one step that helps while the agent goes on asking by itself. If every computer has lost the text, no button could bring it back. A backup can, and the restore works on such a document too: it brings a missing text to an entry that is already there.

### Second-pass review

**Reviewer:** Codex Builder One, a session that did not write the change, read the full difference on 28 December 2026, and each later difference again.

**Verdict:** PASS

**Pictures reviewed (Codex Builder One, 28 December 2026):** all four opened, good: upgrades/side-effects/shots/a-text-still-on-its-way/before-390.png, upgrades/side-effects/shots/a-text-still-on-its-way/before-1280.png, upgrades/side-effects/shots/a-text-still-on-its-way/after-390.png, upgrades/side-effects/shots/a-text-still-on-its-way/after-1280.png

1. The place a computer has reached in the list of entries is not the same as complete documents. The change keeps the two apart: an entry without its text is taken in, so that the documents behind it are not held up, and its text is asked for again until it is there.
2. The first reading found that a source with a gap of its own was asked only once. It is asked again now, after a pause that grows from ten minutes to a day.
3. The first reading also found that the text of a waiting entry could be removed together with a refused one, or could stay for good after a late refusal. One place now settles every waiting entry, and a text goes only with the last entry that names it.
4. The second reading found the same gap where an older version of a document is pruned. A piece that a waiting newer version needs now stays.
5. A last line that was cut off no longer spoils the line written after it.
6. A reader never sees half a document. The page of a document whose text is missing said that it is empty. It now says that the text is not available yet, without a promise the page cannot keep.
7. Three cases also pass without the change: a fetched and a sent page at the same time, the exchange between two real servers, and a refused entry in the middle of a restore. They are guards for later and are not counted as red.
8. The reading on the newer base found that a refused entry could take away a text a running restore had just written. The restore now brings each text in the same step as its entry.
9. To be looked at after the installation: the next computer that joins, whether its server stays reachable during its first fetch.

Tier 1. Runtime file: src/documents/sync.ts, src/documents/store.ts, src/documents/backup.ts, src/documents/rows.ts, src/server/AgentServer.ts, src/server/machineRoutes.ts, src/server/documentPageRoutes.ts, dashboard/docs/doc-page.js. Test file: tests/unit/documents-sync.test.ts, tests/unit/documents-store.test.ts, tests/unit/documents-backup.test.ts, tests/integration/documents-page.test.ts, tests/e2e/team-switches-two-machines.test.ts.

- **Harm removed.** When a second computer joins, its server fetches all shared documents. It wrote each one to the disk without a pause and answered nobody during that time. It also wrote the entry of a document before its text. If the server ended in between, the entry counted as fetched and the text was never asked for again.
- **Smallest change.** The fetch gives the server its turn between two entries, and the text is written before its entry. Computers that already have an entry without text ask for it again by themselves. The simplest way that holds: the writes themselves stay as they are, each safely on the disk before the next. Writing them all without waiting would need a new way to keep their order.
- **Left out on purpose.** The order of entries and files, the checks of signatures and rights, the size of a page, and how often a computer asks. Older versions at the other end answer as before.
- **Over-block and under-block.** A computer whose source has lost a text itself goes on asking for it, at most once a day in the end.
- **Failure.** If a write fails, the fetch ends as before, is counted for that computer and goes on at the next one. What was written stays.
- **Does the server wait?** Shorter than before: the server waits for one write at a time and does other work in between.
- **Layer and authority.** No change. Every entry is checked as before, also one that is sent again. Only a person who may read a document gets its page and the new field. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is about several computers of one agent. A computer with the older version keeps sending and answering as before. What a computer reports of a source is only its place in the list of entries, not that each document is complete; a missing text is asked for apart from it.
- **External surfaces.** The page of a document gets one new field when its text is missing. The answer to a sent page comes when the page is stored, as before. No new address, no new setting.
- **Rollback.** Revert the commit. Documents and entries stay readable by the version before.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that takes in, keeps back, refuses or removes an entry or a text of a shared document.
- **Found:** the same long stretch existed where entries wait for the data that proves them and are then taken in together. It has the same pauses now.
- **Also found:** the list of waiting entries was written anew for each one, and a last line that was cut off spoiled the next line. A new entry is now added at the end, on a line of its own.
- **Also found:** the page of a document said "This document is empty." when its text was missing. It now says that the text is not available yet.
- **Also found:** while a backup is brought back, a page from another computer can arrive in one of the pauses. A refused entry of that page could take away a text that the backup had just written. The restore now brings each text together with its entry.
- **Honest limit:** one entry and its texts are written in one step, each write safely on the disk. On a computer with a very busy disk such a step can take a moment longer.

### Constitution check

One completed run on the final record on 28 December 2026 at 21:51 Pacific, 113 standards, seven possible points, all answered here; other answers come from the runs before:

- **The question for a missing text has no end (No Unbounded Loops):** it is bounded in how often, not in how long. After each answer without the text the pause doubles, from ten minutes to one day. In the end that is one small question a day per missing text and computer, only to a computer that answers. It ends when the text arrives, when the document is removed or when the version is pruned. An end by a count would bring the fault back that this change repairs: a text that nobody asks for again.
- **Fixed pauses from ten minutes to a day (Judgment Within Floors):** a computer cannot know when another one fills its gap. If the other computer gets the text as a new entry, it arrives by the normal fetch at once. The pause only concerns a computer that has just answered without the text. After a restart the question is asked again right away.
- **A document reported as not there although its entry exists (Verify the State, Not Its Symbol):** a real finding. The page called such a document empty. It now says that the text is not available yet, and a really empty document still says that it is empty. A case holds both.
- **The look after the installation has no named owner (No Deferrals):** it has one. The session that looks after the computers of the agent makes the look when the next computer joins, and it stands in the list of looks owed.
- **All questions together (Capacity Safety — No Unbounded Self-Action):** the number is bounded. In one look a computer asks each other computer at most twenty times, whatever is missing, and one answer brings many entries. A restart asks again at once, within the same bound.
- **A pause after 20 milliseconds of work (Judgment Within Floors):** the pause costs almost nothing when nobody else waits: the server looks once and goes on. So a fixed value does no harm on an idle computer. It is far under what a person notices.
- **The person opens the document again (No Manual Work):** nobody has to repair anything. The text arrives without them. Only a page that is already open does not change by itself, as for every other change of a document.
- **Who may see it (An Instar Agent Always Serves a Team):** unchanged. The page and the new field go only to a person who may read that document. The exchange runs between the computers of one agent and gives nobody a new right.
- **At most twenty questions in one look (Judgment Within Floors):** it is the limit the normal fetch already has for its pages, used here too. Nothing is refused by it: a text that is still missing after the twentieth question is asked for at the next look. One answer brings many entries, so the limit is seldom reached.
- **The pictures show an invented document, not a live one (Live-User-Channel Proof Before Done):** true, and the record says so. The sentence appears only while a text is missing, and a live document is not damaged for a picture. The pictures use the real page files. That the page is told of the missing text is shown by a case that asks a real server.
- **The page only says to open the document again later (Every Warning Has a Path):** that is the one step that helps while the agent goes on asking by itself. If every computer has lost the text, no button could bring it back. A backup can, and the restore works on such a document too: it brings a missing text to an entry that is already there.

### Framework generality

No framework difference. The exchange runs in the server, not in a session of claude-code, codex-cli, gemini-cli or any other framework.
