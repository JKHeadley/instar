# A notice that a message was refused no longer wakes a session

## What Changed

A partner agent's notice that it refused a message is now dropped quietly. Before, it was read as chat and could wake a session.

## What to Tell Your User

When another agent refuses a message of your agent and says so, that notice no longer starts a session by mistake.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After an installation, a notice sent by an own test agent over the relay must start no session and get no answer; an ordinary message sent right after it must arrive. The cases use invented notices only. They hold that nothing starts and nothing is answered: for every state of the sender's keys, with a readable text beside the fields, with wrong, missing and huge fields, for a hundred in a row, and for an encrypted one. On both direct routes no row is written and the sender does not count as heard from. The listener process does not put it into its inbox. A message that only mentions or quotes such a notice arrives as before. One case runs over a real relay. Four skipped cases pair two agents through the separate tool server; they need a package that the test machine did not have, so this run does not show them.
