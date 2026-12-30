---
title: Safety Gates
description: Safety checks on external operations.
---

When your agent uses an MCP tool to act on an external service (email, calendar, GitHub and so on), a safety gate checks the operation before it runs.

## How It Works

The external operation gate is a PreToolUse hook that intercepts MCP tool calls. Reads pass straight through. For anything that writes, changes or deletes, it:

1. **Classifies risk** -- Scores the operation on what it does, whether it can be undone, and how many items it touches
2. **Checks your settings** -- Per-service permissions, your trust settings, and the agent's autonomy level
3. **Decides** -- Allow, refuse, ask you for approval, or suggest a safer alternative

The risk scoring is done by fixed rules, not by a language model.

## Risk Classification

| Factor | Low Risk | High Risk |
|--------|----------|-----------|
| Mutability | Read-only | Creates/modifies/deletes |
| Reversibility | Can be undone | Permanent |
| Scope | Single item | Bulk operation |

## Trust

Trust is set per service and per kind of operation (write, modify, delete), not globally:

- A new kind of action with no setting yet waits for your approval
- Services your agent already had when this machine first recorded its trust settings keep following the risk rules above, where an action that needs approval is refused
- You can tighten a setting at any time; widening one needs your own approval from your direct chat

Trust settings do not currently change on their own after successes or failures.

## Emergency Stop

Say "stop everything" and the MessageSentinel acts before normal routing processes the message. It ends the session for the conversation you sent it in, and that topic's queued restarts. It does not end every session.

## Automatic Installation

The safety gate hook is installed automatically for all MCP tool calls. No configuration needed.

## Related: Coherence Gate

Safety Gates protect against dangerous *actions*. The [Coherence Gate](/features/coherence-gate/) protects against dangerous *messages*. When you turn it on, it reviews outbound responses for tone issues, fabricated claims, information leakage, and value misalignment before the user sees them.

## Origin

Born from a real incident where an AI agent deleted a user's emails.
