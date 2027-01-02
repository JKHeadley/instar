import { Lexer, type Tokens } from 'marked';
import { resolveInstarRepo } from '../core/InstarWorktreeManager.js';
import { SafeGitExecutor } from '../core/SafeGitExecutor.js';
import type { CardLink } from '../core/WorkCardStore.js';
import { feedbackInlineText, inspectFeedbackRuleLinks } from './feedbackRuleLinks.js';
import { DESIGN_SURFACES, parseDesignStandard } from './standardParser.js';

/** Only explicit links bind a card. A mention in the person's words is never a classification. */
export function feedbackIds(links: readonly CardLink[]): string[] {
  const ids = new Set<string>();
  for (const link of links) {
    if (typeof link?.label !== 'string') continue;
    const label = /^DF-\d{4}$/.exec(link.label.trim());
    if (label) ids.add(label[0]);
    if ('url' in link && typeof link.url === 'string') {
      const path = /\/docs\/design-feedback\/(DF-\d{4})-[a-z0-9-]+\.md(?:[?#]|$)/.exec(link.url);
      if (path) ids.add(path[1]);
    }
  }
  return [...ids].sort();
}

function tables(markdown: string) {
  const rows: string[][] = [];
  const fixes: string[][] = [];
  let header = true;
  for (const token of Lexer.lex(markdown, { gfm: true })) {
    if (token.type === 'heading' && (token as Tokens.Heading).depth === 2) header = false;
    if (token.type !== 'table') continue;
    const table = token as Tokens.Table;
    const cells = (row: Tokens.Table['header']) => row.map(cell => feedbackInlineText(cell.tokens).trim());
    if (header && table.header.length === 2) rows.push(...table.rows.map(cells));
    if (cells(table.header).join('|') === 'Surface|Page|Fixed in|Seen in|Result') fixes.push(...table.rows.map(cells));
  }
  const field = (key: string) => {
    const found = rows.filter(row => row[0] === key);
    return found.length === 1 ? found[0][1] : '';
  };
  return { field, fixes, namesCard: (id: string) => rows.some(row => row[0] === 'Card' && row[1].includes(id)) };
}

function atLeast(seen: string, fixed: string): boolean {
  const parts = (value: string) => value.replace(/^(v|shipped )/, '').split('.').map(n => BigInt(n));
  const a = parts(seen);
  const b = parts(fixed);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const difference = (a[i] ?? BigInt(0)) - (b[i] ?? BigInt(0));
    if (difference) return difference > BigInt(0);
  }
  return true;
}

/** The release and comparison are recorded on main. Never infer a pass from an attachment or from a build number alone. */
function missingFeedbackProof(id: string, cardId: string, path: string, markdown: string, standard: string,
  hasTest: (path: string) => boolean): string | null {
  const { entries, errors } = inspectFeedbackRuleLinks({ standard, entries: [{ path, markdown }] });
  const entry = entries[0];
  if (!entry || entry.id !== id || entry.cardId !== cardId || !entry.sourcePresent)
    return 'The entry must name this card and its source message.';
  if (!entry.problemCount || errors.some(e => e.code.startsWith('entry-problem') || e.code === 'entry-diagnosis-missing'))
    return 'The diagnosis must name the broken rule for each problem.';
  // The parser also reports references to other entries when given only this one.
  if (!entry.ruleIds.length || errors.some(e => e.code !== 'earned-entry-missing'))
    return `Check the entry and its rule table. Each added or sharpened rule in the standard must say “Earned from: ${id}”.`;

  const { field, fixes } = tables(markdown);
  const surfaces = field('Surfaces').split(',').map(s => s.trim());
  for (const surface of surfaces) {
    if (!DESIGN_SURFACES.some(name => name === surface))
      return 'List each affected surface by name in the Surfaces row.';
    const matches = fixes.filter(row => row[0] === surface);
    const [, page, fixed, seen, result] = matches[0] ?? [];
    const web = surface === 'Web';
    const version = web ? /^v?\d+(?:\.\d+)+$/ : /^shipped [1-9]\d*$/;
    if (matches.length !== 1 || result !== 'pass' || !version.test(fixed) || !version.test(seen) || !atLeast(seen, fixed) || (web && !/^\/\S*$/.test(page))) {
      return web ? 'Web needs a passing comparison on the page and version with the fix.'
        : `${surface} needs a passing comparison on the shipped build with the fix.`;
    }
  }
  const check = field('Regression check');
  if (check === 'Review only') {
    const { rules } = parseDesignStandard(standard);
    const needsTest = entry.ruleIds.find(ruleId => rules.find(rule => rule.id === ruleId)?.checkKind !== 'review');
    return needsTest ? `Name the regression test required for ${needsTest}.` : null;
  }
  // An external test is an attestation only. It cannot substitute for a Web check.
  if (!surfaces.includes('Web') && /^App: [\w.-]+\/[\w./:-]+ \(stated, not checked\)$/.test(check)) return null;
  if (!/^tests\/(?:[\w-]+\/)*[\w.-]+\.test\.ts$/.test(check) || !hasTest(check))
    return 'Name the regression test that protects this fix and make sure it is on main.';
  return null;
}

/** Pin the canonical remote-tracking branch once. Never read a working copy, a caller URL or the local branch. */
export function feedbackRefusal(ids: string[], cardId: string, removing = false): string | null {
  if (!ids.length) return null;
  let id = ids[0];
  let stamp = '';
  const explain = (reason: string) => `${id}: ${reason}${stamp}`;
  try {
    const repo = resolveInstarRepo();
    if (!repo.remoteFetchesCanonical) return explain('The server cannot read the design feedback on main.');
    const read = (...args: string[]) => SafeGitExecutor.readSync(args, {
      cwd: repo.repoPath, operation: 'Work Board design feedback', sourceTreeReadOk: true, timeout: 2000,
    });
    const [tip, date] = read('log', '-1', '--format=%H %cI', `refs/remotes/${repo.remoteName}/main`, '--').trim().split(' ');
    if (!tip || !date) throw new Error('Missing main revision');
    stamp = ' The main revision was committed at ' + date + '.';
    const files = read('ls-tree', '--name-only', tip, '--', 'docs/design-feedback/').split('\n');
    const blob = (path: string) => read('cat-file', 'blob', `${tip}:${path}`);
    let standard: string | undefined;
    for (id of ids) {
      const paths = files.filter(path => path.startsWith(`docs/design-feedback/${id}-`) && path.endsWith('.md'));
      if (removing && !paths.length) continue;
      if (paths.length !== 1) return explain('The server needs exactly one matching entry on main.');
      const markdown = blob(paths[0]);
      if (removing) {
        if (tables(markdown).namesCard(cardId)) return explain('Keep the design feedback link while the entry names this card.');
        continue;
      }
      standard ??= blob('docs/DESIGN-STANDARD.md');
      const reason = missingFeedbackProof(id, cardId, paths[0], markdown, standard,
        path => /^100(?:644|755) blob /.test(read('ls-tree', tip, '--', path)) && blob(path).trim().length > 0);
      if (reason) return explain(reason);
    }
    return null;
  } catch {
    // @silent-fallback-ok: fail closed with a plain refusal, without disclosing repository details.
    return explain(`The server could not read main or the feedback evidence. The card stays open.`);
  }
}
