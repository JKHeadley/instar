/**
 * Install the engine pre-tool adapter into a test agent home exactly as init and the update
 * path do (PostUpdateMigrator's built-in hook content, executable, at
 * `.instar/hooks/instar/engine-pretool-adapter.js`). Antigravity and Gemini CLI spawns refuse
 * when it is missing (docs/specs/engine-guard-hooks-agy-gemini.md §2.3, §2.4), so any fixture
 * that drives those spawns through SessionManager installs it first.
 */
import fs from 'node:fs';
import path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

export function installEnginePretoolAdapter(agentHome: string): string {
  const hooksDir = path.join(agentHome, '.instar', 'hooks', 'instar');
  fs.mkdirSync(hooksDir, { recursive: true });
  const file = path.join(hooksDir, 'engine-pretool-adapter.js');
  SafeFsExecutor.atomicWriteFileSync(file, PostUpdateMigrator.getEnginePretoolAdapter(), {
    operation: 'tests/helpers/enginePretoolAdapterFixture.ts',
    mode: 0o755,
  });
  return file;
}
