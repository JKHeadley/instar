# Origin Worker Recovery Test, Realistic Deadlines — Plain-English Overview

> The one-line version: a test of how Telegram replies survive a stuck storage worker gave each request only a fifth of a second, which most likely made it fail on busy test machines; it now uses the same two seconds the real product uses.

## The problem in one breath

The test freezes the storage worker that records where each Telegram reply came from, checks that replies are held while it is frozen, waits for the worker to restart, and then checks a new reply goes through. It gave every storage request 0.2 seconds. The likely reason it failed: on a loaded machine, one of the storage steps the new reply needs can take longer than that right after the restart, so the reply was held, although the same version passed three times out of three when run alone.

## What already exists

- **The storage worker and its deadlines**: in the real product each request has 2 seconds; a worker making no progress is restarted.

## What this adds

This one test case now uses the product's 2-second deadline, detects the frozen worker after 4 seconds, and waits up to 35 seconds for the restart (the worker itself allows 30 seconds to start). Nothing in the product changes.

## The safeguards

- The test still checks every step: the reply during the freeze is held, nothing reaches Telegram, the same store recovers once, for the right reason, by replacing its worker, and the next reply is delivered.
