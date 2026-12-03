#!/bin/bash
# FIXTURE — the scope-coherence reset as origin/main 8a913a6197 shipped it in the
# GENERATED session-start hook (PostUpdateMigrator.getSessionStartHook, source
# lines 21337 and 21950-21959), rendered verbatim (TS template escapes \$ -> $),
# with the surrounding if-blocks closed. Used by
# tests/integration/scope-coherence-old-reset-repro.test.ts to reproduce, from a
# real run, what today's hook does against an authenticated server
# (docs/specs/scope-coherence-per-session.md, Problem statement + Tests).
# Regenerate: git show 8a913a6197:src/core/PostUpdateMigrator.ts | sed -n '21337p;21950,21959p'
INSTAR_DIR="${CLAUDE_PROJECT_DIR:-.}/.instar"
if [ -f "$INSTAR_DIR/config.json" ]; then
  PORT=$(python3 -c "import json; print(json.load(open('$INSTAR_DIR/config.json')).get('port', 4040))" 2>/dev/null || echo "4040")
  HEALTH=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:${PORT}/health" 2>/dev/null)
  if [ "$HEALTH" = "200" ]; then
    echo ""
    echo "Instar server: RUNNING on port ${PORT}"
    # Reset scope coherence state — prevents accumulated counts from prior sessions
    # leaking into this session and causing false-positive hook triggers.
    # Endpoint: POST /scope-coherence/reset (routes.ts)
    curl -s -X POST "http://localhost:${PORT}/scope-coherence/reset" -o /dev/null 2>/dev/null || true
  fi
fi
