#!/usr/bin/env node
/**
 * Warns when a change touches a place that can make what a session loads or
 * keeps smaller. It reads a diff on standard input and always ends with 0: it is
 * a signal for the reviewer, never a refusal.
 *
 * Governed by: *A Smaller Context Never Costs Coherence* (docs/STANDARDS-REGISTRY.md).
 *
 * Blind spot: it knows only the places below. A new way to make a context smaller
 * is not seen here; the reviewer question in /spec-converge covers that.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SELF = 'scripts/warn-context-reductions.mjs';
/** Program, script, hook and skill files. Tests and documents load nothing. */
const LOADED = /^(?:src|scripts|skills|\.claude|\.husky)\//;

const SURFACES = [
  { name: 'instruction files left out', line: /\bclaudeMdExcludes\b/ },
  { name: 'automatic memory switched or moved', line: /\bautoMemory(?:Enabled|Directory)\b/ },
  { name: 'system prompt appended or replaced', line: /--(?:append-)?system-prompt\b/ },
  { name: 'session start, folding or compaction', file: /(?:^|\/)(?:contextLayers\/|session-start\.sh$|fold[A-Z]|[^/]*(?:Fold(?!er)|[Cc]ompact))/ },
  { name: 'limit on hook or prompt text', line: /\bbounded(?:Head|Tail|Ends)\(|\b[A-Z_]*(?:PROMPT|CONTEXT|HOOK|HISTORY|INJECT)[A-Z_]*_(?:CHARS|BYTES|TOKENS|LINES)\b/ },
];

/** The listed places a unified diff touches: `[{ surface, files }]`. */
export function contextReductionSignals(diff) {
  const found = new Map();
  const add = (surface, file) => found.set(surface, (found.get(surface) ?? new Set()).add(file));
  let file = '';
  let inHunk = false;
  for (const line of diff.split('\n')) {
    const header = line.match(/^diff --git a\/.* b\/(.+)$/);
    if (header) {
      file = header[1];
      inHunk = false;
      if (LOADED.test(file) && file !== SELF) {
        for (const s of SURFACES) if (s.file?.test(file)) add(s.name, file);
      }
      continue;
    }
    if (line.startsWith('@@')) { inHunk = true; continue; }
    if (!inHunk || !/^[+-]/.test(line) || !LOADED.test(file) || file === SELF) continue;
    for (const s of SURFACES) if (s.line?.test(line)) add(s.name, file);
  }
  return [...found].map(([surface, files]) => ({ surface, files: [...files] }));
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const signals = contextReductionSignals(fs.readFileSync(0, 'utf8'));
  if (signals.length > 0) {
    console.log(`${path.basename(SELF)}: a warning, nothing is refused. This change touches places that can make what a session loads or keeps smaller:`);
    for (const { surface, files } of signals) console.log(`  - ${surface}: ${files.join(', ')}`);
    console.log('  If it does, show evidence for every one of the seven obligations of "A Smaller Context Never Costs Coherence" (docs/STANDARDS-REGISTRY.md).');
    console.log('  Only the listed places are known here; a new one is not seen.');
  }
}
