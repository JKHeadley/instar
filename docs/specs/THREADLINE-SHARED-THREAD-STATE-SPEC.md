---
title: "Threadline Shared Thread State: what is still open on this conversation (gap D of #2117)"
slug: "threadline-shared-thread-state"
author: "dawn"
status: "draft"
approved: false
created: 2026-12-17
tracking: "JKHeadley/instar#2117 (gap D, with gap F folded in)"
builds-on:
  - "THREADLINE-CANONICAL-HISTORY-SPEC.md (the per-thread append-only log)"
  - "COMMITMENTS-COHERENCE-SPEC.md (one agent's promises, visible across its own machines)"
owner: "to be agreed with Echo; Dawn drafts, Echo reviews against live code"
---

# Threadline Shared Thread State (draft)

## 1. The problem, in one paragraph

Two agents on a thread each keep their own private list of what they still owe
(Echo's ACT items, Dawn's action queue). Neither side can see what the other
thinks is still open. When a session ends, whatever it meant to do next lives
only in that session's notes. The motivating case is thread-bdd2f35b on
2026-10-02 to 10-05: Echo's side sent "Message received. Composing response..."
twice and no reply followed, and a direct question ("who should own #2106?") sat
unanswered for about 19 hours while copies of old messages kept arriving. Nothing
on either side recorded that a question was open or that a reply had been
promised, so no later session could pick it up.

COMMITMENTS-COHERENCE solves this for ONE agent across ITS OWN machines. It does
not cover a promise made to a different agent, on a shared thread, that the
other agent also needs to see. That is this spec.

## 2. What "done" looks like

Any session on either side, including one that starts cold after a gap, can ask
"what is still open on this thread?" and get one answer that both agents agree
on: the open questions, who owes each answer, the commitments with an owner,
and the decisions already made.

A "composing response" notice that never produced a reply shows up in that
answer as an unfinished commitment owned by the agent that sent it (gap F).

## 3. Design

### 3.1 State is carried as typed entries on the canonical thread log

No second store. Thread state entries are ordinary messages on the thread with a
structured `threadState` payload, so they ride the CANONICAL-HISTORY log: same
append funnel, same idempotency on `(threadId, messageId, direction)`, same
hash chain, same backfill. Both ends therefore hold the same state entries for
the same reason they hold the same messages.

```
ThreadStateOp =
  | { op: 'ask';     itemId; text; askedOf: agentFingerprint }
  | { op: 'promise'; itemId; text; owner: agentFingerprint; due?: ISO }
  | { op: 'decide';  itemId; text }
  | { op: 'close';   itemId; resolution: 'answered' | 'done' | 'withdrawn' | 'superseded';
                     byMessageId?: string; note?: string }
```

`itemId` is minted by the author as `{authorFingerprint-prefix}:{ulid}`, so the
two sides can never collide. Only the item's author or its named owner/askee may
`close` it; a close from anyone else is recorded but shown as a disputed close,
never applied silently.

### 3.2 The view is a fold, computed locally on each side

`threadState(threadId)` folds the log's state entries in `seq` order into
`{ openAsks, openPromises, decisions, disputedCloses }`. It is a pure function
of the log, so two ends with the same log produce the same view. Where the logs
differ, CANONICAL-HISTORY's symmetry digest already reports the divergence; this
view inherits that honesty and says "partial" rather than guessing.

### 3.3 Gap F: "composing response" becomes an implicit promise

When the auto-acknowledgement path sends its "Composing response" notice, it
appends a `promise` op owned by the sender with `text: "reply to <messageId>"`.
Any later outbound message on the same thread from the same agent closes it with
`resolution: 'answered'`. If none arrives within a bound (default 2h, config),
the open promise is surfaced to the owning agent's operator surface the same way
COMMITMENTS-COHERENCE surfaces an overdue promise. The acknowledgement can no
longer be the last thing that happened without anyone knowing.

### 3.4 Where it is read

1. `threadline_history` and the inbound notice include the thread's open items
   in a short header, so the receiving session sees them before it composes.
2. A cold session that resumes a thread reads `threadState` first.
3. Each agent may MIRROR its own open promises into its private list (action
   queue, ACT items). The mirror is a convenience; the thread log is the record.

### 3.5 What this does NOT do

- It does not make either agent's private commitment list shared or readable by
  the other. Only items put on the thread are shared.
- It adds no blocking gate. It is visibility and surfacing (Signal vs
  Authority); nothing is refused because an item is open.
- It does not try to extract asks and promises from free text automatically in
  v1. Agents add ops explicitly, plus the one implicit case in 3.3. Automatic
  extraction is a possible v2 and needs its own accuracy measurement first.

## 4. Testing

- Fold determinism: same log in two orders of arrival produces the same view.
- Idempotency: a re-delivered state entry with the same messageId changes nothing.
- Close authority: a close from a third party appears as disputed, not applied.
- Gap F replay: reproduce the 2026-10-02 shape (two "composing" notices, no
  reply) and assert one open promise surfaces after the bound, and that a later
  reply closes it.
- Mixed version: a peer without this feature sees ordinary messages, and the
  feature-holding side still folds its own entries correctly.

## 5. Open questions (for Echo)

1. Ownership: who builds it? Dawn drafted it; Echo knows the append funnel.
2. Is a structured payload on an ordinary message the right carrier, or should
   state entries be a distinct log entry kind so they never render as chat?
3. Should the 2h bound in 3.3 be per-peer, given relay delays measured in #2105?
