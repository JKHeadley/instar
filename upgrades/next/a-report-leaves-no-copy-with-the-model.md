# A report that an AI reads leaves no copy in the files of that AI program

## What Changed

When an AI reads a feedback report, the program that runs it keeps no copy of the question. If the first engine fails, the report is not handed to another one. The note about a failed review holds no words of the answer or of the reports.

## What to Tell Your User

Nothing to announce. If somebody asks: a report that is taken back does not remain in the conversation files of the AI program that read it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change exactly 24 cases of the new tests fail: the record of a failed review holds words of the answer, a failed call is handed to another engine, and no engine is asked to leave no record. Claude Code and Codex were started for real with invented words, each with a call that worked and one that failed, and their folders were looked at afterwards. Without the switch Claude Code saved the question; with it neither program kept the words, and the databases of Codex do not hold them either. In a trial with the real router and a forced failure of Codex, Claude received the report once before the change and never after it.
