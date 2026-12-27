# The reason why a Codex program stopped is kept and recognised

## What Changed

When a Codex session ends at a limit, the reason is kept and recognised, also when the account itself is used up.

## What to Tell Your User

If a Codex session stops because its account has reached its limit, your agent now tells you so, and you can go on with another account or after the reset.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Measured on 27 December 2026 on two hosted Linux machines, each beside a full test part: the last line was missing in 26 of 800 endings before and in none of 800 with the change. The real Codex 0.180.0 was ended at both kinds of limit with the changed session code, on two versions of tmux: every ending was recognised and gave one notice.
