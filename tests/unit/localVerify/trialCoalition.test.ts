import { execFileSync } from 'node:child_process';
import { it } from 'vitest';

it('requires a fresh complete process snapshot after worker churn', () => {
  execFileSync('python3', [
    '-I', '-B', 'tests/unit/localVerify/trial_coalition_cases.py',
    'scripts/local-verify/trial-coalition.py',
  ], { timeout: 10_000 });
});
