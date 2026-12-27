# An order between sessions closes with the letter that brings its result

## What Changed

When one part of your agent finishes work that another part ordered, its answer can now close the order. Before, a second step was needed, and it was often left out, so finished orders stayed in the list of open ones.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

`"closesOrder":"ord_..."` in `POST /messages/send`: the delivered letter closes that order and is its proof. The answer says `orderClosed`, or `orderNotClosed` with the reason.

## Evidence

The cases send real letters through the routes with made-up sessions. The new cases: the letter with the result closes its order and is named as the proof; a number that only stands in the text, a sender who does not owe the order, another receiver and a letter that still waits leave it open; a wrong number is refused before anything is sent; a row nobody confirmed is not among the open orders. On the state before, four cases fail.
