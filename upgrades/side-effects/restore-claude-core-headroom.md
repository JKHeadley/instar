# Restore headroom in the always-loaded instructions

## Summary

Tier 1. One runtime source file changes template prose only. Short lookup rows keep their question and first endpoint, with a pointer to the complete instructions in Lookup details. Existing full rows are reused. The broad-search paragraph is reduced to its actionable instruction.

## Decision points and authority

This changes neither executable decisions nor access, approval, or messaging policy. Lookup endpoints and their ownership remain the same. Short rows retain explicit reminders where an answer must be based on live evidence. Their full wording remains available in the standard reference file.

## Scope and interactions

New installs and existing-agent refreshes already render the same template through the layout. The reference section keeps its heading and destination. The renderer, migration rules, operator notes, 84,000-character cap, and 2,000-character headroom check retain their current behavior. Full-layout agents can see both the concise row and expanded detail in the same document.

## Verification and recovery

Run the existing headroom, layout, migration, and init lifecycle checks. Check the generated core with the exact agent-speed deadlines change as well. A normal source revert restores the prior template at the next render.

M5 Node 24.14.1: type-check and 48 focused layout, migration, and init tests passed. Canonical rendering left 3,163 characters free. Combining the repair with #4199 at 4ff24d97 left 2,347 characters free, and all 10 composed unit tests passed. The present main base passed the focused headroom test on this host before the repair.

The review correction makes the core browser-profile row direct the agent to the existing setup instructions before profile creation. The headroom and reference-layout unit suites passed again (40 tests).
