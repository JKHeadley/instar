# Private conversations are no longer ended by a message that proves nothing about who can read

**What changed.** In a shared place (a group chat or channel), the agent keeps a short-lived proof that only its owner can read it, and while that proof holds, its sessions there may use the owner's private memory. Two things could drop that proof without any real sign of a new reader, ending every private session in the place: a message whose sender could not be identified (or that came from an agent) at a moment the reader count could not be read, and the expiry of a proof that had in fact already lapsed. Now an unknown reader count drops the proof only when a verified sender other than the owner wrote, and a proof that had already expired is not treated as a fresh change. When sessions are ended for this reason, the log now says why and what kind of sender triggered it.

**Why.** On 6 Dec 2026 a message with no identifiable sender ended every owner-only session on the Laptop (Chief 52876fac).

**What stays the same.** A reader count other than one, or a message from any verified sender other than the owner, still ends private sessions at once, as before.

## What to Tell Your User

Nothing. This only keeps the agent's own private sessions from being restarted without cause.
