#!/usr/bin/env bash
# Which way npm gets a release: over the stored key, or over npm's own connection to this workflow.
#   npm-publish-way.sh ordinary|candidate          prints "key" or "connection"
#   npm-publish-way.sh ordinary|candidate publish  the same, and refuses a stored key on the connection's way
#
# ONE repository variable decides, INSTAR_NPM_TRUSTED_PUBLISHING:
#   not set     both ways use the stored key, as before
#   candidate   signed candidates go over the connection, ordinary releases use the stored key
#   both        both go over the connection
# Anything else stops here. npm itself says nothing when the connection is refused and tries whatever key it finds,
# so a step that goes over the connection must not hold one. How to go back: docs/signed-npm-candidates.md.
set -euo pipefail

release=${1:-}
case "$release" in ordinary | candidate) ;; *)
  echo 'usage: npm-publish-way.sh ordinary|candidate [publish]' >&2
  exit 2
  ;;
esac

case "${INSTAR_NPM_TRUSTED_PUBLISHING:-}" in
  '') way=key ;;
  candidate) if [[ $release == candidate ]]; then way=connection; else way=key; fi ;;
  both) way=connection ;;
  *)
    echo '::error title=Unknown publishing way::INSTAR_NPM_TRUSTED_PUBLISHING must be candidate, both or not set. Nothing was published.' >&2
    exit 1
    ;;
esac

if [[ ${2:-} == publish && $way == connection ]]; then
  if [[ -n ${NODE_AUTH_TOKEN:-} ]]; then
    echo '::error title=Stored key on the connection::This step publishes over the npm connection but was given a stored key. Nothing was published.' >&2
    exit 1
  fi
  echo "::notice title=No stored key::npm takes this $release release over its connection. If npm asks for a login below, it refused the connection. See docs/signed-npm-candidates.md for the way back." >&2
fi
echo "$way"
