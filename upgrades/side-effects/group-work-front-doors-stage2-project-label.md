# Side-effects review for Project labels in Conversations and on work cards

**Change class:** capability — ladder: not applicable: existing project visibility and display links have no staged switch

## Composition

The single member is recorded in `work-front-doors-stage2-project-label.md`. When you open Conversations, a group tied to a tracked project now says Project. You can follow the link to see the work that belongs to it. The same link appears on its work cards. People who cannot see the project still see an ordinary group and no project link.

## Decision points and self-action

The title lookup uses the existing project list and caches it for up to thirty seconds. Missing titles leave the ordinary view intact. No permissions or project data change.

## Signal and authority

The change grants no new access. The member record describes the decision boundaries. Shared checks and the independent review must be complete before publication.

## 6b. Operator-surface quality

1. Conversations keeps the conversation title and list visible. The new link directly below the title says where it goes. A work card keeps its main action above Details, where the optional project link belongs.
2. Both views use a readable name. The card says “Project name unavailable” if only an internal key is available. The key stays out of the link text.
3. The change adds navigation only. The permanent removal action remains a secondary text control below the main button.
4. At 390 pixels wide, “Open project on the Work page” fits in one button. The project name in Details fits beside its label. Neither view required horizontal scrolling.

## 6c. Delight the user

The Project heading tells readers what they opened. The link names the Work page so readers know where a tap will take them. A work card keeps its title and action prominent and shows the project name in Details. The dashboard uses its existing type and controls. The screenshots show synthetic data at 390 by 844 pixels. In Conversations the button touches the list border, leaving less space than ideal. Both labels remain readable. Native apps are unchanged.

Conversations

- Before: docs/screenshots/project-label/conversations-before.png
- After: docs/screenshots/project-label/conversations-after.png

Work card with Details open

- Before: docs/screenshots/project-label/work-before.png
- After: docs/screenshots/project-label/work-after.png

## Rollback

Revert this single change to restore the previous behavior and records together. No stored data needs conversion.

## Second-pass review

**Reviewer:** Ladder Operations

The independent conflict review passed on 2026-12-19. The project labels preserve the existing controls and visibility rules.

The reviewer compared conversations-before.png with conversations-after.png and work-before.png with work-after.png. The project links fit the phone width and the card actions stayed in place. The empty Now row and unknown owner were present in both versions of the sample card. The comparison covers appearance. The model tests check the link destinations.
