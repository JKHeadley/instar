# Resume queue: compare project folders properly

When an agent session is stopped while it still has work (for example because the machine was busy), the resume queue brings it back later. Before it does, it checks that the conversation belongs to this agent's project, by comparing the session's folder with the folder the conversation is bound to.

That comparison looked at folder paths as plain text: "does this path start with that one". Text is not the same as folders. The path `/x/echo-2` starts with the text `/x/echo`, but it is a different folder next door, not inside it. So a session in a similarly named neighbouring project could pass the check. A second check, which keeps the resumed session's folder inside the agent's home or project, had the same weakness.

There was also a gap in which folder was checked. The queue checked the folder recorded when the session stopped, but when restarting it used a recorded worktree folder if there was one. So the folder actually used was never the one checked. Nothing records such a worktree today, but the next feature that does would have slipped past the check.

What changes: one small shared function now decides "is this folder the same as, or inside, that one" by comparing folder by folder. The project check and the home check both use it, and the project check now looks at exactly the folder the session will start in. The Orders feature uses the same function.

What stays the same: sessions in their own project, or in folders nested inside it (such as worktrees under the agent's home), resume exactly as before. Anything that now fails the check is simply not resumed, and the queue records why. If this turned out wrong, reverting the change restores the old checks.
