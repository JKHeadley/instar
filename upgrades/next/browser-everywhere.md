<!-- bump: patch -->
# Every agent closes the browsers it opened and finished

## What Changed

Every agent on a Mac now asks the browsers it opened itself to quit when it is finished with them. Until now only a development agent did, and the others only took a note.

Its own means: an ordinary Chrome that the agent's launcher started with a profile folder of the agent and wrote down. Finished means: the agent said so, the time it declared is over, or its session is gone and the browser was idle for half an hour. The browser is asked once and never forced.

It stays open whenever the agent cannot be sure: text is typed and not sent, also inside a frame or a component of the page; a frame comes from another site; a tab does not answer; a download runs; or somebody used the keyboard or mouse in the last five minutes.

## What to Tell Your User

Your agent now closes the browser windows it opened itself once it is finished with them, so they no longer pile up on your Mac. Your own browser is never touched, and a window with unsent text stays open. If you want your agent to leave them all open, tell it so.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On one Mac, from 25 to 26 December 2026, 21 finished browsers were asked to quit; none had to be asked twice. On 26 December the check was tried on a real page: text in a field, in a frame, in a page component, and in a field and a text area whose starting value moves along with the text. The old check found only the first; the new one finds all five, and still reads untouched preset fields as empty.
