# Two checks of the agent sign in with the real key again

## What Changed

Two hooks of the agent sign in with the session's key, so the server no longer refuses their reports when the key has been moved out of the settings file.

## What to Tell Your User

Nothing to do. Your agent's checks reach its server again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Before: refused requests under this path all through one hour on one computer. After the installation the same hourly count is taken again; it should fall to nearly none. How often a session gets the marker is read once in a running session. The refusals of the third hook stay until that is decided. The real hook texts are written to a temporary folder and started as programs against a small local server that notes every request. With a placeholder in the settings and a key in the session the request is accepted. With only the placeholder nothing is sent. With both a session key and an old text the session key is used. With an old text alone everything works as before. With a clock of its own the registry hands a challenge out once, not again one millisecond before ten minutes, again at ten minutes, and at once when the session, its number or the guard changed. The end-to-end case takes the guard through the real route: the first call gets the challenge, the next one nothing, and after the proof was read the answer comes from the proof.
