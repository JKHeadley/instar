# A message to a name that is no agent now fails at send time

**What changed.** When a session sends a message whose `to.agent` is not any agent registered on this machine, the send now fails at once: `POST /messages/send` answers 502 with `phase: "failed"`, `failureReason: "unknown-agent"` and a plain notice, and the sending session gets a delivery notice. Before, the message was parked in a drop folder that no agent would ever read, and the sender was told only "queued".

**Why.** On 8 Dec 2026, one job session put session names (for example `echo-chief-of-staff`) in `to.agent` for three and a half hours. 48 answers, including "M5 restored" and "Hold M5 window", were parked and never read. That cost an M5 install window, and the sender never learned.

**What stays the same.** A message to an agent that is registered but not running is still parked for it and read when it starts. A message to a session name of this agent that no session holds already failed with a notice; that is unchanged. When `to.agent` looks like one of this agent's session names, the notice says exactly how to address it.

## What to Tell Your User

Nothing. This only changes how the agent's own sessions hear about a message that could not be delivered.
