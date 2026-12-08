/**
 * `instar dev:open-pr` — Instar's own pull-request path for a bound project session (Project Momentum S11 §6
 * "Openers", completion list row "the pull-request path in Instar's development tooling").
 *
 * In order: ask this machine's server for a worktree reading BEFORE the push (so the head commit is recorded while still
 * unpushed, in a reading bound to the caller's project), push the branch, open the pull request with a `Project:` line
 * for human readers, then record the `purpose-pr-link` through the session-authenticated route. The link and the
 * reading are metadata: a failure of either is reported and never stops the push or the pull request. The `Project:`
 * line never credits anything on its own; credit comes from the worktree readings.
 */
import { execFileSync } from 'node:child_process';

export interface OpenPrDeps {
  /** POST to this machine's server with the session's bind token; resolves to the HTTP status and parsed body. */
  post: (path: string, body: Record<string, unknown>) => Promise<{ status: number; body: unknown }>;
  /** Run a command (git or gh) and return its stdout; throws on a non-zero exit. */
  run: (cmd: 'git' | 'gh', args: string[]) => string;
  log: (line: string) => void;
}

export interface OpenPrInput { projectKey: string; projectName: string; title: string; body: string; base: string; repo?: string }

export function withProjectLine(body: string, projectName: string): string {
  const line = `Project: ${projectName.replace(/[\r\n]/g, ' ').slice(0, 120)}`;
  return /^Project: /m.test(body) ? body : `${line}\n\n${body}`;
}

export async function openPrWithLink(i: OpenPrInput, d: OpenPrDeps): Promise<{ pr: number | null; linked: boolean; reading: boolean }> {
  const key = encodeURIComponent(i.projectKey);
  let reading = false;
  try {
    const r = await d.post(`/work/projects/${key}/momentum/purpose/pre-push-reading`, {});
    reading = r.status === 200;
    if (!reading) d.log(`purpose review: pre-push reading not recorded (${r.status}); the pull request may read unattributed`);
  } catch (e) { d.log(`purpose review: pre-push reading failed (${(e as Error).message}); continuing`); }
  d.run('git', ['push', '-u', 'origin', 'HEAD']);
  const head = d.run('git', ['rev-parse', 'HEAD']).trim();
  const out = d.run('gh', ['pr', 'create', ...(i.repo ? ['--repo', i.repo] : []), '--base', i.base, '--title', i.title, '--body', withProjectLine(i.body, i.projectName)]);
  const m = /\/pull\/(\d+)/.exec(out);
  const pr = m ? Number(m[1]) : null;
  let linked = false;
  if (pr !== null) {
    try {
      const r = await d.post(`/work/projects/${key}/momentum/purpose/pr-link`, { pr, headSha: head });
      linked = r.status === 202;
      if (!linked) d.log(`purpose review: pull request link not recorded (${r.status})`);
    } catch (e) { d.log(`purpose review: pull request link failed (${(e as Error).message})`); }
  }
  return { pr, linked, reading };
}

export async function runDevOpenPr(opts: { project?: string; projectName?: string; title: string; body?: string; base?: string; repo?: string; port?: number }): Promise<number> {
  const projectKey = opts.project ?? process.env.INSTAR_PROJECT_KEY ?? '';
  const token = process.env.INSTAR_BIND_TOKEN ?? '';
  const auth = process.env.INSTAR_AUTH_TOKEN ?? '';
  const port = opts.port ?? Number(process.env.INSTAR_PORT ?? 4040);
  if (!/^(telegram:\d+|app:[0-9a-f-]{36})$/.test(projectKey)) { console.error('dev:open-pr needs --project <conversation key> (or INSTAR_PROJECT_KEY)'); return 2; }
  const r = await openPrWithLink({ projectKey, projectName: opts.projectName ?? projectKey, title: opts.title, body: opts.body ?? '', base: opts.base ?? 'main', repo: opts.repo }, {
    post: async (p, body) => {
      const res = await fetch(`http://127.0.0.1:${port}${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Instar-Bind-Token': token, ...(auth ? { Authorization: `Bearer ${auth}` } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
      let parsed: unknown = null;
      try { parsed = await res.json(); } catch { parsed = null; /* @silent-fallback-ok: a non-JSON answer keeps its HTTP status, which alone decides recorded or not */ }
      return { status: res.status, body: parsed };
    },
    run: (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }),
    log: (l) => console.error(l),
  });
  console.log(JSON.stringify(r));
  return r.pr === null ? 1 : 0;
}
