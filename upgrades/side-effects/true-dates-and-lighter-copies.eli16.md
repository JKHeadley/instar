# The maturation board keeps every completion day, and a push copies fewer files

**Change class:** correction — corrects: observed: When a feature moved to a new stage and finished it between two reviews, the maturation board dropped that completion day.; The rule check before a push copied the records of earlier changes into a temporary folder, although no listed rule needs them. — surface: the dates of a stage on the maturation board and the rule check that runs before a push

These two small changes share no file and are tested together.

A gardener writes into a book when a bed is finished. Somebody looks at the garden every second week and only believed days after the last look at the new bed. A bed finished between two looks got no day at all. Now every day counts from the last time the old bed was seen.

Before a parcel leaves the house, somebody lays everything out on a second table and looks it over. Until now the whole archive of old letters was carried to that table too and back again. Nobody looked at those letters, so they stay in the cupboard now.

To undo both, revert the change.

## A feature stage keeps a completion day that fell between reviews

Each feature on the maturation board shows when a stage actually finished, separate from the day a review confirmed it. Sometimes a feature moves into a new stage and finishes it between two reviews.

Until now, the board only accepted a completion day on or after the review that first saw the new stage. Any real completion day between the previous stage’s review and the new review was quietly dropped, leaving only the later confirmation date.

Now, when a feature changes stage, the board accepts any verified completion day from the last review without an explicit carry marker that named the previous stage through the day the new stage is first confirmed, including both ends. For example, if the last review without an explicit carry marker naming the old stage is on 10 March and the new stage is first confirmed on 12 March, then 10 March, 11 March, and 12 March are shown, while 9 March and 13 March are refused.

If the feature was absent from a review in between, appeared without a stage name, or had only a copied review, the last review without an explicit carry marker that named the previous stage still sets the earliest allowed day. After confirmation, fresh evidence that work is on track, stalled or has gone backwards starts the window on that review day, even when the stage changes. If a feature later returns to an earlier stage, only a day from the last review without an explicit carry marker naming the intervening stage onward is accepted, so an old completion day from the first visit cannot leak back in. Because completion dates carry only a calendar day, day-only evidence cannot order events within one day.

To undo the change, revert it.

## The rule check before a push copies fewer files

Before you push a change, the rule check may need a temporary copy of your change combined with the main branch. It used to write folders of old reports into that copy, then remove them when the check ended.

The temporary copy now leaves out just the folders containing reports on side effects, decision records and development traces. The upcoming release notes stay in the copy. Your own records stay where they are.

The same rules still run. When the check can use your current folder directly, nothing changes.

None of the listed rules opens one of the reports left out, and a new test refuses a rule that names one of the three folders. If Git can't prepare the smaller copy, the check stops the push and says why, as it did before. Your own folder, your staged files and your Git settings are not touched.

To undo the change, revert it.
