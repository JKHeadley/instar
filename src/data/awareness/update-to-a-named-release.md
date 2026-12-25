---
title: Updating to one named release
---
`POST /updates/apply` installs the newest release. To install one named release instead, I send `{"version":"1.3.2471"}` with it, from the machine itself: same installer, same holds, same restart. It answers `400` for anything that is not a plain release number, `403` for a call through the tunnel, and `409` with the reason when another install runs or the previous copy is held. A machine that may run tests for another one answers `409` and names `POST /updates/apply-exact`, which keeps it on the version of the machine that leads. When the newest release on npm is behind the one I need, this is the way.
