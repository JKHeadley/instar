# One refused read on the maturation page no longer ends the sign-in of every open page

## What Changed

On the maturation page of the dashboard, one refused read no longer signs you out everywhere. If your sign-in has really ended, the page says so.

## What to Tell Your User

Nothing to do. If the page asks for your PIN again, unlock it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tried on 26 December 2026 with the real page code and invented answers: six situations were wrong on the old page and right on the new one. No time was measured. The new test file opens the page itself with invented answers. It covers: a refused read, readable or not, keeps the page and the shared sign-in and says so; both answers with which the server ends a sign-in lock the page and give the reason; a late answer to an earlier sign-in ends nothing, also with the same key; when another page has signed in again meanwhile, only this page locks; a sign-in made elsewhere while the page was still checking its own is not taken over; however often it is unlocked, one refresh runs. All eight cases fail without the change.
