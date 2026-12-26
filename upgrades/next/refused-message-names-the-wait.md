# A refused message says when the relay takes messages again

## What Changed

When the relay refuses a message because too many were sent, POST /threadline/relay-send and the messaging tool now add: "The relay takes messages again in about N seconds" or "minutes". The answer of the route also has the number as retryAfterSec. It takes effect after the relay itself has been released anew; until then the answer is as before.

## What to Tell Your User

When your agent may not send any more messages to other agents for a while, it is told how long, and can come back at the right time instead of guessing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026, outside the test runner, with a real relay, a real client, the real route and the real messaging tool: the answer of the tool ends with "The relay takes messages again in about 30 minutes." With a relay that sends no number the tool shows the earlier words. Six new cases with a real relay, a real client and the real route. Four are planned to fail without the change: a new agent in its first hour; one in its second hour, asked through the real messaging tool; too many messages in a minute; and the client keeping only a sensible number. Two are controls that pass before and after: an older relay that names no time, and nonsense, more than a day or another reason, which give no time. Which of the two limits the reporter met is not known. Four end-to-end cases of the separate pairing program did not run: it needs packages of its own, which are not installed on the test machine, and main leaves the cases out there in the same way. They say nothing about this change. The list of the package takes at most 60 end-to-end files. The 35 end-to-end files of the run named here and the general folder tests are therefore not listed there by this change; they run once more in the joined run.
