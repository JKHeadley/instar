# The message check knows the address of our own public pages

## What Changed

The check that questions unknown links in a message named the wrong address for our public pages. It now knows the right one, telegra.ph, as an exact host.

## What to Tell Your User

A message with a link to a page your agent published is no longer held up because of that link.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One report of 21 July 2026, checked again in the main line on 25 December 2026. The test sends the real address and three that only look like it: telegra.ph.example.com, a foreign host with telegra.ph in its path, and eviltelegra.ph. Only the real one passes, and no link is opened.
