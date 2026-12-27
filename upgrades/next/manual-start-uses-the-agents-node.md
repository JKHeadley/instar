# A server started by hand uses the agent’s own Node

## What Changed

A server that is started by hand in the background now runs with the agent’s own Node when that works. The project directory you chose stays.

## What to Tell Your User

After an update of Node on your computer, a start by hand takes the agent’s own copy first, so that the parts of your agent still fit.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After the installation, one start by hand on a throwaway agent whose shell has another major version of Node: the server must run with the agent’s own Node and report good health. One case calls the real start with a working Node of the agent and catches the command before a second server would run: it names the agent’s Node and the chosen directory. The other cases run the real resolver: a working Node of the agent is taken; a missing file, a broken link, a program that fails and a link to the same Node leave the launcher in use.
