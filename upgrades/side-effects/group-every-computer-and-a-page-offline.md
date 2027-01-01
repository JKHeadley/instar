# Side-Effects Review — Group: Every paired computer shows up, and the web page opens without a connection

**Version / slug:** `group-every-computer-and-a-page-offline`

**Change class:** correction — corrects: observed: On 28 December the view of all computers left out the protection status of paired computers, one because of its address and others because they did not accept the token.; On 1 January 2027 the web page, opened without a connection, showed an error page although the browser held saved chats.; On 1 January 2027 the job for the Windows desktop package turned red on a pull request that has nothing to do with it. A signature that had become too old is the likely cause, not a proven one. — surface: the displays that show protections, job cost, job triage and blockers of all paired computers and opening the console page on the web and the check of the Windows desktop package

1. **Harm, one per member:** (1) Somebody who checked all computers of an agent did not see some of them, although they were paired and running. (2) Somebody without a connection, or whose agent was switched off, could not reach the chats that the browser had already saved. (3) A right change was marked red, probably because PowerShell started slowly on the test machine.
2. **Smallest change:** (1) Seven display reads join the list of reads that go out signed, each with its exact form. One small helper takes the signed way where it exists, otherwise the old way with the old address check. (2) The browser keeps the files of the page. If the server cannot be reached or does not answer within five seconds, the page opens from these files and shows the saved chats. (3) The check signs anew and asks again after a refusal, but only when that attempt took more than five seconds, and with five attempts at most as before.
3. **Left out:** (1) The scheduler asks for job triage directly, as before. Nothing about the people of a team or the history of conversations is added. Filters, time limits and size limits stay. (2) When the server answers in time, the page comes from it as today, also when it refuses or restarts. Signing in, pairing, the PIN page, documents and the old dashboard stay as they are. (3) The small helper program on Windows and its limit of five seconds, the desktop connection of the product, and the workflow of the job stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Four views show every paired computer | group-every-computer-and-a-page-offline.md | upgrades/side-effects/every-computer-and-a-page-offline.eli16.md |
| The web page opens without a connection | group-every-computer-and-a-page-offline.md | upgrades/side-effects/every-computer-and-a-page-offline.eli16.md |
| The Windows package check signs again after a slow start | group-every-computer-and-a-page-offline.md | upgrades/side-effects/every-computer-and-a-page-offline.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** two of them keep a page from being empty although the information exists, the third keeps a check from turning red although nothing is wrong, and they share no file, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the signed reads no setting is added. For the page without a connection no setting is added. The switch stands in the code. For the Windows package check no setting is added.

## Side-effects questions

1. **Over-block:** A computer on an older version refuses the new reads, also where the token would still have worked. It is shown as missing until it is updated. The first visit needs a connection, and so does the short address that only leads on to the page. None.
2. **Under-block:** None is known. The forms of the seven queries are exact, and anything else is refused. Without a connection a browser cannot learn that access was taken away. Its saved chats stay readable until the sign-in runs out. A signature that is wrong only once, in a slow attempt, no longer makes the job fail. A refusal that stays still does.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Only paired computers of the same agent can ask, and who may open a page is decided where it is shown, as before. The kept files hold nothing of a reader. A request with a sign-in never passes through the worker. The helper on Windows refuses exactly what it refused before. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The scheduler still asks for job triage by its own way. Saved chats are stored as before. Only the page around them can now open. None.
6. **External surfaces:** The same pages show more computers, and the reason beside a missing one can change. No new page, setting or notice; What a person sees when they open the web page again without a connection. No notice or message; None, only a check of ours changes.
7. **Multi-machine posture:** Each computer answers only for itself and only to a paired computer of the same agent. An older one is named as missing. Every browser keeps its own set of page files, and all of them come from one release. Nothing of the Windows package check is stored or shared between machines.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the seven displays use the token and the address check again. No stored data changes. For the page without a connection: Before a revert a release has to serve the switched-off worker, which deletes the kept files and removes itself at the next visit. A revert alone leaves the worker in the browsers that have it. For the Windows package check nothing is stored.

## Framework generality

The reads between computers are the same for every engine. The page is the same for every engine. The check of the Windows package does not touch any engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the four planned cases of 352 fail. With it all 29396 cases of the 1052 named files pass, and ten cases that main itself switches off did not run.
- Without the change exactly the nine planned cases of 21 fail. With it all 20159 cases of the 159 named files pass.
- Without the change exactly the one new case fails. With it all five cases of the file pass. The check itself runs on Windows only and has not run there yet with this change.

## 6b. Operator-surface quality

No page gets another form through the signed reads. The line at the top tells that the content is a saved one. The Windows package check shows nothing to a person.

## 6c. Delight the user

You see every computer, and your saved chats open without a connection.

The pictures come from a real browser with invented content.

The web page opened again without a connection, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/console-opens-without-connection/before-390.png
- After: upgrades/side-effects/shots/console-opens-without-connection/after-390.png

- Before: upgrades/side-effects/shots/console-opens-without-connection/before-1280.png
- After: upgrades/side-effects/shots/console-opens-without-connection/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. A refused computer is not asked a second time. The page asks the server first each time. Nothing is tried again by itself because of this change. The check asks five times at most, as before.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Four views show every paired computer: 2026-12-24 #5057 "Three pool views show the other machines again"; 2026-12-24 #5080 "Group: twelve views of the other machines answer again"; 2026-12-29 #5630 "Notices from paired computers over the signed connection".
  - The web page opens without a connection: 2026-12-30 #5710 "A chat on the web opens at once"; 2026-12-30 #5704 "Older chats stay in the list when one computer answers late"; 2026-12-31 #5772 "Keep chats visible when a computer answers late".
  - The Windows package check signs again after a slow start: 2026-12-24 #5112 "The Windows package check gets a free port and a second answer"; 2026-12-31 #5787 "Three tests give a program start enough time"; 2026-10-31 #2494 "Windows companion CI close race".
- **Differs:** The signed way was there for other displays, but these seven checked the address for a token first. The browser kept the chats, but not the page that shows them. An earlier repair gave PowerShell more time to start, but did not take the age of the signature into account.

## Constitution check

Checked for each change by 1 January 2027 (one check for the signed reads; one check for the page without a connection; one check for the Windows package check), every run completed; every point is answered in the member's record: One completed check for the signed reads, its points are answered in the record, One completed check for the page without a connection, its points are answered in the record, One completed check for the Windows package check, its points are answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/console-opens-without-connection/before-390.png, upgrades/side-effects/shots/console-opens-without-connection/after-390.png, upgrades/side-effects/shots/console-opens-without-connection/before-1280.png, upgrades/side-effects/shots/console-opens-without-connection/after-1280.png. Before, the window is empty, because the page could not be loaded. After, the page is there with a line at the top that says Connecting and the time of what it shows, and a saved chat can be opened. Try again stands above the messages. At both widths nothing is cut off at the side. The chat is made up.

## Member: Four views show every paired computer

- **Harm:** The view of all computers left out paired computers. One was skipped because its address is not on the list of addresses a token may be sent to. Others refused the token, because every computer has its own. This was seen on 28 December and again on 1 January.
- **Smallest change:** Seven display reads join the list of reads that go out signed, each with its exact form. One small helper chooses the way: signed when signed reads exist on this computer, otherwise the old way with the old address check.
- **Left out on purpose:** Two kinds of read stay as they are: the scheduler asks for job triage directly, as before, and nothing about team people or conversation history is added. Filters, time limits and size limits of the displays are unchanged.

### Summary of the change

poolRouteGet accepts seven display reads in exact forms. readPoolDisplay in poolPeerFetch sends them signed, and uses the token only when this computer has no signed reads at all and the address is allowed.

### Decision-point inventory

None by a model. The form of the query and the existence of signed reads decide the way.

### 1. Over-block

A query outside the exact form is refused and not sent in another way. A computer on an older version is shown as missing, by name.

### 2. Under-block

A computer that answers wrongly about itself is believed, as before. The signature shows who answers, not whether the answer is right.

### 3. Level-of-abstraction fit

Simplest sound route: the shared list of signed reads and the one place that sends them. The displays keep their own filters and limits.

### Framework generality

The reads run between the servers of one agent and do not depend on the AI program behind a session. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.

### 4. Signal and authority

No new right to change anything. The owner of the agent paired these computers, and only they can ask. They already answer other displays signed, and these seven could already be read with the right token. Who of a team may open a page is decided where the page is shown, as before; that check is not touched. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The scheduler keeps its direct read of job triage without numbers; the list names that one form as not covered. The detail of one blocker is still read fresh and its subject is checked. The view of protections still forgets a computer whose address is not allowed and that cannot be asked signed.

### 6. External surfaces

No new page, setting or notice. The same pages show more computers. The reason next to a missing computer can change, for example from a rejected address to no answer.

### 7. Multi-machine posture

Each computer answers only for itself and only to a paired computer of the same agent. A computer that still has an older version refuses the new reads and is shown as missing, by name, until it is updated.

### 8. Rollback cost

Revert the commit. The seven displays then use the token and the address check again. No stored data changes.

### Conclusion

The pages that show all computers can name the protections of every paired computer that has this version, and no token is sent after a refusal. Four cases fail on the code before this change. With it all seven displays ask signed, and a computer that refuses is never asked again with a token. The real answers of one computer were measured: all seven fit the limit of four megabytes for a signed answer.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each computer is asked once for each page view. A refusal ends it. There is no loop and no repeated try.

### Evidence pointers

tests/unit/pool-route-get.test.ts, tests/unit/job-result-triage.test.ts, tests/unit/pool-rope-health-feedback.test.ts, tests/integration/blocker-throughput-pool-routes.test.ts, tests/e2e/guards-endpoint-lifecycle.test.ts. Four cases fail on the code before this change. With it all seven displays ask signed, and a computer that refuses is never asked again with a token. The real answers of one computer were measured: all seven fit the limit of four megabytes for a signed answer.

### Seen before

- **Searched:** the seven displays, the list of signed reads, the address check for tokens, and earlier changes that moved other reads to the signed way.
- **Found:** the signed way exists and other displays use it. These seven still checked the address for a token first, so a computer with another address was never asked.
- **Reused:** the existing list, its strict forms, the size limit, the removal of secrets from the answer, and the paired computers' own keys.
- **Not a repeat:** earlier changes covered other displays. The identity projections are not in this change, because they already travel signed.
- **Honest limit:** a computer on an older version does not know these reads and refuses them.

### Constitution check

One completed run on 1 January 2027 at 04:21 Pacific, 113 standards, 4 possible points. Three changed the text, one is kept:

- **The limit of four megabytes (Judgment Within Floors):** kept. It is the limit of every signed read today and protects a server from an answer without end; this change neither adds nor moves it. The queries themselves bound the days and the rows. The largest of the seven measured answers, job triage with the most rows allowed, was 3.5 megabytes; that display already stops such an answer at its own older limit of two.
- **More reading between paired computers (The Owner Approves Security Trade-offs):** text changed. The paper now says that only computers the owner has paired can ask, and that they could read these displays before with the right token.
- **Who in a team may see the result (An Instar Agent Always Serves a Team):** text changed. The read is between the computers of one agent. Who may open a page is decided where the page is shown, and that check is not touched.
- **A look after the installation (No Deferrals):** text changed. The sentence is gone; the cases and the measured answers carry the change by themselves.

### Second-pass review

**Reviewer:** echo-identity-and-security-levels, a session that did not write the code, on 1 January 2027. echo-machine-stewardship, which gave the order, read the source too and wrote these papers.

**Verdict:** PASS on the code

1. All seven reads were traced. A query in an unknown form is refused before any way of sending is chosen.
2. An error, a refusal or a time limit on the signed way never leads to the call that carries the token. Only when this computer has no signed reads at all, and the address is allowed, is that call made.
3. The scheduler's own direct check of job triage stays separate and keeps its address check.
4. The reviewer asked for two sentences in the paper: that a computer on an older version is shown as missing, and that a refusal is not the same as a time limit, because the protection view can still show a remembered answer during a time limit. Both are in.
5. The reviewer read the source and the tests and compared the test files of both heads. The reviewer ran no tests. The test runs, the type check and the code rules are listed apart.

Tier 1. Runtime file: src/core/poolRouteGet.ts, src/server/poolPeerFetch.ts, src/server/jobCostRoutes.ts, src/server/jobTriageRoutes.ts, src/server/routes.ts. Test file: tests/unit/pool-route-get.test.ts, tests/unit/job-result-triage.test.ts, tests/unit/pool-rope-health-feedback.test.ts, tests/integration/blocker-throughput-pool-routes.test.ts, tests/e2e/guards-endpoint-lifecycle.test.ts.

- **Harm removed.** The view of all computers left out paired computers. One was skipped because its address is not on the list of addresses a token may be sent to. Others refused the token, because every computer has its own. This was seen on 28 December and again on 1 January.
- **Smallest change.** Seven display reads join the list of reads that go out signed, each with its exact form. One small helper chooses the way: signed when signed reads exist on this computer, otherwise the old way with the old address check.
- **Left out on purpose.** Two kinds of read stay as they are: the scheduler asks for job triage directly, as before, and nothing about team people or conversation history is added. Filters, time limits and size limits of the displays are unchanged.
- **Over-block and under-block.** Over-block: a computer on an older version refuses the new reads, also where the token would still have worked; it is shown as missing until it is updated. Under-block: none known; the forms of the seven queries are exact and anything else is refused.
- **Failure.** A refusal and a time limit are different. After a refusal the computer is shown as missing. During a time limit the view of protections can still show the last answer it remembers, as before. In neither case is a token sent.
- **Does the server wait?** A signed answer may be four megabytes long, the limit that all signed reads already have. Job triage keeps its own smaller limit of two. An answer that is too long is named as missing, as in the other displays. The time limits are the old ones: from under a second for blockers to five seconds for protections. No new wait and no second try.
- **Layer and authority.** No new right to change anything. The owner of the agent paired these computers, and only they can ask. They already answer other displays signed, and these seven could already be read with the right token. Who of a team may open a page is decided where the page is shown, as before; that check is not touched. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer answers only for itself and only to a paired computer of the same agent. A computer that still has an older version refuses the new reads and is shown as missing, by name, until it is updated.
- **External surfaces.** No new page, setting or notice. The same pages show more computers. The reason next to a missing computer can change, for example from a rejected address to no answer.
- **Rollback.** Revert the commit. The seven displays then use the token and the address check again. No stored data changes.
- LIVE: on with the installation; nothing to set.

### Seen before

- **Searched:** the seven displays, the list of signed reads, the address check for tokens, and earlier changes that moved other reads to the signed way.
- **Found:** the signed way exists and other displays use it. These seven still checked the address for a token first, so a computer with another address was never asked.
- **Reused:** the existing list, its strict forms, the size limit, the removal of secrets from the answer, and the paired computers' own keys.
- **Not a repeat:** earlier changes covered other displays. The identity projections are not in this change, because they already travel signed.
- **Honest limit:** a computer on an older version does not know these reads and refuses them.

### Constitution check

One completed run on 1 January 2027 at 04:21 Pacific, 113 standards, 4 possible points. Three changed the text, one is kept:

- **The limit of four megabytes (Judgment Within Floors):** kept. It is the limit of every signed read today and protects a server from an answer without end; this change neither adds nor moves it. The queries themselves bound the days and the rows. The largest of the seven measured answers, job triage with the most rows allowed, was 3.5 megabytes; that display already stops such an answer at its own older limit of two.
- **More reading between paired computers (The Owner Approves Security Trade-offs):** text changed. The paper now says that only computers the owner has paired can ask, and that they could read these displays before with the right token.
- **Who in a team may see the result (An Instar Agent Always Serves a Team):** text changed. The read is between the computers of one agent. Who may open a page is decided where the page is shown, and that check is not touched.
- **A look after the installation (No Deferrals):** text changed. The sentence is gone; the cases and the measured answers carry the change by themselves.

### Framework generality

The reads run between the servers of one agent and do not depend on the AI program behind a session. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.

## Member: The web page opens without a connection

- **Harm:** The web page saves the chats you have read, but without a connection, or while the computer of your agent is off, the page itself does not open. You see an error page and cannot reach the saved chats.
- **Smallest change:** The browser keeps the files of the page. If the server cannot be reached or does not answer within five seconds, the page opens from these files and shows the saved chats.
- **Left out on purpose:** When the server answers within five seconds, the page comes from it as today, also when it refuses or is restarting. Sign-in, pairing, the PIN page, documents and the old dashboard stay as they are.

### Summary of the change

The browser keeps the files of the page. If the server cannot be reached or does not answer within five seconds, the page opens from these files and shows the saved chats.

### Decision-point inventory

When the server answers within five seconds, the page comes from it as today, also when it refuses or is restarting. Sign-in, pairing, the PIN page, documents and the old dashboard stay as they are.

### 1. Over-block

None: nothing is refused. The answers 401, 403, 404 and 503 of the server are shown as they are when they come within five seconds. A later answer to the opening no longer replaces the kept page; the page then asks the server itself and follows that answer.

### 2. Under-block

Without a connection a browser cannot learn that access was taken away; its saved chats stay readable until the sign-in runs out or the server is reached. A kept page can be one release old while the server cannot be reached. It shows saved chats; sending still needs the server.

### 3. Level-of-abstraction fit

Simplest sound route: In the browser for opening the page, and in the server for the list of files and their checksums.

### Framework generality

Who sees it: a person who opens the web page again while there is no connection, or while the computer of the agent is off.

### 4. Signal and authority

No one sees more than before. The kept files are the page itself and hold nothing of a reader. A request with a sign-in, with a question mark in its address, or other than GET never passes through. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. The server is asked first, and its answer counts.

### 5. Interactions

The saved chats and their removal at sign-out are not touched. The notifications planned for the web will use the same service worker. During a restart the answer 503 is shown as today, because a page opened at that moment would end the sign-in and erase the saved chats.

### 6. External surfaces

Who sees it: a person who opens the web page again while there is no connection, or while the computer of the agent is off.

### 6b. Operator-surface quality

Opening the page asks for nothing. No permission is requested and no setting appears.

### 6c. Delight the user

Instead of an error page you read your saved chats. The messages are invented. The test browser leaves its own error page blank, so the pictures before are empty; an ordinary browser says there that the page cannot be reached.

- Before: upgrades/side-effects/shots/console-opens-without-connection/before-390.png

![Phone, opened without a connection, before](shots/console-opens-without-connection/before-390.png)

- After: upgrades/side-effects/shots/console-opens-without-connection/after-390.png

![Phone, opened without a connection, after](shots/console-opens-without-connection/after-390.png)

- Before: upgrades/side-effects/shots/console-opens-without-connection/before-1280.png

![Computer, opened without a connection, before](shots/console-opens-without-connection/before-1280.png)

- After: upgrades/side-effects/shots/console-opens-without-connection/after-1280.png

![Computer, opened without a connection, after](shots/console-opens-without-connection/after-1280.png)

### 7. Multi-machine posture

The page registers one service worker for the console folder. It keeps one complete set of page files, each checked against the checksum the server gives. Opening the page asks the server first. Only a failed request, the answers 502, 504 and 520 to 530 of a tunnel, or five seconds without an answer open the kept page, and then every file comes from the same set.

### 8. Rollback cost

In two steps. First a release in which the route serves the switched-off worker (offlineConsole false in dashboardEntry.ts): it deletes the kept files and takes itself away at the next visit. Then revert the commit. A revert alone leaves the worker in the browsers that have it. The switch stands in the code; it is not a setting.

### Conclusion

The change is ready. In a trial with an invented chat the page opened without a connection and showed the saved chat. The installed page is looked at after the installation. In Chromium with an invented chat: after one visit the page was opened again with a refused connection, with the error answers of a tunnel, and with a connection that never answers. Before: no page. After: the page and the saved chat in each case. With a connection it opened as fast as before. After a sign-out no chat and no title were shown. During a restart the server's own page is shown and the saved chats stay.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. When the server answers within five seconds, the page comes from it as today, also when it refuses or is restarting. Sign-in, pairing, the PIN page, documents and the old dashboard stay as they are.

### Evidence pointers

tests/e2e/dashboard-console-default-lifecycle.test.ts, tests/integration/console-static-serving.test.ts, tests/unit/dashboard-assets-resolve.test.ts. In Chromium with an invented chat: after one visit the page was opened again with a refused connection, with the error answers of a tunnel, and with a connection that never answers. Before: no page. After: the page and the saved chat in each case. With a connection it opened as fast as before. After a sign-out no chat and no title were shown. During a restart the server's own page is shown and the saved chats stay.

### Seen before

The web page saves the chats you have read, but without a connection, or while the computer of your agent is off, the page itself does not open. You see an error page and cannot reach the saved chats.

### Constitution check

The check completed on 1 January 2027 at 04:30 Pacific. One run checked 113 standards and made three remarks. The program was not changed for them.

(1) **Judgment within floors.** After five seconds without an answer the kept page opens, although a slow server might still answer in the sixth. ANSWER: nothing is decided about the reader by this. The kept page is the same page; once open it asks the server as always and shows the live chats as soon as they come. Five seconds only bound how long a reader looks at nothing. A wrong guess costs the reader no content: the saved chat stands there until the live one replaces it.

(2) **Serves a team.** Who may read saved chats in a browser that several people use, and what after access is taken away? ANSWER: this change saves no chat and opens none that the page would not show already. The saved chats belong to one sign-in. They are shown only while this sign-in is stored in the browser and has not run out, and they are erased at sign-out, when the sign-in ends and when the server refuses it. One limit is named here: a browser without a connection cannot learn that access was taken away. Then the saved chats can be read until the sign-in runs out or the server is reached again, whichever comes first. The kept files of the page hold nothing of a reader.

(3) **Live proof before done.** The trials used a real browser with an invented chat. ANSWER: that is right, and the paper says "ready", not "done". The page is served by the installed program. To be looked at after the installation: a real chat in the installed page, the page opened again without a connection, and once more after a sign-out; the author writes down what was seen. Until then nobody is told that it works. If it does not hold, the way back in this paper is taken.

### Second-pass review

**Reviewer:** App Performance (non-author of the draft) read the code of both revisions and tried the page in a real browser.

**Verdict:** PASS on the code of the final revision.

On 1 January 2027 the reviewer tried the first revision and found three faults. During a restart of the server the page opened from the kept files, its sign-in check was answered with 503, and the saved chats were erased. The logo was broken without a connection. And each release loaded the whole set again. The second revision leaves 503 to the server's own page, names the logo so that it comes from the kept set, and lets the browser ask whether a file has changed. The list test now finds every picture, font, style and script the console names.

The reviewer repeated the trial on the second revision: a refused connection, the answers 502 and 530, a hanging connection, 503, coming back, a new release, sign-out and the pairing page. All were as planned.

Codex Builder Two (non-author) opened the pictures of the final revision, all four, on 1 January 2027: PASS. Codex Builder Two also asked that the paper name the five seconds wherever it says when the kept page opens; it now does. The pictures are before-390.png, after-390.png, before-1280.png and after-1280.png.

Tier 1. Runtime file: One new script (dashboard/console/offline.js), its registration in the page, the address of the logo, one list and one route in the server, and three test files.. Test file: tests/e2e/dashboard-console-default-lifecycle.test.ts, tests/integration/console-static-serving.test.ts, tests/unit/dashboard-assets-resolve.test.ts.

- **Harm removed.** The web page saves the chats you have read, but without a connection, or while the computer of your agent is off, the page itself does not open. You see an error page and cannot reach the saved chats.
- **Smallest change.** The browser keeps the files of the page. If the server cannot be reached or does not answer within five seconds, the page opens from these files and shows the saved chats.
- **Left out on purpose.** When the server answers within five seconds, the page comes from it as today, also when it refuses or is restarting. Sign-in, pairing, the PIN page, documents and the old dashboard stay as they are.
- **Over-block and under-block.** The first visit needs a connection, and so does the short address /dashboard, which only leads on to the page. A release with a changed file is taken over when all tabs of the page have been closed once. With a hanging connection the saved chats appear after some seconds, because the sign-in check waits as well.
- **Failure.** If the browser has no service worker, refuses the space, or one file does not match its checksum, nothing is kept and the page works as today.
- **Does the server wait?** Opening with a connection waits for nothing new; after five seconds without an answer it waits no longer. The set is loaded in the background, and the browser asks only whether a file has changed.
- **Layer and authority.** No one sees more than before. The kept files are the page itself and hold nothing of a reader. A request with a sign-in, with a question mark in its address, or other than GET never passes through. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page registers one service worker for the console folder. It keeps one complete set of page files, each checked against the checksum the server gives. Opening the page asks the server first. Only a failed request, the answers 502, 504 and 520 to 530 of a tunnel, or five seconds without an answer open the kept page, and then every file comes from the same set.
- **External surfaces.** Who sees it: a person who opens the web page again while there is no connection, or while the computer of the agent is off.
- **Rollback.** In two steps. First a release in which the route serves the switched-off worker (offlineConsole false in dashboardEntry.ts): it deletes the kept files and takes itself away at the next visit. Then revert the commit. A revert alone leaves the worker in the browsers that have it. The switch stands in the code; it is not a setting.
- LIVE: on with the installation

### Seen before

The web page saves the chats you have read, but without a connection, or while the computer of your agent is off, the page itself does not open. You see an error page and cannot reach the saved chats.

### Constitution check

The check completed on 1 January 2027 at 04:30 Pacific. One run checked 113 standards and made three remarks. The program was not changed for them.

(1) **Judgment within floors.** After five seconds without an answer the kept page opens, although a slow server might still answer in the sixth. ANSWER: nothing is decided about the reader by this. The kept page is the same page; once open it asks the server as always and shows the live chats as soon as they come. Five seconds only bound how long a reader looks at nothing. A wrong guess costs the reader no content: the saved chat stands there until the live one replaces it.

(2) **Serves a team.** Who may read saved chats in a browser that several people use, and what after access is taken away? ANSWER: this change saves no chat and opens none that the page would not show already. The saved chats belong to one sign-in. They are shown only while this sign-in is stored in the browser and has not run out, and they are erased at sign-out, when the sign-in ends and when the server refuses it. One limit is named here: a browser without a connection cannot learn that access was taken away. Then the saved chats can be read until the sign-in runs out or the server is reached again, whichever comes first. The kept files of the page hold nothing of a reader.

(3) **Live proof before done.** The trials used a real browser with an invented chat. ANSWER: that is right, and the paper says "ready", not "done". The page is served by the installed program. To be looked at after the installation: a real chat in the installed page, the page opened again without a connection, and once more after a sign-out; the author writes down what was seen. Until then nobody is told that it works. If it does not hold, the way back in this paper is taken.

### Framework generality

Who sees it: a person who opens the web page again while there is no connection, or while the computer of the agent is off.

## Member: The Windows package check signs again after a slow start

### Three questions

1. **Harm removed, and how often:** on 1 January 2027 the job "Desktop Windows package" of one pull request went red with "transport probe failed (status=403)". The change in that pull request has nothing to do with this job. The check signs a question, starts PowerShell and lets it ask the companion, the small helper program on Windows. The companion refuses a signature that is older than five seconds. An earlier repair allows PowerShell up to 20 seconds to start, so a slow start can make the signature too old, and the check did not ask again after such a refusal. For this one run that is likely, not proven: its log does not say how long PowerShell took.
2. **Smallest change:** the check asks again after a refusal (403), but only when that attempt took more than five seconds from signing to answer. Each attempt signs anew, with five attempts at most, as before.
3. **Left out on purpose:** the companion and its five-second rule, the desktop connection of the product, and the workflow of the job are unchanged.

### What is known and what is inferred

- When PowerShell takes more than five seconds in all five attempts, the job still goes red.
- The check knows how long an attempt took, not why the companion refused. A signature that is wrong every time still ends red, on a slow computer only after five attempts. One that is wrong only once can pass when its answer came slowly.
- When the clock of the computer is set back during an attempt, a late question can look quick. Then the job goes red, as before.

### What changes

- **The check** `tests/e2e/windows-desktop-local-transport-smoke.mjs` notes when it signed and compares that with the time of the answer.
- **A refusal after more than five seconds** leads to another attempt with a new signature.
- **A refusal after a quick attempt** fails at once, as before.
- **One new case** in `tests/unit/windows-desktop-smoke-probe.test.ts` checks all three: a slow start that is asked again, a refusal that stays through five attempts, and a quick refusal that fails at once.

### 1. Over-block

None.

### 2. Under-block

A signature that is wrong only once, in a slow attempt, no longer makes the job fail. A refusal that stays still does.

### 3. Level-of-abstraction fit

In the script that asks, because only there it is known when the question was signed.

### 4. Signal vs authority compliance

No permission is touched. The companion refuses exactly what it refused before.

### 4b. Judgment-point check

None. The five seconds are an invariant: they are the limit the companion itself uses, in `Authenticate` of `InstarDesktopCompanion.cs`. The five attempts are the number the check already had.

### 5. Interactions

None.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
unbounded-self-action: none. No restart, repeat, notice or message is added to the product. The repeat is in a test script and ends after five attempts.

### Simplest robust route
simplestRobustRoute: The change rests on the standard Zero-Failure: a red check is repaired, also when it is rare. Required outcome: this job does not turn red only because one start of PowerShell made a signature too old. Failure prevented: a red check on a change that has nothing to do with it. Guard: a case in which each look at the clock is six seconds later than the one before; it fails without the repair. In the quick case the clock stands still, so that a busy computer cannot change its result.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the history of this check and of its job
- **Nearest record:** the landed change that gave PowerShell 20 seconds to start
- **Found:** it did not take the five-second rule of the companion into account, and this change closes that gap
- **Differs:** before, the start itself was cut off; here the start succeeds and the question arrives too late

### Constitution check

One run was completed on 1 January 2027, 04:19, with 113 standards checked. Three remarks:

- **Verify the State, Not Its Symbol:** taken. The title of the new case said that any other refusal fails at once. The check only knows how long the attempt took, not why the companion refused. The title now says "after a quick refusal", and the known limits name the slow wrong signature.
- **Judgment Within Floors:** kept. The five attempts were there before this change. They only end a check that cannot succeed; nobody but the test job waits for them. With 20 seconds at most for each attempt, they also fit into the 15 minutes of the job.
- **No Unbounded Loops:** kept. The wait of 250 milliseconds between two attempts was there before too. The attempts ask one local program that serves only this job, and they end after five.

After the run that title was changed, the case for the quick refusal got a clock that stands still, and the papers were made more exact. The check itself did not change.

### Second-pass review

**Reviewer:** Reader: Codex Builder Two, a session that did not write this change. CODE PASS, 1 January 2027, and again for the final form; the whole difference was read, no tests were run by the reader. The reader found that a signature that is too old is always recognized while the clock runs forward, and that a signing fault that stays ends red, at once or by the fifth attempt. The reader also named the limits: the check measures time and not the reason of a refusal, and the new case shows the repeat, the new signature and the limit of five, but not what happened in the red run.
