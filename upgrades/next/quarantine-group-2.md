<!-- bump: patch -->
<!-- internal-only -->
## What Changed
Three unit test files that Local Verify kept setting aside as flaky now check the same things without depending on how fast a busy test machine runs:

- `tests/unit/telegram-origin/lease-freshness-lapse.test.ts`: the two checks that a lease refusal is retried in about 2 seconds now measure the retry time against the start and end of the send (or recovery pass) that made the refusal, not against a time stamp taken before the refusal or before slow setup work. The 2.5 second ceiling is unchanged, so the 30 second rung still fails the check.
- `tests/unit/slack-mrkdwn-wireup.test.ts`: the "never holds a send past the lookup timeout" case now holds the member lookup open until the send has finished, so the send can only finish through the 2.5 second timeout. The old 3.5 second wall-clock bound, which failed when the timer itself fired late on a loaded machine, is replaced by a loose 8 second ceiling.
- `tests/unit/release-install-retry.test.ts`: the shell that runs the release install step is given the shared load-scaled limit (scaled 5 seconds) instead of a fixed 5 seconds, and the check reports the kill signal if the shell is still stopped.

No product code changes.

## Why
Each file failed full verify runs on unrelated changes while passing alone: lease-freshness-lapse five times (24 Nov to 6 Dec, 3103 to 4163 ms against a 2500 ms bound), slack-mrkdwn-wireup four times (26 Nov to 7 Dec, 3558 to 4357 ms against 3500 ms), release-install-retry three times on 28 Nov (exit status null, the 5 second kill).

## What Stays the Same
Every behavior these tests prove is still proved: the 2 second lease step, the moved review-schedule row, the timeout that keeps a Slack send from waiting on the member lookup, and the three-attempt install retry with its waits.

## What to Tell Your User
Nothing needs telling. These are internal test fixes that stop wasted test runs.

## Summary of New Capabilities
No new capability.

## Evidence
Local Verify run logs on the Studio (failure-full events): cdcd25fafa9902b988e6986597c070b3.log, db53792a0756972c215afb082acb251c.log, 0b8e85c259734a59adfea4689cb6e07a.log, d44de98884b83efa5c6c0111edf9d77a.log, 3ae8feb9b8cc39f98c5a921d14fb920c.log (lease); d429d11bf51f36f43708d297f3c7d647.log, 12c5061bdab8a3c5f2e0b1b7550a8a12.log, b48aea381459131d519cc29f41fe6631.log, 84df0eab82907b6dca4bfa6d0906a2ee.log (Slack); 1460f1a7f78ee1a95a1516e6076477b8.log, 7fbd02ec6d092d8dcb1720e90c0fdf0c.log, 8175b1da485f69a469b459b2d325fa10.log (release install). Tests not run by the author; the coordinator owns the test slots.
