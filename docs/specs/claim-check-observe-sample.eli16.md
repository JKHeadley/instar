# Completion-claim check: observe a sample while it blocks nothing — the plain-English version

## What this is

Instar has a check that reads each message an agent writes and looks for claims such as "I pushed the fix" or "the server is healthy", then compares them with what the agent actually did in that turn. Today it is in observe-only mode: it never blocks, rewrites or delays anything. It only writes down what it found so we can learn how good it is.

Even so, it runs a model on every single message. Last week that was about 155 million input tokens, one of the largest model costs in the system, for a check that changes nothing.

## What already exists

The check already has an observe-only switch (dry run) and a "general observation" mode that looks at every message, not only messages that sound like completion claims. When a message is not taken in, nothing happens in observe-only mode; once the check is allowed to act, a message it does not take in falls back to the older claim handling, so nothing is lost.

## What is new

While the check is in dry run (its observe-only setting), it now looks at a fixed quarter of messages instead of all of them. Which quarter is decided by a fingerprint of the original message text, so the same message always gets the same answer; telling later which messages were in the sample needs that original text and the configured share. A new counter, `unsampledTurns`, shows how many messages were left out.

As soon as someone turns dry run off, the sample no longer applies and every message is checked again, even during the check's own waiting period before it is trusted to act.

## Safeguards

- Nothing an agent or a person sees changes: the check blocked nothing before and blocks nothing now.
- The share is a setting (`generalObservationSampleRate`, between 0 and 1). Setting it to 1 brings back checking every message.
- The sample is deterministic, so measurements stay comparable over time.

## Why this and not a cheaper model

A replay of 705 of its logged messages against Jev (the small model) failed, and reading the misses showed the check itself labels near-identical messages differently. A cheap stand-in cannot be graded against an unsteady label, so the honest saving is to look at fewer messages while it only observes, and grade later replays with an independent judge.

## What you need to decide

Nothing. This is reversible with one setting.
