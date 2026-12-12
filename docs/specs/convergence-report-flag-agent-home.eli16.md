# The convergence-report switch now actually reaches the commit check (plain overview)

There is a switch, `specReview.requireConvergenceReport`, that makes the instar commit check stricter. When it is on, a change driven by a spec can only be committed if the spec's convergence report file really exists.

The commit check looked for the switch only inside the git checkout. On machines where agents live in their own homes (`~/.instar/agents/<agent>/`), the config is not in the checkout, so the check never found it. Turning the switch on did nothing.

Now the check also reads each agent home, plus `$INSTAR_STATE_DIR` and `$INSTAR_AGENT_HOME` when they are set. If any of those configs turns the switch on, the stricter rule applies.

Nothing changes for anyone whose switch is off, which is the default. Nothing to set up.
