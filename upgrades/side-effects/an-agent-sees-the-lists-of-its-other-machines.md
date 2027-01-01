# An agent sees the lists of its other machines: side effects

**Change class:** correction — corrects: observed: an agent with several machines answered from the lists of one machine only, although the entries of the others lay beside them — surface: the lists of learnings, actions and knowledge sources that an agent reads

Tier 1. Runtime file: src/core/PeerMemoryReads.ts, src/core/ReplicatedPeerStreamReader.ts, src/commands/server.ts, src/server/AgentServer.ts, src/server/CapabilityIndex.ts, src/server/routes.ts, src/data/awareness/lists-of-my-other-machines.md. Test file: tests/unit/ReplicatedPeerStreamReader.test.ts, tests/integration/team-access-guards.test.ts, tests/e2e/peer-memory-two-homes.test.ts.

- **Harm removed.** The entries of the other machines arrive and are stored, but nothing ever read them. An agent that was asked on one machine what it had learned, or whether something was still open, said “nothing” although the answer stood in the copy beside its own list. The instructions for the knowledge base also named an address that did not exist.
- **Smallest change.** The readers for these copies were built already and never asked. The two lists now carry their answer in one field beside the own list, and the address named in the instructions exists. Nothing new travels between the machines.
- **Left out on purpose.** The own lists and their numbers stay exactly as they are, so everything that counts them goes on. Entries are changed only on the machine that holds them. People and relationships are not part of it.
- **Over-block and under-block.** Over-block and under-block: which entries of other machines are shown.
- **Failure.** If the copies cannot be read, the own list goes out alone, without the new field. The log names the list and the kind of the failure, never a text.
- **Does the server wait?** No other machine is asked, so nobody waits for one. The first question after a start reads the copies in small steps and lets other work in between. Later questions read only what was added. No model is asked.
- **Layer and authority.** It gives no new authority. Whoever may read the own list may read this field, and nobody else. Nothing is written, merged or deleted. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only paired and active machines of the same agent count. A machine that was removed or revoked is neither shown nor named, also when that happens while the answer is being made. Each machine reads its own copies.
- **External surfaces.** Three addresses that the agent itself reads: learnings, actions and the list of knowledge sources.
- **Rollback.** Reverting the commit takes the field and the new address away. Nothing is stored, so nothing is left over.
- LIVE: on with the installation

## Seen before

- **In the answer:** the own list as before, and beside it `otherMachines` with up to 100 entries, each with the machine it comes from. `total` says how many fit the question.
- **Something finished elsewhere** is shown with its newer state, although the own list still calls it open.
- **Something deleted elsewhere** is not shown.
- **A machine that is missing:** its name stands in `missing`. An empty list with a name there never means that nothing exists.
- **The text of a knowledge source** stays on its machine. Only its entry is shown.
- **Limit:** the answer is no picture of one single moment. When files are replaced again and again while they are read, a machine named in `missing` can still have given earlier entries.
- **Limit:** only files that can be listed count. A folder without a file of the own machine reads as empty.
- **What the owner has to do:** nothing.

## Constitution check

One completed run on the record on 31 December 2026 at 6:14 Pacific, 113 standards, 5 possible points, all answered here:

- **The ceiling of 100 entries (Judgment Within Floors):** nothing is hidden silently. `total` says how many entries fit the question, those that say something newer about an own entry come first, and a narrower question brings the rest. Without a ceiling a long backlog on several machines would make one answer megabytes long. Before this change none of these entries was shown at all.
- **A file that is not there (Verify the State, Not Its Symbol):** right for the own machine, and named as a limit. For another machine a copy that is not there counts as missing, never as empty. For the own machine a folder without a file is what a new installation looks like. A file that exists and cannot be read in full stops the whole answer about the others.
- **Memory without a fixed ceiling (Bounded Blast Radius):** right that there is no fixed number. The reader keeps one entry for each key and machine and not the lines of the files, so rewriting an entry many times costs nothing. What remains grows with the number of different entries, and the own lists already keep that number in bounds by moving finished entries into an archive. The older way read the whole files again at every question once they were large.
- **The look after the installation (No Deferrals):** the proof does not wait for it. It stands in the list of owed looks with its owner, Claude Builder One.
- **Counts alone prove little (Bug-Fix Evidence Bar):** right, and they are not the proof. The proof is the case with two assembled homes: a learning written on one is read on the other, and an action finished on one is seen as finished on the other. The look on a running installation uses counts only, because the entries are private.

## Framework generality

An agent can run on several machines. What it learned, what is still to do and which knowledge sources it has are written down on the machine where it happened, and copies of these entries already travel to the others.
