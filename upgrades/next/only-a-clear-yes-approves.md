# Only a clear yes approves

## What Changed

An agent that asks whether planned work may stay unbuilt, or whether a gap in test coverage is accepted, takes a typed answer as permission only when it is a clear yes to the whole list. One plain yes counts by itself. Every other answer is read by its meaning. A refusal, a condition, a delay, an unclear answer or no verdict leaves the question open.

## What to Tell Your User

When you answer such a question in your own words, only a clear yes counts. "I don't approve" or "ok but wait till Friday" does not.

## Summary of New Capabilities

No new route or setting. A small model call reads an answer that is more than one plain yes.

## Evidence

Seven refusals, conditions and delays in the existing unit file, and one in the file of the second place: five of the seven and that one were a yes on the old code. The existing end-to-end file sends the refusal and then a clear yes in other words through the real receiving path. The reading itself is tested with a stand-in for every form of reply, an error and no provider. The model in operation then read 21 invented answers by hand, once each: 13 that give no permission and 8 that do, in English and German, one with an instruction hidden in it. All 21 were right.
