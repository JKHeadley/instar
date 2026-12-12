---
title: Local Verify stacked start
---
If you run a Local Verify test line, you can have a pull request that is built on top of another one tested while that other one is still being tested, instead of after it merges. Ask for it by adding the base to the normal request: `stackOnPr` names exactly one base pull request, which must be running on a lane right now, and chains are refused. Use it when the dependent's branch contains the base's head; a dependent that does not is refused (`stack-dependent-not-on-base`), because its run could never count.

```
curl -X POST -H "Authorization: Bearer $AUTH" -H 'Content-Type: application/json' http://localhost:{{port}}/local-verify -d '{"pr":124,"stackOnPr":123}'
curl -H "Authorization: Bearer $AUTH" http://localhost:{{port}}/local-verify
```

A green from a stacked run is held, not recorded: it sets no GitHub status and starts no merge, and a request for that head answers `stacked-pending`. It counts only after the verifier confirms that the base merged at the head it pinned and that the final files are exactly the files that were tested. If anything else happens (a red or failed stacked run, a pushed head, a different change landing first, the base closed without merging), the held result is thrown away and the dependent gets an ordinary full run by itself. That ordinary run is owed until it is accepted: a refusal such as a full queue or an unreadable GitHub answer is tried again, also after a restart, so you do not need to ask again. The second command lists both under `stacked`: `open` is each stacked pull request with its base and whether its green is being held, and `fallbackOwed` is each dependent still waiting for its ordinary run to be accepted, with the reason and the number of tries. A `stackOnPr` request that is refused starts nothing, so send the plain request if you still want the pull request tested. Never tell a person a stacked pull request passed while it is listed as held.
