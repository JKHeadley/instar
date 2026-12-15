---
title: Who used the agent token
---
Each server keeps an hourly record of requests that presented the agent token, in `.instar/logs/auth-callers.jsonl` (mode 0600, rotated at 5 MB, two old files kept). A row gives the hour, the outcome (`accepted`, `wrong-token`, `agent-id-mismatch`), the method, a route class, the socket address, any forwarding header as an unverified claim with its source, whether the agent-id header was sent, and a count. It never holds the token or any part of it, the query, bodies or other headers.

- Only `accepted` shows the token was used; the other outcomes are attempts.
- The route class is the first path segment only when it names a route this server registers, otherwise `other`.
- `forwardedAddr` is what the caller claimed. Any local client can set that header, so the socket address is the only verified address. Through the tunnel the socket reads as loopback.
- Each machine records only its own incoming requests; read the file on the machine in question when a token may have been exposed.
