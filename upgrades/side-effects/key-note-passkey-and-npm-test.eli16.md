# Three small repairs: a guard, an error text and a test

**Change class:** correction — corrects: observed: in seven days the command guard refused 126 commands of one agent for a substitution, two of the six readable ones notes beside the key read its own instructions prescribe; on 24 December 2026 two misses in the clean-up of the passkey proof were recorded without the call that failed; and one test file needed a second try in two full checks within 24 hours — surface: the command guard's pull request check, the clean-up error text of the passkey proof, and one test file

These three repairs belong to different parts of the program and share no file. They are tested together, because one long test can serve all three.

## A note beside the prescribed key read is not refused

Every agent session needs a key to talk to its own server. The instructions give it one fixed line that fetches the key. The session often puts that line in front of whatever it wants to send.

A guard looks at each command before it runs. It must make sure that no pull request is merged unseen. A command can hide a word by asking another command for it, so the guard refuses such a question whenever the text also names the GitHub program `gh`. That is right in general. But it also refused a harmless note that only mentioned `gh`, because the line that fetches the key is such a question too.

Now the guard knows this one line. It prints a key and nothing else, so it cannot hide a merge. If one letter of it differs, or another question stands beside it, the guard refuses as before. Nobody has to change how they work, and nothing is stored.

## The passkey proof names the call that failed in its clean-up

Our agent can sign in with a passkey, and it checks from time to time that this still works. After each check it cleans up: it removes the key from the browser, signs out and empties the browser's memory.

If something goes wrong during the sign-in, the report says which step failed. If something goes wrong during the cleaning up, the report only said "error". Last night that happened twice in a test, and we could only guess which step it was.

Now the cleaning up reports the step as well. It uses the same short list of fixed words as the sign-in. It never writes down an address, an account or a key, because an unknown message is recorded only as "unlisted".

Nothing else changes. The check decides exactly as before whether the passkey works, and the cleaning up does the same steps in the same order.

## The npm hint test writes no new program for each case

One of our tests checks what happens when publishing to npm is refused. It must never publish anything for real, so it puts a small fake npm in the way of the real one.

Until now it wrote that fake program anew for each of its six cases. A Mac inspects every new program before it runs for the first time. When the computer is very busy, many programs wait in line for that inspection. Then our test ran out of time, although nothing was wrong.

Now all six cases use the same fake program, and only the text it reads differs. The Mac inspects it at most once. Other tests with fake programs already work this way.

What the test checks has not changed, and the real npm is still never started. We chose this instead of a longer time limit, because a longer limit had already been tried and was not enough.
