# Only the real Telegram connection can ask itself to restart (plain-English overview)

**Change class:** correction — corrects: observed: feedback item feedback-51b64aa0-17f5-4851-8679-030adf2d2264 (a caller holding only the Bearer token, without the lifeline secret, could make the server write a real lifeline-restart signal once a day after the guard had armed), first fixed in PR #3466 and re-cut on main 7ebf6d92 — surface: the lifeline restart signal on the internal Telegram routes

Each agent has a small helper process, the lifeline, that brings Telegram messages to the agent's server. When the lifeline runs older code, the server can leave it a note asking it to restart onto the current version. The server also checks a secret that only the real lifeline knows, so it can tell the lifeline apart from anything else on the computer that holds the agent's ordinary access token.

The problem: even after the lifeline had proven it knows the secret, a request without the secret could still make the server leave the restart note, once a day. Anything holding just the ordinary token could keep restarting the lifeline daily.

Now, once the guard is armed (normally when the lifeline proves itself), a request without the secret never leaves the restart note: such a request has no right to restart the lifeline, whoever sent it. Before that point nothing changes: a lifeline still on older code is still asked to restart, at most twice a day, which is how it gets onto the new version in the first place. A request that does carry the secret is handled as before.

## Seen before

- **Searched:** the guard's history and open pull requests (18 Dec 2026).
- **Found:** PR #3466 (18 Nov 2026), the same fix written by the feedback executor, never landed.
- **Differs:** main still allows one restart note a day after the lifeline has proven itself.

How we checked it: the test proves the lifeline, then sends requests without the secret for thirty simulated days, in both the watching and the refusing modes, and confirms no restart note is ever written.
