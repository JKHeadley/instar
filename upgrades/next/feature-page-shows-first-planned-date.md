# The feature page shows when a feature was first planned and how often its date moved

## What Changed

The feature page (Work, Feature maturation) now keeps the first date that was planned for the present step of a feature. An opened feature shows it under "Due" as "First planned", with how often the date was moved later. The text under the headline says how many of the features needing attention were moved three times or more. `GET /maturation/board` returns this as `schedule` with `first` and `moved`. Repeated and earlier dates do not count, and a new step starts again.

## What to Tell Your User

On the feature page you can now see when something was first planned and how often its date was put off.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tests with invented features: the first date stays while later reviews repeat it, bring it forward or leave it out, and only a later date counts; another step starts the count again; the card shows the line only once the date moved; the sentence at the top counts three or more and leaves out features that need no attention; the dates come along from another computer, and one that has not updated yet is read without a fault.
