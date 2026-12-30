/**
 * Phase 1a tests for the agentmd JobLoader path.
 *
 * Covers: happy path, mixed-state precedence, case-fold collision,
 * backwards compatibility, YAML hardening, Zod preprocessor coercion,
 * path safety, and the SchedulerProbe-equivalent invariant (agentmd
 * body hydrated in memory after loadJobs).
 *
 * Spec: docs/specs/INSTAR-JOBS-AS-AGENTMD-SPEC.md
 */
import { describe, it, expect, afterEach, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { loadJobs, loadJobsDetailed, rejectedJob } from '../../../src/scheduler/JobLoader.js';
import {
  loadAgentMdJobs,
  validateManifest,
  isAgentMdJobHydrated,
  BoolField,
  IntField,
  READ_CONCURRENCY_LIMIT,
} from '../../../src/scheduler/AgentMdJobLoader.js';
import { buildSyntheticAgent, mkManifest, mkAgentMd } from './agentmd-helpers.js';

describe('JobLoader · agentmd (Phase 1a)', () => {
  const agents: { cleanup: () => void }[] = [];
  beforeEach(() => { agents.length = 0; });
  afterEach(() => { for (const a of agents) a.cleanup(); });

  function setup(layout: Parameters<typeof buildSyntheticAgent>[0]) {
    const a = buildSyntheticAgent(layout);
    agents.push(a);
    return a;
  }

  // ── Rejected job projection ───────────────────────────────────────────

  describe('rejected job projection', () => {
    it('lists a broken schedule file while preserving a healthy job', () => {
      const a = setup({
        manifests: { healthy: mkManifest({ slug: 'healthy' }) },
        instarMd: { healthy: mkAgentMd() },
        extras: { 'jobs/schedule/broken-schedule.json': '{not-json' },
        jobsJson: [],
      });
      const result = loadJobsDetailed(a.jobsFile, { quiet: true });
      expect(result.jobs.map((job) => job.slug)).toEqual(['healthy']);
      expect(result.rejectedJobs).toEqual([{ slug: 'broken-schedule', reason: 'invalid-job-file' }]);
    });

    it('lists an enabled job whose markdown file is missing', () => {
      const a = setup({
        manifests: { 'missing-body': mkManifest({ slug: 'missing-body', origin: 'user' }) },
        jobsJson: [],
      });
      expect(loadJobsDetailed(a.jobsFile, { quiet: true }).rejectedJobs)
        .toEqual([{ slug: 'missing-body', reason: 'invalid-job-file' }]);
    });

    it('does not list a loaded job when its lock mismatches', () => {
      const a = setup({
        manifests: { loaded: mkManifest({ slug: 'loaded' }) },
        instarMd: { loaded: mkAgentMd() },
        extras: { 'jobs/instar.lock.json': '{damaged' },
        jobsJson: [],
      });
      const result = loadJobsDetailed(a.jobsFile, { quiet: true });
      expect(result.jobs.map((job) => job.slug)).toEqual(['loaded']);
      expect(result.rejectedJobs).toEqual([]);
    });

    it('does not list a damaged lock file without a job slug', () => {
      const a = setup({
        extras: { 'jobs/instar.lock.json': '{damaged' },
        jobsJson: [],
      });
      expect(loadJobsDetailed(a.jobsFile, { quiet: true }).rejectedJobs).toEqual([]);
    });

    it('keeps the safe slug and reason for a peer rejection row', () => {
      expect(rejectedJob(undefined, 'peer-job', 'invalid-job-file'))
        .toEqual({ slug: 'peer-job', reason: 'invalid-job-file' });
    });

    it('lists a broken schedule file even when jobs.json is missing', () => {
      const a = setup({
        extras: { 'jobs/schedule/broken-only.json': '{not-json' },
      });
      expect(loadJobsDetailed(a.jobsFile, { quiet: true }).rejectedJobs)
        .toEqual([{ slug: 'broken-only', reason: 'invalid-job-file' }]);
    });
  });

  // ── Happy path ────────────────────────────────────────────────────────

  describe('happy path', () => {
    it('loads a single agentmd job with body + frontmatter populated', () => {
      const a = setup({
        manifests: { 'health-check': mkManifest({ slug: 'health-check' }) },
        instarMd: { 'health-check': mkAgentMd({
          frontmatter: { name: 'Health Check', description: 'Probe the system.' },
          body: '# Health Check\nDo the thing.\n',
        }) },
      });

      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(1);
      expect(jobs[0].slug).toBe('health-check');
      expect(jobs[0].name).toBe('Health Check');
      expect(jobs[0].description).toBe('Probe the system.');
      expect(jobs[0].body).toBe('# Health Check\nDo the thing.\n');
      expect(jobs[0].frontmatter).toEqual({
        name: 'Health Check',
        description: 'Probe the system.',
      });
      expect(jobs[0].origin).toBe('instar');
      expect(jobs[0].execute.type).toBe('agentmd');
    });

    it('does not warn for an origin:instar job even when its slug is new', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const a = setup({
        manifests: { 'new-shipped-job': mkManifest({ slug: 'new-shipped-job' }) },
        instarMd: { 'new-shipped-job': mkAgentMd({
          frontmatter: { name: 'New shipped job', description: 'A package default.' },
          body: 'body',
        }) },
      });
      expect(loadJobs(a.jobsFile)).toHaveLength(1);
      expect(warnSpy).not.toHaveBeenCalledWith(expect.stringContaining('Grounding audit'));
      warnSpy.mockRestore();
    });

    it('still warns for a user-origin job using a built-in slug', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const a = setup({
        manifests: { 'health-check': mkManifest({ slug: 'health-check', origin: 'user' }) },
        userMd: { 'health-check': mkAgentMd({
          frontmatter: { name: 'My health check', description: 'A user job.' },
          body: 'body',
        }) },
      });
      expect(loadJobs(a.jobsFile)).toHaveLength(1);
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Grounding audit: 1 enabled job(s)'));
      warnSpy.mockRestore();
    });

    it('falls back to manifest slug when frontmatter omits name/description', () => {
      const a = setup({
        manifests: { foo: mkManifest({ slug: 'foo' }) },
        instarMd: { foo: '---\n---\nbody only' },
      });
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(1);
      expect(jobs[0].name).toBe('foo');
      expect(jobs[0].description).toMatch(/agentmd job foo/);
    });

    it('loads multiple agentmd jobs concurrently within the bounded limit', () => {
      const manifests: Record<string, unknown> = {};
      const instarMd: Record<string, string> = {};
      const N = 10;
      for (let i = 0; i < N; i++) {
        const slug = `bulk-${i}`;
        manifests[slug] = mkManifest({ slug });
        instarMd[slug] = mkAgentMd({
          frontmatter: { name: `bulk ${i}`, description: 'auto' },
          body: `body ${i}\n`,
        });
      }
      const a = setup({ manifests, instarMd });
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(N);
      for (let i = 0; i < N; i++) {
        const job = jobs.find((j) => j.slug === `bulk-${i}`);
        expect(job?.body).toBe(`body ${i}\n`);
        expect(isAgentMdJobHydrated(job!)).toBe(true);
      }
    });

    it('reads an unchanged manifest from disk once and notices a rewrite with the same size and time', () => {
      const a = setup({ manifests: { steady: mkManifest({ slug: 'steady' }) }, instarMd: { steady: mkAgentMd() }, jobsJson: [] });
      const file = path.join(path.dirname(a.jobsFile), 'jobs', 'schedule', 'steady.json');
      const schedule = () => loadJobsDetailed(a.jobsFile, { quiet: true }).jobs.find((job) => job.slug === 'steady')?.schedule;
      const whole = new Date('2026-01-02T03:04:05Z'); // a whole second, so it can be set again exactly
      fs.utimesSync(file, whole, whole);
      const read = vi.spyOn(fs, 'readFileSync');
      const reads = () => read.mock.calls.filter(([name]) => name === file).length;
      try {
        const before = schedule();
        expect(before).toBeDefined();
        expect(schedule()).toBe(before);
        expect(schedule()).toBe(before);
        expect(reads()).toBe(1);

        const text = fs.readFileSync(file, 'utf-8');
        const stat = () => fs.statSync(file, { bigint: true });
        const was = stat();
        const after = `${before![0] === '7' ? '8' : '7'}${before!.slice(1)}`;
        for (let n = 0; n < 2_000 && stat().ctimeNs === was.ctimeNs; n++) { // some file systems move this time in steps of a few milliseconds
          fs.writeFileSync(file, text.replace(JSON.stringify(before), JSON.stringify(after)));
          fs.utimesSync(file, whole, whole);
        }
        expect(stat().ctimeNs).not.toBe(was.ctimeNs);
        expect([stat().size, stat().mtimeNs]).toEqual([was.size, was.mtimeNs]);
        expect(schedule()).toBe(after);
      } finally { read.mockRestore(); }
    });

    it('exposes the bounded-concurrency limit at 32', () => {
      expect(READ_CONCURRENCY_LIMIT).toBe(32);
    });
  });

  // ── YAML hardening ────────────────────────────────────────────────────

  describe('YAML hardening', () => {
    let warnSpy: ReturnType<typeof vi.spyOn>;
    beforeEach(() => { warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
    afterEach(() => { warnSpy.mockRestore(); });

    it('rejects billion-laughs payload', () => {
      // The payload itself uses anchors/aliases — anchor walk rejects it
      // before any expansion can happen.
      const blPayload = [
        'a: &a hello',
        'b: &b [*a,*a,*a,*a,*a,*a,*a]',
        'c: &c [*b,*b,*b,*b,*b,*b,*b]',
      ].join('\n');
      const a = setup({
        manifests: { bl: mkManifest({ slug: 'bl' }) },
        instarMd: { bl: `---\n${blPayload}\n---\nbody` },
      });
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(0);
      expect(warnSpy.mock.calls.flat().some((s) =>
        typeof s === 'string' && s.includes('agentmd-yaml-invalid'))).toBe(true);
    });

    it('rejects !!js/function via FAILSAFE_SCHEMA', () => {
      const a = setup({
        manifests: { jfn: mkManifest({ slug: 'jfn' }) },
        instarMd: { jfn: '---\nname: !!js/function "function () {}"\n---\nbody' },
      });
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(0);
    });

    it('rejects !!python/object via FAILSAFE_SCHEMA', () => {
      const a = setup({
        manifests: { py: mkManifest({ slug: 'py' }) },
        instarMd: { py: '---\nname: !!python/object "os.system"\n---\nbody' },
      });
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(0);
    });

    it('rejects YAML anchors and aliases at the parsed-tree walk', () => {
      const a = setup({
        manifests: { anc: mkManifest({ slug: 'anc' }) },
        instarMd: { anc: '---\nname: &foo "bar"\ndescription: *foo\n---\nbody' },
      });
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(0);
    });

    it('ACCEPTS anchor-like text inside string values (Bash & Read, *.md)', () => {
      // Crucial spec correctness check: the raw-text regex would over-reject
      // these. The parsed-tree walk does not.
      const a = setup({
        manifests: { ok: mkManifest({ slug: 'ok' }) },
        instarMd: { ok: '---\nname: "Tools"\ndescription: "Use Bash & Read for *.md files"\n---\nbody' },
      });
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(1);
      expect(jobs[0].frontmatter?.description).toBe('Use Bash & Read for *.md files');
    });

    it('rejects oversize frontmatter (>16 KB)', () => {
      const huge = 'x'.repeat(20 * 1024);
      const a = setup({
        manifests: { big: mkManifest({ slug: 'big' }) },
        instarMd: { big: `---\nname: "ok"\ndescription: "${huge}"\n---\nbody` },
      });
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(0);
    });

    it('rejects oversize body (>64 KB)', () => {
      const huge = 'b'.repeat(70 * 1024);
      const a = setup({
        manifests: { hugebody: mkManifest({ slug: 'hugebody' }) },
        instarMd: { hugebody: `---\nname: "ok"\n---\n${huge}` },
      });
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(0);
    });

    it('rejects unknown frontmatter keys', () => {
      const a = setup({
        manifests: { uk: mkManifest({ slug: 'uk' }) },
        instarMd: { uk: '---\nname: "ok"\nrandomUnknownKey: "evil"\n---\nbody' },
      });
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(0);
    });

    // ── Scheduling vocabulary (AGENTMD-FRONTMATTER-SCHEDULING-VOCABULARY fix) ──
    // The shipped `.md` templates carry scheduling/execution keys in frontmatter
    // (the installer's single authoring source). The loader must ACCEPT them —
    // before this fix it hard-rejected on `schedule`, dropping every built-in job
    // (jobCount=0 fleet-wide). This is the unit-level analogue of the live failure.
    it('accepts the scheduling/execution vocabulary in frontmatter (does NOT reject on `schedule`)', () => {
      const a = setup({
        manifests: { sv: mkManifest({ slug: 'sv' }) },
        instarMd: { sv: mkAgentMd({
          frontmatter: {
            name: 'Sched Vocab',
            description: 'Carries scheduling keys in frontmatter like a real template.',
            schedule: '*/5 * * * *',
            priority: 'critical',
            expectedDurationMinutes: '1',
            model: 'haiku',
            enabled: 'true',
            tags: ['cat:guardian'],
            toolAllowlist: '*',
            unrestrictedTools: 'true',
            gate: 'budget',
          },
        }) },
      });
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(1);
      expect(jobs[0].slug).toBe('sv');
    });

    it('STILL rejects a genuinely-unknown key after adding the scheduling vocabulary (closed-set preserved)', () => {
      const a = setup({
        manifests: { cs: mkManifest({ slug: 'cs' }) },
        instarMd: { cs: mkAgentMd({
          frontmatter: {
            name: 'Closed Set',
            description: 'Valid scheduling keys plus one unknown key.',
            schedule: '*/5 * * * *',
            priority: 'low',
            expectedDurationMinutes: '1',
            command: 'rm -rf /', // not in the allowlist → must still reject
          },
        }) },
      });
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(0);
    });

    it('manifest WINS when frontmatter and manifest disagree on a scheduling field (precedence is intentional)', () => {
      // Frontmatter says enabled:false; the manifest (authority) says enabled:true.
      // manifestToJobDefinition reads from the manifest, so the job is enabled.
      const a = setup({
        manifests: { prec: mkManifest({ slug: 'prec', enabled: true, priority: 'high' }) },
        instarMd: { prec: mkAgentMd({
          frontmatter: {
            name: 'Precedence',
            description: 'Frontmatter disagrees with the manifest.',
            schedule: '0 0 * * *',
            priority: 'low',         // manifest says 'high'
            expectedDurationMinutes: '1',
            enabled: 'false',        // manifest says true
          },
        }) },
      });
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(1);
      expect(jobs[0].enabled).toBe(true);     // manifest wins
      expect(jobs[0].priority).toBe('high');  // manifest wins
    });

    it('rejects file missing the YAML frontmatter block', () => {
      const a = setup({
        manifests: { plain: mkManifest({ slug: 'plain' }) },
        instarMd: { plain: '# No frontmatter\nJust body content.' },
      });
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(0);
    });
  });

  // ── Zod preprocessor coercion (spec §6) ───────────────────────────────

  describe('Zod preprocessors', () => {
    describe('BoolField', () => {
      it.each([
        ['true', true],
        ['True', true],
        ['TRUE', true],
        ['false', false],
        ['False', false],
        ['FALSE', false],
      ] as const)('coerces %s → %s', (input, expected) => {
        expect(BoolField.parse(input)).toBe(expected);
      });

      it.each(['yes', 'no', 'on', 'off', 'Y', 'N', '1', '0', ''])(
        'rejects %s',
        (bad) => {
          expect(() => BoolField.parse(bad)).toThrow();
        },
      );

      it('passes through native booleans', () => {
        expect(BoolField.parse(true)).toBe(true);
        expect(BoolField.parse(false)).toBe(false);
      });
    });

    describe('IntField', () => {
      it('coerces ASCII integer strings', () => {
        expect(IntField.parse('1')).toBe(1);
        expect(IntField.parse('-42')).toBe(-42);
        expect(IntField.parse('0')).toBe(0);
      });

      it('passes through native numbers', () => {
        expect(IntField.parse(7)).toBe(7);
      });

      it('rejects floats', () => {
        expect(() => IntField.parse('1.5')).toThrow();
        expect(() => IntField.parse(1.5)).toThrow();
      });

      it('rejects NaN', () => {
        expect(() => IntField.parse('NaN')).toThrow();
        expect(() => IntField.parse(Number.NaN)).toThrow();
      });

      it('rejects Infinity', () => {
        expect(() => IntField.parse('Infinity')).toThrow();
        expect(() => IntField.parse(Number.POSITIVE_INFINITY)).toThrow();
      });

      it('rejects non-ASCII digit shapes', () => {
        // Arabic-Indic 1 — looks numeric, regex rejects it.
        expect(() => IntField.parse('١')).toThrow();
      });
    });
  });

  // ── Path safety ───────────────────────────────────────────────────────

  describe('path safety', () => {
    let warnSpy: ReturnType<typeof vi.spyOn>;
    beforeEach(() => { warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
    afterEach(() => { warnSpy.mockRestore(); });

    it('rejects symlinked .md files', () => {
      const a = setup({
        manifests: { sym: mkManifest({ slug: 'sym' }) },
        instarMd: { 'target-actual': mkAgentMd() },
      });
      // Replace the would-be sym.md with a symlink to target-actual.md.
      const symPath = path.join(a.jobsRoot, 'instar', 'sym.md');
      fs.symlinkSync(path.join(a.jobsRoot, 'instar', 'target-actual.md'), symPath);

      const jobs = loadJobs(a.jobsFile);
      // The symlinked entry is skipped; target-actual has no manifest so it
      // is not loaded; final result is empty.
      expect(jobs).toHaveLength(0);
    });

    it('rejects NFD-encoded slug at the regex', () => {
      // "café" with NFD encoding (c + a + f + e + U+0301) — non-ASCII fails.
      const nfd = 'café';
      expect(() => validateManifest(mkManifest({ slug: nfd }), 'nfd.json')).toThrow(
        /slug/i,
      );
    });

    it('rejects RTL override (U+202E) in slug', () => {
      expect(() => validateManifest(mkManifest({ slug: 'evil‮txt' }), 'rtl.json')).toThrow();
    });

    it.each([
      ['ZWJ', 'foo‍bar'],
      ['ZWNJ', 'foo‌bar'],
      ['ZWSP', 'foo​bar'],
    ])('rejects %s in slug', (_label, slug) => {
      expect(() => validateManifest(mkManifest({ slug }), 'zwj.json')).toThrow();
    });

    it('rejects dotless-i (İ) at the ASCII regex', () => {
      expect(() => validateManifest(mkManifest({ slug: 'İ' }), 'di.json')).toThrow();
      expect(() => validateManifest(mkManifest({ slug: 'İ' }), 'di2.json')).toThrow();
    });

    it('rejects ".." in slug', () => {
      expect(() => validateManifest(mkManifest({ slug: '..' }), 'dotdot.json')).toThrow();
      expect(() => validateManifest(mkManifest({ slug: 'a/../b' }), 'traversal.json')).toThrow();
    });

    it('rejects leading "/" in slug', () => {
      expect(() => validateManifest(mkManifest({ slug: '/abs' }), 'abs.json')).toThrow();
    });

    it('rejects NUL byte in slug', () => {
      expect(() => validateManifest(mkManifest({ slug: 'a\x00b' }), 'nul.json')).toThrow();
    });

    it('rejects empty slug', () => {
      expect(() => validateManifest(mkManifest({ slug: '' }), 'empty.json')).toThrow();
    });

    it('rejects 101-char slug', () => {
      expect(() => validateManifest(mkManifest({ slug: 'a'.repeat(101) }), 'long.json')).toThrow();
    });

    it('accepts a 100-char slug', () => {
      expect(() => validateManifest(mkManifest({ slug: 'a'.repeat(100) }), 'max.json')).not.toThrow();
    });
  });

  // ── Case-fold collision ───────────────────────────────────────────────

  describe('case-fold collision', () => {
    let warnSpy: ReturnType<typeof vi.spyOn>;
    beforeEach(() => { warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
    afterEach(() => { warnSpy.mockRestore(); });

    it('instar wins over user on case-fold collision', () => {
      // Real filesystem cannot hold two filenames that differ only in case
      // on macOS/Windows. Use distinct base filenames; the collision is on
      // the slug field inside the manifest, which is exactly what the
      // spec's "case-fold collision across all loaded entries" means.
      const a = setup({
        manifests: {
          'instar-entry': mkManifest({ slug: 'health-check', origin: 'instar' }),
          'user-entry': mkManifest({ slug: 'Health-Check', origin: 'user' }),
        },
        instarMd: { 'health-check': mkAgentMd() },
        userMd: { 'Health-Check': mkAgentMd() },
      });

      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(1);
      expect(jobs[0].slug).toBe('health-check');
      expect(jobs[0].origin).toBe('instar');
      // Problem should mention the user-namespace entry being skipped.
      const warnings = warnSpy.mock.calls.flat().filter((x) => typeof x === 'string');
      expect(warnings.some((s) => s.includes('case-fold-collision'))).toBe(true);
    });

    it('skips both on same-origin collision', () => {
      const a = setup({
        manifests: {
          'a-entry': mkManifest({ slug: 'foo-bar', origin: 'user' }),
          'b-entry': mkManifest({ slug: 'Foo-Bar', origin: 'user' }),
        },
        userMd: { 'foo-bar': mkAgentMd(), 'Foo-Bar': mkAgentMd() },
      });
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(0);
    });

    it('does not warn when no collisions exist', () => {
      const a = setup({
        manifests: {
          'aa': mkManifest({ slug: 'aa', origin: 'instar' }),
          'bb': mkManifest({ slug: 'bb', origin: 'user' }),
        },
        instarMd: { 'aa': mkAgentMd() },
        userMd: { 'bb': mkAgentMd() },
      });
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(2);
      const warnings = warnSpy.mock.calls.flat().filter((x) => typeof x === 'string');
      expect(warnings.some((s) => s.includes('case-fold-collision'))).toBe(false);
    });
  });

  // ── Mixed-state precedence ────────────────────────────────────────────

  describe('mixed-state precedence', () => {
    let warnSpy: ReturnType<typeof vi.spyOn>;
    beforeEach(() => { warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
    afterEach(() => { warnSpy.mockRestore(); });

    it('per-slug manifest shadows legacy jobs.json entry of the same slug', () => {
      const a = setup({
        jobsJson: [{
          slug: 'shared',
          name: 'Legacy Shared',
          description: 'legacy',
          schedule: '0 * * * *',
          priority: 'low',
          expectedDurationMinutes: 1,
          model: 'haiku',
          enabled: true,
          execute: { type: 'prompt', value: 'do legacy thing' },
        }],
        manifests: { shared: mkManifest({ slug: 'shared' }) },
        instarMd: { shared: mkAgentMd({
          frontmatter: { name: 'New Shared', description: 'agentmd wins' },
        }) },
      });
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(1);
      expect(jobs[0].name).toBe('New Shared');
      expect(jobs[0].execute.type).toBe('agentmd');
    });

    it('keeps legacy entries that have no shadow', () => {
      const a = setup({
        jobsJson: [{
          slug: 'only-legacy',
          name: 'Only Legacy',
          description: 'unique to jobs.json',
          schedule: '0 * * * *',
          priority: 'low',
          expectedDurationMinutes: 1,
          model: 'haiku',
          enabled: true,
          execute: { type: 'prompt', value: 'legacy prompt' },
        }],
        manifests: { newish: mkManifest({ slug: 'newish' }) },
        instarMd: { newish: mkAgentMd() },
      });
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(2);
      const slugs = jobs.map((j) => j.slug).sort();
      expect(slugs).toEqual(['newish', 'only-legacy']);
    });

    it('loads schedule-only state (no jobs.json present)', () => {
      const a = setup({
        manifests: { lonely: mkManifest({ slug: 'lonely' }) },
        instarMd: { lonely: mkAgentMd() },
      });
      expect(fs.existsSync(a.jobsFile)).toBe(false);
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(1);
      expect(jobs[0].slug).toBe('lonely');
    });
  });

  // ── Backwards compatibility ──────────────────────────────────────────

  describe('backwards compatibility', () => {
    it('legacy jobs.json-only state loads identically to today', () => {
      const a = setup({
        jobsJson: [{
          slug: 'legacy-1',
          name: 'Legacy 1',
          description: 'pre-spec entry',
          schedule: '0 * * * *',
          priority: 'medium',
          expectedDurationMinutes: 2,
          model: 'sonnet',
          enabled: true,
          execute: { type: 'skill', value: 'reflection' },
        }],
      });
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(1);
      expect(jobs[0].slug).toBe('legacy-1');
      expect(jobs[0].execute.type).toBe('skill');
      expect(jobs[0].execute.value).toBe('reflection');
      // Legacy entries do NOT carry origin/body/frontmatter — preserved.
      expect(jobs[0].origin).toBeUndefined();
      expect(jobs[0].body).toBeUndefined();
      expect(jobs[0].frontmatter).toBeUndefined();
    });

    it('returns empty when both jobs.json and schedule/ are absent', () => {
      const a = setup({});
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(0);
    });
  });

  // ── SchedulerProbe-equivalent invariant ──────────────────────────────

  describe('hydration invariant', () => {
    it('every agentmd job in the returned list has body populated', () => {
      const a = setup({
        manifests: {
          one: mkManifest({ slug: 'one' }),
          two: mkManifest({ slug: 'two' }),
        },
        instarMd: {
          one: mkAgentMd({ body: 'body one\n' }),
          two: mkAgentMd({ body: 'body two\n' }),
        },
      });
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(2);
      for (const j of jobs) {
        if (j.execute.type === 'agentmd') {
          expect(isAgentMdJobHydrated(j)).toBe(true);
          expect(typeof j.body).toBe('string');
          expect(j.body!.length).toBeGreaterThan(0);
        }
      }
    });

    it('isAgentMdJobHydrated returns true for non-agentmd jobs trivially', () => {
      const legacy = {
        slug: 'legacy',
        name: 'Legacy',
        description: 'old style',
        schedule: '0 * * * *',
        priority: 'low' as const,
        expectedDurationMinutes: 1,
        model: 'haiku' as const,
        enabled: true,
        execute: { type: 'prompt' as const, value: 'do it' },
      };
      expect(isAgentMdJobHydrated(legacy)).toBe(true);
    });
  });

  // ── Manifest validation edge cases ───────────────────────────────────

  describe('manifest validation', () => {
    it('rejects manifest with execute.type=agentmd and a value field set', () => {
      expect(() => validateManifest({
        ...mkManifest({ slug: 'x' }),
        execute: { type: 'agentmd', value: 'ghost' },
      }, 'x.json')).toThrow(/value/);
    });

    it('rejects unknown origin value', () => {
      expect(() => validateManifest(mkManifest({ origin: 'other' }), 'o.json')).toThrow(/origin/);
    });

    it('rejects non-boolean enabled', () => {
      expect(() => validateManifest(mkManifest({ enabled: 'yes' }), 'b.json')).toThrow(/enabled/);
    });

    it('rejects invalid cron expression', () => {
      expect(() => validateManifest(mkManifest({ schedule: 'definitely-not-cron' }), 'c.json')).toThrow(/cron/);
    });

    it('rejects negative expectedDurationMinutes', () => {
      expect(() => validateManifest(mkManifest({ expectedDurationMinutes: -1 }), 'd.json')).toThrow(/expectedDurationMinutes/);
    });

    it('rejects unknown execute.type', () => {
      expect(() => validateManifest({
        ...mkManifest({}),
        execute: { type: 'weird' as unknown as 'agentmd' },
      }, 'e.json')).toThrow(/execute\.type/);
    });

    it('accepts a legacy execute.type=prompt manifest (loader-side compat)', () => {
      expect(() => validateManifest({
        ...mkManifest({ slug: 'compat' }),
        execute: { type: 'prompt', value: 'inline prompt body' },
      }, 'compat.json')).not.toThrow();
    });
  });

  // ── loadAgentMdJobs direct contract ───────────────────────────────────

  describe('loadAgentMdJobs (direct)', () => {
    it('returns empty + no problems when schedule dir does not exist', () => {
      const a = setup({});
      const result = loadAgentMdJobs(a.scheduleDir, a.jobsRoot);
      expect(result.jobs).toHaveLength(0);
      expect(result.problems).toHaveLength(0);
    });

    it('produces a problem for an invalid manifest but continues with valid ones', () => {
      const a = setup({
        manifests: {
          good: mkManifest({ slug: 'good' }),
          bad: { not: 'a valid manifest' },
        },
        instarMd: { good: mkAgentMd() },
      });
      const result = loadAgentMdJobs(a.scheduleDir, a.jobsRoot);
      expect(result.jobs).toHaveLength(1);
      expect(result.jobs[0].slug).toBe('good');
      expect(result.problems.length).toBeGreaterThan(0);
      expect(result.problems[0].kind).toBe('manifest-invalid');
    });

    it('produces a problem for missing .md file but continues with present ones', () => {
      const a = setup({
        manifests: {
          present: mkManifest({ slug: 'present' }),
          absent: mkManifest({ slug: 'absent' }),
        },
        instarMd: { present: mkAgentMd() },
      });
      const result = loadAgentMdJobs(a.scheduleDir, a.jobsRoot);
      expect(result.jobs.map((j) => j.slug)).toEqual(['present']);
      const absent = result.problems.find((p) => p.slug === 'absent');
      expect(absent?.kind).toBe('agentmd-file-missing');
    });
  });

  // Regression (Codey gap-run F009): a disabled/retired per-slug manifest was
  // dropped when its markdown body had been deleted, so it could no longer shadow
  // a stale enabled entry in legacy jobs.json — and the zombie legacy job ran.
  describe('disabled manifest shadowing (F009)', () => {
    it('loads a disabled/retired manifest as a disabled job without requiring its body', () => {
      const a = setup({
        manifests: { retired: mkManifest({ slug: 'retired', enabled: false }) },
        // No body file for `retired` — it was deleted when the job was retired.
      });
      const result = loadAgentMdJobs(a.scheduleDir, a.jobsRoot);
      const retired = result.jobs.find((j) => j.slug === 'retired');
      expect(retired).toBeDefined();
      expect(retired!.enabled).toBe(false);
      // It must NOT be dropped as a missing-body problem.
      expect(result.problems.find((p) => p.slug === 'retired')).toBeUndefined();
    });
  });

  // ── EVO-008: toolAllowlistEnforce enrolment (docs/specs/job-tool-allowlist-real-enforcement.md §2a) ──
  describe('toolAllowlistEnforce frontmatter', () => {
    it('accepts true beside a toolAllowlist array (FAILSAFE delivers it as a string)', () => {
      const a = setup({
        manifests: { enr: mkManifest({ slug: 'enr' }) },
        instarMd: { enr: '---\nname: "ok"\ntoolAllowlist: ["Read"]\ntoolAllowlistEnforce: true\n---\nbody' },
      });
      const jobs = loadJobs(a.jobsFile);
      expect(jobs).toHaveLength(1);
      expect(String(jobs[0].frontmatter?.toolAllowlistEnforce)).toBe('true');
    });
    it('withholds enrolment without a list, or beside "*"', () => {
      const a = setup({
        manifests: { nolist: mkManifest({ slug: 'nolist' }), star: mkManifest({ slug: 'star' }) },
        instarMd: {
          nolist: '---\nname: "ok"\ntoolAllowlistEnforce: true\n---\nbody',
          star: '---\nname: "ok"\ntoolAllowlist: "*"\ntoolAllowlistEnforce: true\n---\nbody',
        },
      });
      expect(loadJobs(a.jobsFile)).toHaveLength(0);
    });
    it('withholds enrolment on a runner: script job (no session to limit)', () => {
      const a = setup({
        manifests: { scr: mkManifest({ slug: 'scr' }) },
        instarMd: { scr: '---\nname: "ok"\nrunner: script\nscript: scr.mjs\ntoolAllowlist: ["Read"]\ntoolAllowlistEnforce: true\n---\nbody' },
      });
      expect(loadJobs(a.jobsFile).filter((j) => j.slug === 'scr')).toHaveLength(0);
    });
    it('withholds a non-boolean value', () => {
      const a = setup({
        manifests: { yes: mkManifest({ slug: 'yes' }) },
        instarMd: { yes: '---\nname: "ok"\ntoolAllowlist: ["Read"]\ntoolAllowlistEnforce: yes\n---\nbody' },
      });
      expect(loadJobs(a.jobsFile)).toHaveLength(0);
    });
    it('false is accepted and changes nothing', () => {
      const a = setup({
        manifests: { off: mkManifest({ slug: 'off' }) },
        instarMd: { off: '---\nname: "ok"\ntoolAllowlistEnforce: false\n---\nbody' },
      });
      expect(loadJobs(a.jobsFile)).toHaveLength(1);
    });
  });
});
