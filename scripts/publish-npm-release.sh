#!/usr/bin/env bash
set -euo pipefail

if [[ ${INSTAR_NPM_RELEASE_TAG:-} != fleet ]]; then
  echo 'The fleet release tag is missing or incorrect. Nothing was published.' >&2
  exit 2
fi

# The one packed file of this release (scripts/released-package.mjs pack). An EMPTY name means that packing failed: then
# the folder is published as before, and npm runs prepublishOnly itself. A named file that is not there stays an error.
[[ $# == 1 ]] || { echo 'usage: publish-npm-release.sh /absolute/path/to/the/packed/file.tgz' >&2; exit 2; }
if [[ -z $1 ]]; then
  echo '::warning title=Release not packed once::npm gets the folder as before, and our own machines wait for npm with this version. See the step "Pack the release once".'
  shift
elif [[ ! -s $1 ]]; then
  echo "::error title=Packed release is missing::$1 is not there or empty; nothing was published" >&2
  exit 1
fi

# Stops on an unknown way, and on a stored key where npm's own connection is to be used.
bash "$(dirname -- "${BASH_SOURCE[0]}")/npm-publish-way.sh" ordinary publish > /dev/null

if [[ ${INSTAR_NPM_PUBLISH_HOLD_HINT:-} != true ]]; then
  exec npm publish "$@" --provenance --access public --tag fleet
fi

if ! log=$(mktemp); then
  exec npm publish "$@" --provenance --access public --tag fleet
fi
trap 'rm -f -- "$log"' EXIT

# Keep the original output visible and preserve npm's exit status.
set +e
npm publish "$@" --provenance --access public --tag fleet 2>&1 | tee "$log"
status=${PIPESTATUS[0]}
set -e

if (( status != 0 )) &&
  grep -Eq '^npm (error|ERR!) code E403$' "$log" &&
  grep -Eq '^npm (error|ERR!) 403 403 Forbidden - PUT https://registry\.npmjs\.org/instar - Your account has been temporarily suspended due to a recent security-sensitive action\.$' "$log"; then
  echo 'npm publishing is temporarily suspended. For an opt-in development build, see https://github.com/JKHeadley/instar/blob/main/docs/development-releases.md#npm-account-suspension' >&2
fi

exit "$status"
