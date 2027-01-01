# A letter that waited behind a menu is no longer lost when its session is replaced

## What Changed

A letter between two sessions that waited behind an open menu is no longer lost when its session is replaced: it is sent once more, and if nobody reads it, its sender is told. Also, more exact than in an earlier note: a problem you agreed to send can be repaired; before the change becomes public it is compared with your report, and it is held back if it repeats six words in a row or a word our code does not know. An idea told in other words is not found.

## What to Tell Your User

Nothing to announce. If somebody asks why a session did not react to a letter: a letter that waited while its session was replaced is now sent once more, and otherwise the sender hears of it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change exactly four new cases of the 106 in the four test files that need it fail: the letter is not sent again, the question does not exist (two cases), and the server does not ask it. The other new cases pass with and without the change; they hold that nothing is ever typed twice. With the change all 106 pass. The new cases use the real retry manager with a real store of letters and the real part that holds texts behind a menu. They show four sides. Held for a long time: nothing is sent again. No longer held and not read: sent again exactly once, then the sender is told. Typed in the meantime and found in the transcript a little later: not typed a second time. Held anew after a pause: the wait begins again. One more case holds that the server really asks the part that holds the texts. Another uses the real store in which letters for a Codex session wait: such a letter counts as held until it is typed or closed, after a restart of the server too, and a letter of another session does not count.
