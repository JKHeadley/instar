way="$(bash scripts/npm-publish-way.sh candidate publish)"
if [ "$way" = key ]; then test -n "$NODE_AUTH_TOKEN"; fi
version="$(basename "$TARBALL" .tgz)"
version="${version#instar-}"
# Up to three tries: an outside signing-log or registry error (TLOG_CREATE_ENTRY_ERROR, run 48787955868)
# otherwise needs a hand re-run. Before every retry, read the registry for this exact version: if it is
# already there, an earlier try published it, so never publish again; verify-candidate checks its bytes.
for attempt in 1 2 3; do
  if [ "$attempt" -gt 1 ]; then
    if [[ "$(npm view "instar@$version" version --prefer-online --registry https://registry.npmjs.org 2>/dev/null)" == "$version" ]]; then
      echo "::warning::instar@$version is already on the registry after attempt $((attempt - 1)); not publishing again."
      exit 0
    fi
  fi
  # npm's output is printed as usual and also kept, so a retry can recognise the registry's refusal.
  log="$RUNNER_TEMP/candidate-publish-$attempt.log"
  set +e
  npm publish --provenance --access public --tag signed-candidate --registry https://registry.npmjs.org --ignore-scripts "$TARBALL" 2>&1 | tee "$log"
  status="${PIPESTATUS[0]}"
  set -e
  if [ "$status" -eq 0 ]; then exit 0; fi
  # On a retry only: the registry refusing this exact version as already published means an earlier try's
  # upload worked even though npm reported a failure (the read above can lag by minutes). Never on try 1.
  # The version must be the whole token: the refusal line ends with exactly ": <version>." (a longer
  # version that merely starts with this one does not match). Dots are escaped for the pattern.
  refused=no
  version_re="${version//./\\.}"
  if grep -qx "npm error code E403" "$log" &&
    grep -qE "^npm error 403 .*You cannot publish over the previously published versions: ${version_re}\.$" "$log"; then refused=yes; fi
  # A refusal on try 1 means the version was there before this run uploaded anything: never accepted later.
  if [ "$attempt" -eq 1 ]; then first_refused="$refused"; fi
  if [ "$attempt" -gt 1 ] && [ "$refused" = yes ] && [ "$first_refused" = no ]; then
    echo "::warning::The registry refused attempt $attempt because instar@$version was already published by an earlier attempt; not publishing again. verify-candidate proves the registry bytes match this run's tarball."
    exit 0
  fi
  if [ "$attempt" -eq 3 ]; then
    echo "::error::Candidate publish failed after three attempts."
    exit "$status"
  fi
  echo "::warning::Candidate publish failed (attempt $attempt/3); retrying in $((attempt * 15))s."
  sleep "$((attempt * 15))"
done
