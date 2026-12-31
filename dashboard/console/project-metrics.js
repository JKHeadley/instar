// One page per project: is it getting closer, how far, when.
// #/work/metrics?project=<conversation key>; without a project, all of them. Words and numbers: project-metrics-model.js.
import { el, cantTell, setKids, firstPaint } from './ui.js';
import { alerts, amount, amountText, beside, breakText, casesText, colourOf, confirmedText, day, deciding, emptyText, facts, firstText, goalText, groups, headline, inOrder, measured, measuredValue, missingText, nextText, NO_ANSWER, projectIn, purposeOf, runText, sentence, share, soonText, startText, takenText, trend, underText, verdictWords } from './project-metrics-model.js';

const NS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs = {}, ...kids) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, String(v));
  for (const k of kids.flat()) if (k) n.append(k);
  return n;
}
const text = (x, y, s, cls) => { const t = svg('text', { x, y, class: cls }); t.textContent = s; return t; };
const polar = (cx, cy, r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
const arc = (cx, cy, r, a, b) => { const [x1, y1] = polar(cx, cy, r, a); const [x2, y2] = polar(cx, cy, r, b); return `M${x1} ${y1}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${x2} ${y2}`; };

// ── the pictures: each fits a subject, all read "now" against "goal" ──────────────
const PICTURES = {
  /** Speed: a stopwatch whose hand has to come back to the green sector. */
  stopwatch(m) {
    const top = -Math.PI / 2; const max = m.unit === '%' ? 100 : Math.max(m.verdict.start ?? 0, m.verdict.value ?? 0, m.target * 2) || 1;
    const at = (v) => top + Math.min(v / max, 0.985) * Math.PI * 2; const goal = Math.max(at(m.target), top + 0.12);
    const v = m.verdict.value; const a = measured(m); const [hx, hy] = polar(150, 165, 108, at(v ?? 0)); const [ix, iy] = polar(150, 165, 74, at(v ?? 0));
    return svg('svg', { viewBox: '0 0 300 300', class: 'pm-pic' },
      svg('rect', { x: 137, y: 14, width: 26, height: 22, rx: 6, class: 'pm-metal' }), svg('rect', { x: 124, y: 8, width: 52, height: 12, rx: 6, class: 'pm-metal' }),
      svg('circle', { cx: 150, cy: 165, r: 124, class: 'pm-face' }),
      Array.from({ length: 60 }, (_, i) => { const t = top + (i / 60) * Math.PI * 2; const [x1, y1] = polar(150, 165, 118, t); const [x2, y2] = polar(150, 165, i % 5 ? 113 : 106, t); return svg('line', { x1, y1, x2, y2, class: 'pm-tick' }); }),
      svg('path', { d: arc(150, 165, 92, top, top + Math.PI * 1.97), class: 'pm-track' }),
      v == null ? null : svg('path', { d: arc(150, 165, 92, top, Math.max(at(v), top + 0.02)), class: 'pm-run' }),
      svg('path', { d: arc(150, 165, 92, top, goal), class: 'pm-goal' }),
      v == null ? null : svg('line', { x1: ix, y1: iy, x2: hx, y2: hy, class: 'pm-hand' }),
      text(150, 178, a.n, 'pm-big'), text(150, 206, a.u === 's' ? 'seconds' : a.u, 'pm-unit'));
  },
  /** A count that climbs: stairs up to a flag. */
  stairs(m) {
    const n = 8; const p = share(m); const a = measured(m); const lit = m.verdict.value == null ? 0 : Math.max(1, Math.round(p * n));
    return svg('svg', { viewBox: '0 0 340 250', class: 'pm-pic' },
      Array.from({ length: n }, (_, i) => { const h = 22 + i * 21; return svg('rect', { x: 14 + i * 38, y: 236 - h, width: 34, height: h, rx: 6, class: i < lit ? 'pm-lit' : 'pm-dim' }); }),
      svg('line', { x1: 300, y1: 67, x2: 300, y2: 14, class: 'pm-pole' }), svg('path', { d: 'M300 14l30 11-30 11z', class: 'pm-flag' }),
      text(96, 74, a.n, 'pm-big'), text(96, 102, a.u, 'pm-unit'), text(270, 32, amount(m.target, m.unit).n, 'pm-goalword'));
  },
  /** Room or stock: a tank with the goal as a line. */
  tank(m) {
    const max = Math.max(m.target, m.verdict.value ?? 0, m.verdict.start ?? 0) * 1.2 || 1; const y = (v) => 256 - (Math.max(0, v) / max) * 216; const v = m.verdict.value; const a = measured(m);
    return svg('svg', { viewBox: '0 0 300 290', class: 'pm-pic' },
      svg('rect', { x: 70, y: 34, width: 160, height: 228, rx: 24, class: 'pm-face' }),
      v == null ? null : svg('path', { d: `M76 ${y(v)}q37 -9 74 0t74 0V238a18 18 0 0 1-18 18H94a18 18 0 0 1-18-18z`, class: 'pm-lit' }),
      svg('line', { x1: 56, y1: y(m.target), x2: 244, y2: y(m.target), class: 'pm-goalline' }), text(272, y(m.target) + 5, 'Goal', 'pm-goalword'),
      text(150, 160, a.n, 'pm-big pm-over'), text(150, 188, a.u, 'pm-unit pm-over'));
  },
  /** A level to hold: a corridor and the days as beads. */
  band(m) {
    const d = (m.days || []).slice(-14); const vals = d.map((x) => x.value).concat(m.target, m.verdict.value ?? m.target); const lo = Math.min(...vals); const hi = Math.max(...vals); const span = (hi - lo) || Math.abs(m.target) || 1;
    const y = (v) => 200 - ((v - lo + span * 0.25) / (span * 1.5)) * 120; const g = y(m.target); const a = measured(m);
    return svg('svg', { viewBox: '0 -22 340 252', class: 'pm-pic' },
      svg('rect', { x: 8, y: m.better === 'up' ? 78 : g, width: 324, height: Math.max(8, m.better === 'up' ? g - 78 : 212 - g), rx: 10, class: 'pm-corridor' }),
      svg('line', { x1: 8, y1: g, x2: 332, y2: g, class: 'pm-goalline' }),
      d.map((p, i) => svg('circle', { cx: 24 + (d.length > 1 ? i / (d.length - 1) : 1) * 290, cy: y(p.value), r: i === d.length - 1 ? 9 : 5.5, class: (m.better === 'up' ? p.value >= m.target : p.value <= m.target) ? 'pm-in' : 'pm-out' })),
      text(170, 44, a.n, 'pm-big'), text(170, 68, a.u, 'pm-unit'));
  },
};

function sparkline(m) {
  const t = trend(m, 320, 84); if (!t) return el('p', { class: 'pm-soon', text: 'Trend appears after two days' });
  const [lx, ly] = t.points[t.points.length - 1];
  return el('div', { class: 'pm-trend' },
    svg('svg', { viewBox: '0 0 320 84', role: 'img', 'aria-label': `Trend from ${t.from} to ${t.to}` }, svg('line', { x1: 0, x2: 320, y1: t.goalY, y2: t.goalY, class: 'pm-goalline' }), svg('polyline', { points: t.points.map((p) => p.join(',')).join(' '), class: 'pm-line' }), svg('circle', { cx: lx, cy: ly, r: 5, class: 'pm-dot' })),
    el('div', { class: 'pm-span' }, el('span', { text: t.from }), el('span', { class: 'pm-goalkey', text: 'goal' }), el('span', { text: t.to })));
}

/** The days or weeks in a row as beads: filled ones are held, the rest are still to come. */
function row(m, all) {
  const r = m.run; if (!r) return null; const why = breakText(m, all);
  return el('div', { class: 'pm-row' }, el('strong', { text: r.done ? `Held for ${r.count} ${r.unit}s in a row 🎉` : runText(r) }),
    el('div', { class: 'pm-beads', 'aria-hidden': 'true' }, Array.from({ length: r.count }, (_, i) => el('i', { class: r.done || i < r.n ? 'held' : null }))),
    why && !r.done ? el('span', { class: 'pm-tag', text: why }) : null);
}

const small = (m) => el('div', { class: 'pm-small', 'data-colour': colourOf(m.verdict.colour) },
  el('span', { class: 'pm-name', text: m.name }), el('strong', { class: 'pm-num', text: measuredValue(m) }),
  el('span', { class: 'pm-state', text: m.goalFrom ? verdictWords(m) : `${verdictWords(m)} · goal ${goalText(m)}` }),
  // Only a project that names its cases gets the line: "From 33 conversations" says something, "From 33 cases" does not.
  m.caseName && casesText(m) ? el('span', { class: 'pm-tag', text: `From ${casesText(m)}` }) : null);
/** A number without a goal yet stands alone: no picture, no line, nothing to compare it with. */
const alone = (m) => el('strong', { class: 'pm-alone', text: measuredValue(m) });

/** What the number is, what it should be and when it was taken: one line above the picture, on every screen. */
const valueLine = (m, onTheWay) => el('div', { class: 'pm-value' },
  el('strong', { text: onTheWay || m.goalFrom ? sentence(m) : `${m.name}: ${measuredValue(m)}` }),
  m.goalFrom ? null : el('span', { class: 'pm-limit', text: `Goal ${goalText(m)}` }),
  el('span', { class: 'pm-tag', text: underText(m) }));
/** A number nobody has measured yet: what it will be held against, not once more that it is missing. */
const waiting = (m) => el('div', { class: 'pm-small', 'data-colour': 'grey' }, el('span', { class: 'pm-name', text: m.name }), el('span', { class: 'pm-state', text: m.goalFrom ? verdictWords(m) : `Goal ${goalText(m)}` }));

const alertList = (v) => { const a = alerts(v); return a.length ? el('ul', { class: 'pm-alerts' }, a.map((x) => el('li', { 'data-colour': x.colour, text: x.text }))) : null; };

/** What stands behind the tap: how each number is measured, in sentences. */
function details(v) {
  return el('details', { class: 'pm-details' }, el('summary', { text: 'How this is measured' }),
    v.measuredOn ? el('p', { text: 'Measured on ' + v.measuredOn + '.' }) : null,
    v.metrics.map((m) => el('p', {}, el('strong', { text: `${m.name}. ` }),
      document.createTextNode(m.measurable && Number.isFinite(m.verdict.measuredAt)
        ? `${takenText(m.verdict.measuredAt)}${startText(m)}${m.worst != null ? `, ${['ms', 's', 'min', 'h', 'hours'].includes(m.unit) ? 'slowest' : 'worst'} case ${amountText(m.worst, m.unit)}` : ''}. A reading counts for ${Math.round(m.freshForMinutes / 6) / 10} hours. ${confirmedText(m)}.${m.note ? ` ${m.note}` : ''}`
        : missingText(m)))),
    el('p', { class: 'pm-note', text: 'The server measures these numbers itself. A missing or old number is grey.' }));
}

export function projectPage(v) {
  const why = purposeOf(v);
  const head = (words, colour) => el('header', { class: 'pm-head' }, el('a', { class: 'pm-back', href: '#/work/metrics', text: '‹ All projects' }), el('div', { class: 'eyebrow', text: v.title }),
    why.line ? el('p', { class: 'pm-why' }, why.line, why.by ? el('span', { text: ` ${why.by}` }) : null) : null,
    el('h1', { class: 'pm-verdict', 'data-colour': colour, text: words }), nextText(v) ? el('p', { class: 'pm-soon', text: nextText(v) }) : null);
  const goals = why.goals.map(([label, text]) => el('details', { class: 'pm-details pm-goal' }, el('summary', { text: label }), el('p', { text })));
  const { words, colour, lead } = headline(v);
  if (!lead) return el('article', { class: 'pm', 'data-colour': 'grey' }, head(words, 'grey'),
    v.metrics.length ? el('p', { class: 'pm-soon', text: v.metrics.map(firstText).find(Boolean) ?? 'What it will be measured by:' }) : el('p', { class: 'pm-soon', text: emptyText(v) }),
    v.metrics.length ? el('section', { class: 'pm-rest' }, v.metrics.map(waiting)) : null, goals, v.measuredOn ? details(v) : null);
  const c = colourOf(lead.verdict.colour); const d = deciding(v); const onTheWay = lead !== d; const top = beside(v, lead); const rest = v.metrics.filter((m) => m !== lead && m !== d && !top.includes(m)); const steps = lead.steps.filter((s) => s.reachedAt);
  const pair = top.length ? el('section', { class: 'pm-rest pm-top' }, top.map((m) => small(m))) : null;
  return el('article', { class: 'pm', 'data-colour': c }, head(words, colour), soonText(v) ? el('p', { class: 'pm-soon', text: soonText(v) }) : null, valueLine(lead, onTheWay), alertList(v),
    el('section', { class: `pm-lead${onTheWay ? ' minor' : ''}` },
      el('div', { class: 'pm-stage' }, lead.goalFrom ? alone(lead) : (PICTURES[v.picture] ?? PICTURES.band)(lead), el('div', { class: 'pm-name', text: lead.name }), onTheWay ? el('div', { class: 'pm-tag', text: 'Measured on the way there' }) : null),
      el('div', { class: 'pm-side' },
        el('div', { class: 'pm-facts' }, facts(lead).map((f, i) => (onTheWay && i === 2 && ['Reached', 'Within target'].includes(f.value) ? { ...f, label: lead.name } : f)).map((f) => el('div', { class: `pm-fact${f.quiet ? ' quiet' : ''}${f.late ? ' late' : ''}` }, el('span', { text: f.label }), el('strong', { text: f.value })))),
        steps.length ? el('div', { class: 'pm-party', text: `🎉 ${amountText(steps[steps.length - 1].value, lead.unit)} reached ${day(Date.parse(steps[steps.length - 1].reachedAt))}` }) : null,
        lead.goalFrom ? null : row(lead, v.metrics),
        lead.goalFrom ? null : sparkline(lead))),
    pair,
    el('section', { class: 'pm-rest' }, rest.map((m) => small(m))),
    goals, details(v));
}

export function overviewPage(projects) {
  const parts = groups(projects); const green = parts.find((g) => g.id === 'green')?.n ?? 0;
  return el('article', { class: 'pm' }, el('header', { class: 'pm-head' }, el('div', { class: 'eyebrow', text: `${projects.length} ${projects.length === 1 ? 'project' : 'projects'}` }), el('h1', { class: 'pm-verdict', text: `${green} on course` }),
    parts.length ? el('div', { class: 'pm-split', 'aria-hidden': 'true' }, parts.map((g) => el('i', { 'data-colour': g.id, style: `flex:${g.n}` }))) : null,
    el('ul', { class: 'pm-legend' }, parts.map((g) => el('li', { 'data-colour': g.id }, el('strong', { text: String(g.n) }), document.createTextNode(` ${g.words}`))))),
    el('div', { class: 'pm-grid' }, inOrder(projects).map((p) => { const { words, colour: pc, lead } = headline(p); const wrong = alerts(p);
      // Only a result stands in the result's place; a number on the way stays on the project's own page.
      const m = deciding(p); const seen = m && lead === m;
      return el('a', { class: 'pm-card', 'data-colour': pc, href: `#/work/metrics?project=${encodeURIComponent(p.key)}` }, el('span', { class: 'pm-title', text: p.title }),
        p.state === 'not-answering' && p.measuredOn ? el('span', { class: 'pm-tag', text: 'Measured on ' + p.measuredOn }) : null,
        m ? el('span', { class: 'pm-name', text: m.name }) : null, el('strong', { class: 'pm-num', text: seen ? measuredValue(m) : p.state === 'not-answering' ? 'No answer' : 'Not measured' }),
        p.state === 'not-answering' ? el('span', { class: 'pm-state', text: NO_ANSWER }) : null,
        m && firstText(m) ? el('span', { class: 'pm-state', text: firstText(m) }) : null,
        m && !m.goalFrom ? el('span', { class: 'pm-state', text: `Goal ${goalText(m)}` }) : null,
        seen && m.kind === 'climb' && pc !== 'grey' && !wrong.length ? el('span', { class: 'pm-bar' }, el('i', { style: `width:${Math.round(share(m) * 100)}%` })) : null,
        wrong.length ? wrong.map((x) => el('span', { class: 'pm-wrong', 'data-colour': x.colour, text: x.text })) : seen ? el('span', { class: 'pm-state', text: words }) : null); })));
}

export async function renderProjectMetrics(main, api) {
  const key = projectIn(location.hash);
  firstPaint(main, el('p', { class: 'mb-loading', text: 'Reading the numbers…' }));
  const r = await api.get(key ? `/work/projects/${encodeURIComponent(key)}/metrics` : '/work/projects/metrics', 12_000);
  if (projectIn(location.hash) !== key) return; // another project was opened meanwhile
  setKids(main, !r.ok ? cantTell(r.reason) : key ? projectPage(r.data) : overviewPage(r.data.projects || []));
}
