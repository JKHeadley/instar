# A project number that was counted and found nothing says so

## What Changed

A project can give one of its numbers a few words for the case that a complete count found none, for example "None seen yet". The page shows them when the newest reading has no value, enough cases, no reason for a failure, and is not too old. An older share is then no longer shown, because it is no longer true. In every other case the page says what it said before: a failed, old or too small count is not called none. A program has to say outright that there is no value. One that forgets the value, or prints a word there, is now kept as a failed reading with that reason.

Only a number that explains a result may carry the words. A result or a check may not: there "none" has to be a number, so that nobody can turn a missing result into a friendly sentence. A list that does it anyway is refused with a sentence that says why.

## What to Tell Your User

The page of a project now tells apart whether nobody has counted yet or whether somebody counted and found none.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation, on 2 January 2027, a recorded task of the session that built it: the page of a project that names such words shows them for a complete count, and every other number reads as before. Five cases fail without the change, each on an assertion. The first goes through the judge: a complete count without a find gets the new state and drops the older value, while a count with too few cases, an old one, one whose program stopped after counting, and a number without the words stay as they were; a list with the words at the wrong kind of number is refused. The second holds the words of the page. The third builds the whole page of an invented project and finds them there. The fourth reads printed lines: no value given outright, a word, and a forgotten value. The fifth starts the server with two real small programs, one that found none and one that forgot its value, and reads two different answers from the page address.
