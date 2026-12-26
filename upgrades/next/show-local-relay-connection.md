# The channel report says whether this machine is connected itself

## What Changed

When the agent is reachable, the description now says whether this machine's server client is connected, is disconnected or does not exist here at the moment.

## What to Tell Your User

If a send fails, your agent can check whether the server on this machine is connected even when another machine keeps the relay working.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The report of 25 December 2026 described two failed sends. When another machine held the connection, the old report left two possibilities open. The local client could be present but not connected, or there could be no local client. Three cases use a made-up machine that holds the connection. Each expects the sentence for a different local state. All three are expected to fail without the change. A fourth case checks that the working status, both directions, the machine name and the warning about losing that machine stay the same in every case. It should pass either way.
