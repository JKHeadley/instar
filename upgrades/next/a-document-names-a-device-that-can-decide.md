# A document names a device that can decide when this one cannot

## What Changed

When a document asks for a decision inside an app that cannot confirm it is the owner, such as the Mac app on a Mac without Touch ID, it says to open the document on a device that is set up to approve. Before, it asked for an update of the app, which did not help.

## What to Tell Your User

On a device that cannot take your decision, a document now tells you to open it on one that can.

## Summary of New Capabilities

None.

## Evidence

A unit test gives the page model exactly the list of abilities the Mac app 153 sends without Touch ID. Two pictures of the real page show the old and the new sentence.
