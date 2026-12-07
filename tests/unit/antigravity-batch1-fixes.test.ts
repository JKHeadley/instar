/**
 * Batch-1 fixes (helper B): the antigravity review door stays dark unless the agent enabled
 * the framework; the sign-in URL finder joins a wrapped URL but never a following plain word.
 */
import { describe, it, expect } from 'vitest';
import { resolveActiveReviewerFrameworks } from '../../src/core/crossModelReviewer.js';
import { findAgySignInUrl } from '../../src/providers/adapters/antigravity-cli/signInHandOff.js';

const URL = 'https://accounts.google.com/o/oauth2/auth?client_id=1&state=abcSTATE123&code_challenge=xyz';

describe('antigravity reviewer is dark unless enabled', () => {
  it('absent or other enabledFrameworks ⇒ not in the active set', () => {
    expect(resolveActiveReviewerFrameworks(undefined).map((f) => f.id)).not.toContain('antigravity-cli');
    expect(resolveActiveReviewerFrameworks(undefined, { enabledFrameworks: ['codex-cli'] }).map((f) => f.id)).not.toContain('antigravity-cli');
  });
  it('enabled ⇒ in the active set', () => {
    expect(resolveActiveReviewerFrameworks(undefined, { enabledFrameworks: ['antigravity-cli'] }).map((f) => f.id)).toContain('antigravity-cli');
  });
});

describe('findAgySignInUrl', () => {
  it('joins a URL the pane wrapped at full width, including a short plain tail piece', () => {
    const first = `Open this link: ${URL.slice(0, 24)}`; // 40 chars, ends mid-host
    const rest = URL.slice(24);
    const lines = [first];
    for (let k = 0; k < rest.length; k += 40) lines.push(rest.slice(k, k + 40));
    expect(findAgySignInUrl(`${lines.join('\n')}\nEnter the code: `)).toBe(URL);
  });
  it('does not swallow a plain word on the next line, or text after a space', () => {
    expect(findAgySignInUrl(`x\n${URL.slice(0, 30)}\n${URL.slice(30)}\ny`)).toBe(URL);
    expect(findAgySignInUrl(`  ${URL}  \nprompt> y`)).toBe(URL);
  });
  it('another host is not the sign-in URL', () => {
    expect(findAgySignInUrl('see https://example.com/a?b=c')).toBeNull();
    expect(findAgySignInUrl('nothing')).toBeNull();
  });
});
