# A new agent gets a port that is really free, and setup checks that the right agent answers

## What Changed

A new agent gets a port only after a real try that it is free, and the port is held for it for five minutes. Setup says that the agent has started only when the answer comes from the start of this very agent.

## What to Tell Your User

Nothing to do. If a setup on a computer with several accounts ended with an agent that never answered, run the setup again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Nothing was measured for this record. Eight cases fail on the state before. Two put a listener on the port that the list of programs does not show, once on the own address and once on all addresses, and ask on every way a port is given out. One lets the list of programs fail and checks that the real try still decides. One starts two setups at the same time: before, one of them stopped because the list of agents was locked by the other, and now both get their own port. One asks for a port twice before the first agent is registered: before, both got the same one. It also checks that a held port is given back when a setup is broken off. Two let a stranger, an old start and the start before the handover answer, and none of them counts; no sign-in data is sent to them. One checks that setup reports a failure when neither the service nor its replacement answers. One more case, “keeps the lookup for a listener on a separate network interface”, passes before and after. It needs a second network address and the program lsof, and is skipped by name where one of them is missing.
