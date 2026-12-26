# Lasting wishes take as many pages as they need

<!-- bump: patch -->

## What Changed

The second text after a compaction (the operator's lasting words) is no longer one page of 8,000 characters. It takes as many pages of at most 9,500 characters as it needs, up to six (`LASTING_TEXT_PAGES`). Each page is its own SessionStart hook entry (`lasting-words.mjs`, `lasting-words.mjs 2` … `6`), because Claude Code passes on at most 10,000 characters of one hook. A page names its place and the file of the next one; an unused page prints nothing. What does not fit on the last page is counted there, with the place to look.

New agents get the entries at setup, existing agents with the update (`migrateSettings`), once.

## What to Tell Your User

After a long conversation is condensed, I now have far more of your lasting wishes in front of me again, not only the newest ones. If some do not fit, or a long one has no short form, I am told how many and where to look.

## Summary of New Capabilities

None. The text appears by itself.

## Evidence

`tests/unit/standing-packet-hook.test.ts`: several pages show every decision once and newest first, each fits one hook, a small topic stays at one page, the rest beyond the last page is counted, a changed page is not shown, a full page in a script of three bytes per character is printed whole, and an agent that has only some pages gets the missing ones by the update.
