Harm. From December 15 UTC to the first read tonight, the Studio logged 817 merge refusals and 13 admissions. Two read-only refusals were reported at that point. Turns reported two more false matches later. The log cannot establish how many others were false matches.
Smallest change. Keep the event count and add a fixed reason and session only when the first parser row is a refusal. The command field stays empty.
Left out. No added logging after timed lookups, no decision changes, no retry of a refused operation and no change to #4951.

# Merge refusal review

## ELI10 Overview

The session can find the time and reason for a refusal without copying a private message into a log.

## Review iterations

1. On December 21 PT, No Security Stalls reviewed the first patch in e5338580. The author removed logging from lookup failures. Operations then identified a later parser refusal after a lookup and requested blank input in efd73062.
2. On December 21 PT, Operations verified both corrections on v4. Operations reviewed patch dbe65ef9 on both bases and closed the timing and disclosure findings in 7c74fe9a. This was source review. The author ran the fixture comparisons.

## Scope of review

The author compared the original and revised scripts on six cases per writer using a stub. All twelve pairs returned the same result and message. A separate 24-case comparison preserved decisions and messages and produced 17 detailed rows with empty command fields. The focused guard unit file passed all 396 tests. These checks do not establish how many historical refusals were mistaken.
