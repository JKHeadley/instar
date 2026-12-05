<!-- bump: patch -->

## What Changed

Lifeline can wait for a configurable number of consecutive failed health checks before restarting a server that is still alive. An explicit limit also applies during wake.

## What to Tell Your User

The Studio can set its Lifeline missed-check limit to 18 to allow a still-running server about three minutes to recover. Other installations keep their current behavior when the setting is omitted. A confirmed dead server still takes the immediate recovery path.

## Summary of New Capabilities

Lifeline accepts an optional live-server miss limit in the monitoring configuration.
