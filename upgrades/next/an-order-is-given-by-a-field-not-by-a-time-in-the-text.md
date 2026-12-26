# A time in a letter between sessions no longer files an order; one field does

## What Changed

A letter between two sessions becomes an order only when its sender says so with the field orderDueAt. A time in the text files nothing any more. The session that gave an order now really gets its list of late ones in the morning.

## What to Tell Your User

Nothing to do. The number of open promises goes down by itself within seven days, because the old guesses end by then. On the first morning after the update the sessions get the late orders that have piled up; that is expected and comes once.

## Summary of New Capabilities

POST /messages/send accepts orderDueAt, an ISO time with a zone. The answer says orderRecorded with the number of the order, or orderNotRecorded with the reason.

## Evidence

Counted on 26 December 2026 in the order store and in the record of sent notices of one running agent. No time was measured. New cases cover: a time in the text files nothing; a letter with the field is one order with its receiver, date and result; the same letter sent twice stays one order and to a second session is a second one; six wrong uses are refused before anything is sent or stored; a letter whose order cannot be recorded is sent and the answer says why; the switch for orders is off; an old row keeps its confirmation; the morning list reaches a session that only named itself, once a day and also when it starts later that day; old rows get into no list. Nine cases fail without the change. The rule that a report starts no ended session, and a letter without that mark does, is untouched and has its own cases.
