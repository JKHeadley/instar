<!-- internal-only -->
<!-- bump: patch -->

## What Changed

The pooled Codex follow-up unit test now supplies a simulated timeout when reading the account home and checks that the follow-up is refused even if the default account has a matching transcript.

## Evidence

The timeout case in `tests/unit/codex-pooled-followup.test.ts` checks that the manager returns false and sends nothing to the terminal. This carries forward the distinct coverage from [PR #3977](https://github.com/JKHeadley/instar/pull/3977).
