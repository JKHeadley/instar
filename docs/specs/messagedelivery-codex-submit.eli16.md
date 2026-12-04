# Agent Messages Into Codex Sessions Submit — Plain-English Overview

> The one-line version: when one agent sends a message into another agent's Codex session, Instar now types it the way Codex needs (wait a bit longer, press Enter twice, and remember it in case it still sticks), so the message is actually sent instead of sitting in the input box.

## The problem in one breath

Agents can message each other's running sessions. The server types the message into the target's terminal and presses Enter once. Codex, one of the two engines a session can run on, ignores an Enter that arrives before it has finished taking in the typed text, so those messages often sat in the Codex input box, typed but never sent, until a person or a watcher pressed Enter.

## What already exists

- **The session manager's own typing path** — the part of Instar that runs sessions already knows about this Codex quirk. When it types a message into a Codex session it waits 1.5 seconds after a pasted message instead of half a second, presses Enter twice (the second press does nothing if the first worked), and writes down a short "this message might be stuck" note.
- **The stuck-input watcher** — a background check that reads that note and, if the message is still visible unsent in the input box once Codex is idle, presses Enter for it.
- **The agent-message delivery path** — a separate piece the server set up at start-up. It had its own copy of the typing code: type the text, press Enter once, for every engine. It never used the session manager's Codex handling, so neither the longer wait, the second Enter, nor the stuck note applied to agent messages.

## What this adds

The agent-message delivery path now asks which engine the target session runs. For a Codex session it hands the message to the session manager's existing typing path, so agent messages get the same wait, double Enter and stuck-message note as every other message Instar types into Codex. For a Claude Code session, or a session whose engine cannot be read, it types exactly the same keystrokes as before: the text, then one Enter.

## The new pieces

- **One small typing module** — the delivery path's typing code moved out of the very large server start-up file into its own small file, unchanged except for the Codex branch, so tests can drive it directly. No new decision logic, setting or stored state is added.

## The safeguards

**Confined sessions stay untouched.** A session that only accepts input from its own start-up driver is still refused before anything is read or typed.

**Hostile control characters stay neutralised.** Text from another agent is still cleaned of carriage returns, erase-line keys and escape sequences before it is typed, on both branches.

**Claude Code behaviour does not move.** Tests record every terminal command and check a Claude Code session receives exactly the old sequence with one Enter.

## What ships when

One small pull request: the moved typing code with the Codex branch, its tests, and updates to two existing tests that pointed at the old location.

## What you actually need to decide

Nothing new: this is a narrow bug fix already approved; the question for the reviewer is only whether Codex agent messages should use the same typing path as every other Codex message (yes).
