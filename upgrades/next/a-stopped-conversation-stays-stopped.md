# A conversation you stopped stays stopped until you write again

## What Changed

After a stop the minute check starts nothing for that conversation and does not announce that it could not be restored, until a newer message arrives. This also holds after a server restart.

## What to Tell Your User

If you stop a conversation, it stays stopped until you write there again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In the trial on the installed version the server started the stopped conversation again in both tries without a new message. The same trial is repeated after the installation, with a wait of five minutes and with a server restart. With a dead session, one unanswered message and the real stop record in a temporary folder: after a stop five rounds of the check start nothing and announce nothing, and neither do two more after the check and the record were opened anew, as after a server restart. The same holds for an older unanswered message when everything was stopped from elsewhere, and for a stop that arrives while a recovery is being tried. A message written after the stop brings the conversation back, and so does a death without a stop while another conversation was stopped.
