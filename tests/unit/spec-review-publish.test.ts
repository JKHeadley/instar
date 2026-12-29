/**
 * Unit tests for the spec-review ELI16-tunnel-link delivery tooling.
 *
 * Covers the pure logic of:
 *  - the publisher's message composition + frontmatter/title parsing
 *    (skills/spec-converge/scripts/publish-spec-review.mjs)
 *
 * The I/O paths (POST /view, link verification, telegram send) need a running
 * server and are exercised by dogfooding, not unit-mocked here.
 */

import { describe, it, expect } from 'vitest';
import {
  composeReviewMessage,
  extractFrontmatter,
  specTitle,
} from '../../skills/spec-converge/scripts/publish-spec-review.mjs';

describe('composeReviewMessage — operator-facing review message', () => {
  it('leads with the rendered ELI16 link and includes the PR', () => {
    const msg = composeReviewMessage({
      title: 'Threadline A2A Coherence',
      eli16Url: 'https://echo.dawn-tunnel.dev/view/abc?sig=x',
      prUrl: 'https://github.com/JKHeadley/instar/pull/670',
    });
    expect(msg).toContain('Threadline A2A Coherence');
    expect(msg).toContain('https://echo.dawn-tunnel.dev/view/abc?sig=x');
    expect(msg).toContain('https://github.com/JKHeadley/instar/pull/670');
    // ELI16 link appears before the PR link
    expect(msg.indexOf('view/abc')).toBeLessThan(msg.indexOf('/pull/670'));
    expect(msg).toContain('Nothing builds until you approve');
  });

  it('omits the PR line gracefully when no PR is given', () => {
    const msg = composeReviewMessage({
      title: 'X',
      eli16Url: 'https://echo.dawn-tunnel.dev/view/abc?sig=x',
    });
    expect(msg).toContain('view/abc');
    expect(msg).not.toContain('Full spec');
  });
});

describe('frontmatter + title parsing', () => {
  it('extracts the frontmatter body between the --- fences', () => {
    const spec = '---\ntitle: My Spec\napproved: false\n---\n\n# My Spec\nbody';
    expect(extractFrontmatter(spec)).toContain('title: My Spec');
    expect(extractFrontmatter(spec)).toContain('approved: false');
  });

  it('prefers the frontmatter title, falls back to the H1, then the fallback', () => {
    expect(specTitle('---\ntitle: FM Title\n---\n# H1 Title', 'fb')).toBe('FM Title');
    expect(specTitle('# H1 Title\nbody', 'fb')).toBe('H1 Title');
    expect(specTitle('no title here', 'fb')).toBe('fb');
  });
});
