# A running Codex session at its usage limit moves to an account with room

## What Changed

A conversation works in Codex when the account reaches its limit. The program refuses the next step. About ten minutes later the session starts again under another account of the agent, with its conversation and with the message that was refused.

## What to Tell Your User

If your agent works in Codex and its account reaches the usage limit, the session now starts again by itself under another Codex account that has room. It keeps the conversation. If no other account has room, it waits as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

When the account of a running session reaches its usage limit, the server moves the session to another account that has room. For Codex that never happened, because the server did not recognise the line that Codex shows. Seen on one day: three running conversations were refused for more than twenty minutes each while another Codex account had room. Thirteen cases with a screen kept from the real program: the line is seen, also when a narrow window wraps it and after a second refused message; it is not seen when it is quoted, when work follows, or when text stands in the input box; from the screen to the move with the real watchdog; no account with room; the room gone at the last moment; a session that cannot be moved is tried less and less often. Without the change exactly 7 of the 13 new cases fail; the six that must hold already today pass: answered since, working, a newer message without an answer yet, stopped by a person, text in the input box, the line only quoted. With the change all 13 pass. The other 72 test files near the change ran on Linux with the same program code; none failed and none was left out. Types of the whole program are green. Tried once with the real program on a throwaway agent with invented accounts: refused, moved by the server itself after eleven minutes, same conversation, a new turn started by itself, and the next message was answered. The model was a stand-in, so it is not shown that a real model finishes the interrupted task. The rule for protected sessions was read, not tried.
