# A copy of the agent off its machine, in plain English

Your agent keeps snapshots of itself, but on the same computer. If that computer dies, the snapshots die with it.

If your agent runs on two computers, it now sends one snapshot a night from each to the other. The copy travels locked, so that only the receiving computer can read it on the way. That computer first looks whether it has room and time. Then it fetches the copy, compares every single file, and keeps it only when all of them are right. It keeps the newest three. A damaged copy is thrown away and never pushes out a good one.

The copy also takes along code your agent has written and not yet sent anywhere, and its unsaved changes to files it already keeps track of. Each piece is checked for keys and passwords first. A branch or a change that fails the check stays out, and the copy counts how many stayed out and why. For a completely new file, only its name and size travel, not what is in it. After a loss, the agent on the other computer can put that work back in a separate folder.

When a computer is lost, the agent on the other one can open the newest copy and restore from it. The files in the copy then take the place of the ones on that computer, and a snapshot of those is made first. It also tells you what was never in the copy: your settings file and your stored passwords and keys. Those stay out on purpose.

Nothing goes to an outside service, and nothing asks you anything. The agent can always see when the last copy arrived, and whether it is more than two days old.

What it doesn't do yet:

- With only one computer there is no second copy. GitHub and Bitwarden stay the recommended way there.
- The agent doesn't yet open a copy by itself once a month to prove that it still works.
- Hooks you wrote yourself are now in the snapshot too. A file with a recognisable key inside stays out. A password written as an ordinary word is not recognised.
