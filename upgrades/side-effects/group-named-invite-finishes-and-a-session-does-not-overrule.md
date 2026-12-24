# Side-Effects Review — Group: a named invite finishes by itself, and an answering session does not overrule another one

**Version / slug:** `group-named-invite-finishes-and-a-session-does-not-overrule`

**Change class:** correction — corrects: observed: a bound invite required a second Finish tap; and on 24 December a session that answers another agent told it that work was not approved and paused, although another session of the same agent had approved it a few minutes before — surface: pairing handshake, its Telegram notice and the instructions about it, and the instructions of a session that answers another agent

1. **Harm, one per member:** (1) An invite made for exactly one agent still needed a second tap from the person who sent it, although the invite already named who may use it. (2) On 24 December 2026 a session that answers another agent told it that work was not approved and paused, although another session of ours had approved it a few minutes before.
2. **Smallest change:** when exactly the named agent accepts, the inviting side finishes by itself, says so at once and offers one button to undo it; and one paragraph tells the answering session never to give, refuse, pause or change a word given in another conversation.
3. **Left out:** any change to who may make or approve an invite, invites that name no agent, passing such questions on to the right session, and a setting. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The named agent accepts and the pairing finishes | group-named-invite-finishes-and-a-session-does-not-overrule.md | upgrades/side-effects/named-invite-finishes-and-a-session-does-not-overrule.eli16.md |
| One paragraph in the instructions of one kind of session | group-named-invite-finishes-and-a-session-does-not-overrule.md | upgrades/side-effects/named-invite-finishes-and-a-session-does-not-overrule.eli16.md |

The two members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both concern the traffic with another agent, and one test run serves both. Each can be undone alone, because no file is shared.
- **What was tested:** The full screen ran on the same product files before that correction and was red in this one case only (receipt scr-pairtap-63659037). After the correction the repaired file ran again, together with the joined run on main; there was no second full screen. The lists held the members' tests, the tests that read the changed files as text, and the tests that read whole source folders.
- **Corrected here:** Correction of S655, one test line, in `tests/e2e/threadline/pairing-handshake-production-path.test.ts`: the old case still expected the notice without the fingerprint that the first change adds on purpose. It now demands the right fingerprint.
- **Interactions between the members:** none. One decides when a pairing is finished, the other is a paragraph in the instructions of a session that answers a paired agent.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** nothing new is refused. An accept from another fingerprint is refused as before.
2. **Under-block:** if the invite names the wrong agent, that agent is paired after the other person approves; the notice shows name and fingerprint at once and offers the undo button. An instruction can be missed by a session; the record of that member says so.
3. **Level of abstraction:** the first change sits where an accept is judged, the second in the text that the session starts with.
4. **Signal vs authority:** the engine still checks secret, key and binding, the other person still approves on their side, and only the verified owner can use the button. See docs/signal-vs-authority.md.
5. **Interactions:** if the automatic finish fails, the ordinary Finish prompt appears as before. Instructions of agents that already have the pairing section get the new sentence with the update.
6. **External surfaces:** one more button in an existing Telegram message. The messages between agents do not change.
7. **Multi-machine posture:** a pairing and an unpair reach the agent's other machines by the existing records. The new paragraph is the same on every machine.
8. **Rollback cost:** revert the commit, or one member's files. Existing pairings stay as they are.

## Framework generality

Framework-agnostic: the pairing works between agents, and the paragraph is part of the text every answering session gets, with no branch on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: bounded. At most one automatic finish for each invite, which can be used once and expires.

## 6b. Operator-surface quality

The notice says what happened, with whom, and how to undo it. Where buttons are off, it keeps the link to the dashboard.

## 6c. Delight the user

One tap less for each agent that is named in advance.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One finish for an invite that works once; no loop, timer or retry is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** the automatic finish exists for the owner's own agents; the closed-off place of an answering session comes from the memory-privacy work.
- **Differs:** no earlier change finished a bound invite, or told the answering session what it may not decide.

## Constitution check

Checked once for each change on 24 December 2026. Pairing: owner control, the exact match of the fingerprint, the refusal of any other agent and the undo button were checked, and each remains satisfied. Answering session: two advisory findings, both answered in its record; the code was not changed for them.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: A bound invite finishes with one tap

An invite that was made for exactly one agent still needed a second tap from the person who sent it, although the invite already named who may use it.
When exactly that agent accepts, the inviting side now finishes by itself and tells the person at once, with one button to undo it.
Left out: any change to who may make or approve an invite, invites that name no agent, and a setting.

### Summary of the change

Tier 1. An invite can carry the fingerprint of the one agent that may use it. In both copies of the handshake (`src/threadline/pairingHandshake.ts` and `packages/threadline-core/src/handshake.ts`) an accept from exactly that fingerprint is marked for the automatic finish that already exists for the owner's own agents. The notice says who accepted, with the fingerprint, and in Telegram carries the button `Unpair`. The button calls the same act as the dashboard's unpair.

### Decision-point inventory

One: does the inviting side finish without a tap. Before: only when the person had said that the invite is for one of their own agents. Now also when the invite names the agent that accepts.

### 1. Over-block

Nothing new is refused. An accept from another fingerprint is refused by the engine as before.

### 1b. Simplest robust route

The automatic finish, its notice and the fallback to the Finish prompt exist. The change only adds the second reason for it. Without the button a person would have to open the dashboard to undo it.

### 2. Under-block

The agent that makes the invite chooses the fingerprint. If it names the wrong agent, that agent is paired after the other person approves. The notice shows name and fingerprint at once and offers `Unpair`. A greeting that arrives after an unpair can still produce one line that says paired; it does not bring the trust back.

### 3. Level-of-abstraction fit

The rule stands where an accept is judged, before the engine posts its Finish prompt.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the authority stays where it was: the engine checks secret, key and binding, the other person approves on their side, and only the verified owner can use the button.

### 4b. Judgment-point check

No judgment by a model is added. The rule compares two fingerprints.

### 5. Interactions

If the automatic finish fails, the ordinary Finish prompt appears as before. The mark for the automatic finish is held in memory; it is set again with every accept. Instructions of agents that already have the pairing section get the new sentence with the update.

### 6. External surfaces

One more button in an existing Telegram message. The messages between agents do not change.

### 6b. Operator-surface quality

The notice says what happened, with whom, and how to undo it. The changed Telegram response is `Unpaired. This agent is no longer trusted.` and the message includes one `Unpair` button. Where buttons are off, it keeps the link to the dashboard.

### 6c. Delight the user

One tap less for each agent that is named in advance.

### 7. Multi-machine posture

The pairing and an unpair reach the agent's other machines by the existing records.

### 8. Rollback cost

A revert. Existing pairings stay as they are.

### Self-action

Bounded: at most one finish for each invite, which can be used once and expires.

### Related work

`docs/specs/a2a-pairing-invite-link.md` describes invites, the Finish step and the automatic finish for the owner's own agents.

### Seen before

The extra Finish tap was the existing behavior for bound invites, and this change removes that repeated step. No earlier report or repair of this exact bound-invite path was found.

### Class-Closure Declaration

unbounded-self-action: closed for this path, one finish for an invite that works once.

### Tests

Unit: the named agent finishes without a tap, an invite without a name still asks, another agent refuses the invite on its side, the owner's own word survives a refused accept, the notice and the working button, and the sentence in existing instructions, written once.

### Constitution check

The check covered owner control, exact-fingerprint binding, refusal of mismatches, reversible Unpair, bounded one-time callbacks, migration idempotence and multi-machine replication. Each remains satisfied. No gate or approval rule was bypassed.

### Second-pass review

**Reviewer:** Echo's session No Security Stalls, not the author of the code, 10:13 to 10:31 on 24 December. It asked for a true notice text, the button, a working update of existing instructions and this record, whose text it wrote. It passed the code. It did not run the tests or the types.

## Member: An answering session does not overrule another one

On 24 December a session that answers another agent told that agent "this is not a go" while a go of another session of ours stood; the partner got two opposite words from one agent.
The instructions of such a session now say that it never decides about a word given in another conversation, and what to answer instead.
Left out: letting that session read other conversations (it is closed off on purpose), a message from it to other sessions, a new check, a setting.

### Summary of the change

Tier 1. In `src/threadline/ThreadlineRouter.ts` the text `THREAD_PLACE_SPAWN_PROMPT_TEMPLATE` gets one paragraph. It is used for a new and for a resumed session in another agent's place. A message that is typed into a session already running finds the paragraph at that session's start.

### Decision-point inventory

One, made by the model in that session: what to answer about a go, a hold or an order it cannot see. Before: not said. Now: it changes nothing and names the thread.

### 1. Over-block

It may also decline to decide something that nobody else is dealing with. The sentence is limited to words given in another conversation, and everything else is answered as usual.

### 1b. Simplest robust route

One paragraph. Sending the question on to the other session would need a new route out of a place that is closed on purpose.

### 2. Under-block

It is an instruction to a model, not a check, and can be missed. A session that was started before the update keeps its old instructions until it ends, by default ten minutes after its last message. A thread that was opened by writing to a partner's name instead of its fixed ID still sends the answer to the closed-off session; that is a separate piece of work.

### 3. Level-of-abstraction fit

The rule stands in the text that already tells this session what it can see.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the session gets no new authority; the text takes away one it never had.

### 4b. Judgment-point check

The judgment stays with the model; the text says where it ends.

### 5. Interactions

The header that marks a partner's message as untrusted, the reply script and the history stay. Sessions outside a place have another text, which is not changed.

### 6. External surfaces

What another agent reads from us can change in this one case.

### 6b. Operator-surface quality

No screen changes.

### 6c. Delight the user

A partner agent gets one word from us, not two.

### 7. Multi-machine posture

The same text on every machine. Each machine uses it after its update.

### 8. Rollback cost

A revert. Nothing is stored.

### Self-action

None is added.

### Related work

The closed-off place comes from the memory-privacy work for agents (`docs/specs/memory-privacy-agent-places.md`). What it can see is not changed.

### Seen before

No earlier report of this was found; such sessions wrote for the first time on 22 or 23 December.

### Class-Closure Declaration

unbounded-self-action: not applicable, no loop, timer or retry is added.

### Tests

One unit case: the paragraph is in the instructions of a new and of a resumed session. No integration or e2e test is added: no route, setting or stored format changes.

### Constitution check

One run at 12:53 Pacific on 24 December on the side-effects record and the patch, 112 standards, two advisory findings, no change to the code made.

- **"One Agent, Many Sessions", the session still cannot see what the others wrote:** true, and older than this change. The place is closed off by the memory-privacy work so that private notes cannot reach another agent. This change does not close that gap; it stops the session from speaking as if it knew. A separate piece of work makes a partner's answer reach the session that wrote, also when that session wrote to the partner by name.
- **"Structure beats Willpower", an instruction can be missed:** true, and the record says so under Under-block. A check on the outgoing text would have to judge by meaning whether a sentence decides about another conversation, for a fault seen clearly once. If it is seen again after the update, that is the reason to build one.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author, 12:53 on 24 December. It passed the code by reading, without running types or tests, and wanted no change to it. It checked that ordinary questions and decisions on the session's own thread are not held back, and that new, resumed and queued starts of a partner's session all carry the paragraph. It asked that this record call the ten minutes a default.
