import { describe, expect, it } from 'vitest';
import vm from 'node:vm';
import { ACCOUNT_PAGE_SAFETY_SCRIPT } from '../../src/data/accountPageSafetyScript.js';

/** The shipped script on a made-up page. `text: null` is a page without a readable body. */
function page(href: string, text: string | null, labels: string[] = []) {
  const document = {
    body: text === null ? null : { innerText: text },
    querySelectorAll: () => labels.map(textContent => ({ textContent, getAttribute: () => null })),
  };
  return vm.runInNewContext(ACCOUNT_PAGE_SAFETY_SCRIPT, { document, location: { href }, URL });
}

describe('account page check on a page without a web address', () => {
  it.each(['about:blank', 'chrome-error://chromewebdata/'])('lets a call run on %s, so the tab can be sent elsewhere', href => {
    expect(page(href, '')(false, 0)).toBeNull();
  });

  it('still asks for a review on such a page when its body, its words or its fields call for one', () => {
    expect(page('about:blank', null)(false, 0).signals.unreadable).toBe(true);
    expect(page('about:blank', 'Your account will be suspended')(false, 0).signals.lockout).toBe(true);
    expect(page('about:blank', 'Sign in', ['Recovery code'])(false, 0).signals.codePage).toBe(true);
  });

  it('reads a blank page as before', () => {
    expect(JSON.parse(page('about:blank', '')(true, 0))).toMatchObject({ totalChars: 0, complete: true });
  });

  it('treats an ordinary web page as before', () => {
    expect(page('https://example.com/login?next=/account/recovery', 'Sign in')(false, 0)).toBeNull();
    const signal = page('https://example.com/account/recovery?token=made-up#made-up', 'Sign in')(false, 0);
    expect({ ...signal.signals }).toEqual({ unreadable: false, lockout: false, recoveryPath: true, codePage: false });
    expect(signal.url).toBe('https://example.com/account/recovery');
    expect(JSON.stringify(signal)).not.toContain('made-up');
    expect(page('https://example.com/account/recovery?token=made-up#made-up', 'Sign in')(false, 0, signal.pageFingerprint, 'Read the page.')).toBeNull();
  });
});
