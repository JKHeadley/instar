# A saved sign-in of the owner opens only on the owner's own message

## What Changed

A saved entry can be marked as the owner's own. The helper hands it out only when the server finds the owner's message in its own record, once for one purpose.

## What to Tell Your User

You can tell your agent that a saved sign-in is yours alone. It then has to ask you each time before it uses it, and your answer counts once and for 24 hours.

## Summary of New Capabilities

A saved sign-in can be marked as the owner's own: `node .instar/scripts/secret-set.mjs --owner-only ACCOUNT password ENTRY`. Reading it then needs `--owner-message` and `--purpose`.

## Evidence

An entry without a mark causes no request. A marked one causes one request to the local server and, on a machine that does not lead, one more to the leading machine. 7 cases and one new test file fail without the change. The whole way runs once with invented data: both helper scripts against the real server, which finds an invented owner's message in its record, allows it once, and refuses it the second time, refuses the message of another person and refuses a session that cannot prove itself. Other cases hold: a forwarded, old or unknown message is refused; two asks at the same moment give one yes; a use that cannot be written down gives no; a line cut off by a crash does not hurt; a second machine cannot use the same message again; without a server a marked entry stays closed; an unmarked entry with the same value is read as before.
