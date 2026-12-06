# Documents refuse to guess who can read a conversation

<!-- bump: patch -->

## What Changed

Instar Documents now carries three answers for who can read a conversation: owner-only, shared, or unknown. Unknown means the team is in use on this agent but the team record cannot prove the answer right now: the team log is missing or unreadable, it has gaps, it is being re-checked from another machine, or its list of confined conversations cannot be read.

Before this, two of those cases quietly counted as owner-only (no team log while the team was on, and an unreadable confined list). An owner-reach session could then have put a document, or read one, in a conversation team members can see.

Now:
- `POST /docs` from an owner-reach session or the bearer into an unknown conversation answers `409 audience-unknown` and writes nothing.
- An owner-reach caller or a PIN session sees only the metadata of a document whose conversation is unknown, until the answer is readable again.
- Moving a document into an unknown conversation is refused first. Moving it into an owner-only conversation is refused while any earlier home of the document is unknown, because that uncertainty could change the "once shared, stays shared" rule.
- A passing lookup failure is never recorded as sharing history: once the team record reads cleanly, the document is exactly as private as before.
- A system page (a triage list, a job report) whose owner conversation is unknown falls back to a private page instead of failing.

Unchanged: on an agent that never used a team, every conversation is owner-only as before, and the normal owner-only and shared outcomes are the same.

## What to Tell Your User

Nothing changes for you in normal use. If I ever cannot confirm who can read one of our conversations (for example while your team list is syncing between machines), I will not put a private document there or show its contents until I can confirm it again.

## Summary of New Capabilities

| Capability | How to Use |
|-----------|-----------|
| Documents refuse an unreadable audience instead of treating it as private | Automatic; `POST /docs` answers `409 audience-unknown` with a plain sentence |

## Evidence

Identity's review of the decision-answer change (pull request 4248) found the fail-open: with the team on and the team log not open, the documents wiring returned owner-only, and an unreadable confined list did the same. Unit, HTTP and server-wired tests now cover create, read, move and system pages with an unknown audience.
