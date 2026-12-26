---
title: Going back a version with the server stopped
---
When a new version does not come up, `instar server rollback` (add `--dir <agent home>`) puts back the version kept beside the install. Stop the server and its launcher first and make sure no start is under way: a server that is only starting is not seen. It refuses while something listens on the server's port, and it uses only the copy on this machine, never a download. It does not stop or start the server, so start it afterwards. If it refuses, it says why, and the install stays as it was. While the server runs, `POST /updates/rollback` is the way instead.
