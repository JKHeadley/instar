- **Harm:** the owner compares a code with the wrong one. Seen on 27 December 2026 in a walk with the installed version: before the scan the page showed the code for documents only, large and alone. After the scan the phone showed the code for everything, which looks different, and the first impression was that the codes did not match.
- **Smallest change:** the page waits with the code until the agent says that a phone has asked about it. The codes, the signatures and the approval are the ones from before.
- **Left out on purpose:** the phone app’s own screens are changed in the app, not here. An app that is older than that change goes on as today.

# Side-Effects Review — Group: the linking page shows a code to compare only after the scan

**Version / slug:** `group-calm-link-code`

**Change class:** correction — corrects: observed: on 27 December 2026 the page showed a code before the scan that was not the one to compare — surface: the page that links a computer

## Summary of the change

documentLinkRoutes.ts notes on the waiting code that a phone asked about it and says so to the page that owns the code. doc-page.js shows the codes on that word, or the one code after a tap. The words live in doc-page-model.js. Ten instead of three unused codes may wait per network.

## Composition

The single member is upgrades/side-effects/calm-link-code.md, with its plain record upgrades/side-effects/calm-link-code.eli16.md and its release fragment upgrades/next/calm-link-code.md.

## Decision-point inventory

When codes appear: after the agent’s word that a phone has asked, or after a tap. Which codes: both when the phone offers both choices and the browser has both keys, otherwise the one for documents.

## 1. Over-block

Somebody with an older app sees no code until the button is tapped. The button stands right under the picture, and the hint beside the code says when to approve.

## 2. Under-block

Whoever stands at the computer can open the documents code by hand before any scan, as everybody saw it before. The code alone opens nothing.

## 3. Level-of-abstraction fit

Simplest sound route: the page that shows the code decides when to show it; the comparison and the approval stay where they were.

## Framework generality

Somebody who opens the dashboard or a document on a computer scans a picture with the iPhone app and compares a short code on both screens. The computer showed one short code from the start, before any phone had scanned.

## 4. Signal and authority

The owner compares and approves on the phone, as before. The page approves nothing. The agent’s word that a phone has asked opens nothing and shows no name or number of that phone. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

A page of the earlier version that is still open ignores the new word and works as before. A phone app of any version works with this page. The page also has a sentence for a computer that was removed; it appears with the change that tells the page about it.

## 6. External surfaces

The page that links a computer, on the way to the dashboard and on a document’s own page.

## 6b. Operator-surface quality

Before the scan the page has one task: scan. After it, one: compare the code under your choice. No number of a record, no route and no name of a setting is on it. Agent proposes, operator approves: the owner approves on the phone; the page approves nothing.

## 6c. Delight the user

The person never sees two screens that seem to disagree. The pictures come from a real browser with an invented agent; every code in them is a throwaway code.

1. Clear visual hierarchy: the picture first, then the code of the wide choice, large, then the other, smaller and complete.
2. One obvious next action: scan, then compare.
3. Calm spacing and type: the same two cards as before.
4. No internal ids or raw formatting: codes in four short groups under the phone’s own headings.
5. In a narrow window the picture and the codes come first and nothing runs out of the page.

The page before the phone has scanned

- Before: upgrades/side-effects/shots/calm-link-code/before-scan-1280.png

![Before: The page before the phone has scanned](shots/calm-link-code/before-scan-1280.png)

- After: upgrades/side-effects/shots/calm-link-code/after-scan-page-1280.png

![After: The page before the phone has scanned](shots/calm-link-code/after-scan-page-1280.png)

The same in a narrow window

- Before: upgrades/side-effects/shots/calm-link-code/before-scan-390.png

![Before: The same in a narrow window](shots/calm-link-code/before-scan-390.png)

- After: upgrades/side-effects/shots/calm-link-code/after-scan-page-390.png

![After: The same in a narrow window](shots/calm-link-code/after-scan-page-390.png)

The page after the phone has scanned

- Before: upgrades/side-effects/shots/calm-link-code/before-codes-1280.png

![Before: The page after the phone has scanned](shots/calm-link-code/before-codes-1280.png)

- After: upgrades/side-effects/shots/calm-link-code/after-codes-1280.png

![After: The page after the phone has scanned](shots/calm-link-code/after-codes-1280.png)

The same in a narrow window

- Before: upgrades/side-effects/shots/calm-link-code/before-codes-390.png

![Before: The same in a narrow window](shots/calm-link-code/before-codes-390.png)

- After: upgrades/side-effects/shots/calm-link-code/after-codes-390.png

![After: The same in a narrow window](shots/calm-link-code/after-codes-390.png)

## 7. Multi-machine posture

The note that a phone has asked lives with the waiting code, in the memory of the machine that made it. The code itself lives there too, and always did: only that machine can answer for it, take the approval and link the computer. So the word reaches the page exactly where the whole linking can succeed. Nothing is copied.

## 8. Rollback cost

Reverting the commit brings back the code that stands there from the start. Links and approvals are not touched.

## Conclusion

The page shows the code to compare when there is something to compare it with. In a real browser on the real server code: the page before the scan, after the scan of each kind of phone and with the code opened by hand, at two window sizes, each time comparing the codes on the page with the codes the phone computed. The walk with the real app on the installed version is made by the session that looks after the first steps of new people, together with the author, on the day of the installation; it is on the author’s list of looks that must be reported.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The word that a phone has asked ends with the waiting code, after ten minutes at the latest.

## Evidence pointers

tests/unit/doc-page-link-codes.test.ts, tests/unit/documents-link-words.test.ts, tests/integration/documents-link.test.ts, tests/e2e/documents-link-boundaries.test.ts. In a real browser on the real server code: the page before the scan, after the scan of each kind of phone and with the code opened by hand, at two window sizes, each time comparing the codes on the page with the codes the phone computed. The walk with the real app on the installed version is made by the session that looks after the first steps of new people, together with the author, on the day of the installation; it is on the author’s list of looks that must be reported.

## Seen before

- **Tried with a real browser on the real server code, with a stand-in for the phone:** before the scan no code stands on the page; after the scan of a new app both codes stand under the two headings and equal the two codes the phone computed; a phone that may open documents only brings the one code by itself, and it equals the phone’s.
- **An older app:** it does not contact the agent before Face ID, so the page cannot know of its scan. “Show code for older apps” opens the one code by hand. It is the documents code, which is the one that app shows.
- **On the first screen:** the picture to scan, both codes and the way with the PIN fit without moving the page, at 1280 by 728 and 390 by 844. On a document’s own page in a narrow window the picture used to stand under the instructions; it stands above them now.
- **A sentence that was wrong:** the page on the way to the dashboard said that the computer can only read and comment on documents. It is gone there and stays on a document’s own page, where it is true.
- **Waiting codes:** one network may hold ten codes that nobody has used yet, instead of three, because several computers of one house open the dashboard at the same time. Six new codes a minute and the total over all networks stay as they were.
- **Limit:** a page that is loaded again after a phone with documents only has scanned may ask for a new scan.

## Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **Ten waiting codes, six a minute.** Both are ceilings against a flood from one network, not judgments about a person. Ten was chosen and agreed by the session that looks after security, so that every computer of a home or a small office can stand at the page at once. A refused computer is told to try again in a minute, a code leaves the count when it is used or after ten minutes, and the way with the PIN is open all the time.
- **One machine holds the word.** The waiting code lives in the memory of the machine that made it, as before this change. That machine alone can take the approval for it. A phone at another machine could not finish the linking, so there is nothing for the page to show. The record says this now.
- **The walk with the real app.** It needs the installed version. The record now says who makes it and that its result is owed on the author's list. The run with a real browser and real server code is done and described above.

## Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 27 December 2026, read on f836cd6aeb24510004f6fc8afe32303efa803400 and carried on the same day to 2c9570c19d82fbd44b84d3fc18904037b358e274: every line compared, only the review checksum of one design page differs

- The second reader, echo-identity-and-security-levels, gives CODE PASS on 6d6ca825 for the comparison and the limit of waiting codes: the word from the agent only decides when a code is shown, never which one. The head read last differs by a sentence, the order of two cards in a narrow window and one line of a test.
- Found by the reviewer of the pictures, echo-design-standards: on a document's own page in a narrow window the picture to scan stood under the first screen. It stands above the instructions now, and that session has looked again.
- Noted by the second reader: a page loaded again after a scan by a phone with documents only may ask for a new scan. The record says it.
- **Pictures reviewed (c1-calmcode):** after-scan-page-1280.png, after-scan-page-390.png, after-codes-1280.png, after-codes-390.png; opened by the reviewer, echo-ladder-operations, not the author, and by echo-design-standards on 27 December 2026: nothing is cut off, codes and the way with the PIN stand on the first screen, only invented data. before-scan-1280.png, before-scan-390.png, before-codes-1280.png, before-codes-390.png; opened by the same reviewer, echo-ladder-operations: the older page with a check code from the start, invented codes only.
