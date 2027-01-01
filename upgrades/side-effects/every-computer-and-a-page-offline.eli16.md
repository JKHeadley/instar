# Every paired computer shows up, and the web page opens without a connection

**Change class:** correction — corrects: observed: On 28 December the view of all computers left out the protection status of paired computers, one because of its address and others because they did not accept the token.; On 1 January 2027 the web page, opened without a connection, showed an error page although the browser held saved chats.; On 1 January 2027 the job for the Windows desktop package turned red on a pull request that has nothing to do with it. A signature that had become too old is the likely cause, not a proven one. — surface: the displays that show protections, job cost, job triage and blockers of all paired computers and opening the console page on the web and the check of the Windows desktop package

These three small changes share no file and are tested together.

A teacher reads out the class list, but two children have a new address and are left out each time. Nobody asks whether they are in the room. Now the teacher calls every child of the class by name, and each answers with their own signature. A child who has not learned to sign yet is written down as missing until then.

You copied letters into a notebook at home, but the notebook lay in a room that only the porter could open. When the porter was away, you could not read your own notebook. Now you have a key to that room. If the porter does not answer, you open it yourself, and a note on the door says when the letters were copied.

A guard at a door accepts a pass only if it was stamped in the last few seconds. Somebody gets a stamp, but the lift is slow, and the guard sends them away. Before, the visit was called off. Now they fetch a fresh stamp and try again, a few times at most. Somebody who was quick and is still refused is sent away at once, as before.

To undo all three, revert the change.

## Four views show every paired computer

Your agent can live on several computers. Some pages show all of them together: which protections are running, what the jobs cost, which jobs had trouble and what is blocked. To build such a page, one computer asks the others.

Until now it asked with a password-like token. That failed in two ways. Each computer has its own token, so the others often said no. And the token may only be sent to certain addresses, so a computer with another address was not asked at all. The page then had gaps, just where you want to see whether everything is protected.

Think of asking a colleague for a report by showing your own house key. It does not fit their door. A signed letter works better: they know your signature and can answer.

Your computers already know each other's signatures, and other pages use them. Now these seven reads do so too. If a computer refuses the signed letter, it is shown as missing. It is not asked again with a token.

A computer that has not been updated yet does not know the new questions. It is shown as missing until it has the new version.

To undo the change, revert it.

## The web page opens without a connection

The web page already saves the chats you have read. But the page itself had to come from your agent each time. Without a connection the browser showed an error page, and the saved chats could not be reached.

Now the browser keeps the page's own files too. When you open the page and your agent cannot be reached, or takes longer than five seconds to answer, it opens from these files, says that it is connecting, and shows the saved chats with the time they were saved.

Only the files of the page are kept this way: no message, no password, no answer of your agent. They are the same for every reader. After you sign out, the page still opens, but it asks for the PIN and shows no chat.

It works from the second visit on. If the connection hangs without an answer, the saved chats appear only after some seconds.

To undo the change, revert it.

## The Windows package check signs again after a slow start

One of our automatic checks builds the small helper program that Instar uses on Windows, starts it and asks it one question. The question carries a signature with the time, and the helper refuses it when it is more than five seconds old. That protects the helper from old questions that somebody sends again.

The check asks through PowerShell, a program that comes with Windows. On a busy computer PowerShell can need several seconds to start. An earlier repair gave it up to 20 seconds. But the question was signed before the start. If the start took longer than five seconds, the question arrived too old and was refused, and the check gave up.

On 1 January 2027 the check failed once with exactly such a refusal. We think this was the reason, but the record of that run does not show how long the start took, so it is not proven.

Now the check looks at how long its attempt took. If it was refused and took more than five seconds, it signs again and asks once more, up to five times in all. If the refusal came quickly, something else is wrong, and the check fails at once as before. The helper keeps its rule, and nothing changes for the people who use the program.
