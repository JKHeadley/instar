# A plain sign-in card, a button named Approve, and a start that survives a failed notice

**Change class:** correction — corrects: observed: on 28 December 2026 the sign-in card called two different accounts two copies and did not say what the person can decide, and an approval button was labelled Let it run anyway, and on 28 December 2026 a test run ended with an error although all its cases passed, twice on a free Mac of GitHub, because a notice at the start of the server failed and nobody caught it — surface: the sign-in card in Needs you, and the approval for the fix worker on the page Development and on the Feedback Drain tab, and the start of the server

These two small changes share no file and are tested together.

Sometimes the agent cannot finish signing in to an account and asks you to help. If two accounts were waiting, the card said 2 copies, as if the same message had arrived twice. It now says 2 accounts, and it asks Sign in to Claude? instead of naming a repair. The approval for the worker that writes fixes now has a button named Approve, and the sentence beside it says what you are approving. Pressing it still shows the full wording first.

At its start the server writes notices about problems it finds. If writing one failed, nobody caught that, and it could end the whole server. Now the server goes on, and its log says which notice could not be written.

To undo both, revert the change.

## The sign-in card says what you can decide

Sometimes the agent cannot finish signing in to an account and asks you to help. If two accounts were waiting, the card said “2 copies”, as if the same message had arrived twice. It now says “2 accounts”. If one account really does have two messages, the card still says “2 copies”.

The card used to be titled “Claude Code sign-in repair”. It now asks “Sign in to Claude?”. Where the longer text is shown, it says that you can finish from your phone if Accounts shows Sign in, or leave the account signed out.

There is also a worker that writes fixes. It can ask for your permission to run, because this agent could use the GitHub account that approves those fixes. The button for that used to say “Let it run anyway…”. It now says “Approve”, and the sentence beside it says what you are approving. Pressing it still shows the full wording first. Nothing is approved until you confirm it.

To undo the change, revert it.

## A failed notice at the start does not end the server

When the agent's server starts, it looks at a few things: may this computer run enough programs, is the store of reports whole, does the agent have one identity on all its computers. If something is wrong, it writes a notice for the person.

The server does not wait until that notice is written. It sends it off and goes on. If writing the notice failed, nobody was there to notice the failure, and a failure nobody handles can end the whole program. The message about a small problem would then have caused a big one.

This was seen in a test on a rented computer that allows only few programs. All checks passed, yet the run counted as failed, because of one such failure after the end of the checks. It has not been seen on a running agent.

Now a failure of these three notices is caught. The server goes on, and one line in its log says which notice could not be written and why. The text of the notice is not in that line. The person does not get that notice; that was so before.

A new check makes such a notice fail on purpose and then asks the server whether it is well.
