- **Harm:** An agent's key can be moved from the settings file into the key store. A placeholder then stands in the settings file. Two hooks still took that field as it was, so they sent the placeholder and the server refused them. On 26 December 2026 one computer refused such requests all through the hour that was looked at. That the first hook sends them is a match by method, header and the first part of the path; no single request was caught. The code shows the rest: with a placeholder as its key the first hook cannot get the proof it asks for, and the second one, where it is switched on, cannot note anything.
- **Smallest change:** Both hooks take the key the session already has. Only when there is none do they take the field from the settings file, and only if it is a real text. With neither they send no request at all. So that the first hook, now that it gets through, does not write its marker into the session at every tool call, the server hands the same challenge out at most once in ten minutes.
- **Left out on purpose:** What each hook decides on the spot does not change: it allows and refuses exactly what it did before. The switch of the second hook stays as it is, off unless somebody turned it on. A third hook with the same fault is not touched here; it can record promises, and a look at one hour showed none that only this hook would have caught. So it stays as it is for now; the question is kept under the number S1383.

# Side-Effects Review — Group: two checks of the agent sign in with the real key again

**Version / slug:** `group-two-hooks-sign-in-with-the-real-key`

**Change class:** correction — corrects: observed: on 26 December 2026 the server of one computer kept refusing requests whose method, header and first part of the path match a hook that sent the placeholder from the settings file as its key. — surface: the two hooks that report to the agent server while a session uses its tools.

## Summary of the change

HOOK_SESSION_TOKEN_JS holds instarSessionToken(saved): INSTAR_AUTH_TOKEN first, then the saved field if it is a text, never the text [object Object]. originToolGuardHook and the working-set recorder embed it and send nothing without a result. OriginSessionRegistry.claimNativeHookHandout(sessionId) says whether the present challenge may go out; the route answers 204 when not, which the hook already treats as nothing to do.

## Composition

The single member is upgrades/side-effects/two-hooks-sign-in-with-the-real-key.md, with its plain record upgrades/side-effects/two-hooks-sign-in-with-the-real-key.eli16.md and its release fragment upgrades/next/two-hooks-sign-in-with-the-real-key.md.

## Decision-point inventory

The text of the guard is also what its checksum is made from, so installer and server stay equal. A session that is already running was started with the old text and counts as unproved until it starts again. The time of handing out belongs to the challenge itself, so a new challenge starts without one. It is kept in memory only.

## 1. Over-block

None is added: neither hook refuses more than before. For a session that is already running the guard counts as unproved until it starts again.

## 2. Under-block

The third hook keeps sending the placeholder; whether it is repaired or taken out is decided under S1383. Hooks somebody wrote by hand are not looked at.

## 3. Level-of-abstraction fit

Simplest sound route: The fault lies in the text the program writes into the hooks, so it is repaired there, in one shared piece, and not in each installed file. The limit stands where the challenge is made, so the hook need not remember anything.

## Framework generality

A hook that reports to the server signs in with the key of its session, wherever the key is kept.

## 4. Signal and authority

It gives the hooks no new power: they use the key their session already holds, on the same computer. What they allow or refuse is unchanged. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The proof of the guard is one of several conditions for the origin check to count as ready. This change alone switches nothing on.

## 6. External surfaces

Nothing on a page. The status of the origin check can now show that the guard has proved itself for a session.

## 7. Multi-machine posture

Each computer writes the hooks for its own agents when it is updated, and each hook speaks only to the server on the same computer. Nothing is sent to another one.

## 8. Rollback cost

Revert the commit; the next update writes the old hook texts again. Nothing is stored.

## Conclusion

In the tests both hooks sign in with the session's key, send nothing without one, and work as before with an old text in the settings. The same marker goes out once in ten minutes at most. Before: refused requests under this path all through one hour on one computer. After the installation the same hourly count is taken again; it should fall to nearly none. How often a session gets the marker is read once in a running session. The refusals of the third hook stay until that is decided.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or repeated try is added.

## Evidence pointers

tests/integration/generated-hook-auth.test.ts, tests/integration/telegram-origin-routes.test.ts, tests/unit/telegram-origin/native-hook-proof.test.ts, tests/e2e/telegram-origin-native-hook.test.ts. Before: refused requests under this path all through one hour on one computer. After the installation the same hourly count is taken again; it should fall to nearly none. How often a session gets the marker is read once in a running session. The refusals of the third hook stay until that is decided.

## Seen before

- **Searched:** every hook and script the program writes into an agent's home that puts the field for the key into a request.
- **Found:** three that take it unchecked; many others already check that it is a text or ask the key store.
- **Changed:** two of the three, with one small shared piece of code.

## Constitution check

One completed run, 113 standards, two possible points. Both were right about the text and the text was corrected; the code stays.

- **The third hook:** it is not left open without an owner. It is kept under its own number, S1383, with an owner. It is separate because it can record promises. A look at one hour showed no promise that only this hook would have caught, so it is not switched back on without better evidence, and these two repairs need not wait for that.
- **What was seen and what was read:** the refused requests match the first hook by method, header and the first part of the path, and no single request was traced to it. The text said more than that. It now says what the code shows: with a placeholder as its key the hook cannot get its proof. The hourly count after the installation shows whether the match was right.

The change then grew by the ten-minute limit, so the check ran once more on it: 113 standards, one possible point, answered here.

- **Ten minutes as a fixed time:** the length follows from how the proof is read. The reader goes through each session's record in turns, and after a restart it starts at the beginning, which for a long record can take about a quarter of an hour. Ten minutes lets one or two markers through in that time instead of one at every step. The proof only feeds a status. A lost marker makes that status come later and holds nothing back, so a judgment for each request would cost more than it can save. That the marker arrived is judged by the proof itself: once it is read, the limit is not asked any more.

## Second-pass review

**Reviewer:** No Security Stalls, a separate session that did not write the code.

**Verdict:** PASS on the code, on 26 December 2026, by reading the whole difference, both hooks, the route, the registry and the reader of the proof. The proof is the run named in this record, not this reading.

1. The key of the session comes first, then a saved text; with neither no request is made. No further program is started at a tool call.
2. The first reading asked for one addition. Until now the refusals hid that an accepted request puts a marker into the session at every tool call until its proof was read. The server now hands the same challenge out at most once in ten minutes.
3. The time belongs to the challenge itself, so a new run, a new session number or a changed guard gets its challenge at once. The limit is asked only after the check of the proof.
4. The proof only feeds a status. Nothing begins to refuse because of this change.
5. After the installation: the refused requests are counted again, and one session is looked at after a restart.
