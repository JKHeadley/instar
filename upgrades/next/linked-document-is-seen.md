# The request check sees a document our reply links to

## What Changed

The record of what a person asked for looks for a delivered document before it says how a request stands. It looked only at documents filed under the same conversation, and some are filed elsewhere on purpose. It now also names the documents a reply in that conversation linked after the request, and says that they may belong to other work. A linked document finishes a request only if it is plainly the thing asked for.

## What to Tell Your User

When I hand you a document by its link, the list of your open requests knows about it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The tests run the real store, intake and review with a made-up judge: the judge reads the linked document apart from the filed one; a link given before the request, or in another conversation, is not named; a link never counts as a change of what was asked, so a stuck request still shows as stuck. One test runs the real server: a document filed under another conversation is found by the link in a reply, a link to no document is not.
