<!-- bump: patch -->

## What Changed

The hook that runs when a session starts or resumes asked the agent's own server for three things without identifying itself: the conversation's recent messages, a reset of the scope counters, and the capability list. The server answered each with a refusal, and the hook discarded the refusal without a word. So a new or resumed session began without the recent messages of its conversation and had no sign that anything was missing. The hook that runs after a context compaction asked for the capability list the same way. All four calls now identify themselves the way the neighbouring calls in the same hooks already do. When the recent messages still cannot be read, for example because the server is down or slow, both hooks now print one plain line saying so and naming what to read before replying.

## What to Tell Your User

Nothing to do. When one of my sessions starts or restarts, it now picks up the recent messages of its conversation again, and if it cannot, it is told so plainly and can go and read them before answering you.

## Summary of New Capabilities

- Session start loads the conversation's recent messages, resets the scope counters and loads the capability guide again.
- A session whose conversation history could not be loaded is told so in one line.

## Evidence

On the Studio on 9 December 2026 the server's request record showed the three session-start calls answered with a refusal within one millisecond each during one session start, and the same three paths answered with a refusal when asked with no identification. The installed hook files and the generator text both showed the calls without the identifying header, while the neighbouring calls in the same hook carried it. The change was fitted on a clean copy of main and on top of the stall fixes; the new unit test and the hooks themselves were not run on the Studio.
