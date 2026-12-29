# The online copy is not sent where everybody can read it

## What Changed

Before every push the agent asks whether everybody can read the address. If so, nothing is sent and the reason is said. If it cannot find out, the copy goes on as before and the answer says so.

## What to Tell Your User

Whoever copies to a private repository notices nothing. A copy to an address that everybody can read stops, and whoever asked for the push reads why. Where nobody can find out who reads the address, the copy goes on as before, and the answer to the push says so in one sentence. Everything saved on the computer and everything already online stays.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Nothing is counted. A refused push says its reason to the one who asked for it; so nobody waits for a copy that never went. The automatic push after a save would write one line into the log, but nothing in the program starts it today. With invented copies and a second folder in the place of the other side, where a copy that is sent really arrives: an address that everybody can read gets nothing, by hand and by itself after a save; the same for an address that is answered with a redirect. An address that asks for a sign-in gets the copy, and it is asked again before every push: when it is open to everybody later, nothing more goes there. Where nobody can tell, the copy arrives as before and the answer says that this could not be verified. If Git is set to push elsewhere, to a second address or to rewrite it, also while the question is still running, nothing is sent and the address set before is still there. After each refusal the saved state on the computer is the same. The question was also put to four public Git services: they hand a public repository to a stranger, and ask for a sign-in otherwise.
