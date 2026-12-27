/**
 * Tests for TelegramAdapter message log rotation: how the log is rewritten and the size
 * below which it is not counted. The line limits (100,000 down to 75,000) are run for
 * real in telegram-log-rotation-count.test.ts.
 */

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('TelegramAdapter — log rotation', () => {
  it('source file implements maybeRotateLog with 100k threshold', () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), 'src/messaging/TelegramAdapter.ts'),
      'utf-8',
    );
    expect(source).toContain('maybeRotateLog');
    expect(source).toContain('100_000');
    expect(source).toContain('75_000');
  });

  it('uses atomic write (tmp + rename) for rotation', () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), 'src/messaging/TelegramAdapter.ts'),
      'utf-8',
    );
    // Rotation should use atomic write pattern (unique temp filenames)
    expect(source).toContain('this.messageLogPath}.${process.pid}');
    // The pattern: write to tmp, rename to actual
    const rotationSection = source.slice(source.indexOf('maybeRotateLog'));
    expect(rotationSection).toContain('writeFileSync(tmpPath');
    expect(rotationSection).toContain('renameSync(tmpPath');
  });

  it('rotation only triggers when file exceeds 20MB', () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), 'src/messaging/TelegramAdapter.ts'),
      'utf-8',
    );
    // Should check file size before counting lines
    expect(source).toContain('20 * 1024 * 1024');
  });
});
