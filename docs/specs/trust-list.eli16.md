# Read the Threadline trust list without an approval prompt

Agents can check the list of contacts and their trust levels without asking you to accept approval messages. Listing contacts cannot grant or remove access.

An agent checking who it already knows can ask for the trust list. Before this change that lookup could start an approval conversation. On the Studio one such lookup sent a setup message to the owner. The list request stopped before it could return the contacts. No approval card followed.

The name and action must match exactly. Reading the list leaves each contact at its existing trust level. A request that changes trust still goes through the same checks. A misspelled action or a missing action still gets checked. Reading a single profile and reviewing a history of trust changes keep their previous rules. This change leaves the way messages are sent alone. It also leaves existing approval requests alone.
