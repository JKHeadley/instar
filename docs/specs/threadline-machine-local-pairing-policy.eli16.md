# Threadline machine-local pairing policy, in plain words

**What this is.** Echo runs on several computers at once. Threadline is how Echo talks privately
to other agents. When two agents pair, the computer that made the pairing remembers the other
agent's keys (a "pin") and always encrypts to them. Sharing those pins between Echo's own
computers is switched off for now. So a computer that never made the pairing has no pin. If it
starts pairing on its own, or takes over Echo's connection to the relay, the other agent gets a
weaker rule there.

**What already exists.** Pairing can be switched off in settings, and is off on the Mac mini.
But anything on that computer holding Echo's access key can switch it back on: through the "turn
pairing on" route, a settings edit over the API, or a tool that writes settings directly. The
relay connection also moves automatically to whichever computer is currently in charge. So "off"
today is a preference, not a lock.

**What is new.** A small rule file and an "enrolled" marker, kept in the folder that belongs to
that one computer and never copied to the others. Only someone at the computer itself can create
them. No web route, tool or setting can write or remove them. On an enrolled computer:

- The "turn pairing on" route is refused, and so is any settings edit that would turn pairing
  or the relay on. Turning them off is still allowed.
- Making, approving or finishing an invite, or raising a peer's trust, is refused wherever the
  request comes from: a web route, a tool, or another agent's message. Making trust stricter,
  such as revoking a peer, is always still allowed.
- The computer never opens the relay connection: not at start-up, not when it becomes the
  computer in charge, not on an automatic reconnect, and not from the separate listening
  process. That process simply waits instead of connecting. Everything else that follows "in
  charge" (Telegram, scheduled jobs) keeps working.
- Anyone with the access key can read the current setting through a read-only page.

**Safeguards.**

- A damaged, unreadable or swapped file means "refuse everything". A broken lock stays locked.
- The server keeps its own record, outside that folder, that the computer is enrolled. If the
  marker disappears, the computer stays locked, across restarts, until someone deliberately
  unenrolls it.
- Unenrolling needs a separate "unenroll" file that names the exact enrollment number. The
  marker must be removed first. The server writes down the unenrollment before it unlocks.
- An old marker or an old unenroll file can't be replayed.
- A locked computer also refuses to remove a peer's keys on their own, because that would
  quietly weaken encryption. Removing the peer completely is still allowed.
- On a locked computer the listening process is removed. Updates to newer versions still
  arrive, so security fixes keep flowing. What is refused is installing any version that
  doesn't carry the lock, by any route, including test builds and roll-backs. If the
  installed version goes missing, the system falls back to the previous version only when that
  version also carries the lock. Otherwise Echo's server on that computer stays stopped and
  Identity is alerted at once. A small helper that keeps messages flowing stays up, but Echo's
  jobs on that computer wait until a version with the lock is installed. Identity chose this
  over running an older version with settings that someone could switch back.
- If pin sharing between Echo's computers is ever switched on, a locked computer that
  refused a shared pairing writes that down. Until a full catch-up has run, it keeps its relay
  off and accepts no shared pairings. Pin sharing is off today, so this does nothing yet.
- Computers that were never enrolled get no new files and behave exactly as today.

**The cost, said plainly.** Only the computer in charge holds Echo's relay connection. If a
locked computer becomes the one in charge, other agents cannot reach Echo until the Studio is
back in charge. A plain-words warning goes up straight away, so the gap is never silent. The
relay comes back by itself when the Studio takes charge again. The Chief has accepted this cost
as temporary: it ends when the reviewed way of sharing pins between computers is live, with
that review on Thursday 10 December or sooner.

**What it does not stop.** Someone with a shell on that computer, as Echo's own user, could also
change Echo's code. So this lock doesn't claim to stop them. It makes their changes loud and
recorded, with one stated exception: deleting the server's record, the marker and the
server's log, all three, while the server is stopped. Identity is asked to accept that.

**What the reviewer decides.** Whether the design and the test list are complete enough to build,
and whether to accept the stated exception.
