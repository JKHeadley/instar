The owner asked for Antigravity in one Telegram topic (message 158555, 2026-12-22: "Please use antigravity here") and got Claude. Every Telegram topic of his except the lifeline is refused the same way. Seen once, on its first use.
The owner check now also reads the record of the topic's verified sender, which the server already keeps.
Left out: Slack conversations, the reserve rule for his topics, any new setting. No existing setting allows it.

# The owner's own Telegram topics may use the owner's plan

**Change class:** correction — corrects: observed: on 2026-12-22 the owner asked for Antigravity in his own Telegram topic and the server started Claude, refusing with antigravity-not-owner-work, because only the lifeline topic counted as his — surface: Telegram topics set to Antigravity on an agent that more than one person can reach

## Summary of the change

Tier 1. `agyTopicBoundToOwner` answers whether a Telegram topic is known to be the owner's: the lifeline topic as before, or a topic whose verified operator has the owner's Telegram number. `agyConversationPrincipal` and the refusal are unchanged. One new line in server.ts passes the existing operator store.

## Decision-point inventory

One existing decision: may this conversation run on the owner's plan? It gets one more input. The answer for "not known" is still a refusal.

## 1. Over-block

Less than before. Still refused although it may be the owner's: a topic where another person wrote last, and a topic for which this machine has no record yet. The owner's next message there writes the record.

## 1b. Simplest robust route

The spec already names the bound principal as the test (docs/specs/antigravity-ai-pro-lane.md, owner-work gate). The record exists and is written before the session starts. No new state, no setting. Pointing the lifeline at another topic would have moved the emergency line.

## 2. Under-block

- The check runs when a session starts, as before. If a team member then writes into that running session, the member's message is answered on the owner's plan. The lifeline topic has had the same limit. The next start checks again, and by then the record names the last sender.
- The record shows whose topic it is, not who sent the current message. If writing it fails for a member's message, the last verified owner stays in place, also for a new start.
- A name never counts, only the number of an authorized sender. An operator typed in through the manual route is an assertion, and the store does not return it as verified.

## 3. Level-of-abstraction fit

The change sits where the server already answers the question for the spawn gate.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md this is a hard fact from an authenticated message feeding an existing gate. No text is judged.

## 4b. Judgment-point check

No judgment.

## 5. Interactions

- Lane and reserve: an ordinary topic runs in the same lane as a job, so the owner's reserve stays kept back there. Unchanged and left out on purpose.
- App conversations confirm the owner by the device and do not use this path. Slack stays refused.

## 6. External surfaces

None new. Sessions in such topics talk to Google through the account that is already in use.

## 6b. Operator-surface quality

Not touched.

## 6c. Delight the user

The owner gets the engine asked for.

## 7. Multi-machine posture

The record is local to the machine, and the spec asks the machine that starts the run to decide. The owner's number comes from each machine's own settings. No state is added.

## 8. Rollback cost

Revert the commit. Topics fall back to the other engine at their next start. No data is involved.

## Self-action

None.

## Seen before

- **Searched:** the reason `antigravity-not-owner-work` and the history of antigravityWiring.ts, and today's server log
- **Found:** the check came with the engine on 2026-12-03 (#4209), with a comment that other topics carry no binding there. The engine was first switched on for this agent on 2026-12-22, and the log of that day holds one refusal
- **Differs:** no earlier repair of this check. The first live tests on 2026-12-22 used app conversations, which confirm the owner another way, so they did not show it

## Evidence pointers

- Server log, 2026-12-23T02:58:34Z: the session "failed over to claude-code" with the reason above.
- The server's answer for the same topic names the owner as verified operator, from an authenticated message.

## Constitutional review

One run on the first text, four points. None changes the code.

- The last sender is not proof that the whole topic is the owner's work. True: if the owner writes in a team member's topic, a session started by that message may use the owner's plan. That session answers the owner. The next start after a member's message is refused again. The limit within one running session is named under "Under-block".
- The lifeline counts as the owner's without a configured owner. That is today's behavior and this change does not touch it.
- The release text says it works before a live run. The text reaches people only with the installed version. The first live check is the topic in which the owner asked, right after the install, and the owner is told only then.
- The owner's request needs its source. The records name the message number and the words. The public release text leaves both out on purpose.

## Class-Closure Declaration

unbounded-self-action: n/a. No loop or repeated action is added.

## Second-pass review

**Reviewer:** Operations

Verdict: PASS (7d96b42e). On an agent that several people can reach, an ordinary topic without a verified owner record stays unknown and is refused. The store excludes manual and legacy records. Both Telegram paths attempt the authorized record before the message is passed on. The lifeline and the rule for a single person are unchanged.

Operations asked for one more limit to be stated: a skipped or failed refresh can leave the last verified owner in place, even for a new start. It now stands under "Under-block". Operations read the source only and ran no tests.
