# Throwaway agents keep their feedback to themselves

**What this is.** Instar can make short-lived test agents: ones created in a temporary folder, ones made with an expiry time, and test deploys kept under `.instar/test-deploys/`. They exist to try something out, then disappear. Instar already stops them from installing themselves to start on login, and from running scheduled jobs, because those could reach the real owner's accounts.

**What went wrong.** Nothing stopped them from sending feedback. Every agent sends its bug and error reports to the maintainers' central collection by default, and a throwaway is no exception. On 29 November a test agent made with a six-hour expiry sent an error report to the real collection two minutes after it started, before anyone turned its feedback off. Reports like that are about a test setup, not about real use, so they add noise to the queue the automatic pipeline works through and spend its effort.

**What changes.** When an agent's settings are loaded, the same throwaway check used for jobs now also decides feedback: if the agent is in a temporary folder, carries an expiry record, or sits under `.instar/test-deploys/`, its feedback forwarding is switched off. It still records its reports on its own machine, so nothing is lost for whoever is testing. A test that genuinely needs to send feedback can say so with `feedback.allowOnThrowawayAgent: true`.

**What stays the same.** Real agents are untouched: an agent in its normal home folder forwards exactly as before. A throwaway record marked "keep" is treated as a real agent, as it already is for jobs.

**One bookkeeping step.** Instar keeps a list of every file reachable from the code a release check certified, each marked as either certified or excluded with a reason. Because the settings code now uses the throwaway check, that check's file is added to the list as excluded: it plays no part in the message delivery the release check certifies.

**Decision needed.** None. A revert undoes it.
