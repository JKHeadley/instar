# Green pull request auto-merge for every agent — plain overview

**What it is.** Instar has a background watcher that merges an agent's own pull request once every
check on it has passed, so finished work does not wait for someone to press merge. It was designed and
approved in June, switched off for everyone, and switched on by hand only for Echo, the agent that
builds instar. In the 18 December maturation reading it had merged 186 pull requests, 84.2% of its
attempts succeeded, and it never once merged code at a different version from the one that passed.
Two outside model reviews recommended making it the default, provided it stops itself if that last
number ever rises above zero.

**What already exists.** The watcher, its manual emergency stop (which only the owner's dashboard PIN
can lift), the check that notices a merge at an unexpected version, and the June design's rule that a
narrower GitHub credential must exist before merging runs on any agent other than the development agent.

**What is new.** The switch now defaults to on. That alone merges nothing new. The June design allows
exactly one agent to merge until a narrower GitHub credential exists, and none does yet, so the code
now builds the watcher only for that one development agent (Echo), in a copy of the instar source
code, with its own GitHub account name set. Any other agent, including a second development agent,
gets no watcher, whatever its settings say. If a pull request ever merges at a version the watcher did not approve,
the watcher sets the same emergency stop a person can set, tries to take back every merge it had
queued, and does nothing more in that round; merging stays stopped on that machine until the
owner re-enables it. Three honest limits: the stop does not reach Echo's other machines, so one that takes
over merging would carry on (the manual stop has the same limit today, and the alert says so); a queued merge it fails to take back is named in its alert, because
GitHub may still complete it; and if the stop itself cannot be saved, merging stops only on that machine
until it restarts, and the alert asks the owner to set the stop by hand. In practice mode (dry run) it
only records what it would have done.

**Existing agents.** An agent that has never saved this setting gets the new default when it updates.
An agent whose settings already say "off" keeps "off": an old saved default and a deliberate "off" look
the same on disk, so the update never changes a saved value.

**A small fix that comes with it.** The safety-guard health page showed this watcher as "missing" even
where it runs fine. With the default on everywhere, that false alarm would have spread to every agent.
It now reports itself where it runs and is not expected where it has nothing to do.

**What a reader decides.** Nothing beyond the promotion both reviews recommended. To undo it, switch the
setting off for an agent (later updates keep that) or press the existing stop. Undoing the whole change
means setting the default back to off while keeping the one-agent rule: a plain revert would remove
that rule but leave "on" saved on agents, which could let another agent with a source copy start merging.
