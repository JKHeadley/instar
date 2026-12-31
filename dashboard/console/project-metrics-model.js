// Project metrics: what the page says (pure). The colours come from the server; this file never decides one.

const DAY = 86_400_000;
export const COLOURS = ['green', 'amber', 'red', 'grey'];
/** Anything the page doesn't know is grey, never good. */
export const colourOf = (c) => (COLOURS.includes(c) ? c : 'grey');

export const day = (t) => (Number.isFinite(t) ? new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : null);

/** A number for reading at a glance: 3,234 ms becomes 3.2 s. */
export function amount(value, unit) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return { n: '–', u: '' };
  if (unit === 'ms') return Math.abs(value) >= 1000 ? { n: (value / 1000).toFixed(1), u: 's' } : { n: String(Math.round(value)), u: 'ms' };
  const n = Math.abs(value) >= 100 || Number.isInteger(value) ? Math.round(value).toLocaleString() : value.toFixed(1);
  return { n, u: unit || '' };
}
export const amountText = (v, unit) => { const a = amount(v, unit); return a.u === '%' ? `${a.n}%` : `${a.n} ${a.u}`.trim(); };

/** A measured value beside its goal. Rounding never puts it on the other side of the goal or onto it. */
export function measured(m) {
  const v = m.verdict?.value; const a = amount(v, m.unit); const g = amount(m.target, m.unit);
  return Number.isFinite(v) && v !== m.target && a.u === g.u && Number(a.n.replace(/[^\d.-]/g, '')) === Number(g.n.replace(/[^\d.-]/g, '')) ? { n: String(Math.round(v * 1000) / 1000), u: m.unit } : a;
}
const joined = (a) => (a.u === '%' ? `${a.n}%` : `${a.n} ${a.u}`.trim());
export const measuredValue = (m) => joined(measured(m));

/** One plain sentence with the value: "60% of plants were missed". */
export const sentence = (m) => (!Number.isFinite(m.verdict?.value) ? `${m.name}: not measured yet` : m.sentence ? m.sentence.replace('{value}', measuredValue(m)) : `${m.name}: ${measuredValue(m)}`);

/**
 * The first dated step whose day has passed without being reached. A fresh value that misses it is behind; without a
 * fresh value nobody knows. A value already past the step is waiting for its confirmation and is no alarm.
 */
export function missedStep(m, now = Date.now()) {
  const known = colourOf(m.verdict?.colour) !== 'grey' && Number.isFinite(m.verdict?.value);
  const past = (x) => known && (m.better === 'up' ? m.verdict.value >= x.value : m.verdict.value <= x.value);
  const s = (m.steps ?? []).filter((x) => Number.isFinite(x.due) && x.due < now && !x.reachedAt && !past(x)).sort((a, b) => a.due - b.due)[0];
  if (!s) return null;
  return { colour: known ? 'red' : 'grey', text: `${m.name}: ${amountText(s.value, m.unit)} due ${day(s.due)}, ${known ? `now ${measuredValue({ ...m, target: s.value })}` : 'not known if reached'}` };
}

/** What needs a look, said beside the result and never only below it: missed steps first, then every check that doesn't hold. */
export const alerts = (p, now = Date.now()) => (p.state !== 'ok' ? [] : [...p.metrics.map((m) => missedStep(m, now)).filter(Boolean), ...failing(p)]);
const failing = (p) => p.metrics.filter((m) => m.role === 'counter' && colourOf(m.verdict?.colour) !== 'green')
  .map((m) => ({ colour: colourOf(m.verdict?.colour), text: colourOf(m.verdict?.colour) === 'grey' && Number.isFinite(m.verdict?.value) ? `${m.name}: ${verdictWords(m).toLowerCase()}` : sentence(m) }));

/** The goal with its direction, so nobody has to know which way is good. */
export function goalText(m) {
  const t = SYMBOLS.has(m.unit) ? amountText(m.target, m.unit) : amount(m.target, m.unit).n;
  return m.better === 'up' ? `${t} or more` : m.target === 0 ? t : `${t} or less`;
}
/** A bare day, read as the reader's own calendar day. */
const goalDay = (m) => day(Date.parse(`${m.goalFrom}T12:00`));
const SYMBOLS = new Set(['ms', 's', '%', 'GB', 'MB', 'h', 'min']);

/** "today 3:52 PM" or "Dec 26, 3:52 PM": the source's own time, in the reader's zone. */
export function measuredText(at, now = Date.now()) {
  if (!Number.isFinite(at)) return null;
  const t = new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return new Date(at).toDateString() === new Date(now).toDateString() ? `today ${t}` : `${day(at)}, ${t}`;
}

/** When the number was taken. One that ends at midnight counts the day before, so that day is named and never "today". */
export function takenText(at, now = Date.now()) {
  if (!Number.isFinite(at)) return null;
  const d = new Date(at);
  return d.getHours() || d.getMinutes() || d.getSeconds() || d.getMilliseconds() ? `Measured ${measuredText(at, now)}` : `Counted through ${day(at - 1)}`;
}

const met = (m) => (m.better === 'up' ? m.verdict.value >= m.target : m.verdict.value <= m.target);
const good = (m) => (met(m) ? 'Goal met' : 'Getting closer');
/** The short verdict: at most five words, readable without knowing the project. */
export function verdictWords(m, now = Date.now()) {
  const v = m.verdict || {};
  switch (v.why) {
    case 'goal-follows': return now < Date.parse(`${m.goalFrom}T00:00`) + DAY ? `Goal will be set ${goalDay(m)}` : `Goal was due ${goalDay(m)}`;
    case 'none-yet': return m.noneText;
    case 'at-target': if (m.run && !m.run.done) return runText(m.run); return m.kind === 'hold' ? 'Holding' : 'Goal reached';
    case 'on-course': return 'Getting closer, on time';
    case 'too-slow': return 'Getting closer, too slowly';
    case 'no-date': return 'Getting closer, no date';
    case 'too-early': return 'Too early to say';
    case 'counter-not-green': return `${good(m)}, but not proven yet`;
    case 'worse-than-start': case 'moving-away': return 'Getting worse';
    case 'no-better-than-start': return 'Not getting closer';
    case 'missed-goal': return m.better === 'up' ? 'Under its goal' : 'Above its limit';
    default: return Number.isFinite(v.measuredAt) ? `Not measured since ${day(v.measuredAt)}` : 'Not measured yet';
  }
}

/** "Day 4 of 14", "Week 1 of 2": how long the goal has been held, for a goal that must be held for a while. */
export const runText = (r) => `${r.unit === 'week' ? 'Week' : 'Day'} ${Math.min(r.n, r.count)} of ${r.count} in a row`;
/** When the row last broke and by what. Nobody measuring is never called a miss. */
export function breakText(m, all = [m]) {
  const b = m.run?.lastBreak; if (!b) return null;
  const by = all.find((x) => x.id === b.id) ?? m; const on = day(Date.parse(`${b.end}T12:00`));
  const what = b.value === null ? 'not measured' : `${measuredValue({ ...by, verdict: { value: b.value } })}, goal ${goalText(by)}`;
  return `Row started again after ${m.run.unit === 'week' ? 'the week to ' : ''}${on}: ${by === m ? '' : `${by.name}, `}${what}${b.why ? ` (${b.why})` : ''}`;
}

const has = (m) => Number.isFinite(m?.verdict?.value);
/** The result the project's colour comes from. */
export const deciding = (p) => (p.state === 'ok' ? p.metrics.find((m) => m.id === p.decidedBy) ?? null : null);

/**
 * A project's headline and colour, always from the same number. While that result has no value, the headline says so and
 * `lead` is another measured number: a picture for the page, never the project's answer.
 */
export function headline(p) {
  const d = deciding(p);
  if (!d) return { words: 'Not measured yet', colour: 'grey', lead: null };
  // A check that failed and one nobody has measured are two different things to say.
  if (has(d) && d.verdict.why === 'counter-not-green' && p.metrics.some((m) => m.role === 'counter' && colourOf(m.verdict?.colour) === 'red')) return { words: `${good(d)}, but a check fails`, colour: colourOf(p.colour), lead: d };
  if (has(d)) return { words: verdictWords(d), colour: colourOf(p.colour), lead: d };
  const lead = p.metrics.find((m) => m.role !== 'counter' && has(m)) ?? null;
  return { words: lead ? `${d.name}: not measured yet` : 'Not measured yet', colour: 'grey', lead };
}

/** Where the number comes from: counted by hand and by whom, or whether a second reader has confirmed its program. */
export const confirmedText = (m) => (m.countedBy ? `${m.countedBy} counted this by hand on ${day(m.verdict?.measuredAt) ?? 'a day not known'}` : { yes: 'Confirmed by a second reader', changed: 'Program changed, not confirmed again' }[m.confirmed] ?? 'Not confirmed yet');
/** What the project is for: the owner's words, or what it serves when there are none. The label of a goal says whose it is. */
export function purposeOf(v) {
  const p = v.purpose ?? {}; const on = p.words && p.date ? new Date(p.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : null;
  return { line: p.words ? `“${p.words}”` : p.serves ?? null, by: p.words ? `You${on ? `, ${on}` : ''}` : null, goals: [['Goal you set', p.goalYours], ['Goal, proposed by us', p.goal]].filter(([, text]) => text) };
}
/** The next step in the words of its record. Its own day is added unless the words already name that day; another date in them is no deadline. */
export function nextText(v) {
  const s = v.next; if (!s?.words) return null;
  const say = (d) => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  // The day where the record was written can differ from the day here: a step due at 11 PM elsewhere.
  const days = s.due ? [say(new Date(s.due)), say(new Date(`${s.due.slice(0, 10)}T12:00:00`))] : ['no day yet'];
  return `Next: ${s.words}${days.some((d) => new RegExp(`\\b${d}\\b`).test(s.words)) ? '' : `, ${days[0]}`}`;
}
/** How many cases stand behind the number, and how many were left out. */
export const casesText = (m) => (Number.isFinite(m.cases) ? `${m.cases.toLocaleString()} ${(m.caseName ?? ['case', 'cases'])[m.cases === 1 ? 0 : 1]}${m.leftOut ? `, ${m.leftOut} left out` : ''}` : null);
/** Under the picture: when, from how many cases, and how sure. */
export const underText = (m) => [
  m.countedBy ? confirmedText(m) : takenText(m.verdict.measuredAt),
  casesText(m),
  m.countedBy || m.confirmed === 'yes' ? null : 'measurement method awaits independent review',
].filter(Boolean).join(' · ');
/** The numbers that stand beside the leading one at the top. */
export const beside = (p, lead) => p.metrics.filter((m) => m.first && m !== lead);

/** The day the first number is expected, when the project names a real one and it has none yet. */
export function firstText(m) {
  const [, y, month, date] = ((typeof m.firstOn === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(m.firstOn)) || []).map(Number); const at = new Date(y, month - 1, date, 12);
  // A day the calendar does not have (Feb 29 of most years) would come out as the next one.
  const real = at.getFullYear() === y && at.getMonth() === month - 1 && at.getDate() === date;
  return real && !has(m) ? `First number on ${day(at.getTime())}` : null;
}

/** The day of the deciding result while another number leads the page: without it the page names no day at all. */
export const soonText = (p) => { const d = deciding(p); return d && headline(p).lead !== d ? firstText(d) : null; };
/** Behind the tap, a number without a value: why there is none, and what its project says about it. */
export const missingText = (m) => [
  !m.measurable ? 'No program measures this yet.' : m.verdict?.why === 'too-few-cases' && Number.isFinite(m.cases) ? `Too few cases for a number yet: ${m.cases} of ${m.minCases}.` : 'Never measured so far.',
  m.note,
].filter(Boolean).join(' ');

/** Where a number started and when: the days its longer record names, else the day of the first reading. */
export function startText(m) {
  if (!Number.isFinite(m.verdict?.start)) return '';
  const noon = (s) => day(Date.parse(`${s}T12:00:00`)); const f = m.startFrom;
  const on = f ? ` in the days from ${noon(f.from)} to ${noon(f.to)}` : day(m.verdict.startedAt) ? ` on ${day(m.verdict.startedAt)}` : '';
  return `, started at ${amountText(m.verdict.start, m.unit)}${on}`;
}

export const NO_ANSWER = 'The machine that measures this doesn’t answer.';
/** A project without a list of numbers: none named, a refused list, or a machine that doesn't answer are three things to say. */
export const emptyText = (p) => (p.state === 'not-answering' ? NO_ANSWER : p.state === 'not-measured-yet' ? 'This project has not named its numbers yet.' : 'This project has no measured number yet.');

/** Every project in exactly one group, so that the overview never counts an unmeasured one as one that fell behind. */
export function groups(projects) {
  const none = (p) => p.state === 'not-measured-yet'; const n = (c) => projects.filter((p) => !none(p) && colourOf(p.colour) === c).length;
  return [
    { id: 'green', words: 'on course', n: n('green') }, { id: 'amber', words: 'not there yet', n: n('amber') }, { id: 'red', words: 'off their goal', n: n('red') },
    { id: 'grey', words: 'not known yet', n: n('grey') }, { id: 'none', words: 'without numbers', n: projects.filter(none).length },
  ].filter((g) => g.n);
}

/** The three facts under the picture. A missing date or estimate is said, not left out. */
export function facts(m) {
  const v = m.verdict; const est = v.estimate; const holding = m.run && !m.run.done; const reached = v.why === 'at-target' && !holding;
  if (m.goalFrom) return []; // the headline says when the goal is set
  if (m.kind === 'hold') {
    const vals = (m.days || []).map((d) => d.value).filter(Number.isFinite); const up = m.better === 'up';
    return [{ label: 'Goal', value: goalText(m) }, { label: up ? 'Lowest day' : 'Highest day', value: vals.length ? amountText(up ? Math.min(...vals) : Math.max(...vals), m.unit) : '–', quiet: !vals.length }];
  }
  return [
    { label: 'Goal', value: goalText(m) },
    { label: 'Due', value: day(m.due) ?? 'No date', quiet: !Number.isFinite(m.due) },
    // Within its target while a check doesn't hold, or while the row is not complete: said of the number only, never as a milestone reached.
    (v.why === 'counter-not-green' || (holding && v.why === 'at-target')) && met(m) ? { label: 'Now', value: 'Within target' } : { label: 'Expected', value: reached ? 'Reached' : est ? day(est) : 'Can’t tell yet', quiet: !est && !reached, late: !reached && !!est && Number.isFinite(m.due) && est > m.due },
  ];
}

/** Trend line points in a w x h box, the goal's height, and the span; null under two days. */
export function trend(m, w, h, pad = 6) {
  const d = (m.days || []).filter((p) => Number.isFinite(p.value));
  if (d.length < 2) return null;
  const vals = d.map((p) => p.value).concat(m.target); const lo = Math.min(...vals); const hi = Math.max(...vals); const span = hi - lo || 1;
  const x = (t) => pad + ((t - d[0].at) / (d[d.length - 1].at - d[0].at || DAY)) * (w - 2 * pad);
  const y = (v) => h - pad - ((v - lo) / span) * (h - 2 * pad);
  return { points: d.map((p) => [x(p.at), y(p.value)]), goalY: y(m.target), from: day(d[0].at), to: day(d[d.length - 1].at) };
}

/** 0 at the start, 1 at the goal; for a level to hold, how the value stands to it. */
export const share = (m) => { const p = m.verdict?.progress; return typeof p === 'number' && Number.isFinite(p) ? Math.max(0, Math.min(1, p)) : 0; };

/** The project key in the address, or null for the overview. */
export function projectIn(hash) { const i = hash.indexOf('?'); return i < 0 ? null : new URLSearchParams(hash.slice(i + 1)).get('project') || null; }

const ORDER = { red: 0, amber: 1, green: 2, grey: 3 };
/** The overview: what goes wrong first, what isn't measured last. */
export const inOrder = (projects) => [...projects].sort((a, b) => ORDER[colourOf(a.colour)] - ORDER[colourOf(b.colour)] || String(a.title).localeCompare(String(b.title)));
