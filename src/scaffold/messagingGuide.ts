import fs from 'node:fs';
import path from 'node:path';

export const UPDATE_OPENING = 'Start each update with one plain sentence explaining what changed for the reader and naming any decision or action they need to take. If nothing is needed, the result can stand alone. When using “What I need from you”, keep the exact question and answer choices at the end so the buttons work. Check that the opening and the rest agree.';
const OLD_OPENING = 'Lead with what changed and what the person needs to do.';
const GENERAL = "## Writing for Telegram and Slack\n\n" + UPDATE_OPENING + " Keep the answer readable on a phone. Use a blank line before the next step and short bullets for choices. Put supporting detail behind a descriptive link. Replace wide tables with one short line per item.\n\n";
const FORMATTING = "On either service, put a short heading such as `**Preview ready**` on its own line when Markdown is enabled. Leave a blank line below it. Start each independent choice with `- ` and number steps only when their order matters. To verify the result, check a heading, two choices and a labelled link in the receiving app.";
const PLATFORMS = "**Telegram** — Reply in the same topic. Keep the result and next step together in one message. When Markdown formatting is enabled, use `**bold**` for one key fact and `[label](https://example.org)` for a link. Let Instar handle the HTML.\n\n**Slack** — Keep follow-ups in the original thread. In ordinary Instar replies use the same Markdown. Instar turns `**bold**` into Slack emphasis and converts labelled links. A single pair of stars means italics on this path. Avoid raw Slack tags and unnecessary mentions.\n\nIf formatting is off or uncertain, use plain sentences and put the full link on its own line. After a restart, resume quietly. Check what already arrived and send only a useful answer, a material change, a decision the person needs to make or a promised update.\n";
/** No dash after the bold word: that would make it a chapter of its own, and the reference files sort chapters by title. */
const CORRECTIONS = "**Corrections:** A row of messages that each take back the one before is tiring, confusing and costs trust.\n\n1. Before sending: write only what you have checked. A finding still being checked waits, or you say once that it is not known yet. An update nobody asked for rests about ten minutes and is read once more; an answer to a person does not wait.\n2. Something turns out different later: send no message about it. Repair the page, document or record it came from. The right fact stands in the next ordinary message where the subject comes up, without looking back.\n3. Extremely critical only: ask what harm comes to the person before the next ordinary message without it (money, data, safety, other people, something that cannot be undone). No answer, no message. Otherwise one message, checked by a second session or a fresh reading, that says what is true and what to do. Do not correct a correction, unless the first warning would itself do harm.\n4. If the person asks, is about to decide, or has already approved or decided on the wrong fact, answer honestly at once, the error included, and do not act on such an approval until they know. A question to them that is still open is corrected in its place before they answer. A promised date that falls, or a \"done\" that is not done, is told once, in the next ordinary message; at once only if they would act on it before. Nothing is hidden, and the error stays in the record of the work.\n5. Messages between agents may correct each other, with the same care: check first.\n";
export const MESSAGING_GUIDE = GENERAL + FORMATTING + '\n\n' + PLATFORMS + '\n' + CORRECTIONS;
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
    // Replace only a guide we wrote before, the newest first: the older one is not a part of it. Personal notes may follow without a heading.
    const oldGeneral = GENERAL.replace(UPDATE_OPENING, OLD_OPENING);
    const formatted = oldGeneral + FORMATTING + '\n\n' + PLATFORMS;
    for (const guide of [formatted + '\n' + CORRECTIONS, formatted, oldGeneral + PLATFORMS]) {
      const previous = guide.trimEnd().replace(/\n/g, eol);
      if (!existing.includes(previous)) continue;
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
