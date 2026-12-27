# A moved conversation keeps its engine

## What Changed

Before: a Codex conversation interrupted by a move started as Claude on the new machine, and with the old machine down every moved Codex conversation did. After: the new machine has the setting before it starts the session, from the old machine or from its own copy. Without either it starts with the default engine and says so.

## What to Tell Your User

When a conversation moves to another machine, it goes on with the engine and model you chose, also when the machine it came from is switched off.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 2026-12-27 a Codex conversation was moved to another machine in the middle of a step. There it started as Claude and stood for about two minutes with the wrong engine, until it was closed by hand. The engine setting is kept only on the machine where it was made. The restart of an interrupted conversation never asked for it, and the other ways asked but did not wait for the answer. The same day the standby machine knew the setting of only one Codex conversation of the main machine. If the main machine had failed, all the others would have come up there as Claude. New cases: four in tests/unit/TopicProfileTransferCarrier.test.ts (moved while the old machine lives, old machine silent, old machine gone, a copy never replaces a newer setting) and one in tests/e2e/interrupted-move-resume-alive.test.ts (interrupted and moved). On the code before this change exactly these 5 cases fail: the end-to-end case on its assertion, the four unit cases because the two new functions do not exist there. With the change, joined with main of 2026-12-27, all pass: the changed test files and the older tests around them 141 of 141, the ratchets with silent fallbacks and fixed waits 77 of 77, and 139 test files that read the changed code 2179 of 2182. The 3 others did not run: they need a speech program that is not installed on that machine and have nothing to do with this change. Types of the whole program are green, and all 58 lint steps passed. The unit cases use the real store with a stand-in for the other machine. The end-to-end case reads the start code of the server and checks the order of the steps; it does not move a conversation between two real machines.
