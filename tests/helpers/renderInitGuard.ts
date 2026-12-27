import fs from 'node:fs';
import path from 'node:path';
import { SQL_COMMAND_CONTEXT_CHECK } from '../../src/core/sqlCommandContext.js';
import { DANGEROUS_COMMAND_ANCHOR_CHECK } from '../../src/core/dangerousCommandAnchor.js';
import { DEPLOYMENT_COHERENCE_GUARD } from '../../src/core/deploymentCoherenceGuard.js';
import { PR_DESCRIPTION_GUARD } from '../../src/core/prDescriptionGuard.js';
import { PR_MERGE_GUARD } from '../../src/core/prMergeGuard.js';

const REPO_ROOT = path.resolve(__dirname, '../..');

export function renderInitGuard(): string {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'src/commands/init.ts'), 'utf-8');
  const open = src.indexOf("'dangerous-command-guard.sh'");
  const start = src.indexOf('`#!/bin/bash', open);
  const end = src.indexOf('`, { mode: 0o755 });', start);
  // eslint-disable-next-line no-new-func
  // The init template interpolates every guard constant init.ts imports; pass the real ones.
  return new Function('SQL_COMMAND_CONTEXT_CHECK', 'DANGEROUS_COMMAND_ANCHOR_CHECK', 'PR_DESCRIPTION_GUARD', 'DEPLOYMENT_COHERENCE_GUARD', 'PR_MERGE_GUARD', 'return ' + src.slice(start, end + 1))(
    SQL_COMMAND_CONTEXT_CHECK, DANGEROUS_COMMAND_ANCHOR_CHECK, PR_DESCRIPTION_GUARD, DEPLOYMENT_COHERENCE_GUARD, PR_MERGE_GUARD,
  ) as string;
}
