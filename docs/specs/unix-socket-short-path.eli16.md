# ELI16 — Socket addresses that are too long

Two parts of an agent talk to each other through a "Unix socket": a special file that works like a private phone line between programs on the same computer. Its address is a file path.

macOS only allows that address to be 103 characters long (bytes, really). If an agent is installed deep inside nested folders, the address gets longer than that, and the phone line simply cannot be opened. That broke a test run on 5 December, and it can break real agents in deep folders the same way.

The fix: when the normal address would be too long, both sides use a short address in a private folder in `/tmp` instead. The short name is made from a fingerprint of the long address, so the server and the program calling it work out the same short address on their own, without telling each other.

The private folder is shared by all agents of the same user, so it is locked down: only that user can enter it. If someone else created it first, or loosened its permissions, the agent refuses to use it rather than open a phone line someone else could listen to.

Addresses that already fit do not move.
