# The identity check reads other machines, and the command guard looks first

**Change class:** correction — corrects: observed: A machine compared its identity record only with itself, because no other machine had answered.; The guard for destructive commands refused every clean of a work copy, also a dry run, and it refused a deployment only because the local server did not answer. — surface: The record of the machine identity check. and every session whose shell commands pass the guard

These two small changes share no file and are tested together.

An agent can run on several computers. Each computer has an identity key, and the computers compare what they know about these keys. Until now this check could look healthy although no other computer had answered. Now the check asks the others with a signed request, and if one does not answer, the record names it as unread and says why.

A guard keeps your agent from commands that destroy work. It said no to every clean of a work folder, even when the agent only asked what would be removed. Now it looks first. If only leftovers of a build would go, or files the command names, it says yes. If another unsaved file would go, it says no and tells how many there are. If the server of the agent is just restarting, a deployment is not refused for that alone.

To undo both, revert the change.

## Compare machine identity keys through signed peer reads

A machine identity check should compare the public fingerprints held by its peers. The repair uses the existing signed request, keeps address checks and records every peer that could not be read. It does not send private key material or a recovery bearer. A peer that refuses, lacks a key or has not installed the repair stays visible as unread, with the reason recorded for the next review. The existing dry-run setting, alarms and unknown verdict behavior remain in place while the comparison becomes trustworthy. This gives the operator a clear distinction between a real comparison and a quiet round that read only itself. A later installation can answer the signed request without changing the re-announcement switch, while a refused address or invalid signature remains a fact to investigate rather than a reason to declare the machines consistent.

To undo the change, revert it.

## The command guard asks what a clean would take, and a silent server is no refusal

When an agent builds something, a lot of leftovers pile up in its folder. There is a command that sweeps them away. But the same broom also takes a new page that nobody has saved yet, and then it is gone.

So a guard said no to every sweep. It even said no when the agent only asked: what would you sweep away?

Now the guard looks first. Would only leftovers go, or only the things the agent named? Then the answer is yes. Would something else go that was never saved? Then the answer is no, and the guard says how many things would be lost and what to do instead.

The second part is about sending work out into the world. Before that, the guard asks a helper on the same computer whether it is the right project. If the helper was just away for a moment, the guard said no. Now it says: nobody answered, so look at the address yourself. If the helper really says no, it stays no.

To undo the change, revert it.
