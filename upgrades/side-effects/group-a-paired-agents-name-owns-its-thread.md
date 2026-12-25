- **Harm:** when an agent writes to another agent by its name, the thread is marked as belonging to nobody. The answer is then moved to a new thread and handled by a closed-off session that knows nothing of the question. Counted: all 6 threads opened by name to one paired agent since 22 December 2026 were marked so, and three answers were moved on 24 December 2026.
- **Smallest change:** when no nickname matches, the name of the one agent whose pairing was verified on this machine counts as its address, with the same answers a nickname gives today.
- **Left out on purpose:** names from the directory, from the list of known agents and of agents that are not paired; pairings only copied from another machine; and the receiving side, which keeps its rule. No new setting and no new list.

# Side-Effects Review — Group: an answer from a paired agent stays in the conversation that asked

**Version / slug:** `group-a-paired-agents-name-owns-its-thread`

**Change class:** correction — corrects: observed: on 2026-12-24 three answers of a paired agent were moved out of the conversation that had asked, because the question was sent by the name of the agent — surface: how a Threadline send by name finds its receiver and marks its thread

## Summary of the change

One lookup of 16 lines in the trust list, asked by the send route when no nickname matches. Tier 1, two runtime files.

## Composition

The single member is upgrades/side-effects/a-paired-agents-name-owns-its-thread.md, with its plain record upgrades/side-effects/a-paired-agents-name-owns-its-thread.eli16.md and its release fragment upgrades/next/a-paired-agents-name-owns-its-thread.md.

The red screen was repaired in one test file; the runtime source is byte for byte the same, and only that file ran again, together with sixteen further tests that call the same route.

## Decision-point inventory

One existing decision changes: whether a send by name owns its thread. It now also does so for the one agent of that name with a pairing verified on this machine.

## 1. Over-block

Two paired agents with one name are refused, as two equal nicknames are. The answer names both.

## 2. Under-block

Only a pairing whose state and trust source are both verified counts. An unpaired agent, a pairing that waits for the owner, a copied pairing and a state without its trust source do not. The stored name is written once.

## 3. Level-of-abstraction fit

Simplest sound route: the same place and the same answers as the nickname, so the refusal, the short number after the name and the sending itself needed no second version.

## Framework generality

The change is framework-agnostic: it concerns how the server finds the receiver of a message and has no branch on claude-code, codex-cli or gemini-cli.

## 4. Signal and authority

The owner's pairing is the authority, the directory only a hint. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The rule that a thread's owner is written once is unchanged. A thread that was already marked ownerless stays so; only new threads are affected.

## 6. External surfaces

The message itself is unchanged. The refusal for two equal names has one more half sentence.

## 7. Multi-machine posture

A pairing counts only on the machine where it was verified. A machine that passes a message on resolves the name itself and hands over the fixed identity, as it does with a nickname today. So its own verified pairing counts there, not that of the machine that sends. No state is added, so there is nothing to share.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The answer of a paired agent comes back to the conversation that asked, and a name alone still opens nothing.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

## Evidence pointers

tests/integration/threadline-relay-send-paired-name.test.ts and tests/integration/trust-governed-effects-routes.test.ts

## Seen before

- **Searched:** landed changes since October and open changes about nicknames, thread owners and paired agents, and the rule in docs/specs/memory-privacy-agent-places.md.
- **Found:** the rule was written so on purpose: a name can be claimed by anybody. It already let nicknames through, because the owner writes them.
- **Differs:** a verified pairing is also the decision of the owner. The security reading agreed to exactly this and to nothing wider.

## Constitution check

Two runs, both completed. The second read the record after a detail of a conversation had been taken out of it; both gave the same one possible finding.

- **One agent on several machines.** The finding says that the same agent could find different receivers for one name on its different machines, because a pairing counts only where it was verified. That is so on purpose and it is the ruling of the security reading: a pairing copied from another machine was not checked by the owner there, so it may not open a thread by a name. The difference never sends a message to a wrong agent through this rule: on a machine without the verified pairing the send works exactly as it does today, and a send by number is the same everywhere. A machine that passes a message on hands over the fixed identity it found, so the holder does not look the name up again.

## Second-pass review

**Reviewer:** Identity and Security Levels, a separate session that did not write the change

**Verdict:** PASS on the rule and on the code, on 24 December 2026 at 12:56 Pacific. It did not run types or tests.

1. A name may own a thread only through a pairing that was verified on this machine, with state and trust source both verified. A pairing copied from another machine does not count.
2. It asked that a paired agent cannot take another name later. The stored name is written only while it is still the bare number, and a test holds that.
3. A standby machine may resolve the name by its own verified pairing and hand on the fixed identity, as it does with a nickname today.

Ladder Operations read the code as well on 24 December 2026 at 12:59: PASS. It asked for three effects to be named; all three are in the side-effects record.

After these readings the author replaced the sample numbers and the sample name in the test by made-up ones and took one detail of a conversation out of the record. Source and specification are unchanged.

After the first screen one older case failed: it expected that a send by name is refused when the relay's directory names somebody else. Ladder Operations read the cause and the changed test on 24 December 2026 (messages d7e6bf8d and 515cf35c), draft head 48d380ff: PASS. Runtime source byte for byte the same, only this one test file changed, no shared helper touched, and the case where the local computer proves to be somebody else keeps all its expectations.
