# Project app approval guidance

The web card and existing refusal response now name the path in iPhone build 148: Work, Waiting on you, the card, then Approve and Face ID or passcode. Apple confirmed that path in the shipped source.

The change affects two browser strings and one refusal message. The refusal status, authority, matching rules and disabled-app behavior are unchanged. There are no storage, migration or replication changes. Reverting these strings restores the previous copy.

Whole-file Studio verification on Node 22 passed 55 console-work-model tests and six project-app-custom-routes tests. The server route change is text-only with unchanged HTTP status and error code.

## 6b. Operator-surface quality

The browser directs the owner to the primary action with the exact app labels. The new copy exposes no IDs, hashes, or internal terms. It adds no destructive control and leaves the secondary Stop action in its existing quiet style. Two short sentences explain the path at phone width, including when the browser itself is already open on a phone.

## 6c. Delight the user

The Work tile and open card keep the title and waiting status in place. The only changed text is the next action, with the app and its exact navigation labels. It wraps at phone width without introducing a second button, raw IDs, or competing actions. The instructions refer specifically to the iPhone flow confirmed in build 148.

- Before: upgrades/side-effects/screenshots/project-app-approval-guidance/tile-before.png
- After: upgrades/side-effects/screenshots/project-app-approval-guidance/tile-after.png
- Before: upgrades/side-effects/screenshots/project-app-approval-guidance/detail-before.png
- After: upgrades/side-effects/screenshots/project-app-approval-guidance/detail-after.png

These are synthetic local-file fixtures at 390 px using the console stylesheet and the before/after model output.

## Second-pass review

**Reviewer:** app_guidance_review

The independent reviewer inspected tile-before.png, tile-after.png, detail-before.png, and detail-after.png and concurred. The longer instructions wrap across three legible lines on each surface, with no clipping or overlap.
