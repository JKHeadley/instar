/**
 * lint-fold-call-marker-imports: only the fold's three call sites, the Claude provider and the
 * module itself may name the fold-call marker (docs/specs/internal-call-pool-login.md §2.2).
 * The check is per file, so every import shape is caught (review by echo-gemini-support, 3 Dec).
 */
import path from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- plain .mjs script without type declarations
import { scanText, run } from '../../scripts/lint-fold-call-marker-imports.mjs';

const OTHER = path.join('src', 'monitoring', 'SomethingElse.ts');

describe('lint-fold-call-marker-imports', () => {
  it('flags a single-line named import', () => {
    const hits = scanText(OTHER, "import { markFoldCall } from '../core/internalCallLogin.js';\n");
    expect(hits).toHaveLength(1);
    expect(hits[0].line).toBe(1);
  });

  it('flags a multi-line import at the naming line', () => {
    const text = "import {\n  resolveInternalCallLogin,\n  markFoldCall,\n} from '../core/internalCallLogin.js';\n";
    const hits = scanText(OTHER, text);
    expect(hits.map((h: { line: number }) => h.line)).toEqual([3]);
  });

  it('flags a dynamic import destructure', () => {
    const text = "const { isFoldCall } = await import('../core/internalCallLogin.js');\n";
    expect(scanText(OTHER, text)).toHaveLength(1);
  });

  it('flags a namespace import used for the marker', () => {
    const text = "import * as icl from '../core/internalCallLogin.js';\nconst o = icl.markFoldCall({});\n";
    const hits = scanText(OTHER, text);
    expect(hits.map((h: { line: number }) => h.line)).toEqual([2]);
  });

  it('flags a re-export', () => {
    expect(scanText(OTHER, "export { foldCallKind } from './internalCallLogin.js';\n")).toHaveLength(1);
  });

  it('flags a wildcard re-export of the module (a barrel)', () => {
    expect(scanText(OTHER, "export * from '../core/internalCallLogin.js';\n")).toHaveLength(1);
    expect(scanText(OTHER, "export * as icl from '../core/internalCallLogin.js';\n")).toHaveLength(1);
  });

  it('does not flag a file that imports other names from the module', () => {
    const text = "import { resolveInternalCallLogin } from '../core/internalCallLogin.js';\nresolveInternalCallLogin();\n";
    expect(scanText(OTHER, text)).toEqual([]);
  });

  it('does not flag a marker name in a file that never references the module', () => {
    expect(scanText(OTHER, '// markFoldCall is described in the spec\n')).toEqual([]);
  });

  it('honours the tracked deferred marker on the naming line', () => {
    const text = "import { markFoldCall } from '../core/internalCallLogin.js'; // internal-login: deferred(CMT-2109)\n";
    expect(scanText(OTHER, text)).toEqual([]);
  });

  it('never flags the five allowed files', () => {
    for (const rel of [
      path.join('src', 'monitoring', 'foldAudit.ts'),
      path.join('src', 'core', 'ClaudeCliIntelligenceProvider.ts'),
      path.join('src', 'core', 'internalCallLogin.ts'),
    ]) {
      expect(scanText(rel, "import { markFoldCall } from '../core/internalCallLogin.js';\n")).toEqual([]);
    }
  });

  it('is clean on the current tree', () => {
    expect(run()).toEqual([]);
  });
});
