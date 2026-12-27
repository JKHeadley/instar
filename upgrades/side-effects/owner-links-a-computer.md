# The owner links a computer with the phone alone: side effects

**Change class:** correction — corrects: observed: on 26 December 2026 an owner scanned the code of the link page with the iPhone app and was refused — surface: the page that links a computer for documents

Tier 1. Runtime file: src/server/documentLinkRoutes.ts, src/server/AgentServer.ts, src/server/mobilePairingRoutes.ts, src/server/mobileLocalOwnerDevice.ts, src/server/historyAcquisitionRoutes.ts, src/core/TeamAccessEvents.ts, src/core/TeamComputers.ts, src/core/MobileDeviceKeys.ts, src/core/localOwnerTicket.ts, src/documents/originCheck.ts, src/data/awareness/instar-documents.md, dashboard/docs/doc-page-model.js, site/src/lib/computer-link-fallback.html. Test file: tests/integration/documents-link.test.ts, tests/e2e/documents-link-boundaries.test.ts, tests/unit/documents-link-words.test.ts, tests/unit/mobile-local-owner-device.test.ts, tests/integration/history-acquisition-chat.test.ts.

- **Harm removed.** An owner who scans the code on the page "Link this computer to your phone" is refused and sent to approval steps in the dashboard that do not start from this page. Seen in use on 26 December 2026. A second fault was found while reading: the iPhone app signs the end of a link without milliseconds, the server stored it with them and compared the two as text, so every other machine of the same agent refused a linked computer, a member’s too. A test with the form the app really writes shows it on the old code.
- **Smallest change.** The two refusals are replaced by the path members already use, with a mark of its own for the owner’s computers; the end of a link is compared as a moment instead of as text.
- **Left out on purpose.** The whole dashboard on such a computer, a link that starts without the iPhone app, more than one owner, and any change of the app: the version people have today works with this server.
- **Over-block and under-block.** Over-block and under-block: which computer may open which documents.
- **Failure.** If the team log cannot be read, nothing is written and nothing is linked. If the end has passed, the phone is removed, or the browser switch is off, the next request of an open page is refused. A computer without a valid link shows the page with a new code.
- **Does the server wait?** No wait is added. The phone scans, shows the code, and confirms; the computer opens the document within its next look at the server, as it does for members.
- **Layer and authority.** Agent proposes, operator approves: the owner approves on the phone, with the phone’s key; no agent and no bearer token can link a computer or lengthen a link. The computer itself decides nothing: a decision about a document needs the phone. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The link travels in the signed team log. Every machine checks the phone’s signature, the expiry and the state of the phone itself, on each request.
- **External surfaces.** The page with the code has four steps with the words of the app; the web page that appears when the phone’s camera is used has the same four; the app shows the answers it already shows to members.
- **Rollback.** Reverting the commit brings the refusal back. Rows already written stay readable; the older code refuses those computers and loses nothing else.
- LIVE: on with the installation

## Seen before

- **Tried by hand before the counted runs:** all 37 cases of linking and all 27 of connecting the first app, each in its own process.
- **An older version of the server:** its own code was run over a team log written by this one. It accepts the new row, reads every row after it, and refuses the owner’s computer; nothing in the log stops.
- **Limit:** Face ID happens on the phone. The server checks the phone’s signature and sees no separate proof of the face. That is why this link opens documents and nothing more.
- **Limit:** a machine that runs an older version refuses an owner’s linked computer until it is updated.
- **Limit:** the walk with the real app and a real browser is done after the build, not by these tests.
- **Limit:** two new cases, about importing private history and about connecting a new first app, pass on the old code too, because a computer of this kind cannot exist there. The first was tried by hand with its one line removed, and it fails then.

## Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named five points; all are answered here.

- **Ten computers.** The number is the one the owner already has for browsers approved for the dashboard, and it is a setting (`mobilePairing.browser.maxBrowsers`), not a constant of this change. At the limit the phone says so and names the way on: forget one first. Nothing is lost and no work stops.
- **Six new computers an hour.** This is the owner's existing setting for new browsers too (`maxSetupsPerHour`). It bounds what a person who holds an unlocked phone for a moment could link. A larger roll-out waits an hour or changes the setting.
- **Thirty days and one minute.** The app that people have today signs exactly 30 days and its button says "Link for 30 days"; members have the same end. The minute covers a phone clock that runs a little ahead. A phone further off is already refused by the existing check of every signed request, before this rule is reached.
- **The app and the steps.** The link needs a key that lives on the person's phone, and the app holds it. The owner approves with one tap and the face; the four lines on the page say where the scanner is. A way without the app exists for the whole dashboard already and is unchanged. Before this change the owner had the same page and was then sent elsewhere.
- **A real phone.** The walk after the build uses the real app in a simulator and a real browser. A simulator cannot show a real face check. That check happens inside the app, which this change does not touch, and the record claims no more than the phone's signature.

## Framework generality

The page that links a computer to the phone worked for team members and refused the owner. Now one way serves everybody.
