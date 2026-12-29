# A landed change to a screen counts as done only after somebody has used it

## What Changed

A request whose change alters something people see stays open until an agent has used it and names the page or the message.

## What to Tell Your User

When something you asked for changes a page or a message, "it is built in" is no longer enough to call it done. An agent has to use it first and write down where. You are not asked to test anything.

## Summary of New Capabilities

None. This is a correction.

## Evidence

It was seen on 28 December 2026 in a read of the finished requests. The review reads the changed files of a landed pull request once and remembers the answer until the server restarts. Six cases fail without the change. A released screen nobody has used is shown as in progress, never as "not live yet". A landed change to a page, a chat message or an approval page closes nothing, and neither does one in another repository; with a named page and message the same request closes. A change GitHub does not show closes nothing and reopens nothing. What was closed stays closed, until the person says something new. The judge cannot close a request by the release of a screen alone, nor with a document beside it whose title fits; an answered question leaves it the choice. The two lists of screens are compared and must be equal. Older cases show that a change without anything visible closes as before.
