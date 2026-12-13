# Scheduled jobs keep their instructions and keys out of the process list

Every program running on a computer has a launch line: the command that started it. Any other program on the same computer can read those launch lines with a standard listing tool, so nothing written there is private.

When the agent runs a scheduled job, it starts a helper program (Claude or Codex) and gives it the job's instructions. Until now those instructions were written straight into the helper's launch line. They stayed readable there for the whole job, which can last up to an hour.

Now the instructions go into a small file that other users of the computer cannot read. A tiny starter opens that file as the helper's input, deletes it, and then turns itself into the helper. By the time the helper is running, its launch line shows no instructions, and the file is already gone. Programs running as the same user could still catch the file in the instant before it is deleted. This change does not claim to stop that.

There was a second, quieter leak. The agent's sessions live inside a terminal manager called tmux. The first launch that starts tmux becomes tmux's own launch line for as long as it runs, and the agent's launches carry its access key. So if a job launch happened to be the one that started tmux, the key stayed readable for days. Now, before each launch, the agent checks that tmux is already running. If it isn't, the agent starts it with a clean command that holds nothing secret. Then it asks tmux to confirm it is running and set to stay up. If tmux can't confirm that, the launch is refused rather than risk the launch starting tmux with the key in its command.

The key is still handed to each session the same way, because other safety checks read it back from there. During the split second of each launch it is still visible, and that is a known and accepted limit. Nothing changes for people, and undoing it is a one-line change.
