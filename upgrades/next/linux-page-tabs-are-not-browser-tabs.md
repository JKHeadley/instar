# On Linux, tab controls inside a page no longer count as browser tabs

## What Changed

The browser script for Linux (x-drive.py) refuses a window with more than one browser tab. Tab controls that a page draws itself no longer count. A tab control whose place can not be found out still counts, so the script refuses as before.

## What to Tell Your User

If your agent works in a browser on a Linux computer, it can now use pages that have tabs of their own, such as settings pages with several sections.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026, outside the test runner: the old script refused both pages with tab controls, the new one reads them, and every refusal that has to stay stayed. It was not tried on a real Linux window. Seven new cases run the shipped script against a made-up window. Two are planned to fail without the change: a page with seven tab controls, and tab controls in a frame inside a page. Five are controls that pass before and after: two browser tabs, two visible pages, a tab whose way up breaks off or never ends, a tab in one of the documents of the browser itself, and a plain page. The change was not tried on a real Linux window.
