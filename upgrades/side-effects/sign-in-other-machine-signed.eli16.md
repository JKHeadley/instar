# An account sign-in on another machine works from the one dashboard again

An Instar agent can live on several computers and use several accounts. Each account must be signed in on each computer. The owner does not want to walk from one computer to the next, so one dashboard does it for all: tap "Set up", open a link, paste a code back.

Behind that, the dashboard's computer passes each step on to the other computer. It showed its own access token to do so, a kind of password. Each computer has its own token now, so the others said "I do not know you". On 24 December two of our computers refused to show their waiting sign-ins. By the code, the other steps meet the same refusal.

There is already a safer way for the computers to talk. Each has a secret signature that the others can check, so no password has to travel. All steps now go that way: start, show the link, send the code, ask whether it is done, cancel. They belong in one change. A link that you can open, but whose code is then refused, would be worse than no link.

The other computer still does the work itself and still checks everything it checked before, for example that the right account was signed in. It accepts these steps only from another computer of the same agent, and only while this feature is switched on.

Two smaller things came along. A sign-in may take minutes, but the signed way gave up after 30 seconds; it now waits long enough. And a computer that does not know an account yet asks the others for its email address; that question goes the signed way too.

A computer that has not been updated yet refuses, and the dashboard says so. To undo the change, revert it; nothing is stored differently.
