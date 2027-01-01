// What I've learned about you (docs/specs/console-features/people-settings.md,
// "What I've learned about you", legacy tab id `preferences-learning`).
// How you like things (the learned preferences), Two machines disagree (only when
// any), Things I'm still watching (corrections not yet a preference), Earlier
// corrections (collapsed, paged with the ledger's own cursor), and the quiet line
// "To change one, tell me in chat." Plus "What I've learned to do" (the Skill Learning
// Sentinel, docs/specs/skill-learning-sentinel.md §3.10): proposals first, each with Agree /
// Disagree (the page's own sign-in, or the PIN), then learned skills. "Waiting for your OK"
// (slice 2, spec §3.5): a skill written in live mode but not switched on until the Confirm /
// Reject tap, above the proposals, with its description, paraphrases and the reason it waits on
// the first screen. Drafter text (descriptions, paraphrases) is rendered as text, never as markup.
// Slice 3 (spec §3.8): "Retired" (why, where the bytes are, Restore with the PIN), "Locked" (the conflict
// in words, "still rendered on <machine>" until the tick archives it, where the archive is), and the
// de-emphasised retire-all control that shows the re-arm date once used.

import {
  buildPreferences, buildPreferenceEntries, isMissingRoute, dateWords, buildCorrections, buildConflicts, machineNames, learnedHeadline, learnedFacts,
  correctionsUrl, kindWords, confidenceWords, correctionStatusWords, ADVISORY_LINE,
  buildOwnWords, buildLearnedSkillsView, DISAGREE_REASONS, buildPending, buildRetired, buildLocked, retireAllWords,
} from './learned-model.js';
import { el, setKids, pageHead, section, sheet, closeSheetOf, actionButton, story, details, note, cantTell, firstPaint, askLink, askPin, markNeed, cardProofHeaders, forgetCardProof } from './ui.js';
import { sendPageAct, signInWithPhone, PAGE_SIGNED_IN_WORDS } from './owner-send.js';

const PAGE = 20;
// The last good preferences build, so a failed refresh shows it with its age (stale) instead of nothing.
let lastGood = null;
// Older ledger pages the operator has asked for, kept across the page's own refreshes.
let olderPages = [];

const CORRECTION_KEYS = ['id', 'kind', 'status', 'occurrenceCount', 'detectedAt', 'updatedAt', 'dayBucket', 'topicId', 'routedVia', 'verifyWindowStart', 'verifyWindowEnd', 'reopenCount', 'dedupeKey'];

export async function renderLearned(main, ctx) {
  const { get, post } = ctx;
  firstPaint(main, el('section', { class: 'hero page-hero' }, el('div', { class: 'eyebrow', text: 'Settings · What I’ve learned about you' }), el('h1', { class: 'page-title skeleton', text: 'Loading' })));
  const [prefsRes, firstPage, conflictsRes, poolRes, skillsRes, attentionRes] = await Promise.all([
    get('/preferences'), get(correctionsUrl(null, PAGE)), get('/state/conflicts'), get('/pool'), get('/skills/learned'),
    get('/attention?scope=pool&status=OPEN'),
  ]);
  const skillAttention = buildSkillAttention(attentionRes);
  const learnedSkills = buildLearnedSkillsView(skillsRes);
  const pendingSkills = buildPending(skillsRes);
  const retiredSkills = buildRetired(skillsRes, Date.now());
  const lockedSkills = buildLocked(skillsRes);
  const now = Date.now();
  const machines = machineNames(poolRes);
  // An older server has no dated read (404): fall back to the session-context block.
  const prefs = isMissingRoute(prefsRes)
    ? buildPreferences(await get('/preferences/session-context'), { lastGood, now })
    : buildPreferenceEntries(prefsRes, { lastGood, now, machines });
  if (prefs.ok && !prefs.stale) lastGood = { prefs, at: now };
  const corrections = buildCorrections([firstPage, ...olderPages], { now });
  const conflicts = buildConflicts(conflictsRes, { machines, now });
  const refresh = async () => { if (main.isConnected) await renderLearned(main, ctx); };
  const h = learnedHeadline({ prefs, corrections });

  const parts = [pageHead({ eyebrow: 'Settings · What I’ve learned about you', headline: h.text, tone: h.tone, facts: learnedFacts({ prefs, corrections, conflicts }) })];
  // A skill waiting for your OK leads the page, then a proposal waiting for a verdict (first screen, Home counts both);
  // otherwise the skills section follows the preferences. An off / failed answer is said once, in the skills section; an
  // answer that lists skills but no pending list is said here (unreadable is never "nothing waiting").
  const skillsSection = skillsBlock(learnedSkills, { post, refresh });
  if (skillAttention.rows.length) skillsSection.append(skillAttentionBlock(skillAttention));
  const sections = pendingSkills.ok && pendingSkills.rows.length ? [pendingBlock(pendingSkills, { post, refresh })]
    : !pendingSkills.ok && !pendingSkills.off && learnedSkills.ok ? [el('section', { class: 'list-section', id: 'sec-pending' }, el('div', { class: 'list-head' }, el('h2', { class: 'eyebrow', text: 'Waiting for your OK' })), cantTell(pendingSkills.reason))] : [];
  sections.push(...(learnedSkills.pendingCount ? [skillsSection, prefsBlock(prefs, refresh)] : [prefsBlock(prefs, refresh), skillsSection]));
  // Locked and retired skills follow the skills section: present only when there are any (an off / failed answer was said once above).
  if (lockedSkills.ok && lockedSkills.rows.length) sections.push(lockedBlock(lockedSkills, { post, refresh }));
  if (retiredSkills.ok && retiredSkills.rows.length) sections.push(retiredBlock(retiredSkills, { post, refresh }));
  else if (!retiredSkills.ok && !retiredSkills.off && learnedSkills.ok) sections.push(el('section', { class: 'list-section', id: 'sec-retired' }, el('div', { class: 'list-head' }, el('h2', { class: 'eyebrow', text: 'Retired' })), cantTell(retiredSkills.reason)));
  // Retire-all: a de-emphasised control of its own, only when there is something to retire or a hold to show; never inside the skills section.
  const retireAllLine = skillsRes && skillsRes.ok ? retireAllWords(skillsRes.data, now) : null;
  if (learnedSkills.ok && (learnedSkills.skills.length || retireAllLine)) sections.push(retireAllBlock({ post, refresh }, retireAllLine, learnedSkills.skills.length > 0));
  if (!conflicts.hidden) sections.push(conflictsBlock(conflicts));
  sections.push(...correctionsBlocks(corrections, { get, refresh }));
  sections.push(el('p', { class: 'card-note learned-change', text: 'To change one, tell me in chat.' }));
  parts.push(el('div', { class: 'page-sections' }, sections),
    el('p', { class: 'foot-note' },
      document.createTextNode('Checks on my own claims (class reviews and claim observations) are in '),
      el('a', { href: '#/settings/inside?s=claims', text: 'How I’m doing inside' }),
      document.createTextNode('.')));
  setKids(main, el('div', { class: 'learned-page' }, parts));
}

// ── How you like things ───────────────────────────────────────────────────
function prefsBlock(prefs, refresh) {
  const head = el('div', { class: 'list-head' }, el('h2', { class: 'eyebrow', text: 'How you like things' }), prefs.ok ? el('span', { class: 'list-count', text: String(prefs.total) }) : null);
  const wrap = el('section', { class: 'list-section', id: 'sec-prefs' }, head);
  if (!prefs.ok) {
    wrap.append(prefs.off ? el('p', { class: 'empty-line', text: `${prefs.reason} Once it is on, the preferences I pick up from your corrections show here.` }) : cantTell(prefs.reason));
    return wrap;
  }
  if (prefs.stale) wrap.append(note(prefs.staleWords));
  if (!prefs.rows.length) {
    wrap.append(el('p', { class: 'empty-line', text: prefs.total ? 'I keep some preferences, but none fit in what loads at the start of a conversation.' : 'Nothing saved yet. Correct me the same way on a couple of different days and it shows up here.' }));
  } else {
    wrap.append(el('div', { class: 'pref-cards' }, prefs.rows.map((p) => prefCard(p, prefs, refresh))));
  }
  if (prefs.notLoadedWords) wrap.append(note(prefs.notLoadedWords));
  if (prefs.meshWords) wrap.append(note(prefs.meshWords));
  wrap.append(el('p', { class: 'card-note', text: ADVISORY_LINE }));
  return wrap;
}

function removePreference(p, refresh) {
  const unclear = 'I couldn’t confirm removal. Refresh the list to check.';
  return actionButton({
    label: 'Remove', kind: 'danger-quiet',
    confirm: 'Remove this preference from future conversations? The original correction will stay in my history. This also affects computers that share these preferences.',
    run: async () => {
      try {
        const response = await fetch(p.removePath, { method: 'DELETE', signal: AbortSignal.timeout(20000),
          headers: { Authorization: `Bearer ${localStorage.getItem('instar_token') || ''}` } });
        return response.ok && (await response.json()).removed === true ? { ok: true } : { ok: false, message: unclear };
      } catch { // @silent-fallback-ok: the sheet says that the result is unknown.
        return { ok: false, message: unclear };
      }
    },
    done: (box) => { lastGood = null; closeSheetOf(box); void refresh(); },
  });
}

function prefCard(p, prefs, refresh) {
  const b = el('button', { class: 'pref-card', type: 'button', 'data-focus-key': p.key },
    p.fresh === 'new this week' ? el('span', { class: 'pill pref-new', 'data-new': '1', text: 'New this week' }) : null,
    el('span', { class: 'pref-quote', text: `“${p.text}”` }),
    el('span', { class: 'slip-foot' }, el('span', { class: 'row-sub', text: p.sub }), el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' })));
  b.addEventListener('click', () => {
    const lines = [{ label: 'What I picked up', text: p.text }, { label: 'How often', text: p.seen ? (p.seen > 1 ? `Seen ${p.seen} times` : 'Seen once') : 'Not recorded' }];
    if (p.confidence != null) lines.push({ label: 'How sure', text: `${confidenceWords(p.confidence)} (${p.confidence.toFixed(2)})` });
    if (p.recordedAt) lines.push({ label: 'Last seen', text: `${dateWords(p.recordedAt) || 'not recorded'}${p.fresh ? ` (${p.fresh})` : ''}` });
    if (p.machine) lines.push({ label: 'Which machine', text: p.machine });
    if (p.redacted) lines.push({ label: 'Hidden', text: 'Part of it looked like a password or key, so that part is hidden here.' });
    lines.push({ label: 'Loaded', text: prefs.structured ? 'At the start of a conversation, highest-ranked first' : 'At the start of every conversation' });
    if (prefs.mesh && !p.machine) lines.push({ label: 'Where', text: 'This machine’s list, including what my other machines learned' });
    sheet({ title: 'A preference I picked up' }, story(lines), note(ADVISORY_LINE), p.removePath && !prefs.stale ? removePreference(p, refresh) : note('To change or drop it, tell me in chat.'), details({ line: p.raw }, ['line']));
  });
  return b;
}

// ── Waiting for your OK (pending learned skills) ──────────────────────────
function pendingBlock(view, deps) {
  const head = el('div', { class: 'list-head' }, el('h2', { class: 'eyebrow', text: 'Waiting for your OK' }), el('span', { class: 'list-count', text: String(view.rows.length) }));
  // No preamble: the card itself says why it waits, so the description and Confirm stay on a phone's first screen.
  const wrap = el('section', { class: 'list-section', id: 'sec-pending' }, head,
    el('div', { class: 'skill-pending-list' }, view.rows.map((p) => pendingCard(p, deps))));
  return markNeed(wrap, 'learned-pending');
}

/** What the page says when the server did not take an answer; a skill kept on another computer is answered there. */
function answerProblem(r) {
  const where = typeof r.data?.computer === 'string' && r.data.computer ? r.data.computer : 'another computer';
  if (r.data?.error === 'kept-elsewhere') {
    const url = typeof r.data.url === 'string' && r.data.url.startsWith('https://') ? r.data.url : null;
    return [el('span', { text: `This is kept on ${where}, so it can only be answered there. ` }),
      url ? el('a', { class: 'btn-primary btn-inline', href: url, rel: 'noopener', text: `Open the page on ${where}` }) : null];
  }
  if (r.data?.error === 'lease-holder-unreachable') return [el('span', { text: `This is kept on ${where}, which I can’t reach right now. Nothing was changed.` })];
  return [el('span', { text: r.reason || 'That did not work.' })];
}

/** One answer about one skill. The PIN is asked only when the server says it needs it. */
async function answer({ path, body = {}, ask, status, buttons, done, deps }) {
  for (const b of buttons) b.disabled = true;
  status.textContent = 'Working…';
  const r = await sendPageAct(path, body, ask);
  if (r?.ok) { status.textContent = done; setTimeout(deps.refresh, 900); return; }
  setKids(status, ...(r ? answerProblem(r) : []));
  // Nothing can be answered here, so the way to the right page is the only thing left to tap.
  if (r?.data?.error === 'kept-elsewhere') { buttons[0].closest('.sheet-actions')?.remove(); return; }
  for (const b of buttons) b.disabled = false;
}

function pendingCard(p, deps) {
  const status = el('p', { class: 'action-status', role: 'status' });
  const card = el('div', { class: 'need-card skill-pending', 'data-pending': p.name },
    el('span', { class: 'need-title', text: p.body }),
    p.paraphrases.length ? el('ul', { class: 'skill-paraphrases' }, p.paraphrases.map((t) => el('li', { class: 'need-sub', text: `“${t}”` }))) : null,
    el('span', { class: 'need-sub', text: [p.name, p.createdWords, p.reviewedWords].filter(Boolean).join(' · ') }),
    el('span', { class: 'need-sub skill-pending-why', text: p.reasonWords }),
    p.harmWords ? el('span', { class: 'need-sub skill-harm', text: p.harmWords }) : null);
  const path = (verb) => `/skills/learned/pending/${encodeURIComponent(p.name)}/${verb}`;
  const confirm = el('button', { class: 'btn-primary btn-inline', type: 'button', text: 'Confirm', 'data-confirm': p.name });
  const reject = el('button', { class: 'btn-quiet', type: 'button', text: 'Reject', 'data-reject': p.name });
  const tap = (verb, ask, done) => answer({ path: path(verb), ask, status, buttons: [confirm, reject], done, deps });
  confirm.addEventListener('click', () => tap('confirm',
    { title: 'Switch this skill on?', explain: 'I use it from the next conversation. An agent can never confirm for you.' },
    'Confirmed. I will use it from the next conversation.'));
  reject.addEventListener('click', () => tap('reject',
    { title: 'Reject this skill?', explain: 'It goes back to being a proposal. An agent can never answer for you.' },
    'Rejected. It is a proposal again and I will not use it.'));
  card.append(el('div', { class: 'sheet-actions' }, confirm, reject), status);
  return card;
}

// ── Needs your look (open skill-learning attention items, spec §3.10) ─────
// Read from the attention queue the page already has a route for (no new need
// source: Home counts `needsUser` items through its health source). Each item
// is one plain line with its numbers; the self-heal that ran first is in the
// summary. A failed read shows nothing here — Home says the queue is unreadable.
const SKILL_ATTENTION_CATEGORY = 'skill-learning';

/** The open skill-learning items out of GET /attention: `{ ok, rows }`; a bad answer is `ok: false` with no rows. */
export function buildSkillAttention(res) {
  if (!res || !res.ok) return { ok: false, rows: [] };
  const items = res.data && Array.isArray(res.data.items) ? res.data.items : null;
  if (!items) return { ok: false, rows: [] };
  const rows = [];
  for (const it of items) {
    if (!it || it.category !== SKILL_ATTENTION_CATEGORY) continue;
    const status = typeof it.status === 'string' ? it.status : 'OPEN';
    if (status === 'DONE' || status === 'WONT_DO') continue;
    const m = /^skill-learning:(\d):/.exec(String(it.id || ''));
    rows.push({
      id: String(it.id || ''), item: m ? Number(m[1]) : null,
      title: String(it.title || ''), summary: String(it.summary || ''),
      needsUser: it.needsUser === true, silent: it.silent === true,
      priority: typeof it.priority === 'string' ? it.priority : 'NORMAL',
      machine: typeof it.machineNickname === 'string' ? it.machineNickname : (typeof it.machineId === 'string' ? it.machineId : null),
      at: typeof it.updatedAt === 'string' ? it.updatedAt : (typeof it.createdAt === 'string' ? it.createdAt : null),
    });
  }
  rows.sort((a, b) => Number(b.needsUser) - Number(a.needsUser) || (b.at || '').localeCompare(a.at || ''));
  return { ok: true, rows };
}

function skillAttentionBlock(view) {
  const wrap = el('div', { class: 'skill-attention', id: 'sec-skill-attention' },
    el('h3', { class: 'eyebrow', text: 'Needs your look' }),
    el('ul', { class: 'skill-attention-list' }, view.rows.map((r) => el('li', { class: `skill-attention-item${r.needsUser ? ' needs-user' : ''}`, 'data-attention': r.id },
      el('span', { class: 'need-title', text: r.title }),
      el('span', { class: 'need-sub', text: r.summary }),
      el('span', { class: 'need-sub', text: [r.needsUser ? 'Waiting for you' : 'For your eyes only', r.machine].filter(Boolean).join(' · ') })))));
  return wrap;
}

// ── What I've learned to do ───────────────────────────────────────────────
function skillsBlock(view, deps) {
  const head = el('div', { class: 'list-head' }, el('h2', { class: 'eyebrow', text: 'What I’ve learned to do' }),
    view.ok && view.pendingCount ? el('span', { class: 'list-count', text: String(view.pendingCount) }) : null);
  const wrap = el('section', { class: 'list-section', id: 'sec-skills' }, head);
  if (!view.ok) {
    wrap.append(view.off ? el('p', { class: 'empty-line', text: view.reason }) : cantTell(view.reason));
    return wrap;
  }
  if (view.empty) {
    wrap.append(el('p', { class: 'empty-line', text: view.empty }));
  } else {
    if (view.proposals.length) wrap.append(el('div', { class: 'skill-proposals' }, view.proposals.map((p) => proposalCard(p, deps))));
    if (view.skills.length) wrap.append(el('ul', { class: 'skill-lines' }, view.skills.map((s) => el('li', { class: 'skill-line', 'data-skill': s.name, text: s.text }))));
  }
  if (view.modeWords) wrap.append(note(view.modeWords));
  wrap.append(el('p', { class: 'card-note skill-cost', text: view.costWords }));
  return view.pendingCount ? markNeed(wrap, 'skill-learning-proposals') : wrap;
}

/** De-emphasised, its own small section after the skills: the hold line (re-arm date) when any, and a link-style button while there are skills to retire. */
function retireAllBlock(deps, line, anySkills) {
  const wrap = el('section', { class: 'list-section skill-retire-all-section', id: 'sec-retire-all' });
  if (line) wrap.append(note(line));
  if (anySkills) wrap.append(retireAllControl(deps));
  return wrap;
}

function retireAllControl(deps) {
  const status = el('p', { class: 'action-status', role: 'status' });
  const btn = el('button', { class: 'link-btn skill-retire-all', type: 'button', text: 'Retire every learned skill…', 'data-retire-all': '1' });
  btn.addEventListener('click', async () => {
    const pin = await askPin({ title: 'Retire every learned skill?', explain: 'Each one is archived, never deleted, and I draft nothing new for 14 days — the review date shows here after. This needs your PIN; it goes in this one request and is not kept.', adapter: 'body' });
    if (!pin) return;
    btn.disabled = true; status.textContent = 'Working…';
    const body = { pin: pin.pin }; pin.pin = '';
    const r = await deps.post('/skills/learned/retire-all', body);
    body.pin = '';
    status.textContent = r.ok ? `Retired ${Array.isArray(r.data && r.data.retired) ? r.data.retired.length : 'them'}. I draft nothing new until the review date shown after refresh.` : (r.reason || 'That did not work.');
    if (r.ok) setTimeout(deps.refresh, 900); else btn.disabled = false;
  });
  return el('div', { class: 'skill-retire-all-wrap' }, btn, status);
}

// ── Locked ────────────────────────────────────────────────────────────────
function lockedBlock(view, deps) {
  const head = el('div', { class: 'list-head' }, el('h2', { class: 'eyebrow', text: 'Locked' }), el('span', { class: 'list-count', text: String(view.rows.length) }));
  return el('section', { class: 'list-section', id: 'sec-locked' }, head, el('div', { class: 'skill-locked-list' }, view.rows.map((r) => lockedCard(r, deps))));
}

function lockedCard(r, deps) {
  const status = el('p', { class: 'action-status', role: 'status' });
  const card = el('div', { class: 'need-card skill-locked muted-card', 'data-locked': r.name },
    el('span', { class: 'need-title', text: r.line }),
    el('span', { class: 'need-sub', text: r.conflictWords }),
    el('span', { class: `need-sub skill-locked-where${r.stillRendered ? ' skill-still-rendered' : ''}`, text: r.renderedWords }));
  const unlock = el('button', { class: 'btn-quiet', type: 'button', text: 'Unlock', 'data-unlock': r.name });
  unlock.addEventListener('click', () => answer({ path: `/skills/learned/${encodeURIComponent(r.name)}/unlock`, status, buttons: [unlock], deps,
    ask: { title: 'Unlock this skill?', explain: 'I will render it again and may patch it after corrections.' },
    done: 'Unlocked. I will use it again from the next conversation.' }));
  card.append(el('div', { class: 'sheet-actions' }, unlock), status);
  return card;
}

// ── Retired ───────────────────────────────────────────────────────────────
function retiredBlock(view, deps) {
  const head = el('div', { class: 'list-head' }, el('h2', { class: 'eyebrow', text: 'Retired' }), el('span', { class: 'list-count', text: String(view.rows.length) }));
  return el('section', { class: 'list-section', id: 'sec-retired' }, head, el('div', { class: 'skill-retired-list' }, view.rows.map((r) => retiredCard(r, deps))));
}

function retiredCard(r, deps) {
  const status = el('p', { class: 'action-status', role: 'status' });
  const card = el('div', { class: 'need-card skill-retired muted-card', 'data-retired': r.name },
    el('span', { class: 'need-title', text: `${r.name} — ${r.whyWords}` }),
    r.harmWords ? el('span', { class: 'need-sub skill-harm', text: r.harmWords }) : null,
    r.byWords ? el('span', { class: 'need-sub', text: r.byWords }) : null,
    r.stillActiveWords ? el('span', { class: 'need-sub skill-retire-blocked', text: r.stillActiveWords }) : null,
    el('span', { class: 'need-sub skill-retired-where', text: r.whereWords }));
  if (r.aside) return card; // interrupted: nothing to restore until the next check finishes the retire
  const restore = el('button', { class: 'btn-quiet', type: 'button', text: 'Restore', 'data-restore': r.name });
  restore.addEventListener('click', () => answer({ path: `/skills/learned/${encodeURIComponent(r.name)}/restore`, status, buttons: [restore], deps,
    ask: { title: 'Restore this skill?', explain: 'I check it again and a different reviewer looks at it; then it waits for your OK before I use it.' },
    done: 'Restored. It waits for your OK above before I use it.' }));
  card.append(el('div', { class: 'sheet-actions' }, restore), status);
  return card;
}

function proposalCard(p, deps) {
  const status = el('p', { class: 'action-status', role: 'status' });
  const card = el('div', { class: `need-card skill-proposal${p.pending ? '' : ' muted-card'}`, 'data-proposal': p.name },
    el('span', { class: 'need-title', text: p.description }),
    p.paraphrases.length ? el('ul', { class: 'skill-paraphrases' }, p.paraphrases.map((t) => el('li', { class: 'need-sub', text: `“${t}”` }))) : null,
    el('span', { class: 'need-sub', text: [p.name, p.createdWords].filter(Boolean).join(' · ') }),
    p.dissent ? el('span', { class: 'need-sub skill-dissent', text: p.dissent }) : null,
    p.waiting ? el('span', { class: 'need-sub', text: p.waiting }) : null);
  if (!p.pending) { card.append(el('span', { class: 'need-sub', text: p.decided })); return card; }
  const path = (verdict) => `/skills/learned/proposals/${encodeURIComponent(p.name)}/${verdict}`;
  const agree = el('button', { class: 'btn-primary btn-inline', type: 'button', text: 'Agree', 'data-agree': p.name });
  agree.addEventListener('click', () => answer({ path: path('agree'), status, buttons: [agree, disagree], deps,
    ask: { title: 'Agree with this?', explain: 'An agent can never agree for you.' }, done: 'Agreed. Noted for the next review.' }));
  const reason = el('select', { class: 'reason-select', 'aria-label': 'Why you disagree', 'data-reason': p.name },
    DISAGREE_REASONS.map((o) => el('option', { value: o.value, text: o.label })));
  const disagree = el('button', { class: 'btn-quiet', type: 'button', text: 'Disagree', 'data-disagree': p.name });
  disagree.addEventListener('click', () => answer({ path: path('disagree'), body: { reason: reason.value }, status, buttons: [agree, disagree], deps,
    ask: { title: 'Disagree with this?', explain: `“${reason.options[reason.selectedIndex].textContent}”. An agent can never answer for you.` }, done: 'Noted. I will not draft this one again.' }));
  card.append(el('div', { class: 'sheet-actions' }, agree, el('span', { class: 'disagree-with' }, reason, disagree)), status);
  return card;
}

// ── Two machines disagree ─────────────────────────────────────────────────
function conflictsBlock(conflicts) {
  if (!conflicts.ok) return el('section', { class: 'list-section', id: 'sec-conflicts' }, el('div', { class: 'list-head' }, el('h2', { class: 'eyebrow', text: 'Two machines disagree' })), el('p', { class: 'card-note', text: conflicts.reason }));
  return section({ id: 'conflicts', title: 'Two machines disagree', rows: conflicts.rows, onRow: (r) => sheet({ title: 'Machines disagree' },
    askLink(r.main), story([{ label: 'What happened', text: r.main }, { label: 'When', text: r.sub }, { label: 'What I do meanwhile', text: 'I use both versions as hints. Settling it from here comes later; for now, tell me in chat which one you mean.' }]),
    details({ ...r.record, versions: r.record.versions }, ['conflictId', 'recordKey', 'versions', 'firstSeenAt', 'lastSeenAt', 'recurrenceCount', 'forcedResolution'])) });
}

// ── Corrections: still watching + earlier ─────────────────────────────────
function correctionsBlocks(corrections, deps) {
  if (!corrections.ok) {
    const head = el('div', { class: 'list-head' }, el('h2', { class: 'eyebrow', text: 'Things I’m still watching' }));
    return [el('section', { class: 'list-section', id: 'sec-watching' }, head, corrections.off ? el('p', { class: 'empty-line', text: corrections.reason }) : cantTell(corrections.reason))];
  }
  const out = [];
  out.push(section({ id: 'watching', title: 'Things I’m still watching', rows: corrections.watching, empty: 'Nothing being watched. When you correct me, I note it here until I see it again on other days.', onRow: (r) => openCorrection(r) }));
  const earlier = section({ id: 'earlier', title: 'Earlier corrections', rows: corrections.earlier, collapsed: true, empty: 'No earlier corrections.', onRow: (r) => openCorrection(r) });
  const body = earlier.querySelector('.list-rows');
  if (corrections.countWords) body.append(note(corrections.countWords));
  if (corrections.moreFailed) body.append(note(corrections.moreFailed));
  if (corrections.nextBefore) {
    const status = el('p', { class: 'action-status', role: 'status' });
    const older = el('button', { class: 'link-btn', type: 'button', text: 'Show older corrections', 'data-older': '1' });
    older.addEventListener('click', async () => {
      older.disabled = true; status.textContent = 'Loading…';
      // A new answer takes the place of a failed one, which would hide every page after it.
      olderPages = [...olderPages.filter((p) => p && p.ok), await deps.get(correctionsUrl(corrections.nextBefore, PAGE))];
      deps.refresh();
    });
    body.append(older, status);
  }
  out.push(earlier);
  return out;
}

/** One correction with the page's sign-in. Never saved on the device. */
async function readOwnWords(id, proof) {
  try {
    const r = await fetch(`/corrections/${encodeURIComponent(id)}`, { cache: 'no-store', signal: AbortSignal.timeout(20000),
      headers: { Authorization: `Bearer ${localStorage.getItem('instar_token') || ''}`, ...proof } });
    return r.ok ? { ok: true, data: await r.json() } : { ok: false, reason: `the server answered ${r.status}` };
  } catch { return { ok: false, reason: 'the server could not be reached' }; } // @silent-fallback-ok: said in the sheet in these words
}

/** "Your words" in the sheet of a correction: read on the tap, for the signed-in owner only. */
async function showOwnWords(r, box, justSignedIn) {
  const head = el('h3', { class: 'eyebrow', text: 'Your words' });
  const proof = cardProofHeaders();
  if (proof) {
    setKids(box, head, note('Loading…'));
    const words = buildOwnWords(await readOwnWords(r.id, proof));
    if (!box.isConnected) return;
    // Right after a sign-in the missing words are the answer; before that, the sign-in may simply have ended.
    if (!words.unproven || justSignedIn) {
      setKids(box, head, words.line ? note(words.line) : words.quotes.map((q) => el('figure', { class: 'own-words-item' },
        q.text ? el('blockquote', { class: 'own-words-quote', text: q.text }) : note('Not available'), el('figcaption', { class: 'need-sub', text: q.when }))));
      return;
    }
  }
  const show = el('button', { class: 'btn-quiet', type: 'button', text: 'Show my words', 'data-own-words': r.id });
  show.addEventListener('click', async () => {
    show.disabled = true;
    if (proof) forgetCardProof();
    const at = location.hash, here = () => location.hash === at;
    const signedIn = (await signInWithPhone()) || (box.isConnected && await askPin({ title: 'Show your words?', explain: `They come from your message history and are only for you. ${PAGE_SIGNED_IN_WORDS}`, adapter: 'session', isCurrent: here }));
    if (signedIn && here()) openCorrection(r, true);
  });
  setKids(box, head, show);
}

function openCorrection(r, justSignedIn = false) {
  const c = r.record;
  const words = el('section', { class: 'own-words', 'aria-live': 'polite' });
  sheet({ title: 'A correction I noted' },
    story([
      { label: 'What I noticed', text: r.main },
      { label: 'Kind', text: kindWords(c.kind) },
      { label: 'Where it stands', text: correctionStatusWords(c) },
      { label: 'First noticed', text: c.detectedAt ? new Date(c.detectedAt).toLocaleString() : 'unknown' },
    ]),
    words,
    note('I only keep a preference after a correction shows up on different days, so a one-off never hardens.'),
    details(c, CORRECTION_KEYS));
  void showOwnWords(r, words, justSignedIn);
}

/** Test seam: forget the remembered pages between tests. */
export function _resetLearnedState() { lastGood = null; olderPages = []; }
