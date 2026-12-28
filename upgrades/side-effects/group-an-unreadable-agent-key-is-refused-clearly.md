- **Harm:** a review on 18 November 2026 showed it: when the key of the agent stands in its settings but cannot be read, every request with the ordinary agent key ended in an internal error 500, and the server said nothing about it at its start. Since 27 December 2026 it is worse: with a PIN set, such a server does not start at all, because the mark of the PIN is signed with the key (seen in the test on that day). Who looked for the cause had no word to go by.
- **Smallest change:** such a key is answered with 503 and the words "agent-key-unavailable", and the start of the server says it in one plain sentence. Nothing is repaired by itself.
- **Left out on purpose:** an agent without any key works as before. The key is not read again by itself, not written and not replaced. If it becomes unreadable while the server runs, unlocks by PIN of the last 15 minutes end and the PIN is asked for once more.

# Side-Effects Review — Group: an agent key that cannot be read is refused clearly

**Version / slug:** `group-an-unreadable-agent-key-is-refused-clearly`

**Change class:** correction — corrects: observed: a review on 18 November 2026 showed that an agent key which could not be read made every request with the ordinary agent key end in an internal error 500 — surface: the check of the key at the server and the message at its start

## Summary of the change

authMiddleware and bearerMatches tell a missing key from one that is present but no text; the start of the server names the second case. currentDashboardPinMark in AgentServer.ts gives no mark for a key that is no text, so nothing is signed with it.

## Composition

The single member is upgrades/side-effects/an-unreadable-agent-key-is-refused-clearly.md, with its plain record upgrades/side-effects/an-unreadable-agent-key-is-refused-clearly.eli16.md and its release fragment upgrades/next/an-unreadable-agent-key-is-refused-clearly.md.

## Decision-point inventory

One, by a fixed rule: is the key a text? No model is asked.

## 1. Over-block

A key written as 0 or false used to count as "no key". Now it is refused with 503. An empty or missing key is treated as before.

## 2. Under-block

None. An unreadable key matches nothing: not for requests, not for the details of the health page, not for signed links.

## 3. Level-of-abstraction fit

Simplest sound route: the one check that every protected request passes; no route changes.

## Framework generality

The check stands at the server, in front of every session. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.

## 4. Signal and authority

The server refuses with 503 where it failed with 500. It opens nothing new. A key written as 0 or false is no longer read as "no key". See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Device keys, dashboard sessions and links between machines are judged before this point and stay as they are. The reply script already keeps a reply on every answer from 500 up, so it treats the 503 like the 500 before.

## 6. External surfaces

Requests with the ordinary agent key can get the new answer 503 {"error":"agent-key-unavailable"}. Before, they got a 500 in the same case.

## 7. Multi-machine posture

Each machine judges its own key, as before. Another machine that asks a machine with an unreadable key gets the 503 instead of a 500.

## 8. Rollback cost

Revert the commit. No stored data changes.

## Conclusion

An unreadable key is now named, at the start and in the answer. The cases use invented keys only.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing grows: one comparison per request, no store, no timer.

## Evidence pointers

tests/unit/auth-middleware-live-token.test.ts, tests/unit/telegram-reply-recoverable-classification.test.ts, tests/integration/dashboard-scoped-session-token.test.ts, tests/e2e/health-detail-authed-alive.test.ts. The cases use invented keys only.

## Seen before

- **Searched:** the check of the key, its callers, and earlier changes.
- **Found:** a much larger change of November wanted this together with reading the key again and a notice; it was closed. This is only its first part.
- **Not a repeat:** on main a server with a PIN and such a key does not even start since 27 December 2026, because the mark of the PIN is signed with the key; without a PIN a request ends in the error 500. The four new cases show it.
- **Honest limit:** the fault was found by a review. How often it happened in use was not counted.

## Constitution check

One completed run, 113 standards, one possible point, answered here; the code stays.

- **The answer 503 tells a caller that the key of the agent cannot be read, although the caller has not proved who they are.** True, it names the state and nothing else: no key, no part of it, no place where it is kept. Before, the same caller got an internal error 500 at the same point, so that something was wrong could be seen before as well. The own helpers of the agent cannot prove themselves in this state, and they are the ones who need the word. A caller without any key gets the ordinary 401.

## Second-pass review

**Reviewer:** No Security Stalls, Identity and Ladder Operations, three sessions that did not write the change, read the whole difference on 27 December 2026.

**Verdict:** PASS on the code, by all three

1. An unreadable key opens nothing: not a request, not the details of the health page, not a signed link.
2. A missing or empty key is treated as before. A key written as 0 or false counted as missing before and is now refused.
3. Device keys and dashboard sessions are judged before and stay as they are.
4. An unreadable key gives no mark of the PIN. Nothing is signed or loaded with it, and no proof is accepted that was refused before. Identity ran that one function with invented input: the old one threw, the new one gave no mark for six unusable values, and a normal key gave the same mark as before.
5. If the key becomes unreadable while the server runs, unlocks by PIN of the last 15 minutes end. The reviewers find a fresh PIN right there.
6. The case with the reply script shows that the reply is kept in the queue. It does not show a later delivery.
