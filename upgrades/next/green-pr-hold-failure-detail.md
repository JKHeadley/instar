<!-- bump: patch -->

## What Changed

When an agent puts a hold on one of its own pull requests so it is not merged automatically, the hold is a "[HOLD: …]" mark added to the title. If adding the mark failed, the agent was told only that it failed. Now it is also told which step failed (reading the title, understanding the reply, or changing the title) the command's exit code, and a short label of our own for GitHub's answer, for example "HTTP 401 (bad credentials)" or "GraphQL error (not mergeable)". No text from the command's output is ever repeated, so no credential it printed can reach the message. An unexpected error gives a fixed message too. A failed hold is still refused exactly as before; nothing is merged because of it.

## What to Tell Your User

Nothing to do. If a merge hold ever fails, I can now tell you why instead of only that it failed.

## Summary of New Capabilities

- A failed merge hold reports the failing step, the exit code and a fixed label for GitHub's status.

## Evidence

On 7 Dec 2026 the hold failed twice on the Studio, and a deliberate test on a draft pull request reproduced it, each time with only a generic message. New tests cover each failing step, the removal of credential-like text from the error, and that a failure is still refused.
