import fs from 'node:fs';
import path from 'node:path';
import { vi } from 'vitest';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { DEFAULT_INSTAR_REPO_URL_ALLOWLIST } from '../../src/core/InstarWorktreeManager.js';

export const feedbackLink = { label: 'DF-8765', url: 'https://example.com/docs/design-feedback/DF-8765-tabs.md' };
export const secondLink = { label: 'DF-8766', url: 'https://example.com/docs/design-feedback/DF-8766-tabs.md' };
export const standard = `### DS-TABS-1 · Tab labels
- **Rule**: Show the label.
- **Why**: Icons are ambiguous.
- **Bad**: Icon alone.
- **Good**: Icon with label.
- **Surfaces**: Web, iPhone, Mac
- **Check**: review.
- **Earned from**: DF-8765.
`;
export const report = (card: string) => `# Tab labels

| | |
|---|---|
| Entry | DF-8765 |
| Card | ${card} |
| Source message | Report about tabs |
| Surfaces | Web, iPhone, Mac |
| Regression check | tests/tabs.test.ts |

## Diagnosis

1. The icon lost its label, breaking DS-TABS-1.

## Rules this entry added or sharpened

| Rule | Change | Problems |
|---|---|---|
| DS-TABS-1 | Added | 1 |

## Comparisons

| Surface | Page | Fixed in | Seen in | Result |
|---|---|---|---|---|
| Web | /tabs | 2.4 | 2.4 | pass |
| iPhone | Tabs | shipped 7 | shipped 7 | pass |
| Mac | Tabs | shipped 9 | shipped 9 | pass |
`;

/** A local remote-tracking ref. Nothing fetches or pushes. The caller owns the temporary directory. */
export function feedbackRepo(root: string) {
  const cwd = fs.mkdtempSync(path.join(root, 'tabs-'));
  const git = (...args: string[]) => SafeGitExecutor.run(args, { cwd, operation: 'design feedback fixture', timeout: 20_000 });
  git('init', '-q');
  git('config', 'user.name', 'Fixture');
  git('config', 'user.email', 'fixture@example.com');
  git('config', 'remote.origin.url', DEFAULT_INSTAR_REPO_URL_ALLOWLIST[0]);
  vi.stubEnv('INSTAR_REPO', cwd);
  fs.mkdirSync(path.join(cwd, 'docs/design-feedback'), { recursive: true });
  fs.mkdirSync(path.join(cwd, 'tests'));
  fs.writeFileSync(path.join(cwd, 'tests/tabs.test.ts'), "it('shows the label', () => expect(tab.label).toBe('Map'));");
  const file = path.join(cwd, 'docs/design-feedback/DF-8765-tabs.md');
  const secondFile = path.join(cwd, 'docs/design-feedback/DF-8766-tabs.md');
  const rename = (value: string) => value.replaceAll('DF-8765', 'DF-8766').replaceAll('DS-TABS-1', 'DS-TABS-2');
  return {
    file,
    writeSecondDraft(text: string) {
      fs.writeFileSync(secondFile, rename(text));
    },
    publish(text: string, rules = standard, second?: string) {
      if (second !== undefined) {
        fs.writeFileSync(secondFile, rename(second));
        rules += '\n' + rename(standard);
      }
      fs.writeFileSync(file, text);
      fs.writeFileSync(path.join(cwd, 'docs/DESIGN-STANDARD.md'), rules);
      git('add', 'docs', 'tests');
      git('commit', '-q', '-m', 'Record tab comparison');
      git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    },
  };
}
