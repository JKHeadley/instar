# Home keeps its place while late answers arrive: side effects

**Change class:** correction — corrects: observed: the cards on Home jumped down when the list of requests and the answers of other machines came in late, so a tap landed on another card — surface: the page Home of the dashboard, first drawing and every late answer

Tier 1. Runtime file: dashboard/console/console.css, dashboard/console/console.js, dashboard/console/home-model.js, dashboard/console/needs-strip.js. Test file: tests/integration/console-project-list-first-screen.test.ts, tests/unit/console-dom.test.ts.

- **Harm removed.** Home drew its cards at once and pushed them down when the list of requests and the answers of other machines came in. Somebody who was just about to tap hit another card or nothing.
- **Smallest change.** The headline, the first request and the card of the sessions keep their room from the first drawing on. Longer content opens with one tap.
- **Left out on purpose.** The reads and their timing, the order of the cards, the list of requests on all other pages, and what counts as a request.
- **Over-block and under-block.** A little free room above the cards when the content is short.
- **Failure.** If a late answer does not come, the page says so as before, in the room that is already there.
- **Does the server wait?** No. Everything appears as soon as it did before.
- **Layer and authority.** None. The change shows what was already sent and decides nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Home asks the same machines as before. Their late answers now fill room that is already there.
- **External surfaces.** Home shows one open request instead of three. The others stand behind the existing button. Other pages keep three.
- **Rollback.** Revert the commit and install. Nothing is stored by this change.
- LIVE: on with the installation

## Seen before

- **Searched:** the drawing of Home, the list of requests that Home shares with other pages, the headline, and the browser tests of the console.
- **Found:** the list already has a button that shows the rest. A browser test that measures positions on a phone exists for the project list.
- **Differs:** no new read, no waiting and no scrolling by the program. The existing button also opens long text, steps and the names of what was not checked.

## Constitution check

One completed run, 113 standards, two possible points, both answered here. The conclusion was worded more modestly; the code did not change.

- **Is the tap itself checked, or only the position?** Both. After the late answers the browser test clicks what lies at the point that was chosen before, and checks that the page behind that button opens, at 390 and 1280 points. The conclusion now names the situations that were measured and says that very large text is not covered.
- **Has it been used on the live page?** Not yet, and this record does not claim it. The tests drive the real page files in a real browser with made-up answers that are held back and released. To be looked at after the installation: Home on a phone, opened several times while another machine answers late, with the status opened. The result goes to the reviewer in one line.

## Framework generality

the same on all frameworks. The page does not depend on the program that answers.
