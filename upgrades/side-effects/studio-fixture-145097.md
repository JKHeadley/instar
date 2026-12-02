## Overview

Give the fake Codex version probes in the reviewer and feedback authority tests the same test-only budget as the capability tests. A slow fixture spawn previously looked like an unreadable version and selected the GPT-6.2 fallback.

## UX Impact

This makes the affected tests less sensitive to verifier load. The production probe deadline and model selection stay the same.

## Verification

Pipeline Strategy concurred on tree b6e4226933111e121a5940c14c4ba1544054ab78. Both focused files passed, 55 tests total. Requested as a rank-1 main-line repair.

## Second-pass review

**Reviewer:** Pipeline Strategy (independent)
Concurred on the exact implementation tree listed above. Handoff c6e9151b-e0c9-4bbb-a780-daf63056e149 binds the reader's results to that tree.
