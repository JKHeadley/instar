# Canary and Chief of Staff tick fixes (car 11), in plain words

Every five minutes Echo checks its sessions' transcripts for signs of a lost context, reading the new part of about 40 files in one go. Usually that freezes the server for a fraction of a second, but after a reset it can be several seconds. Now it lets the server answer between files.

Every 15 minutes the Chief of Staff check read its whole journal twice and worked through every project twice. Now it does each once.

Undoing the commit restores the old behaviour.
