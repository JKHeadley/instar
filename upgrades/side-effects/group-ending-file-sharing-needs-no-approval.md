- **Harm:** An agent that connects to Google Drive had to ask its person before it could end the sharing of one of the person’s own files. On 30 December 2026 such a request held the closing of a file that anyone with the link could open until the person had approved it. The program that decides whether a call needs approval read only the name of the tool. One tool grants access, changes it and ends it, so all three were treated alike.
- **Smallest change:** one short table of two exact calls, one check that reads the whole input, and one line in the order of decisions.
- **Left out on purpose:** every other call: granting access, changing a role, the lowest role included, a new owner, deleting a file, a list of permissions, and any call with one field more. The settings a person made, the kinds of actions, the approval cards and the rule that only the lead machine decides are also as before.

# Side-Effects Review — Group: ending the sharing of a file needs no approval

**Version / slug:** `group-ending-file-sharing-needs-no-approval`

**Change class:** correction — corrects: observed: on 30 December 2026 an agent had to wait for an approval before it could close a file that anyone with the link could open — surface: the approval requests a person receives

## Summary of the change

effect-kinds.ts names the two calls and reads their whole input. admission.ts lets them go ahead after the restrictions were checked. TrustJourneyRuntime.ts keeps the decision on the lead machine and records it, and TrustOutcomeLog.ts knows the new source of a row. The agent’s instructions name the two calls and what to do afterwards.

## Composition

The single member is upgrades/side-effects/ending-file-sharing-needs-no-approval.md, with its plain record upgrades/side-effects/ending-file-sharing-needs-no-approval.eli16.md and its release fragment upgrades/next/ending-file-sharing-needs-no-approval.md.

## Decision-point inventory

Can this call do anything but end a sharing? The exact input answers it. No judgment is made and no model is asked; the agent’s own description of the call is never read.

## 1. Over-block

None is added. These calls ask today and still do: removing access together with anything else, or making a role smaller. This change adds no ask and removes two. Whether the others should ask is not decided here.

## 2. Under-block

A person can lose access they still needed when the agent picks the wrong permission. The agent’s instructions say to be sure first and to tell the person afterwards; the access can be given back, and that asks. Reading the permissions again and telling the person is an instruction to the agent; no code checks it. The connector is known by its usual name; another program under that name would be read in the same way, as in every other entry of the table.

## 3. Level-of-abstraction fit

Simplest sound route: the server already derives what a call does from its name and input, so the two calls are named there. The hook on each session is not changed.

## Framework generality

The decision is made by the agent server from the name and the input of the call. It is the same for every program a session runs in.

## 4. Signal and authority

The agent may end a sharing without a separate approval. It gains no way to give access, to widen its own rights or to change a setting. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model call is added.

## 5. Interactions

The kind of the calls stays the same, so the settings for it are found as before. A setting that was taken over unchanged from an older version keeps its own decision. A one-time approval is not used up by these calls.

## 6. External surfaces

The approval request for these two calls no longer appears. Nothing new is shown.

## 7. Multi-machine posture

Only the lead machine decides and records. A session on another machine is sent there as before; if the lead machine cannot be reached, the call waits as before.

## 8. Rollback cost

Revert the commit. The rows already written stay readable, because their form is unchanged.

## Conclusion

Two exact calls that end a sharing no longer wait for an approval, and nothing else has become easier. To be looked at after the installation: the first recorded rows of this kind, and that no approval request was opened for such a call. By 3 January 2027, 12:00 Pacific. Owner: Claude Builder Four, who builds the change.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each call ends with its row, which says that the call was admitted. The agent is instructed to read the file’s permissions again and to tell the person, also when it could not verify the result.

## Evidence pointers

tests/unit/trust-journey-governed-effects.test.ts, tests/e2e/trust-account-path-alive.test.ts. To be looked at after the installation: the first recorded rows of this kind, and that no approval request was opened for such a call. By 3 January 2027, 12:00 Pacific. Owner: Claude Builder Four, who builds the change.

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

## Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, on 30 December 2026.

**Verdict:** PASS

1. Only the exact removal of one permission and the exact switching off of the public link qualify. A mixed call and a change of a role keep the rules they had.
2. An explicit "Don't do this" and an approval history that cannot be read still win.
3. The record holds the permission to proceed, not the result. The agent must look at the actual access separately.
4. The older decision of an unchanged setting is held by its own case.
5. No live action was tried in this review, and no real account was used.
6. The reviewer ran no tests. The test runs, the type check and the code rules are listed apart.
