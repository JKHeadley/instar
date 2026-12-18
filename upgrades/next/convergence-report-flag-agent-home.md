# Upgrade Guide — vNEXT

<!-- bump: patch -->
<!-- internal-only -->

## What Changed

The repo's pre-commit hook now finds `specReview.requireConvergenceReport` in standalone agent homes (`~/.instar/agents/<agent>/.instar/config.json`), and in `$INSTAR_STATE_DIR` and `$INSTAR_AGENT_HOME`, as well as in the checkout paths it already read. Before this, on a machine whose agents live in their own homes, none of the four checkout paths existed and the switch could never take effect. The reading moved out of an inline `node -e` string into `scripts/lib/convergence-report-flag.cjs` so it can be tested. Any config that sets the switch to `true` turns the stricter rule on. The default stays off.

## Evidence

Measured on two machines: all four old candidate paths were absent while the live config sat under `~/.instar/agents/<agent>/.instar/config.json`. Nine new tests in `tests/unit/convergence-report-flag.test.ts` pass, covering an agent home with the switch on, all off, no config, several agents, a non-boolean value, the checkout paths, both env vars, and an unparseable file. On the real machine the new reader lists the agent config as an existing candidate and exits 1, because that config says false.
