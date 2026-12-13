# Revert detector, account log and placement fixes (car 10), in plain words

After every restart, and every six hours, Echo looked through its git history for reverted changes, running up to about 400 git commands one after another while the server could do nothing else. Now it waits for each one without freezing the server.

Echo also wrote a line to a shared account log about once a minute even when nothing had changed; that log reached 132 MB and is copied to every machine. Now it writes only when something changes. And every 15 minutes each machine re-read the whole Chief of Staff journal even when it had not changed; now it skips that.

Nothing is deleted and undoing the commit restores the old behaviour.
