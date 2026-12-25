# DF-0017 · Owner cards explain the decision or step and the button

## Diagnosis

An owner-action card can present technical background as if it were an owner decision or step, omit why the person is being asked, or describe a result different from what its button does. A card can also remain actionable after its decision or step has already been answered or completed or its item has been replaced.

## Rules added

| Rule | Change |
|---|---|
| DS-ACTION-9 | The collapsed card explains why the owner is asked and what the main button does, with technical evidence behind **Details**. |
| DS-ACTION-10 | Only a current, unanswered decision or step belonging to this owner appears as an owner ask. Agent work, automated repair, uncertain outcomes and another person's account remain status information. |
| DS-ACTION-11 | The button acts on the exact item and revision described. Navigation is labelled **Review** or **Open**, and stale or replaced items require a fresh review. |

## Checks before closure

1. A reader unfamiliar with the project can explain why the card needs the owner and what its main button will do from the collapsed card.
2. The card has no more than three short context lines, and technical evidence is behind **Details**.
3. The action test follows the button to its handler and verifies the exact item and revision before it acts.
4. Agent-only work, automated repair, uncertain outcomes, another person's account, stale work and answered decisions or steps are not actionable owner asks.

## Status

The rules are recorded. Renderer, card-writing guidance and action-handler checks remain separate implementation work.
