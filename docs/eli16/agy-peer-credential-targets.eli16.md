# Antigravity's requests to your other machines — Plain-English Overview

> The one-line version: when Antigravity asks your other machines for information, it now sends the agent's access token only to addresses Instar already trusts, and never follows a redirect.

## The problem in one breath

When Antigravity on one of your machines asks your other machines for things like their usage readings, it proves who it is with the agent's access token.

If it could not find a machine through the secure connection between them, it fell back to a stored address. It did not check that address the way the rest of Instar does.

## What already exists

- **The secure connection between your machines.** It is the normal way your machines find each other, and it is unchanged.
- **Instar's trusted-address check.** Other parts of Instar already use it before sending a token to another machine. It accepts addresses on your own network and Instar's own tunnels, plus any you have added yourself.

## What this adds

Antigravity now uses that same trusted-address check whenever it falls back to a stored address. Its token-bearing requests also refuse to be redirected somewhere else.

When an address is refused, Instar writes one short warning naming the machine, so the refusal is visible instead of silent. If that machine needed to confirm a paid Antigravity run, the run waits instead of going ahead unconfirmed. The same happens if Instar cannot read the list of your machines at all.

## The safeguards

Tests check that each of these requests goes only to trusted addresses, that a redirect is never followed (using real local connections, not just stand-ins), and that a refused machine makes a paid run wait.

Nothing changes in how it works for you.
