# A feature stage keeps a completion day that fell between reviews

## What Changed

When a feature changes stage on the maturation board, a verified completion day is now accepted from the last review without an explicit carry marker that named the previous stage through the day the new stage is first confirmed, inclusive at both ends. A day before that previous-stage review or after first confirmation is refused. Witnessed reopenings still accept only completion days from the reopening review onward.

## What to Tell Your User

When a feature finishes a new stage between two reviews, the maturation board now shows the actual day it finished instead of leaving that date blank. Nothing else on the page changes, and you do not need to do anything.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On the code before the change, the planned unit cases fail on their assertions: accepting completion from the last review without an explicit carry marker naming the previous stage through confirmation, and keeping a regression separate while dating a return only from the intervening stage. The added unit cases use invented review sequences to check both ends of the allowed window (the day before the previous stage’s last review without an explicit carry marker is refused, that review’s day and an intervening day are shown, and the day after first confirmation is refused), a feature absent or missing a stage name in an intervening review, a witnessed regression keeping its own later lower bound, and a return to an earlier stage refusing the first visit’s old completion day while accepting a day from the intervening stage onward and keeping a missing target null.
