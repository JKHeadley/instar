# On Linux the server remembers for a minute that a key is not in the keyring: side effects

**Change class:** correction — corrects: observed: on 24 December 2026 one agent's server on Linux started the keyring's helper program 1,537 times in five minutes for a key that is not there, 184 s of 223 s of blocking calls, longest freeze 33.8 s — surface: a server on Linux no longer stands still for each read of its encrypted store

Tier 1. Files: src/core/SecretStore.ts, tests/unit/secret-store-linux-keyring-memo.test.ts, upgrades/next/linux-keyring-remembers-a-missing-key.md (release note).

- **Harm removed.** The freezes above. The first five-minute summary of the call recorder named the place.
- **Smallest change.** The memory of one minute exists and already accepts "not there". Two lines let the Linux read report it, as the Mac read does. Nothing else in the memory changes.
- **Left out on purpose.** No longer memory, no setting, no change to which names are asked, none to writing keys.

## Review

- **Over-block.** A key that another program puts into the keyring is seen up to a minute later. On a Mac this is so today. The server's own writing of a key clears the memory first and after.
- **Under-block.** If the helper program ever ended with code 1 and no text because of a failure, that failure would count as "not there" for up to a minute. The read already answers "no key" in that case today; only the repeat within the minute is saved. Before anything that may write a key the keyring is asked anew, so a real key is not overwritten because of this memory.
- **Failure.** A text on the error output, a time limit, a missing helper program or any other code is not remembered, as before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Interactions.** Every reader of the encrypted store on Linux uses the same read and gains from it.
- **External surfaces.** None. No key, name or answer is written anywhere.
- **Multi-machine posture.** Machine-local by design: each machine has its own keyring.
- **Migration.** None.
- **Rollback.** Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the history of the keychain memory in src/core/SecretStore.ts and the open pull requests that touch the file (none).
- **Found:** the memory was written for the Mac's `security` program and its code 44.
- **Differs:** the Linux read got the memory for found keys only.

## Read on the real machine

On the Linux machine named above, before this change: `secret-tool lookup` for a name that is not there ended three times with code 1, empty output and an EMPTY error output. With a broken connection to the keyring it ended with code 1 and the text "secret-tool: Could not connect: No such file or directory". A locked keyring was not tried. Both names the server asks for are missing there; its key lies in its key file. The road that forgets the memory first (`getMasterKey`) runs only when the store is written.

## Constitution check

Run once on the text before the last section; 112 standards, three findings.

- **Verify the State, Not Its Symbol** (a silent failure could look like "not there"): the reading above shows that a failure does give a reason. Should one not, the server already takes the answer for "no key" today; the memory only repeats it for up to a minute, and before writing a key it asks anew.
- **Judgment Within Floors** (why one minute): kept. It is the existing time for found keys and for the Mac; a second number of its own would be one more rule without a harm behind it.
- **Bug-Fix Evidence Bar** (no proof on the real road): right, it comes after installation. The same machine writes the same five-minute summary, so the reading after the next installation there is the proof: at most about two starts a minute for these reads instead of about 300.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.
