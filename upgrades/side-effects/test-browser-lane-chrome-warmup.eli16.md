# Tests That Use a Real Browser Warm It Up First

**Change class:** capability — ladder: not applicable: no config flag, the shared browser-lane test setup starts and closes one throwaway Chrome before a real-Chrome file's cases

## What this is

Some tests open a real Chrome. On a busy test server the very first Chrome start in a test file is slow, sometimes over the 30-second limit, so whichever test happened to run first failed while the rest passed in a second or two. One file already had a warm-up for this; another file without one failed the same way.

## What changes

The shared setup every real-Chrome test file already uses now opens and closes one throwaway Chrome before that file's tests start. The warm-up fits inside the time the setup already had, and is skipped if too little is left. If it fails, the tests still start their own Chrome. After closing it, the setup checks that no program is still using the warm-up's private folder. If the warm-up's browser cannot be confirmed gone, that test file stops rather than run beside it.

This started from an earlier proposal (#4725) and was tightened after review. The earlier proposal is left as it is.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the history of the browser-lane setup, and earlier first-launch failures of the real-Chrome files
- **Found:** 2026-12-12 #4000 added a warm-up to one file; 2026-12-14 another file failed its first case at 32.7 s in GitHub's run 49192203639
- **Differs:** moves the warm-up into the shared setup so every real-Chrome file gets it

## What to decide

No action is needed from the owner.
