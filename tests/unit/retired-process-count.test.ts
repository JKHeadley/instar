import { expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { generateClaudeMd } from '../../src/scaffold/templates.js';

it('new guides keep resource usage without the retired process count', () => {
  const md = generateClaudeMd('demo', 'Demo', 4321, true);
  expect(md).toContain('/resources/summary');
  expect(md).not.toContain('/resources/footprint');
});

it('updating twice retires both stock process lines and keeps owner edits', () => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'process-guide-'));
  try {
    const stateDir = path.join(projectDir, '.instar');
    fs.mkdirSync(stateDir);
    const file = path.join(projectDir, 'CLAUDE.md');
    const old = [
      '- **Process footprint** (the climb measurement): a per-machine count of your processes — agent CLIs + the heavy, mostly-idle MCP servers (a whole Chromium for Playwright, an Electron) + other node — sampled on an interval with a rolling-window TREND. This is the signal that was MISSING when steady-state process accumulation went unwatched until the host hit a kernel limit and panicked. `curl -H "Authorization: Bearer $AUTH" "http://localhost:4321/resources/footprint"` → `{ enabled, latest: { total, byKind: { \'agent-cli\', mcp, \'other-node\' }, rssBytes }, trend, overThreshold, samples }`. Observe-only (never kills/gates; the reapers own reclamation). Ships dark (rides the developmentAgent gate); the threshold heads-up is opt-in (`monitoring.processFootprintMonitor.alertEnabled`, measure-first). 503 when disabled.',
      '- **Process footprint** (the climb measurement): a per-machine count of your processes — agent CLIs + the heavy, mostly-idle MCP servers (a whole Chromium for Playwright, an Electron) + other node — sampled on an interval with a rolling-window TREND. The signal that was MISSING when steady-state process accumulation went unwatched until the host hit a kernel limit and panicked. `curl -H "Authorization: Bearer $AUTH" "http://localhost:4321/resources/footprint"` → `{ enabled, latest: { total, byKind, rssBytes }, trend, overThreshold, samples }`. Observe-only (never kills/gates); ships dark (developmentAgent gate); the threshold heads-up is opt-in (`monitoring.processFootprintMonitor.alertEnabled`). 503 when disabled.',
    ];
    const edited = old[0] + ' My note.';
    const hint = '- **When to use** (PROACTIVE): `GET /resources/summary`. When asked "how many processes am I running?" / "is the footprint climbing toward another crash?" → `GET /resources/footprint`.';
    fs.writeFileSync(file, ['# CLAUDE.md', ...old, edited, hint].join('\n'));
    const updater = new PostUpdateMigrator({ projectDir, stateDir, port: 4321, hasTelegram: false, projectName: 'demo' });
    for (let i = 0; i < 2; i++) {
      (updater as any).migrateClaudeMd({ upgraded: [], skipped: [], errors: [] });
      const lines = fs.readFileSync(file, 'utf8').split('\n');
      expect(lines).toContain(edited);
      for (const line of old) expect(lines).not.toContain(line);
      expect(lines).toContain('- **When to use** (PROACTIVE): `GET /resources/summary`.');
    }
  } finally {
    SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/unit/retired-process-count.test.ts' });
  }
});
