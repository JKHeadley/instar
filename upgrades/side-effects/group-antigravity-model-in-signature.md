On Antigravity, the signature under each message leaves out the model. Seen on every message of the one Antigravity conversation in a Telegram topic on 2026-12-22; the owner asked why, and asked for the repair.
The two places that already find a Claude conversation and read its model now also do this for Antigravity.
Left out: a background check, a new setting, a new stored record. No existing setting removes the harm.

# The signature names the model on Antigravity

**Change class:** correction — corrects: observed: on 2026-12-22 the signature under messages from an Antigravity conversation in a Telegram topic named the machine and Antigravity but not the model, because the model reader did not know Antigravity's transcript — surface: the signature line under every message a conversation on Antigravity sends

## Summary of the change

Tier 1. `resolveOriginNativeSession` in SessionManager.ts, already asked at send time, returns the Antigravity conversation id from the session's run log. RuntimeOriginObserver.ts gets the path of Antigravity's transcript and the meaning of two of its rows. The two lists that name each program's home variable get one entry for Antigravity.

## Decision-point inventory

None added. A signature shows what was read, or leaves it out.

## 1. Over-block

Nothing is blocked. The message goes out with or without a model name.

## 1b. Simplest robust route

The server already looks up an unknown conversation id for Claude when a message is sent. Using that step needs no polling and also works after a server restart. Showing the configured model instead was the other way; it is empty for this conversation, and it says what was asked for, not what answered.

## 2. Under-block

- If someone opens another conversation inside the same Antigravity window by hand, the log names the newer one. The id is asked for only while none is known, so the signature keeps reading the first conversation until the session or the server restarts. It then shows the last model of that first one.
- The rows do not repeat the conversation id. The identity rests on the folder, which carries the id, inside the home the session runs under.

## 3. Level-of-abstraction fit

Each part sits beside the same part for the other programs.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md this is a recorded fact used for display. It allows and refuses nothing.

## 4b. Judgment-point check

No judgment.

## 5. Interactions

- The shared record of Antigravity topics is not opened by this step when the monitor has not opened it. Opening it after a restart would make the monitor read old quota limits in the log again. A separate reader of the same file is used then.
- The record also holds the conversation the start asked to resume. Antigravity can ignore that and open a new one, so only the log counts here. Nothing is written.
- Claude, Codex, Gemini CLI, Pi and Grok Build are read as before.

## 6. External surfaces

The signature under Telegram messages, and the same origin record for the app and Slack, gain the model's name.

## 6b. Operator-surface quality

One more word in an existing line, in the form it has for Claude.

## 6c. Delight the user

A person who switches to Antigravity sees which model is talking.

## 7. Multi-machine posture

Each machine reads the files of its own sessions. Nothing is shared.

## 8. Rollback cost

Revert the commit. The signature then ends after "Antigravity" again. No data is involved.

## Self-action

None.

## Seen before

- **Searched:** the history of `resolveOriginNativeSession` and RuntimeOriginObserver.ts, and the records under upgrades/side-effects about the signature
- **Found:** the lookup at send time came on 2026-11-18 (#3479), after an owner's report that signatures lacked the model on Claude and Codex. Antigravity was added as an engine on 2026-12-03 (#4209) and entered the list of program names, without a reader
- **Differs:** then a known transcript was not linked or not read to the end. Here the program never had a reader. This is the second time an engine arrived without the model in its signature

## Evidence pointers

- The live conversation of 2026-12-22: the run log named the conversation in 1 ms; the reader then returned gemini-4-neon-high, status observed, for the current turn.
- The live conversation, 2026-12-22 21:53: a command run as the first of its turn read the transcript and found the row with the model already there.
- tests/fixtures/telegram-origin-native/antigravity.jsonl: a real recording of Antigravity 1.5.21 from a test conversation of our own, unchanged.

## Constitutional review

One run, two points.

- "Antigravity-specific branching in SessionManager and RuntimeOriginObserver, outside a harness adapter." True for the reader: it holds one short branch for each of the six programs, and this one stands beside them. Moving a single program out would give two ways to do the same thing. The part that knows Antigravity's log stays in its adapter and is only called. No code change.
- "The fixture is apparently synthetic." It was right. The invented rows are replaced by a real recording.

## Class-Closure Declaration

unbounded-self-action: n/a. No loop, attempt or schedule is added.

## Second-pass review

**Reviewer:** Ladder Operations

First verdict: HOLD (e5a964a8). The first draft fell back to the conversation id the start had asked for. If Antigravity ignored that id, the signature could name an older conversation's model and stay there. Fixed: only the session's own log counts, and nothing is written. The test covers a requested id with no log, with an empty log, and with a log that names another conversation.

Second verdict: PASS (5a03d472), on the diff with sha256 252b31fc. In the reader's words: "The lookup binds only the conversation named by the session's run log, leaving a missing or empty log unbound even when a resume was requested, and each new user input clears the previous model. The restart lookup leaves the shared monitor unopened. I did not run the tests. Keep the manual conversation switch limitation in the record." That limitation is the first point under "Under-block".

Second version: the first screen (receipt e4a64141) failed two cases of tests/unit/framework-id-ratchet.test.ts, because the folder name was written as text. It now uses the constant that holds the same text. The path is unchanged, and scripts/lint-framework-name-ratchet.mjs passes with the baseline untouched.
