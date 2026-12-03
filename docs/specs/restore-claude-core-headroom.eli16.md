# Restore room in the agent’s core instructions

Every session reads the core of its agent instructions at startup. A fixed limit keeps that part small. A separate test checks that there is room for at least 2,000 more characters, so an ordinary instruction addition can still ship when several changes land together.

Several unrelated pull requests hit that check because shared instruction text had grown. This repair shortens a set of lookup entries to their question and first action. Their full instructions remain in the existing Lookup details reference, which the agent opens when it needs the rest of the procedure. The agent still sees the same lookup routes and the most important timing and attribution reminders in its core.

Both new installs and updates use the same template layout. The existing headroom and layout tests check that the shorter rows still point to their full text and that the detailed section stays out of the core. The size limit and headroom requirement keep their current values.

For a dedicated browser profile, the short instruction sends the agent to the setup procedure before it creates anything.
