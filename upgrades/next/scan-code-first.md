# The code to scan comes before the whole dashboard is loaded

## What Changed

On a computer without a sign-in the code to scan is there after about two seconds on a slow line, where it took about seven.

## What to Tell Your User

When you open your dashboard on a computer that is not linked, the code to scan comes much sooner, above all on a slow line. The page itself looks as before, and “Use your PIN instead” is still there. A computer that is signed in opens the dashboard as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: the same measurement through the public address, with the same speed of the line. The aim is a usable code in under five seconds. The cases run the shipped function and the shipped lines of the start page: going to the code with exactly two public questions, coming back in four ways without a circle, a saved sign-in, a waiting ticket, an old link, a phone, a preview, refused and unreadable answers, a store of keys that fails or is blocked, a sign-in that arrives while an answer is on its way, and a decision that takes too long. Tried by hand in Chromium at 390 and 1280 and in WebKit, the engine of Safari: to the code, back with the PIN, and a reload after it. A second session looked at it in Safari 26.6 on a Mac, in private windows, with a throwaway agent on the same machine: the code to scan came by itself, a server with linking switched off showed the ordinary sign-in, a server that does not answer showed it after three seconds, and after “Use your PIN instead” a reload stayed on the dashboard and did not go to the code. The error list of Safari was not looked at.
