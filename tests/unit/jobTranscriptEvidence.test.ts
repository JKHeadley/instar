import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  findClaudeJobTranscript,
  renderJobReportForOwner,
} from '../../src/scheduler/jobTranscriptEvidence.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const SID = '83b5539f-a945-4ff5-ad8d-22b0d609e38c';

function line(o: unknown): string { return JSON.stringify(o); }
function toolUse(id: string, command: string) {
  return line({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name: 'Bash', input: { command } }] } });
}
function toolResult(id: string, content: string, isError = false) {
  return line({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content, is_error: isError }] } });
}
function reply(text: string) {
  return line({ type: 'assistant', message: { content: [{ type: 'text', text }] } });
}

describe('findClaudeJobTranscript and renderJobReportForOwner', () => {
  let home: string;
  const projectDir = '/Users/someone/.instar/agents/echo';
  const encoded = projectDir.replace(/[\/.]/g, '-');

  beforeEach(() => { home = fs.mkdtempSync(path.join(os.tmpdir(), 'jte-')); });
  afterEach(() => { SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'test-cleanup' }); });

  function writeAt(configDir: string, body: string): string {
    const dir = path.join(home, configDir, 'projects', encoded);
    fs.mkdirSync(dir, { recursive: true });
    const p = path.join(dir, `${SID}.jsonl`);
    fs.writeFileSync(p, body);
    return p;
  }

  it('finds a transcript under a subscription-pool config home (the pane, and its env, are gone)', () => {
    const p = writeAt('.claude-followme-acct', reply('ok'));
    expect(findClaudeJobTranscript(SID, projectDir, home)).toBe(p);
  });

  it('finds the default-home transcript', () => {
    const p = writeAt('.claude', reply('ok'));
    expect(findClaudeJobTranscript(SID, projectDir, home)).toBe(p);
  });

  it('finds the last words of a job whose project folder has an underscore and a space', () => {
    // Claude Code names the folder with a hyphen for every character that is not a letter or a digit.
    const dir = path.join(home, '.claude', 'projects', '-Users-someone-my-project-two');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${SID}.jsonl`), reply('[ATTENTION] The backup did not run.'));
    expect(renderJobReportForOwner({ claudeSessionId: SID, projectDir: '/Users/someone/my_project two', homeDir: home }))
      .toContain('The backup did not run.');
  });

  it('returns null when absent or when the id is not a UUID (no path games)', () => {
    expect(findClaudeJobTranscript(SID, projectDir, home)).toBeNull();
    writeAt('.claude', reply('ok'));
    expect(findClaudeJobTranscript('../../etc/passwd', projectDir, home)).toBeNull();
  });

  it('reports only the final reply after a tool call, even if the first line is torn', () => {
    const text = 'x'.repeat(1600);
    writeAt('.claude', ['{"torn', toolUse('a', 'df -h'), toolResult('a', 'disk ok'), reply(text)].join('\n'));
    expect(renderJobReportForOwner({ claudeSessionId: SID, projectDir, homeDir: home })).toBe(text);
  });

  it('returns an empty report when the transcript is missing', () => {
    expect(renderJobReportForOwner({ claudeSessionId: SID, projectDir, homeDir: home })).toBe('');
  });
});
