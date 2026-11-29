<!-- bump: patch -->

## What Changed

A disposable agent now starts with its public tunnel turned off. Setup used to switch the tunnel on for every new agent, so a throwaway agent made in a temporary folder, with an expiry time, under a test-deploys folder, or in a test-as-self home would open a public web address on first start unless someone remembered to turn it off first. Setup now leaves the tunnel off for those agents. The test-as-self harness now also forces the tunnel off for whatever target it is given and checks it before it starts the server. Ordinary agents, including ones made with the keep option, still get the tunnel on as before (the keep option only controls how long a test home lasts, so a kept test home stays off), and anyone can still switch it on later in the agent's settings.

## What to Tell Your User

If you make a throwaway test agent, it no longer opens a public web address by default. Your real agent is unchanged. If you do want a test agent to have a tunnel, you can turn it on afterwards.

## Summary of New Capabilities

Setup records the tunnel as off for disposable agents, and tests cover both the disposable and the keep cases.
