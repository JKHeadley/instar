/**
 * Project Momentum S10 (reviewer blocker 1): SessionManager's long-message path (the file branch above 500 characters).
 * - Inside a reserved send scope, the `[Long message saved …]` reference line carries the nudge's exact markers, so the
 *   receipt matcher still finds the delivery in the turn.
 * - Outside a reserved scope (an owner message that merely quotes a marker), the reference line carries no markers and
 *   is byte-identical to the pre-S10 line.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SessionManager } from '../../src/core/SessionManager.js';
import { createTempProject, type TempProject } from '../helpers/setup.js';
import { withLiteralSendSource } from '../../src/core/tmuxLiteralSend.js';
import { getTelegramInboundDir } from '../../src/messaging/shared/telegramInboundFiles.js';

const W = '0123456789abcdef0123456789abcdef';
const K = 'telegram:42:7:3';
const E = 'f'.repeat(32);

describe('S10: the long-message reference line', () => {
  let project: TempProject;
  beforeEach(() => { project = createTempProject(); });
  afterEach(() => { project.cleanup(); });

  const make = () => {
    const sm = new SessionManager({ tmuxPath: '/usr/bin/tmux', claudePath: '/usr/bin/claude', projectDir: project.dir, maxSessions: 3, protectedSessions: [], completionPatterns: [] }, project.state);
    const typed: string[] = [];
    vi.spyOn(sm, 'injectMessage').mockImplementation((_s: string, t: string) => { typed.push(t); return true; });
    return { sm, typed };
  };
  const ref = (typed: string[]) => typed.find((t) => t.includes('[Long message saved to ')) ?? '';

  it('inside a reserved scope, the reference line carries the Chief of Staff key, the episode and the wake id', () => {
    const { sm, typed } = make();
    const text = `[chief-of-staff automated — not operator words; key ${K}] ${'Continue the next step of the plan. '.repeat(20)}[momentum-episode ${E}] [momentum-wake ${W}]`;
    expect(text.length).toBeGreaterThan(500);
    withLiteralSendSource({ source: 'reserved', deliveryId: W }, () => sm.injectTelegramMessage('echo-x', 42, text));
    const line = ref(typed);
    expect(line).toContain(`[Long message saved to ${getTelegramInboundDir(project.dir)}`);
    expect(line.endsWith(`— read it to see the full message] [chief-of-staff automated — not operator words; key ${K}] [momentum-episode ${E}] [momentum-wake ${W}]`)).toBe(true);
  });

  it('outside a reserved scope, an owner message quoting a marker gets the pre-S10 reference line, byte for byte', () => {
    const { sm, typed } = make();
    const text = `${'Here is what I saw in the log: '.repeat(20)}[momentum-wake abc] and [momentum-wake ${W}]`;
    expect(text.length).toBeGreaterThan(500);
    sm.injectTelegramMessage('echo-x', 42, text, undefined, 'Justin', 12345, 9001);
    const line = ref(typed);
    expect(line).toMatch(/^\[telegram:42 [^\]]*\] \[Long message saved to .+ — read it to see the full message\]$/);
    expect(line).not.toContain('[momentum-wake');
    // Unreserved, with no message id: still no markers.
    const { sm: sm2, typed: typed2 } = make();
    withLiteralSendSource({ source: 'unreserved' }, () => sm2.injectTelegramMessage('echo-y', 43, text));
    expect(ref(typed2)).not.toContain('[momentum-wake');
    expect(ref(typed2).endsWith('— read it to see the full message]')).toBe(true);
  });
});
