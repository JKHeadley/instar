# A scheduled report can request Gemini and keep its answer for review

A report can now ask for Gemini by name. For the first trial, choose a report that reads only specified files the agent controls. It must already allow all tools. Keep any existing tool restrictions in place.

If Antigravity is disabled or the report limits its tools, the scheduler keeps the usual engine. If the launcher reports a missing program path, a missing sign-in or exhausted capacity before starting, the scheduler tries the usual engine and model once. If the first launch may have started, this fallback stops there.

History shows what the job requested and which engine took the run. When available, it also shows the model label from the log and the reported token count. The label describes the selection. It cannot prove which model answered.

A reviewer can read the saved answer on the computer that ran the job. The same reviewer can revise a grade with a reason. History shows the latest grade and a separate local file keeps earlier judgments.

To undo the change, revert it.
