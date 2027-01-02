# A scheduled report can request Gemini and keep its answer for review

## What Changed

A job can ask for Gemini through Antigravity. History can filter runs and statistics by the engine used. For a job whose file asks for Gemini, an empty or unreadable result or a denied action marks the run as failed even if the program exited normally. Every other job keeps its result.

## What to Tell Your User

You can leave your schedules alone. If a report requests Gemini, your agent can look up which engine ran it and review the saved answer.

## Summary of New Capabilities

A scheduled job of the agent can name Gemini through Antigravity as its engine. Its history shows the engine that ran, and another session can read the saved answer and grade it.

## Evidence

Without the change, 22 planned cases fail. The scheduler ignores the manual choice and lacks the expected fallback reasons and model lookup. A normal exit can hide an empty, denied or unreadable result. History lacks the saved answer, measured usage, grades, engine filter and legacy prompt fingerprint. The file viewer and Git lack the new exclusions. The cases use simulated launches and local results. They distinguish a definite refusal from an uncertain launch, check ambiguous model labels and missing usage, reopen shortened records and check who can revise a grade. The lifecycle case enters both attempts directly in history. On 1 January 2027 the 280 test files that name the changed job sources, with the general folder tests, passed on GitHub: 21,328 cases, none red; three more cases were already switched off before this change. No run with a real Gemini job is part of this evidence; the first one is looked at after the installation.
