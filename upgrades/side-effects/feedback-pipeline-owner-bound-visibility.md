# Side-effects review: design for owner-bound feedback pipeline work items (CMT-2350)

## Summary
Tier 1, documentation only: a design spec (`status: design`, `approved: false`) and its ELI16 overview. No runtime surface. It records the fix design the constitution check of 27 Nov ("An Instar Agent Always Serves a Team") asked for. It must exist before the feedback pipeline runs outside development agents.

## Questions
1. Over-block: none; nothing runs.
2. Under-block: none at runtime. The design itself names every read surface found on 2026-11-28, and the build must re-check that list against main.
3. Level of abstraction: one shared read check (`mayReadInitiative`) beside the existing per-person helpers, not a check per route.
4. Signal vs authority: the planned check is an access decision built on the verified owner record, not a brittle detector.
5. Interactions: none now. The plan leaves non-pipeline Initiatives unchanged.
6. External surfaces: none now.
7. Multi-machine posture: described in the spec. The records are machine-local by design, living on the canonical drain owner machine. The owner identity is machine-qualified (`{ machineId, userId }`). Pool reads are filtered by each answering peer and again by the asking machine.
8. Rollback cost: revert the commit.
