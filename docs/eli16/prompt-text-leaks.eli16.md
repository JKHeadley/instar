# Keeping private text out of error reports, in plain words

## What the problem was

Your agent constantly asks a language model small questions in the background. Examples: "is this message safe to send?", "did this session stop for a good reason?", "what is this conversation about?". To ask, it starts helper programs. One is tmux, which types text into a waiting session. Others are command-line tools such as claude and codex.

When a helper program fails, the computer produces an error message. That message repeats the exact command that was run. For these helpers, the command contains the question itself: the prompt, which can hold pieces of your conversation, the text being checked, and file locations on your computer. When you type a message to a session and the hand-off fails, the command holds your message.

Several places in the agent took that error message and wrote it straight into its logs and into its "degradation reports". Those reports are sent to the Instar maintainers as feedback, so that problems get fixed. Private text therefore left the machine inside routine error reports. One of these paths produced 151 such reports.

## What changed

There is one new rule: when something fails, say what kind of failure it was, never what was being said. A small helper now turns any failure into a few safe facts:
- a fixed failure type from a short closed list, such as "rate limit", "timeout", "sign-in problem" or "program exited with an error";
- the exit number;
- the stop signal, if there was one;
- whether it timed out.

For tmux it also gives one short fixed reason: "session not found", "command too long", "timed out", "could not start" or "error". The text the program printed is read to choose that reason, but it is never copied.

Every place that leaked now uses these safe facts:
- background prompts sent to the subscription session pool;
- starting a new pool session, whose command also held the sign-in credential;
- the pool's start-up self-check;
- the router that falls back from one Claude path to the other;
- the check that judges whether a session stopped for a good reason;
- the router that moves a call to another provider when the first one fails;
- the safety switch that pauses model calls after a rate limit;
- handing your message to a session.

## What stays the same

The agent still notices failures, still falls back, still pauses after a rate limit for the right length of time, and still retries the way it did before. Parts of the agent read a provider's error to spot a rate limit, so those errors keep the provider's own explanation inside the program. Only the copies written to logs and reports were cleaned. The check that judges stops keeps two pieces another team owns: the short excerpt of a reply that was not valid JSON, and the values of a reply that failed validation.

## One thing that gets better as a side effect

A prompt that happened to mention words like "quota" could make a simple tmux typing failure look like a rate limit. That paused every model call for up to fifteen minutes. The failure message no longer contains the prompt, so this can no longer happen.

## Why the pool sometimes falls back

When typing a prompt into a pool session fails, the agent sends the call down the paid path instead. The code does not show which failure is behind the reports seen so far. One likely cause: a pool session's program has exited and tmux has closed it, and nothing checks that the session is still alive before it is used. The new reports will now say "session not found", "command too long" or "timed out", so the next reports will show which one it is, without carrying any private text.

## What you need to decide

Nothing. This is a privacy fix to existing error reporting and needs no settings.
