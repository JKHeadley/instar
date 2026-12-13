# When a merge needs another full check

The test machine can sometimes reuse a pull request’s passing result after it merges. A squash turns several commits into one. Some checks depend on the history behind that commit, so matching file contents alone cannot settle every case.

## Before booking the machine

The landing report now compares the proposed result with its base. If the merge changes an audit report or one of the files that controls the audit, the report names the affected inputs. Plan for a full check on the main branch. When several changes need that check, it can save time to group them near an already scheduled run.

If your local copy lacks the objects needed to compare the two versions, the report says so. You can still proceed. A merge conflict needs resolution before the report can compare the result.

## Related work

The verifier already checks these same six inputs before it reuses a result. The new warning gives the person booking the machine an earlier look at that decision. Matching inputs clear only this part of the check. The verifier still considers the final commit, test history and age of its last full run.
