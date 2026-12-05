<!-- bump: patch -->

## What Changed

Two messages stopped offering answers that did nothing. In Slack, asking the agent to "restart" while it was busy used to ask you to reply "yes restart", which nothing read; it now says a restart cannot be done from there and suggests "unstick", which works. A paused agent-to-agent conversation no longer tells you to say "re-engage", which nothing handled.

## What to Tell Your User

Some messages used to tell you to reply with a word or open a page that did nothing. Two of those now only suggest things that work. Nothing else changes for you.

## Summary of New Capabilities

No new capability. Message wording corrected, with tests that the dead offers are gone and the remaining suggestion is a command Instar accepts.

## Evidence

Unit tests in tests/unit/one-decision-card-dead-reply-offers.test.ts cover the Slack restart reply (no dead confirmation; points at a handled command) and the loop-pause notice source.
