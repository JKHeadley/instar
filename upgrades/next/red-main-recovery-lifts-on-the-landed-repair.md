<!-- bump: patch -->

## What Changed

Local Verify recovers from a red `main` faster. (a) When `main`'s new head has exactly the merge tree of a PR verify that passed every gating lane on the red head, the main-red hold lifts for that red head while the full `main` verify still runs; a failure of that verify moves the red head and the hold re-arms. (b) On the move back to green (or that lift), only PRs whose latest record failed against the red head or a head built on it are re-run, once per red episode; failures on other bases stay as they are. (c) While `main` is red, a repair candidate whose green record was built on an older base is verified again against the new `main` head instead of staying at `repair-only`.

## What to Tell Your User

Nothing to do. If your agent runs its own test line, a broken main stops blocking other work as soon as its fix lands.
