# Archived Telegram messages give their space back

## What Changed

When a sent Telegram message is archived, the space its text took in the main file is used again for new messages. Before, that space stayed empty for as long as the message was on record, a year by default.

## What to Tell Your User

The file in which your agent keeps its sent Telegram messages grows much more slowly. A file that is already large stays as large as it is for now.

## Summary of New Capabilities

None. This is a correction.

## Evidence

17 reports of a growing message store since 29 November 2026. On one machine 138 of the 163 MB of the message table were empty. A new test archives 200 messages, writes 200 more and counts the pages of the file.
