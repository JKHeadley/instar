<!-- bump: patch -->
## What Changed
The resume queue (which brings back a session that was stopped while it still had work) now decides whether a topic belongs to this project by comparing folders properly. Before, it compared folder paths as text, so a session working in a similarly named neighbouring folder (for example `/x/echo-2` for a topic bound to `/x/echo`) could pass and be resumed for the wrong project. Its "stay inside the agent's home" guard for the resume folder had the same weakness. Both now use one shared check that compares path components, so the folder itself and folders nested inside it pass, and a neighbour, a parent, another tree or a `..` escape does not. The project check also now looks at the folder the session will actually start in, which can be a recorded worktree rather than the recorded working folder, so a worktree override can never skip it.

## What to Tell Your User
A safety check that decides which project a resumed conversation belongs to was comparing folder names too loosely. It now compares them properly, so a conversation can only be resumed in its own project. You do not need to do anything.

## Summary of New Capabilities
No new capability. An existing guard is now strict.

## Evidence
Found while fixing the same comparison in Orders Come Back (#4325), and assigned by the Chief of Staff (d9241582). The resume queue's two checks in `src/commands/server.ts` (`topicBindingMatches` and `resolveCwd`) used `startsWith` on paths, and the drainer checked the recorded working folder while the respawn started in `worktreePath ?? cwd`. Unit tests cover sibling, nested, parent, `..` and worktree cases through the real drainer, and production-wiring checks pin both sites and the respawn folder; the new tests fail on the old code and pass with the fix.
