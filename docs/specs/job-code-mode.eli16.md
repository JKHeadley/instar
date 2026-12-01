# Per-job Code Mode (plain-language overview)

Claude Code has an experimental mode called Code Mode. Normally the model asks for one tool at a time, waits for the answer, and asks again, and every one of those round trips re-reads the whole conversation. In Code Mode the model writes one small script that does many of those steps at once, so there are fewer round trips. When we tested it on realistic coding tasks, it finished every task and cost about a quarter less. We also checked that our safety guards still see and block every action inside such a script, and they do.

The next step is a week of real work. We wanted to try it without asking the owner to change any of his own conversations, so the trial uses the agent's scheduled jobs. That is harder than it sounds, for three reasons:
- Code Mode only turns on if a special switch is set when the program starts.
- It only works in the interactive version of Claude Code, while jobs normally run in a one-shot mode.
- Each login asks a one-time "do you accept" question first, and a job cannot answer it.

This change adds one optional line a job can carry: Code Mode on or off. When it is on and the job runs on Claude Code, instar runs the job in the interactive mode. That is an existing path instar already uses for jobs. Instar answers the one-time question for that login in its settings file, the same way it already answers Claude Code's other first-run questions, and it sets the switch. If the interactive path is busy, the job runs the normal way. Either way, the job's run record says whether Code Mode was really on, and if not, why.

Nothing changes for jobs that do not carry the line, and conversations never use it. The trial then turns it on for one or two of the agent's own longer jobs for a week, and compares their cost with their earlier runs.
