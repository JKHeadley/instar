# A failed AI check no longer pauses the others because its error repeats our own words

## What Changed

An error text that only repeats what the server sent is no longer read as a usage limit. A refusal that the provider adds itself still pauses the calls.

## What to Tell Your User

One failed AI check in the background no longer makes my other checks pause for no reason. When your subscription really is at its limit, I still pause as before.

## Summary of New Capabilities

None. An existing reading of error texts becomes narrower.

## Evidence

A plain trial of the code before and after with invented texts: before, an error that only repeats our words started a pause; after, it does not. The comparison takes 27 milliseconds for a sent text of 110,000 characters. Three cases print the sent instructions back, whole, in part and with other line breaks: the next call stays possible. Two cases add a real refusal behind them: the calls pause. One case sends a text that itself holds the words of a refusal while a pause runs: the pause is neither ended nor renewed, and the next call settles it. Two more check that the pause of a single login stays, and that a time limit is still counted.
