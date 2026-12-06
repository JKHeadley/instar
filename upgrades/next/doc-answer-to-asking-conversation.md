# A decision document's answer comes back to the conversation that asked

<!-- bump: patch -->

## What Changed

A document made with `POST /docs` and no `primary`, by an owner-reach session (the owner's own topics, the Chief of Staff, a project topic), now lives in that session's own conversation when that conversation is the owner's alone. Before this, it went to the owner's default conversation (Lifeline).

A decision's answer follows the document's conversation: the owner's answer message from the phone, and the one-line `[document decision]` notice to the session. So an ask made from a topic is now answered in that topic, not in Lifeline.

Unchanged:
- An explicit `primary` wins.
- A session in a shared conversation keeps the owner default, so a private document never lands where team members read.
- System sessions (scheduler, lifeline) and the bearer keep the owner default.
- Existing documents keep their conversation.

## What to Tell Your User

When I ask you to approve something on a document from one of our conversations, your answer now comes back to that same conversation. Before this, it could land in your general catch-all conversation instead, and the conversation that asked never heard it.

## Summary of New Capabilities

| Capability | How to Use |
|-----------|-----------|
| A decision document asked from a topic is answered in that topic | Automatic for documents made without naming a conversation; name `primary` to choose another |

## Evidence

On 2026-12-02 at 19:28 Pacific the owner approved document cc0922b3, which the Chief of Staff topic had asked about. The approval and the session notice landed in Lifeline topic 2. Integration tests in `tests/integration/documents-routes.test.ts` pin the new default, the shared-conversation fallback and the explicit-primary case.
