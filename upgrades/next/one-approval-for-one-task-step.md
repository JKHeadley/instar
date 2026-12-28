# An approval to sign a file is found on every machine of the agent

## What Changed

An approval you gave for signing a file counts on every computer of your agent, for exactly that file, signer, account and destination, and until the time it was given for.

## What to Tell Your User

Nothing to do. If a card asks again, it says why, for example that an earlier attempt may have finished.

## Summary of New Capabilities

Before asking the owner about signing a file, the agent asks `POST /trust/task-step`; an approval given for the same step is found on every machine. After signing, `POST /trust/task-step/done` keeps the first result.

## Evidence

To be looked at after the installation: with an invented file and an invented signer, two machines of a test agent ask for the same step; one card, one assignment and one result. Two machines that ask at the same moment get one assignment and one word that another has it. Another name of the task, another step or a later time open no second card, and the first time limit stays. Each of the six facts, when changed, leads to a new question. After a restart between signing and answering, the same worker goes on. A withdrawn approval, a change of the leading machine and a caller that names another machine never lead to an assignment. A machine that leads anew and lacks the earlier records waits without a card, and the approval counts when they arrive; when they never come, one question opens and the earlier approval is not used again. Two attempts at the same moment leave one file, and an unsigned copy is refused. End to end: the real server, an invented agent and an invented signer.
