# One helper limit per machine

Every agent on a computer limits how many AI helper programs it starts at the same time. All agents count their helpers in one shared list, but each used its own limit. An agent with a limit of 8 refused to start anything while its neighbour, with a limit of 14, had 12 running. The computer had room, and the agent went quiet anyway.

- Each process now also writes down its limit. Everyone uses the highest limit of the processes that are running, but never more than the memory of the computer can carry. That ceiling is between 4 and 64.
- When a process ends, its limit and its helpers stop counting.
- The shared list could also be damaged. It was then read as empty, and everyone could start their full number again. Now the damaged file is kept aside and new starts wait for up to five seconds. In that time the running processes write their helpers in again.
- A list that does not exist yet is still an empty list.
