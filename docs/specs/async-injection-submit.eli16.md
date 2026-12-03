# Async injection submit — the plain-English version

## What this change is

When a message arrives for one of the agent's sessions (from Telegram, the app, another agent, or the agent itself), the server types it into that session's terminal window and then presses Enter. The terminal program needs a moment between the typing and the Enter, otherwise it ignores the Enter. Claude Code needs half a second. Codex needs a second and a half, and gets a second Enter shortly after the first.

The server waited out that moment by putting its only worker to sleep. While it slept it could not do anything else: answer the dashboard, run health checks, handle another message, or finish a background check. Over one day on the Studio that added up to about 516 seconds (8.6 minutes) of the server standing completely still, a fraction of a second at a time. The server's own health page showed responses delayed by more than 2 seconds at the slow end, even though the computer itself was mostly idle. Several background checks kept running out of time too. We think the freezes are the main reason, and the before-and-after numbers will show whether that's right.

The fix replaces the sleep with a timer. The server sets a reminder for half a second later, goes back to its other work, and presses Enter when the reminder fires.

## What already exists and what stays the same

- The typing itself, the exact keys pressed, and the wait lengths are all unchanged.
- The safety lock around Codex deliveries (it records each delivery durably and makes sure only one writer touches a terminal at a time) stays. It is now held until the Enter has actually been pressed.
- The checker that confirms a message really submitted, and presses Enter again if it got stuck, still runs, and still starts timing from the moment Enter was pressed.

## What is new

The sleep used to protect something without anyone noticing. Because the whole server was frozen, a second message could never be typed into the same terminal before the first one's Enter. Without the freeze that could happen, and two messages would be glued together. So this change adds a small queue per terminal. If a message is still waiting for its Enter, anything else for that same terminal waits its turn: the next message, a message from another agent, a key press such as Escape, or an approval key. It waits a fraction of a second, exactly as it used to wait out the frozen server. Different terminals don't wait for each other. At most eight things can wait in line for one terminal; past that, the sender is told "not now" and keeps the message itself, so nothing piles up without limit.

There is also a guard for a subtle trap. Taking the Codex safety lock the old way freezes the server while it waits. If it ever waited for a lock that the server itself was holding during a timer, the server would stall for up to 15 seconds. The queue prevents that from happening, and as a second line of defence the lock code now refuses immediately instead of waiting.

## The safeguards, in plain terms

- If a session is closed or restarted while something waits in its line, that waiting item is dropped and reported, never typed into the new session.
- When the server shuts down, it gives waiting items up to three seconds to finish first.
- Order is kept: first message typed, first Enter, then the second message.
- If the typing fails (for example the session is gone), the caller still hears "failed" straight away, as before.
- If only the later Enter fails, that can't be reported to the caller any more, because it already got its answer. It is logged and reported in the degradation feed, and Codex deliveries are marked "outcome unknown" in their durable record, the same verdict a failure got before.
- The stuck-message rescue never presses a key in the middle of another message's typing and Enter. It waits and tries again a moment later.

## What changes for people

Nothing visible, except that the agent's server stops freezing for a fraction of a second every time a message is delivered. The dashboard and the app should respond faster, and we expect the background checks to stop timing out; the live check after the release measures both.

## What you need to decide

Nothing. This is an internal reliability fix with no settings and no new behaviour to choose. Undoing it is a plain revert.
