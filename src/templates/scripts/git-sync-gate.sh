#!/bin/bash
# Git Sync Gate — zero-token pre-screening for the git-sync job.
#
# Checks whether a git sync is needed before spawning a Claude session.
# Exit codes:
#   0 = sync needed (proceed with job)
#   1 = nothing to sync (skip job)
#
# Successful sync gates report only the model tier hint on stdout.
#
# Usage: Called by the job scheduler as a gate command.
#        The project directory should be the working directory.

SEVERITY=clean

# Ensure we're in a git repo with a remote
if [ ! -d ".git" ]; then
  exit 1
fi

REMOTE=$(git remote | head -1)
if [ -z "$REMOTE" ]; then
  exit 1
fi

# Check for local changes
LOCAL_CHANGES=$(git status --porcelain 2>/dev/null | head -1)

# Fetch remote (silent, with timeout)
git fetch origin --quiet 2>/dev/null &
FETCH_PID=$!
( sleep 5 && kill "$FETCH_PID" 2>/dev/null ) </dev/null >/dev/null 2>&1 &
TIMER_PID=$!
wait "$FETCH_PID" 2>/dev/null
kill "$TIMER_PID" 2>/dev/null || true

# Check for remote changes
TRACKING_BRANCH=$(git rev-parse --abbrev-ref '@{u}' 2>/dev/null)
REMOTE_CHANGES=""
if [ -n "$TRACKING_BRANCH" ]; then
  AHEAD_BEHIND=$(git rev-list --left-right --count "HEAD...$TRACKING_BRANCH" 2>/dev/null)
  AHEAD=$(echo "$AHEAD_BEHIND" | awk '{print $1}')
  BEHIND=$(echo "$AHEAD_BEHIND" | awk '{print $2}')

  if [ "${BEHIND:-0}" -gt 0 ] || [ "${AHEAD:-0}" -gt 0 ]; then
    REMOTE_CHANGES="yes"
  fi
fi

# Nothing to do — no local changes and no remote changes
if [ -z "$LOCAL_CHANGES" ] && [ -z "$REMOTE_CHANGES" ]; then
  exit 1
fi

# Inspect divergent committed trees without modifying the checkout.
if [ "${AHEAD:-0}" -gt 0 ] && [ "${BEHIND:-0}" -gt 0 ]; then
  BASE=$(git merge-base HEAD "$TRACKING_BRANCH" 2>/dev/null)
  if [ -n "$BASE" ]; then
    SEVERITY=$(git merge-tree "$BASE" HEAD "$TRACKING_BRANCH" 2>/dev/null | awk '
      /^[a-z]/ { code = 0 }
      /^  (our|their|base) .*\.(ts|tsx|js|jsx|py|rs|go|md)$/ { code = 1 }
      /^\+<<<<<<< / { conflict = 1; if (code) source = 1 }
      END { print source ? "code" : conflict ? "state" : "clean" }
    ')
  fi
fi

echo "$SEVERITY"
exit 0
