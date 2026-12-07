<!-- bump: patch -->

## What Changed

Background checks that run on Codex (the stop gate, the coherence reviewer, the tone gate, the topic and session sentinels) choose a Codex account for every call. They used to always choose the account whose weekly allowance resets soonest, so that allowance which would expire unused gets spent first. That stays. What is new: an account whose pace so far this week projects it to reach 95% of its allowance by its reset is now passed over while another account is not on that pace. That account's allowance was not going to expire unused, and the sessions that live on it need it. If every account is on that pace, nothing changes. Background checks that run on Claude follow the same rule when they choose among several Claude accounts. Each call that runs on a pool account (not the machine's own default login) is now also counted against that account, per hour, so how much of an account's use comes from background checks can be measured instead of inferred.

## What to Tell Your User

If you run several Codex accounts, background checks no longer pile onto the one account that resets soonest until it runs dry. They move to an account with room once that one is on track to run out early, so the sessions working on it keep going.

## Summary of New Capabilities

- Internal Codex calls skip an account on pace to reach its weekly limit before its reset (projected use of at least 95%), when another eligible account is not on that pace.
- `logs/internal-codex-account-calls.jsonl` under the state folder: one row per account per hour with calls, failures and average latency of internal Codex calls that ran on a pool account. An hour is written when the next call after it arrives, or when the server exits.

## Evidence

On 7 Dec 2026 at 09:53 PST, one Codex account was at 70% of its weekly allowance and rising about 2 points an hour, on course to run out around midnight with its reset two days away. Every background Codex call from one server, about 515 an hour, went to it, while two other accounts sat at 41% and 45%. On those live readings the new rule skips it (projected ~110%) and uses the 41% account (projected ~65%). Unit tests cover both sides of the 95% line, the too-early and no-reading cases, reset order among accounts not on pace, the all-on-pace fallback, the hourly tally and its sink, and the server wiring.
