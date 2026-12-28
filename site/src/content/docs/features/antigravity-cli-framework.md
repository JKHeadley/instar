---
title: Antigravity CLI Framework
description: Run an Instar agent on Google's Antigravity CLI (agy) with a Google AI subscription, used the same way as Claude Code and Codex.
---

Antigravity is Google's coding tool, and `agy` is its command-line version. A Google AI plan includes
Antigravity use, and Google's terms allow the unmodified `agy` program to be run by another tool, as a
helper, or headless. Instar runs it as a full framework, alongside Claude Code, Codex CLI and Gemini CLI.

## What it covers

- **Conversations.** A topic can be set to `antigravity-cli`, and the agent talks through `agy` with
  the same permissions Claude Code and Codex sessions have. `AgyTopicSessions` keeps each topic in its
  own `agy` conversation: every spawn writes its own run log, and the next spawn reads the
  conversation id from it and resumes with `--conversation=<id>`, so a respawn does not lose the
  conversation.
- **Scheduled jobs.** A job can run on Antigravity.
- **Reviews.** The Gemini reviewer in spec reviews can run through Antigravity, read-only and in a home
  with no tools. A machine runs a safety check first and skips Antigravity for reviews if the check fails.
- **Accounts page.** A browser reads each account's usage page every 45 minutes, on one machine per
  account, and the Accounts page shows the numbers with their age. A number that cannot be read shows
  as unknown.
- **Running low.** Part of each allowance is kept back for the owner's own Antigravity use. Jobs and
  reviews move to another account with room or another engine the agent was given; a conversation first
  switches model group inside Antigravity. When everything is used up, the agent waits for the reset
  and says when it is.

## Two homes per account

Each account gets two sign-in folders on a machine, both signed in by Google's own tool: one with no
extra tools for read-only reviews, and one with Instar's usual tools for conversations and jobs. Instar
never reads or copies the sign-in token; each home signs in on its own. Moving a conversation to
another account's home copies only that conversation's file.

## How it differs from Claude Code and Codex

Only where Google's terms require it:

- It is never used for Instar's quick internal decisions (safety checks, message sorting, summaries).
  An agent whose only plan is Antigravity fills that gap with another engine it already has, then a
  free Gemini key the owner approves once, then simple built-in rules.
- Paid AI credits are guarded: an account holding credits is not used until a one-time check shows
  this version of `agy` leaves credits alone, and the balance is watched after that.
- It is used only for the owner's own work.

## For developers

`GET /subscription-pool/antigravity/quota` returns what is left per group of models. If a reading fails, the amount stays unknown. `POST /subscription-pool/antigravity/quota/read` asks for a new reading, and one that
is less than ten minutes old is used again. `POST /subscription-pool/antigravity/reserve` sets the share
kept back for you and needs a reason.

See also [Cross-Framework Portability](/features/portability/) and the
[Gemini CLI Framework](/features/gemini-cli-framework/).
