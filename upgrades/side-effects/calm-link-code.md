# The linking page shows a code to compare only after the scan: side effects

**Change class:** correction — corrects: observed: on 27 December 2026 the page showed a code before the scan that was not the one to compare — surface: the page that links a computer

Tier 1. Runtime file: dashboard/docs/doc-page-model.js, dashboard/docs/doc-page.css, dashboard/docs/doc-page.js, src/server/computerConsent.ts, src/server/documentLinkRoutes.ts, docs/specs/instar-document-viewer.md, docs/specs/instar-document-viewer.eli16.md. Test file: tests/unit/doc-page-link-codes.test.ts, tests/unit/documents-link-words.test.ts, tests/integration/documents-link.test.ts, tests/e2e/documents-link-boundaries.test.ts.

- **Harm removed.** The owner compares a code with the wrong one. Seen on 27 December 2026 in a walk with the installed version: before the scan the page showed the code for documents only, large and alone. After the scan the phone showed the code for everything, which looks different, and the first impression was that the codes did not match.
- **Smallest change.** The page waits with the code until the agent says that a phone has asked about it. The codes, the signatures and the approval are the ones from before.
- **Left out on purpose.** The phone app’s own screens are changed in the app, not here. An app that is older than that change goes on as today.
- **Over-block and under-block.** Over-block and under-block: when no code is shown.
- **Failure.** If the agent does not say that a phone has asked, no code appears by itself and the button opens it. An answer that cannot be read changes nothing on the page.
- **Does the server wait?** Nobody waits longer. The code to compare appears with the page’s next question to its agent after the scan, which it asks every few seconds anyway.
- **Layer and authority.** The owner compares and approves on the phone, as before. The page approves nothing. The agent’s word that a phone has asked opens nothing and shows no name or number of that phone. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The note that a phone has asked lives with the waiting code, in the memory of the machine that made it. The code itself lives there too, and always did: only that machine can answer for it, take the approval and link the computer. So the word reaches the page exactly where the whole linking can succeed. Nothing is copied.
- **External surfaces.** The page that links a computer, on the way to the dashboard and on a document’s own page.
- **Rollback.** Reverting the commit brings back the code that stands there from the start. Links and approvals are not touched.
- LIVE: on with the installation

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

## Framework generality

Somebody who opens the dashboard or a document on a computer scans a picture with the iPhone app and compares a short code on both screens. The computer showed one short code from the start, before any phone had scanned.
