import { describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { originToolGuardHook } from '../../src/messaging/telegram-origin/OriginToolGuard.js';

const placeholder = { secret: 'authToken' };
for (const origin of [true, false]) {
  const endpoint = origin ? '/telegram/origins/native-hook/challenge' : '/coherence/working-set/record';
  describe(endpoint, () => {
    it.each([
      { name: 'uses the session key with a placeholder', saved: placeholder, session: 'session-key', expected: 'session-key' },
      { name: 'sends nothing with only a placeholder', saved: placeholder, session: '', expected: '' },
      { name: 'prefers the session key over old text', saved: 'old-key', session: 'session-key', expected: 'session-key' },
      { name: 'accepts legacy text without a session key', saved: 'legacy-key', session: '', expected: 'legacy-key' },
    ])('$name', async ({ saved, session, expected }) => {
      const projectDir = await mkdtemp(join(tmpdir(), 'hook-auth-'));
      const stateDir = join(projectDir, '.instar');
      const requests: string[] = [];
      const server = createServer((req, res) => {
        requests.push(req.method + ' ' + req.url);
        req.resume();
        res.writeHead(expected && req.headers.authorization === 'Bearer ' + expected ? 204 : 401);
        requests.push(String(res.statusCode));
        res.end();
      });
      try {
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        const address = server.address();
        if (!address || typeof address === 'string') throw new Error('missing listener');
        const port = address.port;
        await mkdir(stateDir);
        await writeFile(join(stateDir, 'config.json'), JSON.stringify({
          port, authToken: saved, coherenceJournal: { workingSet: { recordInteractive: true } },
        }));
        const migrator = new PostUpdateMigrator({ projectDir, stateDir, port, projectName: 'fixture', hasTelegram: true });
        const script = join(projectDir, 'hook.mjs');
        await writeFile(script, origin ? originToolGuardHook() : migrator['getWorkingSetArtifactRecorderHook']());
        const child = spawn(process.execPath, [script], { cwd: projectDir, env: {
          CLAUDE_PROJECT_DIR: projectDir, INSTAR_CONVERSATION_ID: '17',
          INSTAR_ORIGIN_TOKEN: 'fixture-origin', INSTAR_AUTH_TOKEN: session,
        } });
        child.stdin.end(JSON.stringify(origin
          ? { hook_event_name: 'PreToolUse', session_id: 'fixture', tool_use_id: 'read', tool_name: 'Read', tool_input: {} }
          : { tool_name: 'Write', tool_input: { file_path: join(stateDir, 'draft.md') }, tool_response: { success: true } }));
        const [code] = await once(child, 'close');
        expect(code).toBe(0);
        expect(requests).toEqual(expected ? ['POST ' + endpoint, '204'] : []);
      } finally {
        server.close();
        await SafeFsExecutor.safeRm(projectDir, { recursive: true, force: true, operation: 'test:generated-hook-auth:cleanup' });
      }
    });
  });
}
