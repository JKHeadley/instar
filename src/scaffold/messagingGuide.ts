import fs from 'node:fs';
import path from 'node:path';

const GENERAL = "## Writing for Telegram and Slack\n\nLead with what changed and what the person needs to do. Keep the answer readable on a phone. Use a blank line before the next step and short bullets for choices. Put supporting detail behind a descriptive link. Replace wide tables with one short line per item.\n\n";
const FORMATTING = "On either service, put a short heading such as `**Preview ready**` on its own line when Markdown is enabled. Leave a blank line below it. Start each independent choice with `- ` and number steps only when their order matters. To verify the result, check a heading, two choices and a labelled link in the receiving app.";
const PLATFORMS = "**Telegram** — Reply in the same topic. Keep the result and next step together in one message. When Markdown formatting is enabled, use `**bold**` for one key fact and `[label](https://example.org)` for a link. Let Instar handle the HTML.\n\n**Slack** — Keep follow-ups in the original thread. In ordinary Instar replies use the same Markdown. Instar turns `**bold**` into Slack emphasis and converts labelled links. A single pair of stars means italics on this path. Avoid raw Slack tags and unnecessary mentions.\n\nIf formatting is off or uncertain, use plain sentences and put the full link on its own line. After a restart, resume quietly. Check what already arrived and send only a useful answer, a material change, a decision the person needs to make or a promised update.\n";
export const MESSAGING_GUIDE = GENERAL + FORMATTING + '\n\n' + PLATFORMS;
export const MESSAGING_REMINDER = 'Before replying on Telegram or Slack, read Writing for Telegram and Slack in .instar/reference/messaging.md.';

/** Standalone frameworks without a Claude reference generator use the same guide. */
export function installMessagingGuide(stateDir: string): void {
  const dir = path.join(stateDir, 'reference');
  const file = path.join(dir, 'messaging.md');
  fs.mkdirSync(dir, { recursive: true });
  if (fs.lstatSync(dir).isSymbolicLink()) throw new Error('The reference directory is a symbolic link');
  if (fs.existsSync(file)) {
    if (!fs.lstatSync(file).isFile()) throw new Error('The messaging reference is not a regular file');
    const existing = fs.readFileSync(file, 'utf8');
    const eol = existing.includes('\r\n') ? '\r\n' : '\n';
    const current = MESSAGING_GUIDE.trimEnd().replace(/\n/g, eol);
    if (existing.includes(current)) return;
    // Replace only the previous guide. Personal notes may follow it without a heading.
    const previous = (GENERAL + PLATFORMS).trimEnd().replace(/\n/g, eol);
    if (existing.includes(previous)) {
      fs.writeFileSync(file, existing.replace(previous, () => current));
      return;
    }
    const start = existing.search(/^## Writing for Telegram and Slack[ \t]*\r?$/m);
    const rest = start < 0 ? '' : existing.slice(start + 3);
    const next = rest.search(/^## /m);
    const before = start < 0 ? existing.trimEnd() + '\n\n' : existing.slice(0, start);
    const after = next < 0 ? '' : '\n' + rest.slice(next);
    fs.writeFileSync(file, before + current + eol + after);
  } else {
    fs.writeFileSync(file, MESSAGING_GUIDE, { flag: 'wx' });
  }
}
