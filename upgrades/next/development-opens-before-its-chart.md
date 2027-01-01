# Development opens at once, and the chart of landed changes appears again

## What Changed

The Development page opens at once, and its chart of landed changes appears again. A day without an answer is named.

## What to Tell Your User

The Development page used to stay empty until its chart had loaded, and the chart often did not come at all. The page now opens at once and the chart follows. If GitHub cannot report a day, the page says which one instead of showing nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: the time until the page shows its first section, and whether the chart is there for 7, 14 and 30 days without a missing day. Feedback Reports makes this look. Before the change, in one measured opening, the page stayed on “Loading” for about fifteen seconds. A list that also asks for the number of changed lines failed or took about ten seconds on busy days; the same list without them took about one and a half. That is why the line counts are asked apart. With the shipped page and made-up answers: the other sections stand before the chart answers; a chart that never answers says so, also when the page reads itself again meanwhile; a newer choice of days wins over an older answer; a form that is half filled in keeps its text and the focus. With the shipped server and a made-up GitHub: thirty days with more than 1,000 changes and one day of 350 are counted in full; a day that fails twice is named and the rest is shown; the next opening asks only for what is missing; two openings at once share their questions; today is always counted anew, and a day is kept only an hour after its end. Twelve cases fail without the change. Two of the twelve fail before their assertion: without the change the page shows no window buttons until the first chart has loaded, so the button that they press or read is missing. The other ten fail on their assertion.
