/**
 * Does a reply to a person name a web address that its session was never given?
 *
 * An agent can write an address that sounds right and does not exist. The session's own record says
 * where an address came from: a tool result, a message or a letter. An address that stands in none of
 * them comes back to the agent as a HINT (the usual advisory hand-back), never as a wall. A page on
 * the engine's own site gets the same hint: only the account that made it can open it.
 *
 * Nothing here opens or looks up an address: the text can carry links from anyone. A session whose
 * record cannot be found or read gets no hint, and the message goes out as before.
 */
import fs from 'node:fs';
import readline from 'node:readline';

export const UNSEEN_LINK_RULE = 'B31_UNSEEN_LINK';
/** The newest part of the record that is read. */
const MAX_BYTES = 64 * 1024 * 1024;

const LINK = /https?:\/\/[^\s)"'<>\]]+/g;
const ENGINE_PAGE = /(?:^|[^\w.-])((?:https?:\/\/)?(?:www\.)?claude\.(?:ai|com)\/(?!(?:oauth|login|signin|sign-in|auth|api)(?:[/?]|$))[^\s)"'<>\]]+)/i;
/** Services an agent names from general knowledge. A subdomain counts with its service. */
const FAMILIAR = ['github.com', 'github.io', 'vercel.app', 'vercel.com', 'netlify.app', 'netlify.com', 'npmjs.com', 'npmjs.org', 'cloudflare.com', 'google.com',
  'twitter.com', 'x.com', 'youtube.com', 'reddit.com', 'discord.com', 'discord.gg', 'telegram.org', 't.me', 'telegra.ph', 'stackoverflow.com',
  'developer.mozilla.org', 'anthropic.com', 'openai.com', 'grok.com', 'x.ai', 'claude.ai', 'claude.com', 'notion.so', 'linear.app', 'fly.io', 'render.com',
  'railway.app', 'heroku.com', 'amazonaws.com', 'azure.com', 'gitlab.com', 'bitbucket.org', 'docker.com', 'pypi.org', 'crates.io', 'rubygems.org',
  'pkg.go.dev', 'wikipedia.org', 'medium.com', 'substack.com', 'circle.so', 'ghost.io', 'localhost', '127.0.0.1',
  // The agent's own ways in: a quick tunnel, the private network and its sign-in page.
  'trycloudflare.com', 'ts.net', 'login.tailscale.com'];

/** Without the marks of the sentence around it; a slash at the end makes no other address. */
const bare = (link: string): string => link.replace(/[.,;:!?`*_/]+$/, '');
const under = (host: string, domain: string): boolean => host === domain || host.endsWith(`.${domain}`);

/** The agent's own hosts, and the domain its other machines share with it when that has three parts or more. */
export function ownLinkDomains(hosts: ReadonlyArray<string | null | undefined>): string[] {
  const out: string[] = [];
  for (const raw of hosts) {
    const host = (raw ?? '').trim().toLowerCase();
    if (!host) continue;
    out.push(host);
    const parent = host.split('.').slice(1);
    if (parent.length >= 2 && host.split('.').length >= 3) out.push(parent.join('.'));
  }
  return out;
}

/** The addresses of a text that are worth a look: neither a familiar service nor the agent's own. */
export function linksToCheck(text: string, own: ReadonlyArray<string>): string[] {
  const out = new Set<string>();
  for (const [raw] of text.matchAll(LINK)) {
    const link = bare(raw);
    let host = '';
    try { host = new URL(link).hostname.toLowerCase(); } catch { continue; /* @silent-fallback-ok: no address, nothing to look for */ }
    if (host && ![...FAMILIAR, ...own].some((d) => under(host, d))) out.add(link);
  }
  return [...out];
}

/** The texts a line of the record GAVE the session. The session's own words and calls give nothing. */
function givenTexts(line: string): string[] {
  let row: { type?: unknown; message?: { content?: unknown }; payload?: Record<string, unknown>; attachment?: unknown };
  try { row = JSON.parse(line); } catch { return []; /* @silent-fallback-ok: a cut first line */ }
  if (row?.type === 'user') return [JSON.stringify(row.message?.content ?? '')];
  if (row?.type === 'attachment') return [JSON.stringify(row.attachment ?? '')]; // a message typed while the session worked
  const p = row?.payload;
  if (row?.type === 'response_item' && p) {
    if (/_output$/.test(String(p.type))) return [JSON.stringify(p.output ?? '')];
    if (p.type === 'message' && p.role === 'user') return [JSON.stringify(p.content ?? '')];
  }
  return [];
}

/**
 * The links that stand in nothing the session was given. A link in an earlier hand-back of this rule
 * does not count, because the agent wrote that one itself. null: the record cannot answer.
 */
export async function linksNeverGiven(links: ReadonlyArray<string>, record: string): Promise<string[] | null> {
  const open = new Set(links);
  const input = await fs.promises.stat(record).then(
    (st) => fs.createReadStream(record, { encoding: 'utf8', start: Math.max(0, st.size - MAX_BYTES) }), () => null);
  if (!input) return null;
  try {
    for await (const line of readline.createInterface({ input, crlfDelay: Infinity })) {
      if (line.includes('"type":"web_search')) return null; // this engine keeps no results of its own web search
      const here = [...open].filter((l) => line.includes(l));
      if (here.length === 0 || line.includes(UNSEEN_LINK_RULE)) continue;
      const given = givenTexts(line).flatMap((t) => [...t.matchAll(LINK)].map(([l]) => bare(l.replace(/\\.*$/, ''))));
      for (const l of here) if (given.includes(l)) open.delete(l);
      if (open.size === 0) break;
    }
  } catch { return null; /* @silent-fallback-ok: an unreadable record gives no hint */ } finally { input.destroy(); }
  return [...open];
}

export interface UnseenLinkHint { links: string[]; issue: string; suggestion: string }

/** The hint for a reply, or null when nothing is to be said. */
export async function unseenLinkHint(text: string, o: { own: ReadonlyArray<string>; settled: ReadonlySet<string>; record: () => string | null }): Promise<UnseenLinkHint | null> {
  const page = ENGINE_PAGE.exec(text)?.[1];
  if (page && !o.settled.has(bare(page))) {
    return { links: [bare(page)], issue: `The reply gives a page that may open only for the account it belongs to: ${bare(page)}`,
      suggestion: 'Give the work as a document of this agent (POST /docs) and send that link.' };
  }
  const links = linksToCheck(text, o.own).filter((l) => !o.settled.has(l));
  if (links.length === 0) return null;
  const record = o.record();
  const unseen = record ? await linksNeverGiven(links, record) : null;
  if (!unseen || unseen.length === 0) return null;
  return { links: unseen, issue: `Nothing this session was given names ${unseen.length === 1 ? 'this address' : 'these addresses'}: ${unseen.slice(0, 3).join(', ')}`,
    suggestion: 'Look the address up and use the one you find, or leave it out.' };
}
