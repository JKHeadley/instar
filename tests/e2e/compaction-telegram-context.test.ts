/**
 * E2E test — Compaction recovery Telegram context injection.
 *
 * Tests:
 *   1. The hooks, run for real: awareness, raw history, unanswered messages
 *   2. Hook templates contain required detection code
 *   3. PostUpdateMigrator generates hooks with detection
 *   4. Settings template includes UserPromptSubmit hook
 *   5. Migration adds UserPromptSubmit to existing settings
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { ANSWER_PEOPLE } from '../../src/messaging/shared/answerPeople.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CURL_STUB_PRELUDE } from '../helpers/curlStubPrelude.js';
import { waitDeadlineMs } from '../helpers/loadScale.js';

describe('Compaction & Telegram context recovery E2E', () => {
  let tmpDir: string;
  let stateDir: string;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'compact-e2e-'));
    stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'state', 'jobs'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'hooks', 'instar'), { recursive: true });

    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({
      projectName: 'test-compact',
      projectDir: tmpDir,
      stateDir,
      port: 19999,
      authToken: 'test-token',
    }));
  });

  afterAll(() => {
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/e2e/compaction-telegram-context.test.ts:42' });
  });

  function writeFakeCurl(): string {
    const binDir = path.join(tmpDir, 'fake-bin');
    fs.mkdirSync(binDir, { recursive: true });
    const curlPath = path.join(binDir, 'curl');
    fs.writeFileSync(curlPath, CURL_STUB_PRELUDE + [
      'ARGS="$*"',
      'if [[ "$ARGS" == *"/health"* ]]; then printf "200"; exit 0; fi',
      'REQUIRED_AUTH=0',
      'REQUIRED_AGENT=0',
      'for ARG in "$@"; do',
      '  [ "$ARG" = "Authorization: Bearer test-token" ] && REQUIRED_AUTH=1',
      '  [ "$ARG" = "X-Instar-AgentId: test-agent" ] && REQUIRED_AGENT=1',
      'done',
      'if [[ "$ARGS" == *"/topic-intent/"* || "$ARGS" == *"/telegram/topics/"* || "$ARGS" == *"/topic/context/"* ]]; then',
      '  if [ "$REQUIRED_AUTH" != "1" ] || [ "$REQUIRED_AGENT" != "1" ]; then',
      '    printf "{\\"error\\":\\"unauthorized\\"}"; exit 22',
      '  fi',
      'fi',
      'if [[ "$ARGS" == *"/topic-intent/"*"/briefing"* ]]; then',
      '  if [ "${FAKE_BRIEFING_MODE:-success}" = "error" ]; then',
      '    FAIL_FLAG=0',
      '    for ARG in "$@"; do case "$ARG" in -*f*) FAIL_FLAG=1 ;; esac; done',
      '    if [ "$FAIL_FLAG" = "1" ]; then exit 22; fi',
      '    printf "BRIEFING_HTTP_ERROR"; exit 22',
      '  fi',
      '  printf "AWARENESS_OK"; exit 0',
      'fi',
      'if [[ "$ARGS" == *"/telegram/topics/"*"/messages"* ]]; then',
      '  printf "%s" \"{\\\"messages\\\":[{\\\"text\\\":\\\"ANSWERED_QUESTION\\\",\\\"fromUser\\\":true,\\\"timestamp\\\":\\\"2026-08-01T00:00:00.000Z\\\"},{\\\"text\\\":\\\"EARLIER_ANSWER\\\",\\\"fromUser\\\":false,\\\"timestamp\\\":\\\"2026-08-01T00:00:00.000Z\\\"},{\\\"text\\\":\\\"RAW_HISTORY_OK\\\",\\\"fromUser\\\":true,\\\"timestamp\\\":\\\"2026-08-01T00:00:00.000Z\\\"}]}\"; exit 0',
      'fi',
      'if [[ "$ARGS" == *"/topic/context/"* ]]; then',
      '  printf "%s" \"{\\\"totalMessages\\\":3,\\\"topicName\\\":\\\"Test\\\",\\\"summary\\\":\\\"\\\",\\\"recentMessages\\\":[{\\\"text\\\":\\\"ANSWERED_QUESTION\\\",\\\"fromUser\\\":true,\\\"timestamp\\\":\\\"2026-08-01T00:00:00.000Z\\\"},{\\\"text\\\":\\\"EARLIER_ANSWER\\\",\\\"fromUser\\\":false,\\\"timestamp\\\":\\\"2026-08-01T00:00:00.000Z\\\"},{\\\"text\\\":\\\"RAW_HISTORY_OK\\\",\\\"fromUser\\\":true,\\\"timestamp\\\":\\\"2026-08-01T00:00:00.000Z\\\"}]}\"; exit 0',
      'fi',
      'exit 0',
      '',
    ].join('\n'));
    fs.chmodSync(curlPath, 0o755);
    return binDir;
  }

  function runHook(content: string, mode: 'success' | 'error', input = ''): string {
    const hookPath = path.join(tmpDir, `runtime-${Math.random().toString(36).slice(2)}.sh`);
    fs.writeFileSync(hookPath, content);
    fs.chmodSync(hookPath, 0o755);
    const binDir = writeFakeCurl();
    return execFileSync('bash', [hookPath], {
      cwd: tmpDir,
      input,
      encoding: 'utf8',
      timeout: waitDeadlineMs(15_000),
      env: {
        ...process.env,
        PATH: `${binDir}:${process.env.PATH ?? ''}`,
        CLAUDE_PROJECT_DIR: tmpDir,
        INSTAR_AUTH_TOKEN: 'test-token',
        INSTAR_AGENT_ID: 'test-agent',
        INSTAR_TELEGRAM_TOPIC: '776',
        FAKE_BRIEFING_MODE: mode,
      },
    });
  }

  function migrator(): PostUpdateMigrator {
    return new PostUpdateMigrator({
      projectDir: tmpDir,
      stateDir,
      port: 19999,
      authToken: 'test-token',
      agentName: 'test-agent',
    });
  }

  describe('Hook template content', () => {
    it('compaction-recovery.sh template has unanswered detection', () => {
      const hookPath = path.join(__dirname, '../../src/templates/hooks/compaction-recovery.sh');
      const content = fs.readFileSync(hookPath, 'utf-8');
      expect(content).toContain('pending_user');
      expect(content).toContain('UNANSWERED MESSAGE');
      expect(content).toContain('/topic-intent/${TOPIC_FOR_CONTEXT}/briefing');
      expect(content).toContain('MUST address these messages substantively');
    });

    it('telegram-topic-context.sh template detects telegram prefix', () => {
      const hookPath = path.join(__dirname, '../../src/templates/hooks/telegram-topic-context.sh');
      const content = fs.readFileSync(hookPath, 'utf-8');
      expect(content).toContain('[telegram:');
      expect(content).toContain('/topic-intent/${TOPIC_ID}/briefing');
      expect(content).toContain('UserPromptSubmit');
      expect(content).toContain('pending_user');
      expect(content).toContain('UNANSWERED MESSAGE');
    });
  });

  describe('Awareness briefing hook execution', () => {
    const promptInput = JSON.stringify({ prompt: '[telegram:776] Continue the work' });

    it.each([
      ['canonical prompt', () => fs.readFileSync(path.join(__dirname, '../../src/templates/hooks/telegram-topic-context.sh'), 'utf8'), promptInput],
      ['generated prompt', () => migrator().getHookContent('telegram-topic-context'), promptInput],
      ['canonical compaction', () => fs.readFileSync(path.join(__dirname, '../../src/templates/hooks/compaction-recovery.sh'), 'utf8'), ''],
      ['generated compaction', () => migrator().getHookContent('compaction-recovery'), ''],
    ])('%s injects awareness and preserves raw topic history', (name, getContent, input) => {
      const output = runHook(getContent(), 'success', input);
      expect(output).toContain('AWARENESS_OK');
      expect(output).toContain('RAW_HISTORY_OK');
      if (name.endsWith('compaction')) {
        // Only what came after the agent's last answer is named as unanswered.
        const unanswered = output.split('UNANSWERED MESSAGE(S) FROM USER:')[1]?.split('You MUST address')[0];
        expect(unanswered).toContain('RAW_HISTORY_OK');
        expect(unanswered).not.toContain('ANSWERED_QUESTION');
      }
    });

    it.each([
      ['canonical prompt', () => fs.readFileSync(path.join(__dirname, '../../src/templates/hooks/telegram-topic-context.sh'), 'utf8'), promptInput],
      ['generated prompt', () => migrator().getHookContent('telegram-topic-context'), promptInput],
      ['canonical compaction', () => fs.readFileSync(path.join(__dirname, '../../src/templates/hooks/compaction-recovery.sh'), 'utf8'), ''],
      ['generated compaction', () => migrator().getHookContent('compaction-recovery'), ''],
    ])('%s suppresses HTTP error bodies and degrades open to raw history', (_name, getContent, input) => {
      const output = runHook(getContent(), 'error', input);
      expect(output).not.toContain('BRIEFING_HTTP_ERROR');
      expect(output).not.toContain('AWARENESS_OK');
      expect(output).toContain('RAW_HISTORY_OK');
    });
  });

  describe('PostUpdateMigrator hook generation', () => {
    let migrator: PostUpdateMigrator;

    beforeAll(() => {
      migrator = new PostUpdateMigrator({
        projectDir: tmpDir,
        stateDir,
        port: 19999,
        authToken: 'test-token',
        agentName: 'test-agent',
      });
    });

    it('compaction-recovery hook includes unanswered detection', () => {
      const content = migrator.getHookContent('compaction-recovery');
      expect(content).toContain('pending_user');
      expect(content).toContain('UNANSWERED MESSAGE');
      expect(content).toContain('/topic-intent/${TOPIC_ID}/briefing');
      expect(content).toContain('MUST address these messages substantively');
    });

    it('telegram-topic-context hook exists and has detection', () => {
      const content = migrator.getHookContent('telegram-topic-context');
      expect(content).toContain('pending_user');
      expect(content).toContain('UNANSWERED MESSAGE');
      expect(content).toContain('/topic-intent/${TOPIC_ID}/briefing');
      expect(content).toContain('[telegram:');
    });

    it('migration writes telegram-topic-context.sh to hooks dir', () => {
      migrator.migrate();
      const hookPath = path.join(stateDir, 'hooks', 'instar', 'telegram-topic-context.sh');
      expect(fs.existsSync(hookPath)).toBe(true);
      const content = fs.readFileSync(hookPath, 'utf-8');
      expect(content).toContain('pending_user');
      expect(content).toContain('/topic-intent/${TOPIC_ID}/briefing');
    });
  });

  describe('The conversation of a helper session', () => {
    it.each([
      ['session-start', 'startup', `MANDATORY: ${ANSWER_PEOPLE}`],
      ['compaction-recovery', 'compact', `MANDATORY: ${ANSWER_PEOPLE}`],
    ] as const)('%s: answers a person only where the settings list the conversation, else the usual text', (name, source, usual) => {
      const project = fs.mkdtempSync(path.join(os.tmpdir(), 'helper-topic-'));
      try {
        const dir = path.join(project, '.instar'); for (const sub of ['state', 'scripts']) fs.mkdirSync(path.join(dir, sub), { recursive: true });
        fs.writeFileSync(path.join(dir, 'scripts', 'telegram-reply.sh'), '');
        const migrator = new PostUpdateMigrator({ projectDir: project, stateDir: dir, port: 1, hasTelegram: true, projectName: 'example' });
        const hook = path.join(project, `${name}.sh`); fs.writeFileSync(hook, migrator.getHookContent(name), { mode: 0o755 });
        const told = (config: string) => {
          fs.writeFileSync(path.join(dir, 'config.json'), config);
          const out = execFileSync('bash', [hook], { input: JSON.stringify({ source, session_id: 's1' }), encoding: 'utf-8', timeout: waitDeadlineMs(20_000),
            env: { PATH: process.env.PATH ?? '', HOME: project, CLAUDE_PROJECT_DIR: project, INSTAR_FRAMEWORK: 'claude-code', INSTAR_TELEGRAM_TOPIC: '4711' } });
          return out.slice(out.indexOf('--- TELEGRAM SESSION (topic 4711)'), out.indexOf('--- END TELEGRAM SESSION ---'));
        };
        const list = (helperTopics: unknown) => JSON.stringify({ port: 1, monitoring: { autonomousHeartbeat: { helperTopics } } });
        const helper = told(list({ 4711: 'example-project' }));
        expect(helper).toContain('Write here ONLY to answer a message that a person wrote here');
        expect(helper).toContain('at once anything that blocks you or needs a person, goes to the session example-project');
        expect(helper).not.toContain(ANSWER_PEOPLE);
        expect(helper).toContain('telegram-reply.sh 4711');
        const plain = told(JSON.stringify({ port: 1 }));
        expect(plain).toContain(usual);
        expect(plain).toContain('telegram-reply.sh 4711');
        for (const other of [list({ 1: 'example-project' }), list({ 4711: 'x; echo RAN' }), '{ broken']) expect(told(other)).toBe(plain);
      } finally {
        SafeFsExecutor.safeRmSync(project, { recursive: true, force: true, operation: 'tests/e2e/compaction-telegram-context.test.ts:helper' });
      }
    });
  });

  describe('Settings template and migration', () => {
    it('settings-template.json includes UserPromptSubmit hook', () => {
      const templatePath = path.join(__dirname, '../../src/templates/hooks/settings-template.json');
      const template = JSON.parse(fs.readFileSync(templatePath, 'utf-8'));

      expect(template.hooks.UserPromptSubmit).toBeDefined();
      // The telegram-topic-context entry this suite cares about must be
      // present; other features (e.g. the model-tier reconciler) register
      // their own UserPromptSubmit entries, so assert membership, not count.
      const commands = (template.hooks.UserPromptSubmit as Array<{ hooks: Array<{ command: string }> }>)
        .flatMap(e => e.hooks.map(h => h.command));
      expect(commands.some(c => c.includes('telegram-topic-context'))).toBe(true);
    });

    it('migration adds UserPromptSubmit to existing settings', () => {
      const settingsDir = path.join(tmpDir, '.claude');
      fs.mkdirSync(settingsDir, { recursive: true });
      fs.writeFileSync(
        path.join(settingsDir, 'settings.json'),
        JSON.stringify({
          hooks: {
            SessionStart: [{ matcher: 'startup', hooks: [{ type: 'command', command: 'bash .instar/hooks/instar/session-start.sh' }] }],
          },
        }),
      );

      const migrator = new PostUpdateMigrator({
        projectDir: tmpDir,
        stateDir,
        port: 19999,
        authToken: 'test-token',
        agentName: 'test-agent',
      });

      migrator.migrate();

      const settings = JSON.parse(fs.readFileSync(path.join(settingsDir, 'settings.json'), 'utf-8'));
      expect(settings.hooks.UserPromptSubmit).toBeDefined();

      const hasTelegramContext = settings.hooks.UserPromptSubmit.some(
        (e: { hooks?: Array<{ command?: string }> }) =>
          e.hooks?.some(h => h.command?.includes('telegram-topic-context')),
      );
      expect(hasTelegramContext).toBe(true);
    });

    it('migration does not duplicate UserPromptSubmit hook on re-run', () => {
      const settingsDir = path.join(tmpDir, '.claude');
      const migrator = new PostUpdateMigrator({
        projectDir: tmpDir,
        stateDir,
        port: 19999,
        authToken: 'test-token',
        agentName: 'test-agent',
      });

      // Run migration twice
      migrator.migrate();
      migrator.migrate();

      const settings = JSON.parse(fs.readFileSync(path.join(settingsDir, 'settings.json'), 'utf-8'));
      const telegramHooks = settings.hooks.UserPromptSubmit.filter(
        (e: { hooks?: Array<{ command?: string }> }) =>
          e.hooks?.some(h => h.command?.includes('telegram-topic-context')),
      );
      expect(telegramHooks).toHaveLength(1);
    });
  });
});
