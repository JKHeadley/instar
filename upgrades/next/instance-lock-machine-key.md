# A Mac whose network name changed can start its agent again after an unclean stop

**What changed.** An agent's server refuses to start while another copy of itself might be running, and it decides that from a small lock file naming the computer by its network name (hostname). A Mac's hostname can change when its network does. If the server stopped uncleanly and the name then changed, the lock looked like it belonged to a different computer, and the server refused to start, every time, until someone stepped in. The lock now also records the Mac's machine key (the same one the revival queue's lock uses since CMT-2813), so a lock carrying this Mac's key is recognised as its own whatever name it shows.

**Why.** A fleet agent whose hostname flipped after an unclean stop could not start its server again on its own (the earlier rename repair is off on fleet agents).

**What stays the same.** A copy that is still running is never displaced, and the normal restart hand-off works as before. A lock from another computer, or from a disk that cannot be confirmed as local, is still refused. On Linux, in virtual machines, or when the key cannot be read, the old hostname rules apply unchanged.

## What to Tell Your User

Nothing. This only affects how the agent's own server starts.
