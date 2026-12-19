# Codex Delivery Check Reads New Codex Transcripts — Plain-English Overview

> The one-line version: the part of Instar that confirms a Codex session really took in a message stopped working when Codex started writing two new harmless kinds of line in its transcripts, so we teach it to skip those lines and make it raise an alarm the next time it gets stuck.

## The problem in one breath

When Instar sends a message to a session running OpenAI's Codex, it does not trust the typing alone: a background checker reads the session's transcript file and waits to see the exact message arrive inside a turn, and then a reply. Codex version 0.172.0 began writing two new kinds of line into every transcript: a token-usage record after each turn, and a list of extra tools once per session. The checker refuses to read past any line it does not recognise, so from 4 December at 17:29 Pacific it stopped at the first such line in every transcript. Every message to a Codex session then waited out a 15-minute limit before being marked "unknown", and because each checking pass still finished without an error, nothing warned anyone for about 20 hours.

## What already exists

- **The delivery checker** — reads each Codex transcript forward from where it last stopped, matches the exact message by a keyed fingerprint, and records "taken in" and "answered". When it sees something it does not understand, it marks the affected messages "unknown" on purpose, because guessing could lose a message. "Unknown" never causes a message to be re-sent.
- **The failure notice** — fires when a checking pass crashes several times in a row. It did not fire here because the passes never crashed.
- **The degradation feed** — the agent's standard place to report that something has fallen back to a worse path.

## What this adds

The checker now knows the two new line types and skips them. Neither carries anything a person or the model wrote, so the rule for "this message was taken in" does not change at all.

- When the checker does hit a line it cannot read, it now says which kind of line it was, counts how many transcripts are stuck, and sends one report to the degradation feed per new kind of line. A future harmless Codex change will show up the same day instead of hiding behind successful passes.
- A test replays a real Codex 0.172.0 turn (with all text removed) and checks the message is confirmed, and that an invented future line type raises exactly one named alarm.

## The safeguards

Anything genuinely unexpected still stops the checker and marks messages unknown, exactly as before; only these two known-harmless line types are skipped. The alarm only reports; it does not retry, re-send or change any message's state.

## What the reader needs to decide

Nothing about the code. One scheduling fact matters: the checker's file is one of the few files certified by a long live test of Codex delivery, so after this merges, publishing new Instar releases waits until that two-hour live test runs again on the fixed code. Running that test on the Studio is also the earliest moment this fix goes live there. Until then, the Studio can avoid the 15-minute waits by switching the newer Codex delivery path off at its next restart and back on later.
