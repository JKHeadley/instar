# One Decision Card: notices stop asking you to type repair commands (plain overview)

Several notices asked you to type a command for work the agent can do itself, and four of those commands did nothing. Those asks are gone.

- **Health notices say what is wrong in plain words.** They no longer end with "Reply fix ..." or "restart". An installed update is reported as taking effect at the next restart. Two notices keep their command: removing a local copy of instar (it deletes files in your project folder, so you decide) and a missing API token.
- **If the server keeps crashing, the lifeline notice is one plain line.** It no longer shows crash output, log paths or terminal steps. The lifeline keeps retrying on its own, as before. Nothing starts a repair session by itself, because a repair session can change code and restart the server.
- **Only people you allowed can restart or reset the server from the lifeline topic.** Status and help stay open. If you never set an allowlist, nothing changes.
- **A paused watch and the Threadline hub post no longer ask for a typed phrase.**

Nothing to set up. It arrives with the next update.
