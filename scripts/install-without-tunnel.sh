#!/bin/sh
# npm runs the install scripts of a test run with this shell (src/localVerify/orchestrator.ts). One is left out: the tunnel
# program loads 20 MB from outside each time, and no test needs it.
[ "$npm_package_name" = cloudflared ] && exit 0
exec /bin/sh "$@"
