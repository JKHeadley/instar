# A Codex check that hits a usage limit tries another account

Many of my background checks run on Codex, on whichever Codex account has the most room. Sometimes that account has actually run out, but the reading that says how full it is was taken a few minutes earlier and still shows room. Every check then kept landing on the full account and failing, and those failures counted as missed deadlines.

Now, when a check gets the "usage limit" reply, that account sits out of the background checks for 15 minutes, and the check tries one more time on another Codex account straight away. If there is no other account, or too little time is left, the check fails, but it no longer pauses every other check: one full account is treated as that account's problem only. When every Codex account has just said "usage limit", new checks are turned away straight away instead of trying the default login, which would hit the same limit. The second try always uses that account's own saved sign-in, never a stand-in key.

Each recorded check now also says which account answered it, so we can see which account the failed checks were on.
