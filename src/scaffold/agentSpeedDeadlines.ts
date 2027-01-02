import { lexer } from 'marked';
import { normaliseTitle } from './claudeMdLayout.js';

export const AGENT_SPEED_DEADLINES_HEADING = 'Agent-speed deadlines';

/** The first wording. A file that still holds exactly this text gets the present one; other wording is the owner's. */
const FIRST_SECTION = `## ${AGENT_SPEED_DEADLINES_HEADING}

Before estimating, check the conversation, records, and tools. Do routine authorized work now when the tools and sources are available.

- Name any real wait, such as verification, someone's reply, or an external system. If it has no reliable end time, give the next check-in.
- If an estimate was materially too long, record the original estimate, actual time, and cause in the existing work record. Revise the deadline for open work or record completion. Tell the person if it affected them.`;

export const AGENT_SPEED_DEADLINES_SECTION = `${FIRST_SECTION}
- When you give a person a date, say what must happen first. If nothing needs to happen first, do the work now.
- Report problems outside your role to the Chief of Staff or, if there is none, the main chat. Share only what recipients may see. Keep each problem on your list until someone agrees to take it.`;

const deadlineTitle = normaliseTitle(AGENT_SPEED_DEADLINES_HEADING);
const frontMatter = /^(?:\uFEFF)?---[ \t]*\r?\n(?:[\s\S]*?\r?\n)?---[ \t]*(?:\r?\n|$)/;
const leadingBanner = /^(?:[ \t]*\r?\n)*<!--[\s\S]*?-->[ \t]*(?:\r?\n|$)(?:[ \t]*\r?\n)*/;

function frontMatterEnd(content: string): number {
  return frontMatter.exec(content)?.[0].length ?? (content.startsWith('\uFEFF') ? 1 : 0);
}

/** Where the text begins: behind leading metadata and the generated banner. */
export function afterLeadingBanner(content: string): number {
  const afterMetadata = frontMatterEnd(content);
  return afterMetadata + (leadingBanner.exec(content.slice(afterMetadata))?.[0].length ?? 0);
}

function hasDeadlineHeading(content: string): boolean {
  return lexer(content.slice(frontMatterEnd(content))).some(token => token.type === 'heading'
    && typeof token.text === 'string' && normaliseTitle(token.text) === deadlineTitle);
}

export function addAgentSpeedDeadlines(content: string, { appendOnly = false } = {}): string {
  const lineEnd = content.includes('\r\n') ? '\r\n' : '\n';
  const section = AGENT_SPEED_DEADLINES_SECTION.replaceAll('\n', lineEnd) + lineEnd;
  if (hasDeadlineHeading(content)) {
    const first = FIRST_SECTION.replaceAll('\n', lineEnd) + lineEnd;
    const whole = content + lineEnd; // the section may be the last line of the file
    // A further point behind it is the present text or the owner's: then nothing is replaced.
    return whole.includes(first + '- ') ? content : whole.replace(first, () => section).slice(0, -lineEnd.length);
  }
  if (!content) return section;

  const gap = content.endsWith(lineEnd + lineEnd) ? '' : content.endsWith(lineEnd) ? lineEnd : lineEnd + lineEnd;
  const appended = content + gap + section;
  if (hasDeadlineHeading(appended)) return appended;
  if (appendOnly) return content;

  // EOF may be inside an unfinished example. Insert after leading metadata
  // and the generated banner so both keep their original position.
  const prefix = content.slice(0, afterLeadingBanner(content));
  const prefixGap = prefix && !prefix.endsWith(lineEnd) ? lineEnd + lineEnd : '';
  return prefix + prefixGap + section + lineEnd + content.slice(prefix.length);
}
