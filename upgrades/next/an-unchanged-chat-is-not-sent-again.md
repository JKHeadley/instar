# An unchanged chat is not sent again

## What Changed

While one of your agent's computers is away, a chat with nothing new is no longer sent whole again and again. An app that says what it already has gets an empty answer.

## What to Tell Your User

When one of your agent's computers is away, a quiet chat no longer has to load again and again. An app that says what it already has saves that data. New messages still arrive at once.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Seen on 29 December 2026 on a running agent: five looks four seconds apart at a quiet chat gave five different ETags; the answers differed only in the time of the kept rows, the time a computer was last seen, and the state of that computer. The reader then tried the rule on real answers under load, looks four seconds apart: the quiet chat changed 9 of 10 times as it was and 3 of 10 with the rule. What is left is a computer that goes between answering, failed and present.
