import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SCRIPT = path.resolve('scripts/warn-context-reductions.mjs');
const diff = (file: string, ...lines: string[]) =>
  [`diff --git a/${file} b/${file}`, `--- a/${file}`, `+++ b/${file}`, '@@ -1,1 +1,1 @@', ...lines, ''].join('\n');
const run = (input: string) => spawnSync(process.execPath, [SCRIPT], { input, encoding: 'utf8', timeout: 20_000 });

describe('the warning for changes that can make a context smaller', () => {
  it.each([
    ['instruction files left out', diff('src/core/launch.ts', "+  claudeMdExcludes: ['**/CLAUDE.md'],")],
    ['automatic memory switched or moved', diff('src/core/launch.ts', '+  autoMemoryEnabled: false,')],
    ['system prompt appended or replaced', diff('src/core/launch.ts', "+  args.push('--append-system-prompt', text);")],
    ['session start, folding or compaction', diff('src/monitoring/foldGrade.ts', '+  return true;')],
    ['session start, folding or compaction', diff('src/templates/hooks/session-start.sh', '+echo ready')],
    ['limit on hook or prompt text', diff('src/core/launch.ts', '-const MAX_PROMPT_CHARS = 9000;', '+const MAX_PROMPT_CHARS = 400;')],
  ])('names the place and refuses nothing: %s', (surface, input) => {
    const out = run(input);
    expect(out.status).toBe(0);
    expect(out.stdout).toContain(`  - ${surface}: src/`);
    expect(out.stdout).toContain('nothing is refused');
  });

  it('sees a protection that is taken away', () => {
    const out = run(diff('src/core/launch.ts', '-  autoMemoryEnabled: true,'));
    expect(out.stdout).toContain('automatic memory switched or moved: src/core/launch.ts');
  });

  it('is silent for an ordinary change, for tests and documents, and for an empty diff', () => {
    for (const input of [
      diff('src/core/launch.ts', "+  title: 'Morning report',"),
      diff('src/core/slotFolder.ts', '+  return true;'),
      diff('tests/unit/launch.test.ts', '+  autoMemoryEnabled: false,'),
      diff('docs/launch.md', '+Use `--system-prompt`.'),
      '',
    ]) {
      const out = run(input);
      expect(out.status).toBe(0);
      expect(out.stdout).toBe('');
    }
  });
});
