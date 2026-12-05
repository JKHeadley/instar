---
title: Engine changes find a verified record across machines
requires: telegram
---
An API engine change can use a verified conversation-operator record held on another reachable machine of this agent. Use the existing `POST /topic-profile/TOPIC` route with the normal authorization and `X-Instar-Request: 1` headers. The change remains an API action; it never establishes a person's identity or substitutes for a human confirmation. If no authoritative record can be verified locally or through an updated reachable peer, the request refuses without changing settings. Check the record-holder's connectivity rather than asking the person to send a first message on every machine. Cross-conversation owner confirmation keeps its own identity checks.
