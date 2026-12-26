# Slack messages reach the agent when a pause is only a guess

## What Changed

Slack now passes a possible request to pause along as an ordinary message unless it matches an exact pause word. Emergency stops work as before.

## What to Tell Your User

To pause a running session directly, send the word "pause" on its own. If you ask in other words, your agent receives the request as a message.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The report of 15 December described a pause confirmation in place of a reply to an ordinary message. The check was overloaded at the time. Two cases fail without the change. The new one reads the server source because the Slack message handler is set up inside the server startup routine. It checks that Slack asks for the shared decision and acts on the pause result. It does not send a Slack message. The other is an older case of the service setup. It finds the emergency stop by its text and looks for the new text now; what it proves, that a stop also holds open setups, is the same. The function that makes the decision has separate cases for exact words and uncertain guesses.
