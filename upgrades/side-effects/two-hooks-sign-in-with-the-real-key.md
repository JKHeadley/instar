# Two checks of the agent sign in with the real key again: side effects

**Change class:** correction — corrects: observed: on 26 December 2026 the server of one computer kept refusing requests whose method, header and first part of the path match a hook that sent the placeholder from the settings file as its key. — surface: the two hooks that report to the agent server while a session uses its tools.

Tier 1. Runtime file: src/core/hookTokenRefresh.ts, src/messaging/telegram-origin/OriginToolGuard.ts, src/core/PostUpdateMigrator.ts, src/messaging/telegram-origin/OriginSessionRegistry.ts, src/server/telegramOriginRoutes.ts. Test file: tests/integration/generated-hook-auth.test.ts, tests/integration/telegram-origin-routes.test.ts, tests/unit/telegram-origin/native-hook-proof.test.ts, tests/e2e/telegram-origin-native-hook.test.ts.

- **Harm removed.** An agent's key can be moved from the settings file into the key store. A placeholder then stands in the settings file. Two hooks still took that field as it was, so they sent the placeholder and the server refused them. On 26 December 2026 one computer refused such requests all through the hour that was looked at. That the first hook sends them is a match by method, header and the first part of the path; no single request was caught. The code shows the rest: with a placeholder as its key the first hook cannot get the proof it asks for, and the second one, where it is switched on, cannot note anything.
- **Smallest change.** Both hooks take the key the session already has. Only when there is none do they take the field from the settings file, and only if it is a real text. With neither they send no request at all. So that the first hook, now that it gets through, does not write its marker into the session at every tool call, the server hands the same challenge out at most once in ten minutes.
- **Left out on purpose.** What each hook decides on the spot does not change: it allows and refuses exactly what it did before. The switch of the second hook stays as it is, off unless somebody turned it on. A third hook with the same fault is not touched here; it can record promises, and a look at one hour showed none that only this hook would have caught. So it stays as it is for now; the question is kept under the number S1383.
- **Over-block and under-block.** A session that was started with a key that is no longer valid still sends that key, as other hooks do. Its requests are refused until the session starts again. If a marker is lost before it reaches the session, the next one comes after ten minutes.
- **Failure.** Without a usable key no request is sent and the hook goes on with its own work. A refused or unanswered request changes nothing for the tool that is running, as before.
- **Does the server wait?** No program is started and no further file is read at a tool call. The time limits of both requests stay as they are. The ten minutes hold nothing back but the repeated marker.
- **Layer and authority.** It gives the hooks no new power: they use the key their session already holds, on the same computer. What they allow or refuse is unchanged. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer writes the hooks for its own agents when it is updated, and each hook speaks only to the server on the same computer. Nothing is sent to another one.
- **External surfaces.** Nothing on a page. The status of the origin check can now show that the guard has proved itself for a session.
- **Rollback.** Revert the commit; the next update writes the old hook texts again. Nothing is stored.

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

## Framework generality

A hook that reports to the server signs in with the key of its session, wherever the key is kept.
