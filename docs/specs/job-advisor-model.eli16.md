# Per-job advisor model (plain-language overview)

Claude Code has a feature called the advisor. A cheaper model does the work, and when it gets stuck or reaches a hard judgment, it can ask a stronger model for advice. The stronger model reads the whole conversation so far and answers, then the cheaper model carries on. If that works well, a job gets close to the stronger model's judgment while paying mostly the cheaper model's price.

Instar runs scheduled jobs, and each job already picks its model and how hard it thinks. It could not turn the advisor on. The only other way was a setting for the whole machine, which would change every conversation, not just one job we want to test.

This change adds one optional line a job can carry, saying which model to use as its advisor: opus, sonnet, haiku or fable. When the job runs on Claude Code, instar passes that to Claude Code. When a job runs on another engine, for example when it falls back to Codex because Claude is out of quota, that engine has no advisor. So nothing is sent, and the job's run record says the advisor was not supported on that run. That way a measurement can tell runs with an advisor from runs without one.

Nothing changes for any job that does not set it, and conversations never use it. The first use is a one-week trial: the security review job moves from Opus alone to Sonnet with an Opus advisor, and its cost, number of steps, time and findings are compared with this week's Opus-only runs.

The thing to decide is only whether the trial is worth running. The change itself is small and fully undone by a revert. After a revert, a job that still carries the setting just runs without an advisor.
