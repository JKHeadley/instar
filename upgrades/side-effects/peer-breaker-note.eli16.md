# The alert about a failing test machine now tells the truth

## What happened

The test line can lend work to another machine. When that machine fails three times in a row, by staying silent or by refusing, an alert goes up and it gets no new work for half an hour. The alert said that this machine now runs every test itself.

That is often untrue. Ordinary changes can be set aside for the other machine, which is how it is set up today, and then they simply wait. A test already sent to the other machine also stays assigned to it. Somebody who read the alert would think the work was going on, when it had stopped.

The written guidance had a gap as well. It told the agent to watch for a five-minute alert, but that alert stays silent while a test is assigned to the other machine. In that case the alert described here is the only sign.

## What changes

The alert now says which of these is true at that moment: whether a test is still assigned to that machine, and whether changes reserved for it wait or the normal rules apply. The guidance names the alert, and an update corrects the sentence in guides that are already installed. Notes people added themselves are kept.

## What does not change

When the alert goes up, how long the pause lasts and where work is sent all stay the same. Only the words change.
