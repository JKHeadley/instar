# When an agent's server is down, you now hear it, and hear once more when it is back

## What Changed

When an agent's server is down and cannot be repaired, a neighbouring agent now sends one message: which server, since when, and that messages to it are not answered. A second message says that it is back.

## What to Tell Your User

Nothing to do. If a server is down for longer, you get one message, and one more when it is back.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Checked on 26 December 2026: with the rule as it is, alerts that only inform were refused in 4 of 12 readings. A run of the changed script with invented agents gave one message after the third look, none in the fourth, and one after the server was back. The real watchdog script is run as a program against a real route and a real Telegram adapter; only the last network call is caught. Eighteen cases with invented agents: one message however long the outage lasts and one when it is over; a server that comes back before the third look; one that answers at the last look before sending; a server that was paused on purpose, also when another one uses its port; the same server down again; two servers at once; helper jobs in the folder of an agent, which are no servers; an agent whose launcher has another name; a start that was never recorded; a name that does not fit; a neighbour that is gone; a neighbour that lost the receipt, with and without a restart; one without a connection; and one whose notice Telegram refused for good; a neighbour that has not been updated yet; settings that cannot be read; an agent that was uninstalled. A second file sends the texts straight to the route: the list, eight small changes of a text that are all checked as before, the credential wall, an organization's rule, the limit on notices, three outages of one server within six hours, a notice that Telegram did not take at first, an owner who chose quiet, and another text under the same source and id, which stays held where only chosen notices are sent. Thirty-nine cases fail without the change. The last step, delivery by Telegram itself, is not part of the proof.
