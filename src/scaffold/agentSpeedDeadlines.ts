import { lexer } from 'marked';
import { normaliseTitle } from './claudeMdLayout.js';

export const AGENT_SPEED_DEADLINES_HEADING = 'Agent-speed deadlines';

export const AGENT_SPEED_DEADLINES_SECTION = `## ${AGENT_SPEED_DEADLINES_HEADING}

Before estimating, check the conversation, records, and tools. Do routine authorized work now when the tools and sources are available.

- Name any real wait, such as verification, someone's reply, or an external system. If it has no reliable end time, give the next check-in.
- If an estimate was materially too long, record the original estimate, actual time, and cause in the existing work record. Revise the deadline for open work or record completion. Tell the person if it affected them.`;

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
  if (hasDeadlineHeading(content)) {
    return content;
  }
  const lineEnd = content.includes('\r\n') ? '\r\n' : '\n';
  const section = AGENT_SPEED_DEADLINES_SECTION.replaceAll('\n', lineEnd) + lineEnd;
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
