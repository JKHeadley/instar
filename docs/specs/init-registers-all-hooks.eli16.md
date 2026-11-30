# ELI16: new agents get every guard hook from day one

An agent's settings file lists small helper programs (hooks) that run before and after what it does: a gate that looks at its final answers, a check against the organization's "never" rules, a check that a software package is legitimate, and a few that keep records. When someone set up a brand-new agent, nine of these were left out of the settings, even though the update step adds them to every existing agent. So a new person's agent ran without them until its first update.

This change fixes that by giving setup and the update step one shared list of these hooks. Setup now writes the same lines the update step writes. Four of the nine also needed their program file copied onto the machine, because registering a hook whose file is missing makes an error appear on every action; setup now copies those files too, using the same content the update step uses.

The test from the earlier change that compares a fresh setup with an updated one now has an empty "known differences" list: it fails if any hook differs between the two. New small tests check each shared function: the stop-gate router goes first, hooks are never duplicated or reordered, and a person's own hooks are kept.

The risk is small. Existing agents already run all nine, so for them the update step adds nothing. The signal-only ones stay quiet until switched on. Undoing the change restores the old behaviour.
