// The verdict of one tone-gate row, for tone_gate_replay_counts.mjs. Apart from it so that it can be read without a build.
// Governed by: Observable Intelligence — No Autonomous LLM Action Is Unauditable (its Decision Provenance & Outcome Review subsection).

/** The head of the answer in the served part, where older rows still have it. */
function olderHead(row) {
  try {
    return (typeof row.contextRedacted === 'string' ? JSON.parse(row.contextRedacted) : row.contextRedacted)?.rawResponseHead;
  } catch { // @silent-fallback-ok — a served part that was cut is no JSON; the row is then counted as unreadable
    return undefined;
  }
}

/** The gate's verdict as the model gave it. The local part comes first: the served one may be cut and holds no answer any more. */
export function verdictFromRow(row) {
  const local = row.contextFull?.rawResponseHead;
  const head = typeof local === 'string' ? local : olderHead(row);
  const m = typeof head === 'string' ? head.match(/"pass"\s*:\s*(true|false)/) : null;
  if (!m) return { verdict: 'unreadable' };
  const rule = head.match(/"rule"\s*:\s*"([A-Z0-9_]*)"/)?.[1] ?? '';
  return { verdict: m[1] === 'true' ? 'PASS' : 'BLOCK', rule };
}
