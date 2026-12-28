---
title: Whether the last text of an autonomous run arrived
---
When an autonomous run ends, its stop hook sends one last text to the conversation and writes one line into `logs/autonomous-stop-text.jsonl`: `result` is `arrived`, `not-sent` or `uncertain`, `reason` names the rule or the status number, and the text itself is never in it. When somebody asks why a run ended without a word, read that file first. `uncertain` means it may have arrived: do not send it a second time.
