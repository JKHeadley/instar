# Comparing saved answers about contacts who have gone quiet

> An offline check lets reviewers see whether an agent gives different answers when it starts with fewer background notes.

## The problem in one breath

Instar checks which important contacts have gone quiet. Shorter notes might make that task cheaper, but an agent could miss someone who needs attention. It could also report that nobody needs attention when it could not read the contact list.

## What already exists

The scheduled check uses contact history and a measure of how important each relationship is. Its instructions refer to two weeks. Around a daylight saving change, counting calendar days can give a different answer from counting elapsed hours.

## What this adds

Reviewers can compare saved answers to sixteen invented cases. Each case appears with full notes, shorter notes and no background notes. Repeating the full version helps reviewers see whether answers vary even when the notes stay the same.

## The new pieces

- **The planner** reads the examples and the comparison settings. It lists the trials to run. Someone must collect the answers separately.
- **The scorer** compares those answers with proposed answers. It flags disagreements between repeated trials and reports the costs supplied by the reviewer.

## The safeguards

**Missing information stays visible.** An empty contact list and a list that could not be read require different answers. Reporting an unreadable list can fail a case even when the contact names match.

**The examples have limits.** The proposed answers use elapsed time. Reviewers still need to settle how the live check should count days. The examples are public, so a high score alone cannot establish that shorter notes are safe.

## UX Impact

The command reads local files and prints a report. It never starts a model, executes an answer, contacts anyone or changes a running conversation.

## What ships when

This change supplies the offline tools and examples. Any change to the notes an agent receives at startup needs a separate review.

## What you actually need to decide

Should reviewers use this offline comparison to find mistakes before considering shorter startup notes?
