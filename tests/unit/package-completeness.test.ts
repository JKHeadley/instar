import { describe, it, expect } from 'vitest';
import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { extractPackJson } from '../helpers/npmPackJson.js';

/**
 * Package Completeness Tests
 *
 * Ensures that every file referenced at runtime via path resolution from
 * the package root is actually included in the published npm package.
 *
 * Born from the setup-wizard skill gap: the skill existed in the repo but
 * was silently excluded from every npm release because `package.json` `files`
 * didn't include it. The code had a graceful fallback, so no test ever caught
 * the regression. Users got the degraded experience for months.
 *
 * These tests guarantee that what the code expects to find at package root
 * actually ships.
 */

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');

function packWhileTestsRun(args: string[]): string {
  // The macOS desktop-host capture and identity tests create and remove helpers inside dist/native
  // for about nine seconds. npm pack may race each removal, so four immediate
  // tries can all fail while that test file is still active on a slower host.
  const maxTransientHelperRetries = 16;
  for (let attempt = 0; ; attempt++) {
    try {
      return execFileSync('npm', ['pack', ...args, '--ignore-scripts'], {
        cwd: ROOT,
        encoding: 'utf-8',
        maxBuffer: 16 * 1024 * 1024,
      });
    } catch (error) {
      // Desktop host tests create and remove native test helpers while this
      // suite runs. npm can list one just before its afterEach deletes it.
      const stderr = String((error as { stderr?: Buffer }).stderr ?? error);
      const transientDesktopHelper = /instar-desktop-(?:capture|identity)-test-/.test(stderr);
      if (attempt >= maxTransientHelperRetries || !stderr.includes('ENOENT') || !transientDesktopHelper) throw error;
    }
  }
}

/**
 * Get the list of files that would be included in `npm pack`.
 * This is the definitive source of truth for what ships.
 */
function getPackedFiles(): string[] {
  // Packaging scripts do not affect the file list. Avoid running prepare/husky
  // concurrently with the full suite, where it can fail for unrelated reasons.
  // The file-list JSON is ~1.05MB, so packWhileTestsRun uses a 16MB buffer.
  const output = packWhileTestsRun(['--dry-run', '--json']);
  // npm 10.9 still runs `prepare` (husky) under --ignore-scripts and prints it
  // ahead of the JSON when HUSKY=0; read only npm's own document.
  const parsed = extractPackJson(output) as { files: Array<{ path: string }> } | Array<{ files: Array<{ path: string }> }>;
  // npm pack --json returns an array with one entry
  const entry = Array.isArray(parsed) ? parsed[0] : parsed;
  return (entry.files as Array<{ path: string }>).map(f => f.path);
}

/**
 * Get all TypeScript source files.
 */
function getSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory() && !entry.name.startsWith('.')) {
      files.push(...getSourceFiles(fullPath));
    } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts') && !entry.name.endsWith('.test.ts')) {
      files.push(fullPath);
    }
  }
  return files;
}

describe('Package completeness', () => {
  const packedFiles = getPackedFiles();

  it('npm pack --dry-run returns files', () => {
    expect(packedFiles.length).toBeGreaterThan(0);
  });

  /**
   * CRITICAL: Every path resolved via findInstarRoot() + fs access must ship.
   *
   * Pattern: code does findInstarRoot() or import.meta.url resolution to get
   * the package root, then joins a relative path and reads from disk.
   * If that relative path isn't in the package, npm-installed users get failures
   * or silent degradation.
   */
  it('all runtime-referenced package-root files are included in the package', () => {
    const sourceFiles = getSourceFiles(SRC_DIR);
    const missing: string[] = [];

    // Patterns that resolve paths relative to package root at runtime.
    // Each entry: { pattern, extractRelativePath }
    // We search source code for these patterns and verify the resolved
    // paths exist in the packed output.
    const runtimePathPatterns = [
      // findInstarRoot() + path.join for specific files
      // e.g., path.join(findInstarRoot(), '.claude', 'skills', 'setup-wizard', 'SKILL.md')
      /path\.join\((?:findInstarRoot\(\)|instarRoot),\s*([^)]+)\)/g,
      // import.meta.url resolution walking up to package root, then joining
      // e.g., path.join(moduleDir, 'upgrades', `${version}.md`)
      // e.g., path.resolve(thisDir, '..', '..', 'dashboard')
    ];

    for (const file of sourceFiles) {
      const content = fs.readFileSync(file, 'utf-8');

      // Check for findInstarRoot() + path.join patterns
      // Match the full arguments to path.join, then extract quoted strings
      const instarRootPattern = /path\.join\((?:findInstarRoot\(\)|instarRoot),\s*((?:'[^']*'(?:,\s*)?)+)\)/g;
      let match;
      while ((match = instarRootPattern.exec(content)) !== null) {
        // Extract all quoted string arguments
        const argsStr = match[1];
        const parts: string[] = [];
        const argPattern = /'([^']*)'/g;
        let argMatch;
        while ((argMatch = argPattern.exec(argsStr)) !== null) {
          parts.push(argMatch[1]);
        }
        if (parts.length === 0) continue;

        const relativePath = parts.join('/');

        // Skip dynamic paths (containing template literals or variables)
        if (relativePath.includes('${') || relativePath.includes('...')) continue;

        // Skip paths that point to user project dirs (e.g., .instar/, CLAUDE.md in project)
        if (relativePath.startsWith('.instar/') || relativePath === 'CLAUDE.md') continue;

        // Check if this path (or a parent directory) exists in packed files
        const found = packedFiles.some(f =>
          f === relativePath || f.startsWith(relativePath + '/')
        );

        if (!found) {
          const relFile = path.relative(ROOT, file);
          missing.push(`${relFile}: references "${relativePath}" which is not in the package`);
        }
      }
    }

    if (missing.length > 0) {
      const message = [
        'Runtime code references files that are NOT included in the npm package.',
        'Either add them to package.json "files" or remove the runtime reference.',
        '',
        ...missing,
      ].join('\n');
      expect(missing, message).toEqual([]);
    }
  });

  /**
   * The `files` field in package.json must include every directory that
   * contains files needed at runtime. This is a known-good list that must
   * be explicitly updated when new runtime assets are added.
   */
  it('package.json files field includes all required runtime directories', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8'));
    const filesField: string[] = pkg.files || [];

    // These directories contain files that runtime code resolves via
    // import.meta.url or findInstarRoot(). If you add a new runtime
    // asset directory, add it here AND to package.json files.
    const requiredDirs = [
      'dist',                           // Compiled JS — the actual code
      'dashboard',                      // Dashboard UI served by AgentServer
      'dashboard-pair',                 // The pairing code page, outside the static mount (resolvePairDir)
      'upgrades',                       // Upgrade guides read by UpgradeGuideProcessor + AutoUpdater
      '.claude/skills/setup-wizard',    // Setup wizard skill loaded by setup.ts
    ];

    const missingDirs = requiredDirs.filter(dir => !filesField.includes(dir));

    if (missingDirs.length > 0) {
      expect(missingDirs, [
        'package.json "files" is missing required runtime directories.',
        'These directories contain files that code resolves at runtime.',
        'Missing: ' + missingDirs.join(', '),
      ].join('\n')).toEqual([]);
    }
  });

  /**
   * Specific file-level checks for critical runtime assets.
   * These are the files that, if missing, cause silent degradation.
   */
  it('critical runtime files are present in packed output', () => {
    const criticalFiles = [
      // Setup wizard — without this, users get manual Telegram setup
      { path: '.claude/skills/setup-wizard/SKILL.md', purpose: 'Conversational setup wizard with Playwright automation' },
      // Dashboard — without this, /dashboard returns 404
      { path: 'dashboard/index.html', purpose: 'Agent dashboard UI' },
      // Package metadata — without this, version detection fails
      { path: 'package.json', purpose: 'Version detection and metadata' },
    ];

    const missing = criticalFiles.filter(f =>
      !packedFiles.some(packed => packed === f.path)
    );

    if (missing.length > 0) {
      const message = missing.map(f =>
        `  MISSING: ${f.path} — ${f.purpose}`
      ).join('\n');
      expect(missing, `Critical runtime files missing from npm package:\n${message}`).toEqual([]);
    }
  });

  /**
   * Guard against .npmignore creating false assumptions.
   *
   * When `files` is present in package.json, .npmignore is completely ignored
   * by npm. But developers may add entries to .npmignore thinking they control
   * what ships. This test ensures .npmignore doesn't contain "include" rules
   * (negation patterns like !.claude/skills/) that aren't backed by the
   * `files` field — because those rules are dead code.
   */
  it('.npmignore negation patterns are backed by package.json files field', () => {
    const npmignorePath = path.join(ROOT, '.npmignore');
    if (!fs.existsSync(npmignorePath)) return; // No .npmignore, no problem

    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8'));
    if (!pkg.files) return; // No files field, .npmignore is the authority

    const npmignore = fs.readFileSync(npmignorePath, 'utf-8');
    const negationPatterns = npmignore
      .split('\n')
      .filter(line => line.startsWith('!') && !line.startsWith('#'))
      .map(line => line.slice(1).replace(/\/$/, '')); // Remove ! prefix and trailing /

    const filesField: string[] = pkg.files;
    const deadNegations: string[] = [];

    for (const pattern of negationPatterns) {
      // Check if the negation pattern is covered by the files field
      const covered = filesField.some(f =>
        pattern.startsWith(f) || f.startsWith(pattern)
      );
      if (!covered) {
        deadNegations.push(pattern);
      }
    }

    if (deadNegations.length > 0) {
      const message = [
        '.npmignore has negation (include) patterns that are DEAD CODE.',
        'The package.json "files" field overrides .npmignore entirely.',
        'These patterns give a false impression of inclusion:',
        '',
        ...deadNegations.map(p => `  !${p}  (not backed by "files" field)`),
        '',
        'Fix: Either add the directory to package.json "files" or remove',
        'the .npmignore negation to avoid misleading maintainers.',
      ].join('\n');
      expect(deadNegations, message).toEqual([]);
    }
  });

  /**
   * Verify upgrade guides exist and are well-formed.
   * This is a compile-time check that mirrors what check-upgrade-guide.js
   * does at publish time, ensuring we catch issues in tests too.
   */
  it('upgrade guide directory contains well-formed guides', () => {
    const upgradesDir = path.join(ROOT, 'upgrades');
    if (!fs.existsSync(upgradesDir)) {
      expect.fail('upgrades/ directory does not exist');
    }

    // Exclude NEXT.md (validated separately) and *.eli16.md companion files
    // (plain-English overviews shipped alongside the technical guide; they
    // have their own shape and are checked by the instar-dev pre-commit gate).
    const guides = fs.readdirSync(upgradesDir).filter(f =>
      f.endsWith('.md') && f !== 'NEXT.md' && !f.endsWith('.eli16.md'));
    expect(guides.length).toBeGreaterThan(0);

    const requiredSections = [
      '## What Changed',
      '## What to Tell Your User',
      '## Summary of New Capabilities',
    ];

    const malformed: string[] = [];
    for (const guide of guides) {
      const content = fs.readFileSync(path.join(upgradesDir, guide), 'utf-8');
      const missing = requiredSections.filter(s => !content.includes(s));
      if (missing.length > 0) {
        malformed.push(`${guide}: missing ${missing.join(', ')}`);
      }
      if (content.length < 200) {
        malformed.push(`${guide}: too short (${content.length} chars, min 200)`);
      }
    }

    if (malformed.length > 0) {
      expect(malformed, `Malformed upgrade guides:\n${malformed.join('\n')}`).toEqual([]);
    }
  });

  /**
   * Every file listed in package.json `bin` must ship with the executable bit
   * set inside the tarball.
   *
   * Born from a real failure (2026-05-21): `tsc` writes dist/cli.js at mode
   * 0644. `npm install` chmods bin targets to 0755 at link time, so fresh
   * installs work. But `npx`'s cache reuses an existing symlink across
   * version upgrades and silently skips the re-chmod — so users who had
   * previously run `npx instar` got "Permission denied" on the bin script
   * after a version bump. The durable fix is to ship the tarball with
   * the exec bit already set, instead of relying on npm's install-time
   * chmod. This test pins that invariant.
   *
   * Implementation: pack a real tarball and inspect tar entry modes via
   * `tar -tvf`. `npm pack --dry-run --json` does not expose file modes.
   */
  it('all package.json bin files ship with the executable bit set', async () => {
    const fsDyn = await import('node:fs');
    const os = await import('node:os');
    const pkg = JSON.parse(fsDyn.readFileSync(path.join(ROOT, 'package.json'), 'utf-8'));
    const binField = pkg.bin;
    if (!binField) return;

    const binPaths: string[] =
      typeof binField === 'string' ? [binField] : Object.values(binField);

    // Ensure dist/ exists. CI's unit-test job runs `npm ci` then tests
    // directly (no separate build step), so dist/ may be empty. We invoke
    // tsc + the chmod step directly instead of `npm run build` because
    // the full build also regenerates src/data/builtin-manifest.json,
    // which mutates the working tree and trips ci.yml's integrity check.
    const needsBuild = binPaths.some(b => !fsDyn.existsSync(path.join(ROOT, b)));
    if (needsBuild) {
      execSync('node node_modules/typescript-native/bin/tsc && chmod 0755 dist/cli.js', { cwd: ROOT, stdio: 'pipe' });
    }

    const tmpDir = fsDyn.mkdtempSync(path.join(os.tmpdir(), 'instar-pack-mode-'));
    try {
      // Keep npm errors visible to packWhileTestsRun so it can recognize the
      // temporary macOS helper race. --silent suppresses even ENOENT details.
      const packOut = packWhileTestsRun(['--loglevel=error', '--pack-destination', tmpDir]).trim();
      const tarballName = packOut.split('\n').pop() as string;
      const tarballPath = path.join(tmpDir, tarballName);
      expect(fsDyn.existsSync(tarballPath), `tarball not produced: ${tarballPath}`).toBe(true);

      // The full-tarball listing is also near the 1MB default maxBuffer (ENOBUFS headroom).
      const listing = execSync(`tar -tvf ${JSON.stringify(tarballPath)}`, { encoding: 'utf-8', maxBuffer: 16 * 1024 * 1024 });
      const lines = listing.split('\n');

      const missingExec: string[] = [];
      for (const binPath of binPaths) {
        const expectedInTar = `package/${binPath}`;
        const entry = lines.find(l => l.endsWith(' ' + expectedInTar));
        if (!entry) {
          missingExec.push(`${binPath}: NOT FOUND in tarball`);
          continue;
        }
        // tar -tvf output starts with a mode string like "-rwxr-xr-x"
        const mode = entry.trim().split(/\s+/)[0];
        if (!mode.includes('x')) {
          missingExec.push(`${binPath}: ships at "${mode}" (no exec bit)`);
        }
      }

      if (missingExec.length > 0) {
        const message = [
          'package.json bin files must ship with the executable bit set.',
          'tsc outputs files at 0644 by default — add `&& chmod 0755 <path>`',
          'to the build script for each bin target.',
          '',
          ...missingExec,
        ].join('\n');
        expect(missingExec, message).toEqual([]);
      }
    } finally {
      fsDyn.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
