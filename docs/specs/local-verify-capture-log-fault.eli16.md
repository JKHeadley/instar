# Keeping the test result when even the error note fails

When a local verification run fails, it tries to save private details about what went wrong. If saving those details breaks, the run writes a short note in its log saying so, and carries on with its real result.

But that note was written with no protection. If the log itself broke at that moment, the error from the log could escape and take the place of the run's real result, so a clear test failure could turn into a confusing different error. The original #3739 guarded this; the code that landed in #4669 did not.

This change wraps just those two notes so a broken log cannot escape. When the log works, the note is written once, exactly as before, with no error wording in it. Two new tests make each kind of detail saving fail on purpose, once with a working log and once with a broken one, and check that the run's failed result and its reason come out the same as a run where nothing broke. Nothing else about how runs are judged, retried or cleaned up changes.
