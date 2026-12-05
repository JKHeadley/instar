/**
 * Framework arg-rendering completeness matrix — codex-instar audit Item 9.
 *
 * codey raised concern that subprocess spawn paths must remain compatible
 * with Codex CLI arg contracts, and asked for centralized framework-specific
 * argument rendering with a test matrix. The centralization itself was found
 * to already exist (`src/core/frameworkSessionLaunch.ts` with
 * `buildInteractiveLaunch` + `buildHeadlessLaunch` + per-framework builders),
 * and the existing `frameworkSessionLaunch.test.ts` has 38 cases exercising
 * both frameworks.
 *
 * This file adds the EXPLICIT audit-completeness invariant: every supported
 * framework MUST produce a valid launch spec for the canonical input set —
 * if a new framework is added without updating the builder, this test fails
 * loudly. It's the structural enforcement that catches Item 9's worry
 * (silent skew between frameworks) before it ships.
 */

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import {
  buildInteractiveLaunch,
  buildHeadlessLaunch,
} from '../../src/core/frameworkSessionLaunch.js';
import type { IntelligenceFramework } from '../../src/core/types.js';

// The canonical list of frameworks this audit-completeness matrix should
// cover. Adding a new framework to instar means adding it here so the
// matrix catches missing builders structurally. DERIVED from the runtime
// registry (SUPPORTED_FRAMEWORKS) rather than hand-listed — the hand-list
// had silently drifted (gemini-cli was missing from it), which is exactly
// the skew this matrix exists to catch. Deriving makes the coverage
// structural: a framework added to the registry is in the matrix by
// construction.
import { SUPPORTED_FRAMEWORKS } from '../../src/core/TopicFrameworksStore.js';
import { isAgyJobWrapperScript } from '../../src/providers/adapters/antigravity-cli/transport/agyHeadless.js';
const ALL_SUPPORTED_FRAMEWORKS: IntelligenceFramework[] = [...SUPPORTED_FRAMEWORKS];

// Canonical inputs the matrix exercises. Per-framework binary paths
// are pretend (the builder only echoes them into argv).
const STUB_BINS: Record<string, string> = {
  'claude-code': '/opt/homebrew/bin/claude',
  'codex-cli': '/opt/homebrew/bin/codex',
  'gemini-cli': '/opt/homebrew/bin/gemini',
  'pi-cli': '/opt/homebrew/bin/pi',
  'grok-build': '/Users/stub/.grok/bin/grok',
  'antigravity-cli': '/opt/homebrew/bin/agy',
};

/**
 * Frameworks whose launch argv is a `/bin/sh -c` wrapper around the binary
 * (antigravity-cli: the D25 `env -i` isolation and the stdin prompt file).
 * argv[0] is /bin/sh by design and `exec` replaces it, so the live process is
 * the binary. For these the EXACT wrapper shape is pinned, so the binary is
 * proven to be the exec target (never just a mentioned argument):
 *   interactive: ['/bin/sh', '-c', "set -- '<bin>' …; … exec /usr/bin/env -i \"$@\""]
 *   headless:    ['/bin/sh', '-c', <the agy job wrapper script>, <promptFile>, <bin>, …]
 *                where the script runs `"$@" < "$0"`: the binary with the prompt file on stdin.
 */
const SHELL_WRAPPED = new Set<string>(['antigravity-cli']);

function expectLaunchesBinary(framework: IntelligenceFramework, argv: string[], mode: 'interactive' | 'headless'): void {
  if (SHELL_WRAPPED.has(framework)) {
    const bin = binaryPathFor(framework);
    expect(argv[0]).toBe('/bin/sh');
    expect(argv[1]).toBe('-c');
    if (mode === 'interactive') {
      expect(argv).toHaveLength(3);
      expect(argv[2]!.startsWith(`set -- '${bin}'`)).toBe(true);
      expect(argv[2]!.endsWith('exec /usr/bin/env -i "$@"')).toBe(true);
    } else {
      expect(isAgyJobWrapperScript(argv[2])).toBe(true);
      expect(argv[2]).toContain('"$@" < "$0"');
      expect(argv[4]).toBe(bin);
    }
    return;
  }
  expect(argv[0]).toBe(binaryPathFor(framework));
}

/**
 * Frameworks whose lanes DELIBERATELY refuse until an opt-in / follow-up lands
 * (grok-build spec §4.3). The matrix's job is "no SILENT drop", not "every lane
 * is open" — a gated lane must throw its NAMED error, and the interactive lane
 * must build once the gate is satisfied. Encoding the refusal keeps the audit
 * honest instead of deleting the framework from the matrix.
 */
const GATED_LANES: Record<string, { interactive?: RegExp; headless?: RegExp; interactiveOpts?: Record<string, unknown> }> = {
  'grok-build': {
    interactive: /grok-interactive-ungated/,
    // headless: OPENED 2026-08-16 on an operator decision. This lane used to
    // refuse every grok job with `grok-headless-cwd-ungated`; the bound moved to
    // the spawn site and now fires only when the cwd is an instar source
    // checkout (`grok-headless-source-tree`), which this argv-rendering matrix
    // does not exercise. The INTERACTIVE gate is unchanged and still asserted.
    interactiveOpts: { grokInteractiveOptIn: true },
  },
};
function binaryPathFor(framework: IntelligenceFramework): string {
  const bin = STUB_BINS[framework];
  if (!bin) throw new Error(`framework-arg-rendering-matrix: no stub binary for "${framework}" — add it to STUB_BINS`);
  return bin;
}

describe('framework arg-rendering matrix (audit completeness) — codex-instar Item 9', () => {
  describe.each(ALL_SUPPORTED_FRAMEWORKS)('framework=%s', (framework) => {
    const gate = GATED_LANES[framework];

    it('produces a non-empty interactive launch spec with argv starting at the binary path', () => {
      if (gate?.interactive) {
        // The gate must refuse by NAME before the opt-in…
        expect(() =>
          buildInteractiveLaunch(framework, { binaryPath: binaryPathFor(framework) }),
        ).toThrow(gate.interactive);
      }
      const spec = buildInteractiveLaunch(framework, {
        binaryPath: binaryPathFor(framework),
        ...(gate?.interactiveOpts ?? {}),
      });
      expect(spec).toBeDefined();
      expect(Array.isArray(spec.argv)).toBe(true);
      expect(spec.argv.length).toBeGreaterThan(0);
      expectLaunchesBinary(framework, spec.argv, 'interactive');
      expect(spec.envOverrides).toBeDefined();
    });

    it('produces a non-empty headless launch spec with argv starting at the binary path', () => {
      if (gate?.headless) {
        // A CLOSED lane must refuse by name — never silently produce a spec.
        expect(() =>
          buildHeadlessLaunch(framework, {
            binaryPath: binaryPathFor(framework),
            prompt: 'hello world',
          }),
        ).toThrow(gate.headless);
        return;
      }
      const spec = buildHeadlessLaunch(framework, {
        binaryPath: binaryPathFor(framework),
        prompt: 'hello world',
      });
      expect(spec).toBeDefined();
      expect(Array.isArray(spec.argv)).toBe(true);
      expect(spec.argv.length).toBeGreaterThan(0);
      expectLaunchesBinary(framework, spec.argv, 'headless');
      expect(spec.envOverrides).toBeDefined();
    });

    it('routes the prompt string into the headless argv (no silent drop)', () => {
      const distinctivePrompt = 'codex-instar-audit-item-9-marker';
      if (gate?.headless) {
        expect(() =>
          buildHeadlessLaunch(framework, {
            binaryPath: binaryPathFor(framework),
            prompt: distinctivePrompt,
          }),
        ).toThrow(gate.headless);
        return;
      }
      const spec = buildHeadlessLaunch(framework, {
        binaryPath: binaryPathFor(framework),
        prompt: distinctivePrompt,
      });
      // The invariant is DELIVERY, not location: the prompt must reach the
      // framework rather than being silently dropped. Frameworks differ in how
      // — `-p` for Claude, positional for Codex, and a private `--prompt-file`
      // for grok, which deliberately keeps prompts off argv because `ps` exposes
      // a command line to every local principal. So follow the file when the
      // framework hands one over, and check presence rather than position.
      // A shell-wrapped launch (agy) feeds a private prompt file on stdin:
      // `/bin/sh -c '<script reading "$0">' <promptFile> <bin> …`, so argv[3]
      // is that file.
      const pfIdx = spec.argv.indexOf('--prompt-file');
      const promptFile = pfIdx >= 0
        ? spec.argv[pfIdx + 1]
        : SHELL_WRAPPED.has(framework) ? spec.argv[3] : undefined;
      const delivered =
        promptFile !== undefined
          ? fs.readFileSync(promptFile, 'utf8').includes(distinctivePrompt)
          : spec.argv.some(a => a.includes(distinctivePrompt));
      expect(delivered).toBe(true);
    });
  });

  it('refuses an unknown framework name (no silent fall-through)', () => {
    expect(() =>
      buildInteractiveLaunch('made-up-framework' as IntelligenceFramework, {
        binaryPath: '/opt/whatever',
      }),
    ).toThrow(/No interactive launch builder registered/);
    expect(() =>
      buildHeadlessLaunch('made-up-framework' as IntelligenceFramework, {
        binaryPath: '/opt/whatever',
        prompt: 'x',
      }),
    ).toThrow();
  });

  it('every supported framework must have BOTH interactive and headless builders', () => {
    // Cross-check: if a framework appears in ALL_SUPPORTED_FRAMEWORKS, it
    // must successfully build BOTH spec types. This catches the case where
    // a new framework gets one builder but not the other — the silent skew
    // codex-instar audit Item 9 worried about.
    for (const framework of ALL_SUPPORTED_FRAMEWORKS) {
      const gate = GATED_LANES[framework];
      // A registered builder either BUILDS or refuses with its named gate
      // error; what it must never do is fall through silently.
      expect(() =>
        buildInteractiveLaunch(framework, {
          binaryPath: binaryPathFor(framework),
          ...(gate?.interactiveOpts ?? {}),
        }),
      ).not.toThrow();
      if (gate?.headless) {
        expect(() =>
          buildHeadlessLaunch(framework, {
            binaryPath: binaryPathFor(framework),
            prompt: 'x',
          }),
        ).toThrow(gate.headless);
      } else {
        expect(() =>
          buildHeadlessLaunch(framework, {
            binaryPath: binaryPathFor(framework),
            prompt: 'x',
          }),
        ).not.toThrow();
      }
    }
  });
});
