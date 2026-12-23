# One repeated warning no longer hides the other faults

**What this is about.** An agent that runs on several computers can keep its list of conversations the same on all of them. To do that, one computer sends the others a signed confirmation. If another computer does not take it, the server writes a warning and tries again every few seconds.

**What went wrong.** The server keeps a list of recent faults with room for 100 entries. On 23 December the same warning was written 1212 times in 98 minutes. The list then held 99 entries of this one feature and reached back only 8 minutes. Any other fault was pushed out before somebody could read it.

**What already existed.** The same thing happened in November with a different warning of this feature. The repair then was a limit: write it once per cause in 15 minutes. It covered only that one warning.

**What is new.** The same limit now covers every warning of this feature. The first one is written at once. The same one again within 15 minutes is left out. A different cause, or a different computer named in the warning, is written at once.

**What stays the same.** The server still tries again just as often. The computer still counts as having a problem while the fault lasts, because its health check looks back 30 minutes and the warning comes back every 15.

**What it does not do.** It does not repair why the other computer does not take the confirmation. The list also no longer shows how often a warning came within 15 minutes.

**What there is to decide.** Nothing. Undoing the change brings back the old behaviour; nothing is saved.
