# Feedback executor git calls off the main thread (car 14), in plain words

Once an hour Echo checks which merged fixes have reached a release. For each one it asked GitHub for the list of release tags and waited for the answer with the whole server frozen: a few seconds per fix normally, up to a minute each on a bad network. Before each attempt it also read large lockfiles the same way. Now Echo keeps answering while it waits. The checks and their results are unchanged, and undoing the commit restores the old behaviour.
