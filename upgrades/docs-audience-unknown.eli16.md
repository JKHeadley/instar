# Documents refuse to guess who can read a conversation (plain-English overview)

## What this is

Instar can put documents into conversations. Some conversations are the owner's alone; others are shared with team members. Before an agent writes a private document into a conversation, or shows one, Instar asks the team record "is this conversation the owner's alone?"

Until now that question had only two answers, yes or no. When the team record could not be read (it was missing, damaged, half-synced from another machine, or its list of shared conversations could not be opened), two of those situations quietly answered "yes, owner-only". That is the unsafe direction: a private document could end up where team members read it.

## What changes

The answer now has three values: owner-only, shared, or unknown. Unknown is used whenever the team is in use but the record cannot prove the answer right now. Unknown is never treated as owner-only:

- An agent cannot create a document in an unknown conversation. It gets a clear refusal that says it cannot confirm who can read that conversation, and nothing is written.
- An agent, or a browser opened with only the dashboard PIN, sees only the title-free outline of a document whose conversation is unknown, until the record reads cleanly again.
- Moving a document into an unknown conversation is refused. Moving one into a private conversation is refused while its earlier homes are unknown, because a document that was ever shared must stay shared.
- A short lookup failure is not remembered as "this document was shared". When the record is readable again, everything is back exactly as it was.
- System pages that would have become documents fall back to a private page instead of failing.

## What stays the same

An agent that never set up a team is unaffected: every conversation is owner-only, as before. When the team record is healthy, owner-only and shared conversations behave exactly as today.

## What you need to decide

Nothing. This is a safety correction inside an approved project, reviewed by the Identity and Security session, which set the rules it follows.
