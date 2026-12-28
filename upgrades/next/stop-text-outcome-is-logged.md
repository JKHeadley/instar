# Whether the last text of an autonomous run arrived stands in a log

## What Changed

Nothing you can see. If a run ends without a word, your agent can now say why.

## What to Tell Your User

Nothing.

## Summary of New Capabilities

The outcome of the last text of an autonomous run stands in `logs/autonomous-stop-text.jsonl` as arrived, not-sent or uncertain, with the rule or status number and without the text.

## Evidence

To be looked at after the installation: the lines of the log until 30 January 2027. Right is: arrived. A text that was not sent at the end of a met goal would be the reason to tell the session. The real function is taken out of the hook and run with a stand-in for the reply script that prints the script's own words: arrived, held back by a rule, failed with a status number, timed out, kept by the server, and an end without a word. Each time exactly one line is written with the right outcome, no word of the message is in it, the text is sent exactly once and the function ends well.
