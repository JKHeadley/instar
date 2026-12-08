<!-- bump: patch -->
## What Changed
Correction learning (the part of Instar that turns a correction the user keeps repeating into a lasting preference) had a promotion bar of four repeats that real repeats never reached: on Echo's lead machine 187 open records produced 0 preferences, and the largest real group was 3. A preference now also crosses when it was said at least 3 times, on at least 2 different days, in at least 2 different sessions and in at least 2 different conversations (topics). The four-repeat path is unchanged, infra-gap learnings are unchanged, and only repeats with the code-checked weight count, as before. The two new numbers can be tuned with `minSupportPreferenceSpread` (default: one below `minSupport`, so a raised `minSupport` raises it too) and `minDistinctTopicsPreferenceSpread` (default 2) under `monitoring.correctionLearning`.

## What to Tell Your User
When you correct me the same way three times, on different days and in different conversations, I now keep it as a standing preference instead of waiting for a fourth time that rarely comes. Nothing changes for corrections you only made once or twice, or only in one conversation.

## Summary of New Capabilities
A repeated preference stated in three separate conversations across at least two days becomes a learned preference.

## Evidence
Replay of the real Studio correction ledger (187 open records, cached meaning verdicts) through the analyzer: 0 crossed at the old bar; 1 crosses with this change ("keep high-priority work moving in an autonomous session using Codex accounts": 3 repeats, 2 days, 3 sessions, 3 topics). Unit tests cover both sides of each new prong (3 across 2 topics crosses; one topic, one day, or 2 repeats do not; low-weight repeats in other topics do not supply the spread; infra-gap records do not get the path).
