# Scope reminder without the Stop block: in plain English

> The one-line version: the "re-read your plan" reminder stops refusing a session's attempt to stop, and instead appears in the session's context right after the edit that triggered it.

## The problem in one breath

Instar nudges a coding session to re-check its plan after about 20 edits without reading a design document. Today it does this by refusing the session's next attempt to stop and handing back the reminder. But an edit count is only a guess that a session might be drifting, and Instar's rule is that a guess may inform a session, never block it. A wrong guess costs a forced extra turn, sometimes in the middle of a commit or a reply to the owner.

## What changes

- **The reminder moves.** The small script that counts edits now adds the reminder to the session's context right after a counted edit, when the count is high enough and no reminder was given in the last 30 minutes. The session reads it and decides for itself.
- **Stopping is never refused.** The stop check stays installed but does nothing, on both Claude and Codex. Keeping it installed means nothing has to be re-approved on Codex, and rolling back needs no settings changes.
- **Clearer wording.** The reminder calls the number "implementation depth". It drops the old "you've dismissed N checkpoints" line, and it shows when a file name or the job line had to be cut or was unavailable.
- **Housekeeping.**
  - New agents get both scripts from the start.
  - Updates make sure the counting script is registered, and fix its timeout. The old setting meant about 83 minutes, and the new one is 5 seconds.
  - Updates replace the scripts safely, so a failed update leaves the old pair intact.

## The safeguards

- **No reminder storms.** A reminder is written down before it is shown, so a failure can't cause one on every edit. A reset of the count, or a plan read happening at the same moment, cancels a pending reminder.
- **The worst case is a late reminder, or one repeated paragraph.** It is never a block.
- **If the reminder fails to show up in real use, it gets fixed forward.** The block never comes back.

## What ships when

One small pull request after the per-session counter (PR 4136), opened by Thursday 3 December. Before it merges, a live check on a throwaway test agent must show the reminder actually appearing in a real session.

## What you actually need to decide

Nothing. This is within the Chief of Staff's assignment.

## Tracked carriers

> **CMT-2452** — "Codex scope-coherence counter: capture real Codex hook payloads, handle cmd/command tool names, treat a shell read of a design-document path as a plan read. Until then the Codex checkpoint stays registered but inert (docs/specs/scope-coherence-per-session.md item 4). Owner Project Alignment; review 6 Dec 2026."

