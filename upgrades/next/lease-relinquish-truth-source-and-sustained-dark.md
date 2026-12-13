<!-- bump: patch -->
## What Changed
Machines give up a conversation less readily. When an agent runs on several machines, a machine no longer gives up its hold on the conversation because a status record it reads is missing; a missing record now means "cannot tell", not "stuck". And when the machine that normally speaks in a conversation goes quiet, another machine takes over only after it has stayed quiet for several checks in a row, not after one missed check.

## What to Tell Your User
Nothing to do. When you use more than one machine, a brief network blip no longer makes two machines answer you at once.
