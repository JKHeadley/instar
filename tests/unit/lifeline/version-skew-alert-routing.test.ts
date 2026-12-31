/**
 * Where the lifeline's own update-class lines go: the dedicated Agent Updates topic, never whatever
 * conversation the user happened to be typing in. A version refusal itself is not told from here
 * any more; the server tells the owner when it lasts (OldReaderNotice).
 *
 * Spec: docs/specs/UPDATE-MESSAGE-TOPIC-ROUTING-SPEC.md (Fix 1).
 */

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const repoRoot = path.resolve(__dirname, '..', '..', '..');
const lifelineSrc = fs.readFileSync(
  path.join(repoRoot, 'src', 'lifeline', 'TelegramLifeline.ts'),
  'utf-8',
);

function sliceMethod(needle: string, length: number = 4000): string {
  const idx = lifelineSrc.indexOf(needle);
  if (idx < 0) throw new Error(`needle not found: ${needle}`);
  return lifelineSrc.slice(idx, idx + length);
}

describe('Version-skew alert routing — resolveUpdatesAlertTopic helper', () => {
  it('exists as a private method on TelegramLifeline', () => {
    expect(lifelineSrc).toMatch(
      /private\s+resolveUpdatesAlertTopic\s*\(\s*\)\s*:\s*number\s*\|\s*null\s*\{/,
    );
  });

  it('reads agent-updates-topic from the server state file', () => {
    const body = sliceMethod('private resolveUpdatesAlertTopic(');
    expect(body).toContain('agent-updates-topic.json');
    expect(body).toMatch(/this\.projectConfig\.stateDir/);
    expect(body).toContain("'state'");
    expect(body).toContain('fs.readFileSync');
  });

  it('falls back to lifelineTopicId when Updates topic is unset', () => {
    const body = sliceMethod('private resolveUpdatesAlertTopic(');
    // Return path ends with the lifeline-topic fallback when state read
    // produces nothing usable.
    expect(body).toMatch(/return this\.lifelineTopicId\s*\?\?\s*null/);
  });

  it('logs a warning instead of throwing when state read fails', () => {
    const body = sliceMethod('private resolveUpdatesAlertTopic(');
    expect(body).toContain('try {');
    expect(body).toContain('catch');
    expect(body).toMatch(/console\.warn\(\s*['"`]\[Lifeline\]/);
  });

  it('validates the parsed value is a positive number before returning it', () => {
    const body = sliceMethod('private resolveUpdatesAlertTopic(');
    expect(body).toMatch(/typeof\s+parsed\s*===\s*['"]number['"]/);
    expect(body).toMatch(/parsed\s*>\s*0/);
  });
});

describe('a refused forward', () => {
  it('writes to nobody from the lifeline and asks for its restart', () => {
    const start = lifelineSrc.indexOf('private handleVersionSkew(');
    const handler = lifelineSrc.slice(start, lifelineSrc.indexOf('\n  }\n', start));
    expect(handler).not.toMatch(/sendToTopic|sendFixedNotice/);
    expect(handler).toContain("this.initiateRestart('versionSkew',");
  });
});
