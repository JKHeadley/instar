# An answer from a paired agent stays in the conversation that asked: side effects

**Change class:** correction — corrects: observed: on 2026-12-24 three answers of a paired agent were moved out of the conversation that had asked, because the question was sent by the name of the agent — surface: how a Threadline send by name finds its receiver and marks its thread

Tier 1. Runtime files: src/threadline/AgentTrustManager.ts and src/server/routes.ts. Test files: tests/integration/threadline-relay-send-paired-name.test.ts and tests/integration/trust-governed-effects-routes.test.ts.

- **Harm removed.** When an agent writes to another agent by its name, the thread is marked as belonging to nobody. The answer is then moved to a new thread and handled by a closed-off session that knows nothing of the question. Counted: all 6 threads opened by name to one paired agent since 22 December 2026 were marked so, and three answers were moved on 24 December 2026.
- **Smallest change.** When no nickname matches, the name of the one agent whose pairing was verified on this machine counts as its address, with the same answers a nickname gives today.
- **Left out on purpose.** Names from the directory, from the list of known agents and of agents that are not paired; pairings only copied from another machine; and the receiving side, which keeps its rule. No new setting and no new list.
- **Over-block.** New: two paired agents with one name are refused instead of one being picked. The answer names both, and a send by number or with the start of the number goes through.
- **Under-block.** A paired agent chooses its name before the owner confirms the pairing. After that the stored name is not changed by any message; a test holds this.
- **Changed for everybody.** The message now goes to the paired agent even where the directory names a different one, also on an agent with one person. With a verified pairing the relay's directory no longer decides who gets the message: it is still asked, only to note a mismatch in the log. Before, such a send was refused with 'recipient changed'; one older case in tests/integration/trust-governed-effects-routes.test.ts held that refusal and now holds the right receiver. Where the computer at the local address proves to be another agent, the send is refused as before.
- **Same name on this computer.** A name that belongs both to a paired agent and to another agent on the same computer went to the one on the computer. Now it goes to the paired one, as with a nickname. A paired agent on this computer whose entry carries no number is no longer matched locally and is reached over the relay.
- **Layer and authority.** The owner's pairing is the authority; the directory stays a hint. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A pairing counts only on the machine where it was verified. A machine that passes a message on resolves the name itself and hands over the fixed identity, as it does with a nickname today. So its own verified pairing counts there, not that of the machine that sends. No state is added, so there is nothing to share.
- **External surfaces.** The same message to the same kind of receiver; only the receiver is found more surely.
- **Rollback.** Revert the commit. No migration or state repair. Threads that got an owner keep it, which is right.

## Seen before

- **Searched:** landed changes since October and open changes about nicknames, thread owners and paired agents, and the rule in docs/specs/memory-privacy-agent-places.md.
- **Found:** the rule was written so on purpose: a name can be claimed by anybody. It already let nicknames through, because the owner writes them.
- **Differs:** a verified pairing is also the decision of the owner. The security reading agreed to exactly this and to nothing wider.

## Constitution check

Two runs, both completed. The second read the record after a detail of a conversation had been taken out of it; both gave the same one possible finding.

- **One agent on several machines.** The finding says that the same agent could find different receivers for one name on its different machines, because a pairing counts only where it was verified. That is so on purpose and it is the ruling of the security reading: a pairing copied from another machine was not checked by the owner there, so it may not open a thread by a name. The difference never sends a message to a wrong agent through this rule: on a machine without the verified pairing the send works exactly as it does today, and a send by number is the same everywhere. A machine that passes a message on hands over the fixed identity it found, so the holder does not look the name up again.

## Framework generality

The change is framework-agnostic: it concerns how the server finds the receiver of a message and has no branch on claude-code, codex-cli or gemini-cli.
