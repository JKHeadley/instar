/**
 * Tests for SessionManager.injectIMessageMessage() and clearIMessageInjectionTracker():
 * tag construction, the file threshold, and stall tracking per sender.
 *
 * Runs the real methods; only the last step, typing into tmux, is captured.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SessionManager } from '../../src/core/SessionManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const SESSION = 'im-test-session';
const PHONE = '+15550001111';
const EMAIL = 'sample@example.com';

let projectDir: string;
let typed: string[];
let pendingInjections: Map<string, { topicId: number; injectedAt: number; text: string }>;
let manager: SessionManager;

beforeEach(() => {
  projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'imsg-inject-test-'));
  typed = [];
  pendingInjections = new Map();
  manager = Object.assign(Object.create(SessionManager.prototype) as object, {
    config: { projectDir },
    pendingInjections,
    injectMessage: (_tmuxSession: string, text: string) => { typed.push(text); return true; },
  }) as unknown as SessionManager;
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/unit/imessage-session-injection.test.ts' });
});

describe('iMessage injection into tmux sessions', () => {
  it.each<[string, string, string | undefined, string]>([
    ['a phone number with a name', PHONE, 'Sam Sample', '[imessage:+15550001111 from Sam Sample] hello'],
    ['a phone number without a name', PHONE, undefined, '[imessage:+15550001111] hello'],
    ['a name with brackets, which are stripped', PHONE, 'Sam [Admin]', '[imessage:+15550001111 from Sam Admin] hello'],
    ['an email sender in full', EMAIL, undefined, '[imessage:sample@example.com] hello'],
  ])('tags %s', (_name, sender, senderName, expected) => {
    manager.injectIMessageMessage(SESSION, sender, 'hello', senderName);
    expect(typed).toEqual([expected]);
  });

  it('types a tagged message of 500 characters inline and saves one of 501 to a file', () => {
    const tag = `[imessage:${PHONE} from Sam]`;
    const fits = 'A'.repeat(500 - tag.length - 1);

    manager.injectIMessageMessage(SESSION, PHONE, fits, 'Sam');
    expect(typed).toEqual([`${tag} ${fits}`]);
    expect(fs.readdirSync(projectDir)).toEqual([]);

    manager.injectIMessageMessage(SESSION, PHONE, `${fits}A`, 'Sam');
    const saved = typed[1].match(/^(\[imessage:.+?\]) \[Long message saved to (\S+) — read it to see the full message\]$/);
    expect(saved?.[1]).toBe(tag);
    const file = saved![2];
    expect(file.startsWith(path.join(projectDir, '.instar', 'telegram-inbound'))).toBe(true);
    expect(fs.readFileSync(file, 'utf-8')).toBe(`${tag} ${fits}A`);
    // What the next session gets when this one ends without a reply.
    expect(pendingInjections.get(SESSION)!.text).toBe(`${fits}A`);
  });

  it('tracks each sender under its own stable positive number', () => {
    const idOf = (sender: string): number => {
      manager.injectIMessageMessage(SESSION, sender, 'hello');
      return pendingInjections.get(SESSION)!.topicId;
    };
    const ids = [PHONE, '+15550002222', EMAIL].map(idOf);
    expect(new Set(ids).size).toBe(3);
    for (const id of ids) {
      expect(Number.isInteger(id)).toBe(true);
      expect(id).toBeGreaterThan(0);
    }
    expect(idOf(PHONE)).toBe(ids[0]);
  });

  it('a reply to one sender clears that sender and keeps the others', () => {
    manager.injectIMessageMessage('first-session', PHONE, 'hello');
    manager.injectIMessageMessage('second-session', EMAIL, 'hello');
    manager.clearIMessageInjectionTracker(PHONE);
    expect([...pendingInjections.keys()]).toEqual(['second-session']);
  });
});
