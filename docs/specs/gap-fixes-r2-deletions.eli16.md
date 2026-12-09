# Removing switches and checks that guard nothing — plain overview

**What this is.** Over time Instar grew switches and checks that were meant to stop something bad. A review of each one on 8 December found seven that either do nothing at all or stop ordinary work without preventing any real harm (a machine going down for good, lost data, exposed private things or credentials, a wrong message to a person, or money spent). Two of them were doing harm themselves: one could send a person a low-level terminal question that only the agent should answer, and one, when switched on, sent job output to an outside service for no decision anyone used.

**What changes.**
1. Two settings that no code reads are removed (commitment custody transfer, and the "enforce" setting for parallel development, which behaved exactly like "shadow").
2. Three checks that could hold work now only report: the pull-request class-closure check always passes and still lists what it finds, the outbound reply review only watches (the separate check that holds credential leaks still blocks), and framework onboarding gets a warning instead of a refusal when its stall table is incomplete.
3. The prompt relay that sent terminal questions to a person is removed. Those questions are logged instead.
4. The job-completion audit is removed entirely, with its job, its route and its pages.

**What does not change.** The credential-leak block on outgoing messages. The watch-only output of the reply review that other tools read. Session worktree isolation. Any job file that declares the audit's old fields still loads.

**Why it is safe.** Each removed piece either did nothing or blocked without naming a harm it prevents. A revert brings every one of them back. Old settings left in a config file are simply ignored.

**What you need to decide.** Nothing. The Chief of Staff approved these deletions on 8 December.
