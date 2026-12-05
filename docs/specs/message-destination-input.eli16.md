# Clearer machine addresses for agent messages

An agent sending a message to another session needs the computer that runs the receiving session. A message addressed to `local` is for the current computer. To reach a particular peer computer, the sender supplies that computer's ID in `to.machine`. A same-agent reply gives the sender's machine ID when it is available. If the original message omits that information, the reply instructions explain how to choose the destination.

The public send endpoint already requires a destination. This change applies the same requirement when another part of the application calls the router directly. It also gives an actionable response if a terminal local lookup cannot find the named role. The sender sees where the lookup happened and how to reach a peer if that was the intended destination.

A remote send still goes through the existing recipient verification and transport. This patch can be reverted with a code update. The message history and machine registry need no conversion.
