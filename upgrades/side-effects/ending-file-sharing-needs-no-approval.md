# Ending the sharing of a file needs no approval: side effects

**Change class:** correction — corrects: observed: on 30 December 2026 an agent had to wait for an approval before it could close a file that anyone with the link could open — surface: the approval requests a person receives

Tier 1. Runtime file: src/data/effect-kinds.ts, src/core/trustJourney/admission.ts, src/core/trustJourney/TrustJourneyRuntime.ts, src/core/trustJourney/TrustOutcomeLog.ts, src/data/awareness/approval-only-where-required.md. Test file: tests/unit/trust-journey-governed-effects.test.ts, tests/e2e/trust-account-path-alive.test.ts.

- **Harm removed.** An agent that connects to Google Drive had to ask its person before it could end the sharing of one of the person’s own files. On 30 December 2026 such a request held the closing of a file that anyone with the link could open until the person had approved it. The program that decides whether a call needs approval read only the name of the tool. One tool grants access, changes it and ends it, so all three were treated alike.
- **Smallest change.** One short table of two exact calls, one check that reads the whole input, and one line in the order of decisions.
- **Left out on purpose.** Every other call: granting access, changing a role, the lowest role included, a new owner, deleting a file, a list of permissions, and any call with one field more. The settings a person made, the kinds of actions, the approval cards and the rule that only the lead machine decides are also as before.
- **Over-block and under-block.** No call is refused that went ahead before.
- **Failure.** An input that is cut, unreadable or of another form is treated as before. If the row cannot be written, the call still goes ahead and the server’s log says so, as for calls under a standing permission today.
- **Does the server wait?** None. One approval request and its wait fall away.
- **Layer and authority.** The agent may end a sharing without a separate approval. It gains no way to give access, to widen its own rights or to change a setting. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the lead machine decides and records. A session on another machine is sent there as before; if the lead machine cannot be reached, the call waits as before.
- **External surfaces.** The approval request for these two calls no longer appears. Nothing new is shown.
- **Rollback.** Revert the commit. The rows already written stay readable, because their form is unchanged.
- LIVE: on with the installation

## Seen before

- **Searched:** the table of effects, the decision about a call, the record of admitted calls, the hook that sends each call to the server, and the source of the Google Workspace connector.
- **Found:** the table had no entry for this connector, so its calls were judged by the first word of the tool name.
- **Used again:** the decision, the record and the rule for the lead machine as they stand.
- **No other change** repairs this. The table is also touched by later work on the approval buttons, which does not concern these calls.

## Constitution check

One completed run on the constitutional record on 30 December 2026 at 16:09 Pacific, 113 standards, 5 possible points, all answered here:

- **The connector is known by its name (Verify the State, Not Its Symbol):** the name is the one under which the agent's own settings start the connector, and every entry of the table is read that way. The two forms were taken from the source of that connector, not from the words of a call. Whether the call worked is not claimed: the record says only that it was admitted.
- **Calls outside the two exact forms still ask (Purpose, sign-off is kept for a short, fixed list):** these calls ask today and still do; this change adds no ask and removes two. Whether the others should ask is not decided here.
- **An additional field still asks (Judgment Within Floors):** the same answer: it asks today, and nothing is added.
- **Reading the permissions again (No Manual Work):** reading the permissions again and telling the person is an instruction to the agent; no code checks it. The instruction says to report an unknown result as unknown.
- **The look after the installation (No Deferrals):** it is a recorded task of the session that built the change. The behaviour itself is held by tests and does not wait for it.

## Framework generality

The decision is made by the agent server from the name and the input of the call. It is the same for every program a session runs in.
