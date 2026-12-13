---
title: Merge watcher listing alerts
---
When the merge watcher cannot read the entire pull request list, check Attention for the page and pull request number, when known. Look for `tick-failed` in `logs/green-pr-automerge.jsonl`. A successful handoff of one pull request does not prove the list recovered. The watcher clears the alert after a complete read. A `list-alert-failed` entry means the watcher could not report or clear the condition.
