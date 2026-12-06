import { lexer } from 'marked';
import { normaliseTitle } from './claudeMdLayout.js';

export const AGENT_SPEED_DEADLINES_HEADING = 'Agent-speed deadlines';

export const AGENT_SPEED_DEADLINES_SECTION = `## ${AGENT_SPEED_DEADLINES_HEADING}

Use the time the work realistically takes. Fetching, reading, relaying information, and taking routine authorized actions often take minutes. Do those steps now when the tools and sources are available.

- Before giving an estimate, look up the relevant conversation, records, and tool state yourself.
- When a longer deadline depends on a verification run, a person's reply, or an external system, name the wait. When the wait has no reliable end time, give the next check-in time.
- When a deadline proves much later than the work required, record the original estimate, the actual time, and what you misjudged in the existing commitment or work record. Update the deadline if work remains. If the work finished, record completion. Tell the person if the earlier estimate affected them.`;

const deadlineTitle = normaliseTitle(AGENT_SPEED_DEADLINES_HEADING);
const frontMatter = /^(?:\uFEFF)?---[ \t]*\r?\n(?:[\s\S]*?\r?\n)?---[ \t]*(?:\r?\n|$)/;
const leadingBanner = /^(?:[ \t]*\r?\n)*<!--[\s\S]*?-->[ \t]*(?:\r?\n|$)(?:[ \t]*\r?\n)*/;

function frontMatterEnd(content: string): number {
  return frontMatter.exec(content)?.[0].length ?? (content.startsWith('\uFEFF') ? 1 : 0);
}

function hasDeadlineHeading(content: string): boolean {
  return lexer(content.slice(frontMatterEnd(content))).some(token => token.type === 'heading'
    && typeof token.text === 'string' && normaliseTitle(token.text) === deadlineTitle);
}

export function addAgentSpeedDeadlines(content: string): string {
  if (hasDeadlineHeading(content)) {
    return content;
  }
  const lineEnd = content.includes('\r\n') ? '\r\n' : '\n';
  const section = AGENT_SPEED_DEADLINES_SECTION.replaceAll('\n', lineEnd) + lineEnd;
  if (!content) return section;

  const gap = content.endsWith(lineEnd + lineEnd) ? '' : content.endsWith(lineEnd) ? lineEnd : lineEnd + lineEnd;
  const appended = content + gap + section;
  if (hasDeadlineHeading(appended)) return appended;

  // EOF may be inside an unfinished example. Insert after leading metadata
  // and the generated banner so both keep their original position.
  const afterMetadata = frontMatterEnd(content);
  const banner = leadingBanner.exec(content.slice(afterMetadata))?.[0] ?? '';
  const prefix = content.slice(0, afterMetadata + banner.length);
  const prefixGap = prefix && !prefix.endsWith(lineEnd) ? lineEnd + lineEnd : '';
  return prefix + prefixGap + section + lineEnd + content.slice(prefix.length);
}
