# Side-Effects Review — Group: three pages keep what you typed while they were answering

**Version / slug:** `group-three-pages-keep-what-you-typed-while-they-were-answering`

**Change class:** correction — corrects: observed: when a save on the Files page was answered late, the page showed the saved text under the name of another file opened meanwhile, and text typed since the save was lost under the word "Saved."; when a paste to a session was answered late, the text and label the person had written since were cleared together with the sent ones; a second search in "Find earlier work", sent while the first was running, was dropped and the first result stood under the second text — surface: the editor on the Files page (save) and the sheet "Paste to a session" on the Sessions page and the panel "Find earlier work" on the Work board

1. **Harm, one per member:** (1) On the Files page the answer to a save is applied to whatever is open when it arrives: another file shows the text of the first one, and text typed since is gone while the page says "Saved.". Both reproduced on 25 December 2026 in a preview of the shipped page; no person has reported it. (2) In the sheet for pasting to a session a good answer empties both boxes whatever they hold, so a text or label written while the first paste is on its way is lost. Reproduced on 25 December 2026 in a preview of the shipped page; no person has reported it. (3) In "Find earlier work" a second search typed and sent while the first is running never leaves the page, and the first answer then stands under the second text. Reproduced on 25 December 2026 in Chrome on the shipped page; no person has reported it.
2. **Smallest change:** (1) The answer counts only for the edit that was sent; newer text stays in the editor and stays unsaved, and another open file keeps its own text. (2) Each box is emptied only if it still holds exactly what was sent. (3) A new search replaces the running one, and the line about matches names its search.
3. **Left out:** (1) the server and its routes, the rules for a conflict, Cancel, and the question before leaving the page. (2) the request, the chosen session, a failed send, the list of recent pastes, and the server. (3) the request, the sign-in check, the list of coverage, the links, the server, and that the same text is not sent twice at once.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The answer to a save counts only for the edit that was sent | group-three-pages-keep-what-you-typed-while-they-were-answering.md | upgrades/side-effects/three-pages-keep-what-you-typed-while-they-were-answering.eli16.md |
| Each box is emptied only if it still holds what was sent | group-three-pages-keep-what-you-typed-while-they-were-answering.md | upgrades/side-effects/three-pages-keep-what-you-typed-while-they-were-answering.eli16.md |
| A new search replaces the running one, and the line about matches names its search | group-three-pages-keep-what-you-typed-while-they-were-answering.md | upgrades/side-effects/three-pages-keep-what-you-typed-while-they-were-answering.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** Starting an edit in another file still replaces an unsaved edit of the first one, as before; that is a different fault. If exactly the same text is written again while the first is being sent, the paste sheet cannot tell it from the sent one and clears it. A line that says only that a search failed does not name its words.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The next save on the Files page sends the time from the last answer, so it does not run into a conflict with the page itself. The result line of a paste still names the session that received it, even if another one is chosen meanwhile. A cancelled search comes back as a failed one; the panel ignores it because a newer search is running.
6. **External surfaces:** one new sentence on the Files page, and the name of the saved file if another one is open; one new sentence in the paste sheet, shown only when a newer text is left; the line about matches in "Find earlier work" names its search; the words stay on the page and are cleared when the person leaves or is signed out.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

Only three pages of the dashboard change; no part looks at which program runs a session, so claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The late answer to a save: without the change 2 of 9 cases of the test file pass and exactly the seven planned ones fail; with it all 68 cases of the 5 named files pass (42 unit, 5 integration, 21 end to end), none skipped.
- The late answer to a paste: without the change 4 of 8 cases of the test file pass and exactly the four planned ones fail; with it all 84 cases of the 6 named files pass (53 unit, 10 integration, 21 end to end), none skipped.
- The second search: without the change 2 of 10 cases of the test file pass and exactly the eight planned ones fail; with it all 48 cases of the 5 named files pass (44 unit, 4 end to end), none skipped.

## 6b. Operator-surface quality

One more sentence after a late save and after a late paste, and the search names its words in the line about matches. No new button.

## 6c. Delight the user

A late answer no longer takes away what was typed meanwhile. The pictures show the pages with made-up texts at 390 by 844 pixels.

Before: upgrades/side-effects/shots/save-while-typing/before-390.png
After: upgrades/side-effects/shots/save-while-typing/after-390.png
Before: upgrades/side-effects/shots/save-while-typing/before-other-file-390.png
After: upgrades/side-effects/shots/save-while-typing/after-other-file-390.png
Before: upgrades/side-effects/shots/paste-next-draft/before-390.png
After: upgrades/side-effects/shots/paste-next-draft/after-390.png
Before: upgrades/side-effects/shots/search-second-text/before-390.png
After: upgrades/side-effects/shots/search-second-text/after-390.png
Before: upgrades/side-effects/shots/search-second-text/before-390.png
After: upgrades/side-effects/shots/search-second-text/after-typed-only-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or timer. A save asked for again while one is running follows once, after the answer.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all three runs completed; every point is answered in the member's record: one for the save, one for the paste, one for the search.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built neither change):** upgrades/side-effects/shots/save-while-typing/before-390.png shows the word Saved while the newer text is gone, upgrades/side-effects/shots/save-while-typing/after-390.png keeps the newer text in the editor; upgrades/side-effects/shots/save-while-typing/before-other-file-390.png shows the saved text under the name of another file, upgrades/side-effects/shots/save-while-typing/after-other-file-390.png shows that file with its own text; upgrades/side-effects/shots/paste-next-draft/before-390.png shows both boxes of the paste sheet empty, upgrades/side-effects/shots/paste-next-draft/after-390.png shows the next label and text still there; upgrades/side-effects/shots/search-second-text/before-390.png shows a line that does not say which search it belongs to, upgrades/side-effects/shots/search-second-text/after-390.png shows the match of the second search, upgrades/side-effects/shots/search-second-text/after-typed-only-390.png names the first search while other words stand in the box.

## Member: Saving a file keeps what was typed since

- **Harm:** on the Files page the answer to a save is applied to whatever is open when it arrives. If another file was opened meanwhile, the page shows the text of the first file under the name of the second. If the person typed on, the editor closes, the newer text is gone, and the page says "Saved.". Both reproduced on 25 December 2026 in a preview of the shipped page; a test of the same day shows that a sign-out during the save also keeps only the older text. No person has reported it.
- **Smallest change:** the answer counts only for the edit that was sent. Newer text stays in the editor and stays unsaved, and another open file keeps its own text.
- **Left out on purpose:** the server and its routes, the rules for a conflict, Cancel, the question before leaving the page, and files-model.js.

### Summary of the change

save in dashboard/console/files.js remembers the edit object it sent. On a good answer it updates the shown file only if that file is still open. If the same edit holds newer text, the saved text and its time become its base and the editor is not redrawn. A second save of the same edit during the first is carried out after a good answer. A failed save keeps the newest text, and the sheet about a conflict opens only for the edit that was sent. Tier 1.

### Decision-point inventory

None. Whether a save is a conflict is decided by the server, as before.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

Starting an edit in another file still replaces an unsaved edit of the first one, as before; that is a different fault and is left out. If the person throws an edit away and starts a new one in the same file while the save runs, the new edit still holds the old time, so its save shows the "This file changed" sheet once; no text is lost. If the server never answers a save, the page stays at "Saving…" and a further save waits with it; before, the keyboard would have sent a second one. The text stays on screen and unsaved.

### 3. Level-of-abstraction fit

Simplest sound route: the page, because only it knows what was typed after the text was sent.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The page edits files of the project, whichever framework runs.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The server compares the time of the version the page builds on. The next save sends the time from the last answer, so it does not run into a conflict with the page itself. A forced overwrite is sent only on a tap.

### 6. External surfaces

One new sentence on the Files page, and the name of the saved file if another one is open. No new route and no new stored data.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Unchanged. Save and Cancel keep their places.
2. **Zero raw internals as primary content?** Yes. One plain sentence.
3. **Destructive actions de-emphasized?** Unchanged. "Overwrite with mine" still needs a tap of its own and is never repeated by itself.
4. **Plain language and phone width?** Yes. At 390 pixels the sentence fits in one row and the editor keeps its size.

### 6c. Delight the user (Delight the User standard)

The person can go on writing while a save runs. The pictures show the shipped page code with made-up files at 390 by 844 in Chrome on 25 December 2026, just after the late answer. They do not show a live dashboard or a physical phone.

Typing on during the save.

Before: upgrades/side-effects/shots/save-while-typing/before-390.png

![Before](shots/save-while-typing/before-390.png)

After: upgrades/side-effects/shots/save-while-typing/after-390.png

![After](shots/save-while-typing/after-390.png)

Another file opened during the save.

Before: upgrades/side-effects/shots/save-while-typing/before-other-file-390.png

![Before, other file](shots/save-while-typing/before-other-file-390.png)

After: upgrades/side-effects/shots/save-while-typing/after-other-file-390.png

![After, other file](shots/save-while-typing/after-other-file-390.png)

### 7. Multi-machine posture

No new state. The edit lives in the open page only, and a save goes to the machine that serves the page, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An answer counts only for what was sent. In a preview of the shipped page on 25 December 2026, with its own buttons and keys and a save answered late, typed text was lost with the Save button and with the keyboard, and a second file showed the text of the first. With the change neither happens.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing repeats by itself. A save that the person asks for while another one runs is sent after a good answer, with the newest text. After a failure or a conflict nothing follows.

### Evidence pointers

tests/unit/console-files-save-race.test.ts (new). In a preview of the shipped page on 25 December 2026, with its own buttons and keys and a save answered late, typed text was lost with the Save button and with the keyboard, and a second file showed the text of the first. With the change neither happens.

### Seen before

- **Searched:** the page and its model, the older dashboard, open changes and changes not yet landed in the same file.
- **Found:** the page already asks before it throws an unsaved edit away, and keeps it over a sign-out. Only the answer to a save went past that care.
- **Differs:** nothing else handles an answer that arrives late.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Judgment within floors.** The text the check read was too short here. There is no limit on the number of saves. While one save runs, any further press is remembered as one wish, and after a good answer the newest text is sent, which contains everything typed until then. While that save runs, the same holds again. So no edit is rejected, and no version is skipped that the person could still want.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at the head of the repair and opened the four pictures. Increasing Throughput, also not the author, read the change as well.

**Verdict:** pass on the code and the pictures, by reading. After a good answer it followed an edit left as it was, one typed on, one thrown away and one replaced by another file's; after a failure or a conflict nothing is sent by itself. Its one remark, a new edit in the same file during a save, is written down under what stays.

**Pictures:** Ladder Operations opened all four pictures, upgrades/side-effects/shots/save-while-typing/before-390.png, upgrades/side-effects/shots/save-while-typing/after-390.png, upgrades/side-effects/shots/save-while-typing/before-other-file-390.png and upgrades/side-effects/shots/save-while-typing/after-other-file-390.png. The pictures before show the text of the first file under the name of the second and the lost text; the pictures after show each file with its own text and the kept words.

Tier 1. Runtime file: dashboard/console/files.js. Test file: tests/unit/console-files-save-race.test.ts (new).

- **Harm removed.** On the Files page the answer to a save is applied to whatever is open when it arrives. If another file was opened meanwhile, the page shows the text of the first file under the name of the second. If the person typed on, the editor closes, the newer text is gone, and the page says "Saved.". Both reproduced on 25 December 2026 in a preview of the shipped page; a test of the same day shows that a sign-out during the save also keeps only the older text. No person has reported it.
- **Smallest change.** The answer counts only for the edit that was sent. Newer text stays in the editor and stays unsaved, and another open file keeps its own text.
- **Left out on purpose.** The server and its routes, the rules for a conflict, Cancel, the question before leaving the page, and files-model.js.
- **Over-block and under-block.** A second save of the same text waits until the first one is answered. It then follows by itself, so nothing is refused.
- **Failure.** If the save fails, the newest text stays in the editor. If the server never answers, the text stays too, and nothing is called saved.
- **Does the server wait?** A second save waits for the answer to the first. The person can type on meanwhile.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No new state. The edit lives in the open page only, and a save goes to the machine that serves the page, as before.
- **External surfaces.** One new sentence on the Files page, and the name of the saved file if another one is open. No new route and no new stored data.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the page and its model, the older dashboard, open changes and changes not yet landed in the same file.
- **Found:** the page already asks before it throws an unsaved edit away, and keeps it over a sign-out. Only the answer to a save went past that care.
- **Differs:** nothing else handles an answer that arrives late.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Judgment within floors.** The text the check read was too short here. There is no limit on the number of saves. While one save runs, any further press is remembered as one wish, and after a good answer the newest text is sent, which contains everything typed until then. While that save runs, the same holds again. So no edit is rejected, and no version is skipped that the person could still want.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The page edits files of the project, whichever framework runs.

## Member: A sent paste no longer clears the next one

- **Harm:** in the sheet for pasting to a session, a good answer empties both boxes whatever they hold. A text or label written while the first paste is on its way is lost. Reproduced on 25 December 2026 in a preview of the shipped page; no person has reported it.
- **Smallest change:** each box is emptied only if it still holds exactly what was sent.
- **Left out on purpose:** the request, the chosen session, a failed send, the list of recent pastes, the server and paste-model.js.

### Summary of the change

The Send handler in dashboard/console/paste.js keeps the two raw values it sends. After a good or queued answer it empties the text only if it is still the sent text, and the label only if it is still the sent label. The count follows the box. If a newer text is left, the result says that it has not been sent. Tier 1.

### Decision-point inventory

None. Whether a paste was delivered is decided by the server, as before.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

If the person writes exactly the same text again while the first is being sent, the page cannot tell it from the sent one and clears it. Closing the sheet still throws a draft away, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the page, because only it knows what was written after the text was sent.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. A paste reaches a session the same way whichever framework it runs.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The result line still names the session that received the first paste, even if another one is chosen meanwhile.

### 6. External surfaces

One new sentence in the sheet, shown only when a newer text is left. No new route and no new stored data.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Unchanged. Send keeps its place.
2. **Zero raw internals as primary content?** Yes. One plain sentence.
3. **Destructive actions de-emphasized?** Unchanged.
4. **Plain language and phone width?** Yes. At 390 pixels the sentence fits in two rows.

### 6c. Delight the user (Delight the User standard)

The person can prepare the next text while one is being sent. The pictures show the shipped page code with made-up sessions and text at 390 by 844 in Chrome on 25 December 2026, just after the late answer. They do not show a live dashboard or a physical phone.

A next text and label written during the send.

Before: upgrades/side-effects/shots/paste-next-draft/before-390.png

![Before](shots/paste-next-draft/before-390.png)

After: upgrades/side-effects/shots/paste-next-draft/after-390.png

![After](shots/paste-next-draft/after-390.png)

### 7. Multi-machine posture

No new state. The draft lives in the open sheet only, and a paste goes to the machine that serves the page, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An answer clears only what was sent. In a preview of the shipped page on 25 December 2026, with its own controls and a paste answered late, the next text was lost in both tries and the next label in both tries that had one. With the change they stay.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. Nothing repeats and nothing is sent by itself.

### Evidence pointers

tests/unit/console-paste-race.test.ts (new). In a preview of the shipped page on 25 December 2026, with its own controls and a paste answered late, the next text was lost in both tries and the next label in both tries that had one. With the change they stay.

### Seen before

- **Searched:** the sheet and its model, its tests, open changes and changes not yet landed in the same files.
- **Found:** a failed send already keeps the text. Only a good answer cleared without looking.
- **Differs:** nothing else handles a draft written during a send.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Live proof before done.** Right that the live page has not been observed with this change yet, and this record says so: the pictures show the shipped page code with made-up sessions. What they and the cases show is that the sheet keeps the next draft when an answer comes late. This record does not call the change live. After the installation the sheet can be tried on the live dashboard with a harmless text; until then it counts as landed, not as proven live.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at the head of the repair and opened both pictures.

**Verdict:** pass on the code and the pictures, by reading. Each box is emptied only if it still holds what was sent, compared before the label is trimmed; a failure keeps everything, and nothing goes out by itself.

**Pictures:** Ladder Operations opened both pictures, upgrades/side-effects/shots/paste-next-draft/before-390.png and upgrades/side-effects/shots/paste-next-draft/after-390.png. Before, both boxes are empty after the answer; after, the second text and label stand and the line says that it has not been sent.

Tier 1. Runtime file: dashboard/console/paste.js. Test file: tests/unit/console-paste-race.test.ts (new).

- **Harm removed.** In the sheet for pasting to a session, a good answer empties both boxes whatever they hold. A text or label written while the first paste is on its way is lost. Reproduced on 25 December 2026 in a preview of the shipped page; no person has reported it.
- **Smallest change.** Each box is emptied only if it still holds exactly what was sent.
- **Left out on purpose.** The request, the chosen session, a failed send, the list of recent pastes, the server and paste-model.js.
- **Over-block and under-block.** None. A next draft waits in the boxes until the person sends it.
- **Failure.** If the send fails, both boxes keep what they hold, as before.
- **Does the server wait?** None. The person can write the next text while the first is being sent.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No new state. The draft lives in the open sheet only, and a paste goes to the machine that serves the page, as before.
- **External surfaces.** One new sentence in the sheet, shown only when a newer text is left. No new route and no new stored data.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the sheet and its model, its tests, open changes and changes not yet landed in the same files.
- **Found:** a failed send already keeps the text. Only a good answer cleared without looking.
- **Differs:** nothing else handles a draft written during a send.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Live proof before done.** Right that the live page has not been observed with this change yet, and this record says so: the pictures show the shipped page code with made-up sessions. What they and the cases show is that the sheet keeps the next draft when an answer comes late. This record does not call the change live. After the installation the sheet can be tried on the live dashboard with a harmless text; until then it counts as landed, not as proven live.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. A paste reaches a session the same way whichever framework it runs.

## Member: A second work search shows its own result

- **Harm:** in "Find earlier work", a second search typed and sent while the first is running never leaves the page, and the first answer then stands under the second text. Reproduced on 25 December 2026 in Chrome on the shipped page; no person has reported it.
- **Smallest change:** a new search replaces the running one, and the line about matches names its search.
- **Left out on purpose:** the request, the sign-in check, the list of coverage, the links, the server, and that the same text is not sent twice at once.

### Summary of the change

workDiscoveryPanel in dashboard/console/work-discovery.js remembers the text of the running search. The button is off only while the box holds that text. A new search cancels the older request, and only the newest one may write the status, the results, the busy mark and the button. The line about matches names its search, and leaving the page clears it. Tier 1.

### Decision-point inventory

None. Who may search is decided by the server on every request, as before.

### 1. Over-block

None. The same text is still sent only once at a time, as before.

### 2. Under-block

The server finishes reading its public list for a cancelled search, but stops before it reads private conversations. A line that says only that the search failed does not name its words.

### 3. Level-of-abstraction fit

Simplest sound route: the page, because only it knows which search is the newest.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The search reads messages and public pull requests, not a framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A cancelled request comes back as a failed one; the panel ignores it because a newer search is running.

### 6. External surfaces

The line about matches names its search. No new route and no new stored data. The words stay on the page and are cleared when the person leaves or is signed out.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Unchanged. The box and Search keep their place.
2. **Zero raw internals as primary content?** Yes. One plain sentence with the person's own words.
3. **Destructive actions de-emphasized?** There are none.
4. **Plain language and phone width?** Yes. At 390 pixels the sentence wraps, also with one unbroken word of 200 letters.

### 6c. Delight the user (Delight the User standard)

The person can correct a search at once. The pictures show the shipped page code with made-up searches at 390 by 844 in Chrome on 25 December 2026, just after the last answer. The preview answers only the search, so the boxes around it say that they could not be read. They do not show a live dashboard or a physical phone.

A second search sent while the first was running.

Before: upgrades/side-effects/shots/search-second-text/before-390.png

![Before](shots/search-second-text/before-390.png)

After: upgrades/side-effects/shots/search-second-text/after-390.png

![After](shots/search-second-text/after-390.png)

The second text only typed, not sent, after: upgrades/side-effects/shots/search-second-text/after-typed-only-390.png

![After, typed only](shots/search-second-text/after-typed-only-390.png)

### 7. Multi-machine posture

No new state. The running search lives in the open page only, and it goes to the machine that serves the page, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A result never stands under a search it does not belong to. In Chrome on 25 December 2026, with real keys on the shipped page and answers given late, the second search was not sent in any of three tries and the first answer stood under its text each time. With the change it was sent and showed its own result in all three.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. Nothing repeats and nothing is sent by itself.

### Evidence pointers

tests/unit/console-work-discovery-stale.test.ts (new). In Chrome on 25 December 2026, with real keys on the shipped page and answers given late, the second search was not sent in any of three tries and the first answer stood under its text each time. With the change it was sent and showed its own result in all three.

### Seen before

- **Searched:** the panel, its caller, its tests, the search route, open changes and changes not yet landed in the same file.
- **Found:** the page already throws away an answer that comes after the visit has ended. It had no such rule for a newer search in the same visit.
- **Differs:** nothing else handles two searches in one visit.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Operator-surface quality, a long word at phone width.** The line may break anywhere (`overflow-wrap:anywhere` on the status line), and the box takes at most 200 letters. Tried in Chrome at 390 pixels with one unbroken word of 200 letters: the page is not wider than the screen in any of the four tried orders, and the word wraps inside the panel.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at the head of the repair and opened all three pictures.

**Verdict:** pass on the code and the pictures, by reading. A replaced search is cancelled and the panel returns before it writes anything; only the newest search resets the busy state and the button; signing out and leaving clear the text, the line and the results. No other test or page expects the old sentence.

**Pictures:** Ladder Operations opened upgrades/side-effects/shots/search-second-text/before-390.png, upgrades/side-effects/shots/search-second-text/after-390.png and upgrades/side-effects/shots/search-second-text/after-typed-only-390.png. Before, "No matches in the sources searched." stands under a second text that was never sent; after, the second search has its own match, and a text that was only typed stands beside a line that names the first search. Nothing is cut off.

Tier 1. Runtime file: dashboard/console/work-discovery.js. Test file: tests/unit/console-work-discovery-stale.test.ts (new).

- **Harm removed.** In "Find earlier work", a second search typed and sent while the first is running never leaves the page, and the first answer then stands under the second text. Reproduced on 25 December 2026 in Chrome on the shipped page; no person has reported it.
- **Smallest change.** A new search replaces the running one, and the line about matches names its search.
- **Left out on purpose.** The request, the sign-in check, the list of coverage, the links, the server, and that the same text is not sent twice at once.
- **Over-block and under-block.** None. The button is off only while the box holds the very search that is running.
- **Failure.** If a search fails, the page says so as before. A failed first search no longer ends the second.
- **Does the server wait?** None. The person no longer waits for the first answer before sending the next search.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No new state. The running search lives in the open page only, and it goes to the machine that serves the page, as before.
- **External surfaces.** The line about matches names its search. No new route and no new stored data. The words stay on the page and are cleared when the person leaves or is signed out.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the panel, its caller, its tests, the search route, open changes and changes not yet landed in the same file.
- **Found:** the page already throws away an answer that comes after the visit has ended. It had no such rule for a newer search in the same visit.
- **Differs:** nothing else handles two searches in one visit.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **Operator-surface quality, a long word at phone width.** The line may break anywhere (`overflow-wrap:anywhere` on the status line), and the box takes at most 200 letters. Tried in Chrome at 390 pixels with one unbroken word of 200 letters: the page is not wider than the screen in any of the four tried orders, and the word wraps inside the panel.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The search reads messages and public pull requests, not a framework.
