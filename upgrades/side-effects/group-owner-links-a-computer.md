- **Harm:** an owner who scans the code on the page "Link this computer to your phone" is refused and sent to approval steps in the dashboard that do not start from this page. Seen in use on 26 December 2026. A second fault was found while reading: the iPhone app signs the end of a link without milliseconds, the server stored it with them and compared the two as text, so every other machine of the same agent refused a linked computer, a member’s too. A test with the form the app really writes shows it on the old code.
- **Smallest change:** the two refusals are replaced by the path members already use, with a mark of its own for the owner’s computers; the end of a link is compared as a moment instead of as text.
- **Left out on purpose:** the whole dashboard on such a computer, a link that starts without the iPhone app, more than one owner, and any change of the app: the version people have today works with this server.

# Side-Effects Review — Group: the owner links a computer with the phone alone

**Version / slug:** `group-owner-links-a-computer`

**Change class:** correction — corrects: observed: on 26 December 2026 an owner scanned the code of the link page with the iPhone app and was refused — surface: the page that links a computer for documents

## Summary of the change

documentLinkRoutes.ts gives an owner’s phone the member path with the mark OWNER_LINKED and its own allowance of ten computers and six new ones an hour. AgentServer.ts checks that mark on every machine before any ordinary owner binding. TeamAccessEvents.ts, TeamComputers.ts and originCheck.ts know the mark. MobileDeviceKeys.ts stores the computer as the owner’s, for documents only. Remove in the list of devices also writes the end of the link into the log. Four places that counted every owner device skip a computer that is for documents only: the first app connection in three files, and the private history import.

## Composition

The single member is upgrades/side-effects/owner-links-a-computer.md, with its plain record upgrades/side-effects/owner-links-a-computer.eli16.md and its release fragment upgrades/next/owner-links-a-computer.md.

## Decision-point inventory

Whose computer it is: the phone that signed, bound as the owner’s. How long: the end the phone signed, at most 30 days and one minute for a clock that runs ahead. What it may do: read, comment, and send the one fixed line about its comments.

## 1. Over-block

A machine with an older version refuses the owner’s linked computer until it is updated. A link is refused while the team log cannot be read; the phone then says to try again.

## 2. Under-block

A person who holds the unlocked phone and passes its Face ID or passcode can link a computer, as for a member. The code on both screens is compared by eye.

## 3. Level-of-abstraction fit

Simplest sound route: the existing route for linking a computer and the existing check of every document request.

## Framework generality

The page that links a computer to the phone worked for team members and refused the owner. Now one way serves everybody.

## 4. Signal and authority

Agent proposes, operator approves: the owner approves on the phone, with the phone’s key; no agent and no bearer token can link a computer or lengthen a link. The computer itself decides nothing: a decision about a document needs the phone. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Members and guests get the same answers and limits as before. The approval of a browser for the whole dashboard is unchanged and counted apart. The invitation link for members is unchanged. A computer for documents only no longer counts as an owner device when a first app is connected.

## 6. External surfaces

The page with the code has four steps with the words of the app; the web page that appears when the phone’s camera is used has the same four; the app shows the answers it already shows to members.

## 6b. Operator-surface quality

The page with the code tells the person four steps in the words of the app and shows the code to compare. No number of a record, no route and no name of a setting is on it. Agent proposes, operator approves: the owner approves on the phone; the page approves nothing and sends nobody to another place.

## 6c. Delight the user

The person holds the phone in front of the screen, sees the same code twice, taps once and is recognised by the face. The document opens on the computer without another word. The pictures show the page before and after at 390 and 1280 pixels, and the web page that appears when the camera of the phone is used, with an invented address.

1. Clear visual hierarchy: what linking does, then the steps beside the code.
2. One obvious next action: scan the code.
3. Calm spacing and type: the page as it was, one step fewer.
4. No internal ids or raw formatting: words of the app, and the code both screens show.
5. On a phone everything stands in one column and nothing runs out of the page.

The page with the code. Computer

- Before: upgrades/side-effects/shots/owner-links-a-computer/before-link-page-1280.png

![Before: The page with the code. Computer](shots/owner-links-a-computer/before-link-page-1280.png)

- After: upgrades/side-effects/shots/owner-links-a-computer/after-link-page-1280.png

![After: The page with the code. Computer](shots/owner-links-a-computer/after-link-page-1280.png)

The page with the code. Phone width

- Before: upgrades/side-effects/shots/owner-links-a-computer/before-link-page-390.png

![Before: The page with the code. Phone width](shots/owner-links-a-computer/before-link-page-390.png)

- After: upgrades/side-effects/shots/owner-links-a-computer/after-link-page-390.png

![After: The page with the code. Phone width](shots/owner-links-a-computer/after-link-page-390.png)

The web page after a scan with the camera. Phone

- Before: upgrades/side-effects/shots/owner-links-a-computer/before-camera-page-390.png

![Before: The web page after a scan with the camera. Phone](shots/owner-links-a-computer/before-camera-page-390.png)

- After: upgrades/side-effects/shots/owner-links-a-computer/after-camera-page-390.png

![After: The web page after a scan with the camera. Phone](shots/owner-links-a-computer/after-camera-page-390.png)

## 7. Multi-machine posture

The link travels in the signed team log. Every machine checks the phone’s signature, the expiry and the state of the phone itself, on each request.

## 8. Rollback cost

Reverting the commit brings the refusal back. Rows already written stay readable; the older code refuses those computers and loses nothing else.

## Conclusion

One way to link a computer, for everybody. After the installation an owner’s phone in a simulator links a real browser on a throwaway agent, opens a document, comments, and removes the computer again.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. A link ends by itself after 30 days, by Forget, by Remove, and with its phone. The existing sweep takes expired ones out of the list.

## Evidence pointers

tests/integration/documents-link.test.ts, tests/e2e/documents-link-boundaries.test.ts, tests/unit/documents-link-words.test.ts, tests/unit/mobile-local-owner-device.test.ts, tests/integration/history-acquisition-chat.test.ts. After the installation an owner’s phone in a simulator links a real browser on a throwaway agent, opens a document, comments, and removes the computer again.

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

## Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 26 December 2026, head a9c886dc999be0bb604a87ab55ebf418fd7966a0

- The second reader, echo-identity-and-security-levels, gives CODE PASS on the same head: the signed end survives as written, the same moment in another form matches, and the signature still covers the original bytes.
- The first reading found that a linked computer would have closed the private history import. It is repaired, with a case; the same kind of count was repaired in three more places.
- A machine without this version keeps the new row, reads on, and refuses the computer.
- After the verdict one test file got the missing owner profile in its setup, and the design text got its overview and its list of related work. No source line changed.
- **Pictures reviewed (c1-ownerlink):** before-link-page-1280.png, before-link-page-390.png, before-camera-page-390.png, after-link-page-1280.png, after-link-page-390.png, after-camera-page-390.png
