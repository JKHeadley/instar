# Instar reserves reply capacity and retries vetoed cleanup less often

## What Changed

Instar reserves room for reply checks when background work fills the host. The overall default ceiling is still eight places. Either kind can use up to six places, so a seventh simultaneous reply check can wait until the configured timeout even when a place is free. The remaining places protect background safety work. No such wait was observed in the review.

After a cleanup is vetoed, the agent waits before checking again for the same reason. A changed reason can be considered sooner. Repeated vetoes are recorded in agent health. Owners who picked different settings keep them. These defaults do not require an owner to change settings. The reservation can be set to zero. Reverting the change and restoring the former settings or absence of settings restores the earlier behavior.

## What to Tell Your User

No action is needed.

## Summary of New Capabilities

Agents reserve room for reply checks and wait before retrying cleanup after the same veto. Either default can be switched off.
