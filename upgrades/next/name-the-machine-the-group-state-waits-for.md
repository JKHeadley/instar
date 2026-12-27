# The log names the machine the shared conversation state waits for

## What Changed

The server log names the machine that keeps the shared conversation state from being ready.

## What to Tell Your User

Nothing changes on any screen. If conversations are not shared between your machines, the agent can now see at once which machine is missing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: that the line stands in the log of each machine and names the machine known to be missing. One case runs two members over real sockets: with only a refused address the line says so, with a refused and a sleeping one it names the machine without that remark, and after one answer the machine is named no more. A second case covers the step before, with two machines of which one confirms in between.
