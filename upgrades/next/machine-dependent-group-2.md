<!-- bump: patch -->
## What Changed
The agent self-knowledge tree test (tests/unit/RealAgentTrees.test.ts) no longer reads three real agent folders by absolute path under one person's home directory. It builds three agents laid out the same way (an .instar folder holding AGENT.md, config.json with a messaging list, MEMORY.md, and soul.md for one of them) in a temporary folder, and runs the same checks against them on every machine.

## Why
The old test ran only on the one machine that held those folders and was skipped on every other machine, so its checks (five layers, a core identity node, a sane node count, valid node fields, one state node per enabled messaging platform, no duplicate node ids, the budget model) proved nothing on the machines that run the shared verification. Its result also depended on whatever those live agent folders held that day.

## What Stays the Same
No product code changes. Every assertion in the test is unchanged; only where its agent folders come from changes. The fixture also keeps a disabled messaging entry, so the platform filter is still exercised.

## What to Tell Your User
Nothing needs telling. One test that used to run on only one computer now runs everywhere, so it can catch a problem no matter which machine checks a change.

## Summary of New Capabilities
No new capability.

## Evidence
Before: both test cases per agent were marked skipped wherever the three absolute folders were missing, which is every verification machine. After: the six cases run against temporary fixture agents. Not run by the author per coordinator direction.
