# Realistic deadlines for Instar agents

When an agent says it will send something tomorrow, the time should come from what has to happen before it can deliver. If an agent can look up some notes, read them, and send them in a few minutes, it should do that work now. If it has to wait for a long test, an answer from a person, or an outside system, it should say what it is waiting for and give a time for the next check.

An agent should look up the relevant conversation and inspect the tools it has before guessing how long the work will take. If it later discovers that work it scheduled for tomorrow took only minutes, it should record the old estimate and the actual time in its work record, explain what it misjudged, and update the person when the difference matters to them.

This change adds the guidance to the instructions the agent loads for every conversation. The fresh-install template and the updater use the same text. Claude Code, Codex and Gemini agents receive it, including agents that never installed Claude Code. The constitution article is a separate proposal for Justin to approve.
