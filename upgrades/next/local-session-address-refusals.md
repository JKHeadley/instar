<!-- bump: patch -->

## What Changed

A local message sent to an unknown or ambiguous session could look successful to a tool that checked only the HTTP status. The sender now gets a failure response. If a short name matches part of a running session name, the response can suggest full names to check.

## What to Tell Your User

If an agent gets a session name wrong, it can see that delivery failed and check the full address before sending again. The system never picks a recipient from suggestions.

## Summary of New Capabilities

Local address refusals now use the existing HTTP 502 response with `delivered: false`. Messages waiting for a known session keep their existing retry behavior.
