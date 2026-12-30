# How long a feature took compared with its first plan

## What Changed

Open a feature on the maturation board to see the first recorded target for each stage, including targets that never moved. If a review gives an exact completion date, the row shows how early or late the stage finished. If the date is unknown, the details say so and show when a review first confirmed the result, when available.

## What to Tell Your User

You can see the original plan and the result together by opening a feature. The date it first shipped stays on the timeline.

## Summary of New Capabilities

Both the dashboard and the standalone board use the same comparison. The first plan comes from the available review history. A review can supply the exact day a stage finished in `stageCompletedOn` when it has evidence for that day.

## Evidence

The board tests cover an unchanged plan, later dates, a change of stage, a carried review and a result across New Year. The route tests check review history from another machine.

## Rollback

The comparison is on with the installation. Reverting the display leaves existing review files intact.
