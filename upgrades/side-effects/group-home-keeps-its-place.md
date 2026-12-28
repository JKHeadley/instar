- **Harm:** Home drew its cards at once and pushed them down when the list of requests and the answers of other machines came in. Somebody who was just about to tap hit another card or nothing.
- **Smallest change:** the headline, the first request and the card of the sessions keep their room from the first drawing on. Longer content opens with one tap.
- **Left out on purpose:** the reads and their timing, the order of the cards, the list of requests on all other pages, and what counts as a request.

# Side-Effects Review — Group: home keeps its place while late answers arrive

**Version / slug:** `group-home-keeps-its-place`

**Change class:** correction — corrects: observed: the cards on Home jumped down when the list of requests and the answers of other machines came in late, so a tap landed on another card — surface: the page Home of the dashboard, first drawing and every late answer

## Summary of the change

console.css gives the headline and the list on Home one shared minimum height, apart for phone and computer. mountNeedsStrip shows one row on Home and puts the line about missing checks, cut text and steps that do not fit behind the button that already opens the list. paintHeadline takes the short form when a question does not fit.

## Composition

The single member is upgrades/side-effects/home-keeps-its-place.md, with its plain record upgrades/side-effects/home-keeps-its-place.eli16.md and its release fragment upgrades/next/home-keeps-its-place.md.

## Decision-point inventory

One: does a text fit its room? By code on the page, measured at the reserved height. Two: what must stay in sight? A missing check: beside a request the button names it, without one it stands open.

## 1. Over-block

A second and third request need one tap on Home. Before they stood open there.

## 2. Under-block

A very large text size can still outgrow the room. Then the page moves as before. After a turn of the phone the shortened request is measured again only at the next refresh of the page, 30 to 45 seconds later.

## 3. Level-of-abstraction fit

Simplest sound route: the page only. The server and its answers are unchanged.

## Framework generality

the same on all frameworks. The page does not depend on the program that answers.

## 4. Signal and authority

None. The change shows what was already sent and decides nothing. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model takes part.

## 5. Interactions

The list of requests is shared with the pages Conversations and Work. The new behaviour is tied to Home, and the other pages keep theirs.

## 6. External surfaces

Home shows one open request instead of three. The others stand behind the existing button. Other pages keep three.

## 6b. Operator-surface quality

The first thing on Home is the first request, readable and with its action. What is longer is shortened visibly and opens with one tap in the same place. A missing check is never hidden: the button names it, or it stands open. At 390 and 1280 points nothing runs off the side.

## 6c. Delight the user

The page can be used from the first moment, because nothing slips away from under the finger.

1. Clear visual hierarchy: headline, first request, agent status, always at the same height.
2. One obvious next action: "Open details" beside the request.
3. Calm spacing and type: no empty frame when nothing waits; the headline stands in the middle of its place.
4. No internal ids or raw formatting.
5. Polish matched across surfaces: phone and computer behave the same.

The pictures show the real page files with made-up data in Chrome on 27 December 2026. They do not show a live dashboard or a physical phone.

Two questions, two places not checked. Phone

- Before: upgrades/side-effects/shots/home-keeps-its-place/before-late-390.png

![Before: Two questions, two places not checked. Phone](shots/home-keeps-its-place/before-late-390.png)

- After: upgrades/side-effects/shots/home-keeps-its-place/after-late-390.png

![After: Two questions, two places not checked. Phone](shots/home-keeps-its-place/after-late-390.png)

Two questions, two places not checked. Computer

- Before: upgrades/side-effects/shots/home-keeps-its-place/before-late-1280.png

![Before: Two questions, two places not checked. Computer](shots/home-keeps-its-place/before-late-1280.png)

- After: upgrades/side-effects/shots/home-keeps-its-place/after-late-1280.png

![After: Two questions, two places not checked. Computer](shots/home-keeps-its-place/after-late-1280.png)

A long question with a long reason. Phone

- Before: upgrades/side-effects/shots/home-keeps-its-place/before-long-390.png

![Before: A long question with a long reason. Phone](shots/home-keeps-its-place/before-long-390.png)

- After: upgrades/side-effects/shots/home-keeps-its-place/after-long-390.png

![After: A long question with a long reason. Phone](shots/home-keeps-its-place/after-long-390.png)

A long question with a long reason. Computer

- Before: upgrades/side-effects/shots/home-keeps-its-place/before-long-1280.png

![Before: A long question with a long reason. Computer](shots/home-keeps-its-place/before-long-1280.png)

- After: upgrades/side-effects/shots/home-keeps-its-place/after-long-1280.png

![After: A long question with a long reason. Computer](shots/home-keeps-its-place/after-long-1280.png)

A request with twelve steps. Phone

- Before: upgrades/side-effects/shots/home-keeps-its-place/before-steps-390.png

![Before: A request with twelve steps. Phone](shots/home-keeps-its-place/before-steps-390.png)

- After: upgrades/side-effects/shots/home-keeps-its-place/after-steps-390.png

![After: A request with twelve steps. Phone](shots/home-keeps-its-place/after-steps-390.png)

A request with twelve steps. Computer

- Before: upgrades/side-effects/shots/home-keeps-its-place/before-steps-1280.png

![Before: A request with twelve steps. Computer](shots/home-keeps-its-place/before-steps-1280.png)

- After: upgrades/side-effects/shots/home-keeps-its-place/after-steps-1280.png

![After: A request with twelve steps. Computer](shots/home-keeps-its-place/after-steps-1280.png)

Nothing found, two places not checked. Phone

- Before: upgrades/side-effects/shots/home-keeps-its-place/before-gap-390.png

![Before: Nothing found, two places not checked. Phone](shots/home-keeps-its-place/before-gap-390.png)

- After: upgrades/side-effects/shots/home-keeps-its-place/after-gap-390.png

![After: Nothing found, two places not checked. Phone](shots/home-keeps-its-place/after-gap-390.png)

Nothing found, two places not checked. Computer

- Before: upgrades/side-effects/shots/home-keeps-its-place/before-gap-1280.png

![Before: Nothing found, two places not checked. Computer](shots/home-keeps-its-place/before-gap-1280.png)

- After: upgrades/side-effects/shots/home-keeps-its-place/after-gap-1280.png

![After: Nothing found, two places not checked. Computer](shots/home-keeps-its-place/after-gap-1280.png)

Nothing waits. Phone

- Before: upgrades/side-effects/shots/home-keeps-its-place/before-none-390.png

![Before: Nothing waits. Phone](shots/home-keeps-its-place/before-none-390.png)

- After: upgrades/side-effects/shots/home-keeps-its-place/after-none-390.png

![After: Nothing waits. Phone](shots/home-keeps-its-place/after-none-390.png)

Nothing waits. Computer

- Before: upgrades/side-effects/shots/home-keeps-its-place/before-none-1280.png

![Before: Nothing waits. Computer](shots/home-keeps-its-place/before-none-1280.png)

- After: upgrades/side-effects/shots/home-keeps-its-place/after-none-1280.png

![After: Nothing waits. Computer](shots/home-keeps-its-place/after-none-1280.png)

## 7. Multi-machine posture

Home asks the same machines as before. Their late answers now fill room that is already there.

## 8. Rollback cost

Revert the commit and install. Nothing is stored by this change.

## Conclusion

In the seven measured situations nothing on Home moves while late answers arrive, and in the four of the browser test the tap opened the page it aimed at. Very large text is not covered. Positions were measured in Chrome with made-up answers that were held back and then released: seven situations, each at 390 and 1280 points. After the change every card below stayed on the same point.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing runs or waits after the page is closed.

## Evidence pointers

tests/integration/console-project-list-first-screen.test.ts, tests/unit/console-dom.test.ts. Positions were measured in Chrome with made-up answers that were held back and then released: seven situations, each at 390 and 1280 points. After the change every card below stayed on the same point.

## Seen before

- **Searched:** the drawing of Home, the list of requests that Home shares with other pages, the headline, and the browser tests of the console.
- **Found:** the list already has a button that shows the rest. A browser test that measures positions on a phone exists for the project list.
- **Differs:** no new read, no waiting and no scrolling by the program. The existing button also opens long text, steps and the names of what was not checked.

## Constitution check

One completed run, 113 standards, two possible points, both answered here. The conclusion was worded more modestly; the code did not change.

- **Is the tap itself checked, or only the position?** Both. After the late answers the browser test clicks what lies at the point that was chosen before, and checks that the page behind that button opens, at 390 and 1280 points. The conclusion now names the situations that were measured and says that very large text is not covered.
- **Has it been used on the live page?** Not yet, and this record does not claim it. The tests drive the real page files in a real browser with made-up answers that are held back and released. To be looked at after the installation: Home on a phone, opened several times while another machine answers late, with the status opened. The result goes to the reviewer in one line.

## Second-pass review

**Reviewer:** Ladder Operations, independent of the author.

**Verdict:** PASS on the code, 27 December 2026.

The reviewer read in the code that nothing is lost by shortening: further requests and the names of missing checks stand behind the button that already opens the list, and where that button is absent a button "Show the whole request" appears. Other pages keep three open requests. The measuring sets a height, reads it and clears it again, with no way out in between. The reviewer named one limit, which stands in this record: after a turn of the phone the cut is measured again only at the next refresh.

**Pictures:** read separately by the owner of the dashboard's design, also independent of the author. Verdict: PASS. All 20 pictures were opened by the reviewer, each pair before and after, at 390 and 1280 points. Two points of the first look were corrected before: no empty box when nothing waits, and incomplete checks stay visible.

- upgrades/side-effects/shots/home-keeps-its-place/before-late-390.png
- upgrades/side-effects/shots/home-keeps-its-place/before-late-1280.png
- upgrades/side-effects/shots/home-keeps-its-place/after-late-390.png
- upgrades/side-effects/shots/home-keeps-its-place/after-late-1280.png
- upgrades/side-effects/shots/home-keeps-its-place/before-long-390.png
- upgrades/side-effects/shots/home-keeps-its-place/before-long-1280.png
- upgrades/side-effects/shots/home-keeps-its-place/after-long-390.png
- upgrades/side-effects/shots/home-keeps-its-place/after-long-1280.png
- upgrades/side-effects/shots/home-keeps-its-place/before-steps-390.png
- upgrades/side-effects/shots/home-keeps-its-place/before-steps-1280.png
- upgrades/side-effects/shots/home-keeps-its-place/after-steps-390.png
- upgrades/side-effects/shots/home-keeps-its-place/after-steps-1280.png
- upgrades/side-effects/shots/home-keeps-its-place/before-gap-390.png
- upgrades/side-effects/shots/home-keeps-its-place/before-gap-1280.png
- upgrades/side-effects/shots/home-keeps-its-place/after-gap-390.png
- upgrades/side-effects/shots/home-keeps-its-place/after-gap-1280.png
- upgrades/side-effects/shots/home-keeps-its-place/before-none-390.png
- upgrades/side-effects/shots/home-keeps-its-place/before-none-1280.png
- upgrades/side-effects/shots/home-keeps-its-place/after-none-390.png
- upgrades/side-effects/shots/home-keeps-its-place/after-none-1280.png
