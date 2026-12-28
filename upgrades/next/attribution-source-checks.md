# Automatic source checks skip unmarked text

## What Changed

In record mode, automatic checks now look for a source mark or label before asking a model to examine a message, note or memory entry.

## What to Tell Your User

A reminder to call a friend can pass without a model call. If the surrounding conversation cites a source, the checker still sees it. You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Seven regression cases cover unmarked notes, sends, memory writes, agent messages, source labels, unusual or malformed marks, and the installed note hook. A source mark with unusual spacing or capitalization still goes to the checker. Both supported labels count. A note includes its surrounding block, and a send includes the recent conversation supplied to the checker.
