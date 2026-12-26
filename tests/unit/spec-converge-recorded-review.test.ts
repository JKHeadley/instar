import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { PostUpdateMigrator, skillBodyHash } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const MARKER = '<!-- INSTAR:RECORDED_DESIGN_REVIEW -->';
const roots = ['.instar', '.claude', '.agents'];
let home: string;
const original = [
  "2. **Run** one external review per available family — pass the spec plus the same architectural context docs the internal reviewers receive (the docs the spec references):\n",
  "   ```bash\n",
  "   node skills/spec-converge/scripts/cross-model-review.mjs \\\n",
  "     --spec <spec-path> --family codex-cli \\\n",
  "     --context docs/foo.md --context docs/bar.md\n",
  "   node skills/spec-converge/scripts/cross-model-review.mjs \\\n",
  "     --spec <spec-path> --family gemini-cli \\\n",
  "     --context docs/foo.md --context docs/bar.md\n",
  "   ```\n",
  "   Each emits a JSON `ReviewerResult` on stdout: `{ status, framework?, model?, verdict?, findings?, reason?, flag, crossFamily }`. Fold each `findings` into the round alongside the internal reviewers'. `status:'degraded'` (framework present but the call failed — timeout / error / rate-limited) is a *partial* cross-model pass for the round: fold in whatever came back and record the `degraded` flag — it does **not** collapse to `unavailable`. (Omitting `--family` keeps the old single-pass first-match behavior for existing callers.)\n",
  "\n",
  "**Anthropic clean-door reviewer (`--family claude-code`) — a clean-door SECOND READ, NOT a cross-model opinion (REVIEWER-DOOR-REWIRING).** A third family reads the spec through the clean `claude -p` door on the strongest model (`claude-fable-5`), off the measured-penalized `opus × coding-harness` pair. It is **config-gated** (`specConverge.reviewers.anthropic.enabled` — omitted ⇒ live on a development agent, DARK on the fleet) and its result carries `crossFamily: false`, so it books into its OWN disclosure field **`clean-door-anthropic-review: claude-code:<model>`** — NEVER the `cross-model-review:` flag. A claude-only round therefore aggregates to `degraded-all-rounds`/`unavailable` exactly as before; the clean-door read can never launder a cross-model pass. Run it (when enabled) exactly like the others: `--family claude-code`. **D7 per-round-model disclosure:** the six INTERNAL reviewers run on the authoring session's model (opus, or `claude-fable-5` under tier-escalation — a quota-refused escalation silently drops them to opus-via-harness); record the ACTUAL per-round session/subagent model in the iteration log so a silent drop to opus is VISIBLE, not assumed.\n",
].join('');
const beforeSkill = '---\nname: spec-converge\ndescription: Review specs\n---\n# /spec-converge\n\n**Internal reviewers (Claude subagents):**\n\n- **Lessons-aware.** Existing review.\n\n**The lessons-aware reviewer is not optional**, even in abbreviated convergence.\n\n' + original + 'Local instruction to preserve.\n';
function seed(root: string, text = beforeSkill) {
  const dir = path.join(home, root, 'skills/spec-converge');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'SKILL.md'), text);
  return dir;
}
function update(refreshScript = false) {
  const m = new PostUpdateMigrator({ projectDir: home, stateDir: path.join(home, '.instar'), port: 4042, hasTelegram: false, projectName: 'recorded-review-test' });
  for (const name of Object.getOwnPropertyNames(PostUpdateMigrator.prototype)) {
    if (name.startsWith('migrate') && name !== 'migrate' && name !== 'migrateRecordedDesignReview' && !(refreshScript && name === 'migrateFeatureMaturationGate')) vi.spyOn(m as any, name).mockImplementation(() => {});
  }
  return m.migrate();
}
beforeEach(() => { home = fs.mkdtempSync(path.join(os.tmpdir(), 'spec-recorded-review-')); });
afterEach(() => { vi.restoreAllMocks(); SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/spec-recorded-review-cleanup' }); });

describe('recording the external design review', () => {
  it('ships one recorded command with context, separate detection and guidance for missing records', () => {
    const text = fs.readFileSync(path.resolve('skills/spec-converge/SKILL.md'), 'utf8');
    const step = text.split(MARKER)[1]?.split('<!-- /INSTAR:RECORDED_DESIGN_REVIEW -->')[0] ?? '';
    expect(step.match(/node skills\/spec-converge\/scripts\/cross-model-review\.mjs/g)).toHaveLength(1);
    expect(step).toContain('--spec <spec-path> --all --record');
    expect(step).toContain('--context docs/foo.md --context docs/bar.md');
    expect(step).not.toContain('--spec <spec-path> --family');
    for (const word of ['Grok', 'Antigravity', 'answers[pass.family]', 'crossFamily: true', 'the answers still count', '--family claude-code']) {
      expect(step).toContain(word);
    }
    expect(text).toContain('--detect-only --state-dir .instar');
    expect(text).toContain('--hash-only');
  });

  it('updates all three installed copies once and keeps the surrounding instructions', () => {
    const files = roots.map(root => path.join(seed(root), 'SKILL.md'));
    const read = () => files.map(file => fs.readFileSync(file, 'utf8'));
    update();
    const first = read();
    for (const text of first) {
      expect(text.split(MARKER)).toHaveLength(2);
      expect(text).toContain('--all --record');
      expect(text).toContain('D7 per-round-model disclosure');
      expect(text).toContain('Local instruction to preserve.');
    }
    expect(update().upgraded.filter(x => x.includes('recorded review'))).toEqual([]);
    expect(read()).toEqual(first);
  });

  it('keeps a customized command and leaves a missing copy absent', () => {
    const own = beforeSkill.replace('docs/foo.md', 'docs/local.md');
    const file = path.join(seed('.agents', own), 'SKILL.md');
    update();
    expect(fs.readFileSync(file, 'utf8')).toBe(own);
    expect(fs.existsSync(path.join(home, '.claude/skills/spec-converge/SKILL.md'))).toBe(false);
  });

  it('protects a stamped local edit before changing the canonical copy', () => {
    const canonical = path.join(seed('.instar'), 'SKILL.md');
    const own = beforeSkill.replace('name: spec-converge', 'name: spec-converge\nx-instar-stamp: ' + skillBodyHash(beforeSkill)) + 'Local note.\n';
    const file = path.join(seed('.agents', own), 'SKILL.md');
    update();
    expect(fs.readFileSync(file, 'utf8')).toBe(own);
    expect(fs.readFileSync(canonical, 'utf8')).toBe(beforeSkill);
  });

  it('replaces a changed review program before giving the installed skill its new command', () => {
    const dirs = roots.map(root => seed(root));
    const driver = 'scripts/cross-model-review.mjs';
    for (const dir of dirs) {
      fs.mkdirSync(path.join(dir, 'scripts'));
      fs.writeFileSync(path.join(dir, driver), 'an edited old script');
    }
    update(true);
    for (const dir of dirs) {
      expect(fs.readFileSync(path.join(dir, driver), 'utf8')).toContain("a === '--record'");
      expect(fs.readFileSync(path.join(dir, driver + '.pre-feature-maturation-v1.bak'), 'utf8')).toBe('an edited old script');
      expect(fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8')).toContain(MARKER);
    }
  });
});
