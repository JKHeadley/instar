import { describe, expect, it } from 'vitest';
import { designFingerprint, designTitle } from '../../src/core/designReviewRecord.js';
describe('designFingerprint', () => {
  it('ignores only the post-review frontmatter keys and line endings', () => {
    const base = '---\ntitle: X\nslug: x\n---\n# X\n\nBody\n';
    const tagged = '---\ntitle: X\nslug: x\nreview-convergence: "2026"\napproved: true\napproved-by: "J"\napproval-evidence: "m"\nprovenance: "line"\n---\n# X\n\nBody\n';
    expect(designFingerprint(tagged)).toBe(designFingerprint(base));
    expect(designFingerprint(base.replace(/\n/g, '\r\n'))).toBe(designFingerprint(base));
    expect(designFingerprint(base.replace('slug: x', 'slug: y'))).not.toBe(designFingerprint(base));
    expect(designFingerprint(base.replace('Body', 'Body!'))).not.toBe(designFingerprint(base));
  });
  it('a document with no frontmatter hashes its whole text', () => {
    expect(designFingerprint('# A\n')).toMatch(/^[0-9a-f]{64}$/);
    expect(designFingerprint('# A\n')).not.toBe(designFingerprint('# B\n'));
  });
});

  it('title is the first heading after frontmatter', () => {
    expect(designTitle('---\ntitle: "# no"\n---\n\n# The plan\n## Sub')).toBe('The plan');
  });
