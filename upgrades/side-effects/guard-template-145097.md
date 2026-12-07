## Overview

Remove a line containing only `+` from both writers of the dangerous-command guard. Bash was treating it as a command and logging an error. The regression checks both generated templates. Existing agents receive the repaired hook on update.

## UX Impact

The command guard stops printing a spurious shell error. Its merge-check policy stays the same.

## Verification

Pipeline Strategy concurred on tree 982634be3baf30f6a2d5762e634d172ffca6cbf4. The focused guard file passed all 10 tests. Requested as a rank-1 main-line repair.

## Second-pass review

**Reviewer:** Pipeline Strategy (independent)
Concurred on the exact implementation tree listed above. Review 7fcab0d3-b520-4e4b-ad6e-4c6c4d450e54 records the findings. Handoff c6e9151b-e0c9-4bbb-a780-daf63056e149 binds them to that tree.

## Rollout and verification

The installer writes the corrected hook for new agents. The update migrator rewrites the existing hook for current agents at their next normal update. The regression checks the installer and migrator separately so a future edit to either writer reintroducing a standalone shell command is caught.
