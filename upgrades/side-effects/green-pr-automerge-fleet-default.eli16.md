# Green pull request auto-merge goes on by default — plain overview

**Change class:** capability — ladder: entry: monitoring.greenPrAutoMerge

**What it is.** Instar has a background watcher that merges an agent's own pull request once every
check on it has passed, so a finished change does not sit waiting for someone to press merge. Until
now it was switched off for every agent and switched on by hand only for Echo, the agent that builds
instar. In the maturation reading of 18 December it had merged 186 pull requests, 84.2% of its attempts succeeded,
and it never once merged code at a different version than the one that passed. Both outside model reviews
said: make it the default, and make it stop itself if that last number ever goes above zero.

**What changes.** The switch now defaults to on for every agent. That alone merges nothing new: the
watcher only works for the one development agent (Echo), in a copy of the instar source code, with its own GitHub
account name set. Ordinary agents meet none of these, so for them nothing happens and nothing is
logged as an error. An existing agent that has never saved this setting gets the new default when it updates. An agent
whose settings already say "off" keeps "off": an old saved default and an owner's deliberate "off"
look exactly the same on disk, so the update never changes a saved value, even if an account name is
added later.

**The new safety stop.** If a pull request ever merges at a version the watcher did not approve, the
watcher now sets the same emergency stop a person can set by hand, tries to take back every merge it had
queued, and does nothing more in that round. Merging stays stopped on that machine until the owner re-enables it with the dashboard PIN.
The stop does not reach Echo's other machines, so one that takes over merging would carry on; the alert says so. If the stop cannot be
saved to disk, merging stops only until that machine's server restarts, and the alert says that too.

**A small fix that came with it.** The health page that lists every safety guard showed this watcher
as "missing" even on Echo, where it runs fine, because it never reported in. Turning it on everywhere
would have put that false alarm on every agent. It now reports its own activity where it runs, and is
not expected to report where it has nothing to do.

**What stays the same.** The merge tool and its checks, the rule that the reviewed version is the one
merged, the publisher and review rules, the lease between machines, and the manual stop are untouched.
The approved design says a narrower GitHub credential (a scoped GitHub App) must exist before merging
runs on any agent other than the development agent. It does not exist yet, so that rule is now written
into the code: only that one development agent can run the watcher, whatever any other agent's settings say.

**What a reader decides.** Nothing beyond the promotion both reviews already recommended. To undo it,
switch the setting off for an agent, or press the existing stop.
