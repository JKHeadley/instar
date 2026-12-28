# Check project text against the available phone width

## What Changed

A browser may reserve part of the screen for a vertical scrollbar. In that case, a page that fits perfectly is narrower than the frame. A check that demands exactly 390 pixels can therefore report a problem even when everything fits. The browser compares the document width and the right edge of the long label with the space available inside the frame. It then forces the label onto one line and checks that the same measurement rejects it.

## What to Tell Your User

The dashboard looks and works as before. The phone layout check now accounts for the space that a scrollbar takes.

## Summary of New Capabilities

No new capability is added.

## Evidence

The Linux run reported 375 pixels inside the 390-pixel frame. The revised check exercises both normal wrapping and a deliberately overflowing line in the same browser. GitHub Linux run 52250115790 and the Mac mini passed all eight browser cases, including the check that rejects forced overflow. The Linux run reported 375 pixels inside the 390-pixel frame. The revised check exercises both normal wrapping and a deliberately overflowing line in the same browser. GitHub Linux run 52250115790 and the Mac mini passed all eight browser cases, including the check that rejects forced overflow.
