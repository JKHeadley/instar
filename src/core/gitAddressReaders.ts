/** Who can read what is sent to a Git address, asked the way a stranger would: without a sign-in and without this computer's Git settings. */

/**
 * 'anyone': no sign-in needed. 'signed-in': the server asks for one (also for an address that does not exist).
 * 'moved': the web address answers with a redirect. 'unknown': no clear answer, or an ssh address of another host or a short name:
 * what a web server says proves nothing about an ssh server.
 */
export type GitAddressReaders = 'anyone' | 'signed-in' | 'moved' | 'unknown';

/** Four services where the ssh address and the web address name the same repository with the same readers. */
const SAME_OVER_SSH = /^(?:ssh:\/\/git@(github\.com|gitlab\.com|bitbucket\.org|codeberg\.org)(?::22)?\/|git@(github\.com|gitlab\.com|bitbucket\.org|codeberg\.org):)(?!.*\.\.)([\w.-]+(?:\/[\w.-]+?)+)(?:\.git)?$/;

export async function gitAddressReaders(remote: string, doFetch: typeof fetch = fetch): Promise<GitAddressReaders> {
  try {
    const at = new URL(remote.replace(SAME_OVER_SSH, 'https://$1$2/$3.git'));
    if (at.protocol !== 'https:' || at.search || at.hash) return 'unknown';
    at.username = at.password = '';
    // Exactly what Git itself asks for at this address.
    const res = await doFetch(`${at.href.replace(/\/+$/, '')}/info/refs?service=git-upload-pack`, { redirect: 'manual', headers: { 'User-Agent': 'git/2 instar' }, signal: AbortSignal.timeout(20_000) });
    void res.body?.cancel().catch(() => { /* @silent-fallback-ok: the answer is in the status, the rest is not read */ });
    if (res.status === 401) return 'signed-in';
    if (res.status >= 300 && res.status < 400 && remote.startsWith('https:')) return 'moved';
    // The content type is Git's own: a sign-in page or a proxy that says 200 to everything is no answer.
    return res.status === 200 && res.headers.get('content-type')?.startsWith('application/x-git-upload-pack-advertisement') ? 'anyone' : 'unknown';
  } catch {
    return 'unknown'; // @silent-fallback-ok: no answer is "unknown", which the caller tells whoever asked for the push
  }
}
