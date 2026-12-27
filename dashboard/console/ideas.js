// Ecosystem ideas page (docs/specs/ecosystem-idea-pipeline.md §9). Advice only: it builds nothing.
// Every value is written with textContent via el(). Decisions go through the server's plan and commit; the server says when one needs the PIN.

import { el, pageHead, cantTell, note, setKids } from './ui.js';
import { sendPageAct } from './owner-send.js';
import { BANDS, ideasInBand, headline, funnelLine, admissionLine, classWords, projectLine, planRequest } from './ideas-model.js';

let probeResult = null;

function bearer() { try { return localStorage.getItem('instar_token') || ''; } catch { return ''; } }

async function send(path, body) {
  const headers = { Authorization: `Bearer ${bearer()}`, 'Content-Type': 'application/json', 'X-Instar-Request': '1' };
  try {
    const r = await fetch(path, { method: 'POST', headers, body: JSON.stringify(body) });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  } catch { return { status: 0, data: {} }; }
}

/** The server plans it; an everyday answer goes through on the page's sign-in, anything that allows more shows the server's own wording with the PIN. */
async function decide(request, status, refresh, card) {
  if (!card || card.hasAttribute('data-interaction-open')) return; // one answer at a time
  // Held while it runs: no second tap, and no refresh draws over it (ui.js refreshHeld).
  const buttons = [...card.querySelectorAll('button')];
  card.setAttribute('data-interaction-open', '');
  for (const b of buttons) b.disabled = true;
  try { return await answer(request, status, refresh); } finally {
    card.removeAttribute('data-interaction-open');
    if (!card.hasAttribute('data-answered')) for (const b of buttons) b.disabled = false;
  }
}
const ANSWERED = { decline: 'Declined.', later: 'Put aside for later.' };
async function answer(request, status, refresh) {
  status.textContent = 'Working…';
  const planned = await send('/ecosystem-ideas/plan', request);
  if (planned.status !== 200) { status.textContent = planned.data.detail || planned.data.error || 'That could not be prepared.'; return; }
  const here = () => status.isConnected;
  if (!here()) return; // he went on to something else while it was being prepared
  const done = await sendPageAct('/ecosystem-ideas/commit', { planId: planned.data.planId, nonce: planned.data.nonce },
    { title: 'Confirm', explain: planned.data.renderedText, stillWanted: here, isCurrent: here });
  if (!done) { status.textContent = ''; return; }
  status.textContent = done.ok ? ANSWERED[request.action] || 'Done.' : (done.data.error || 'That did not go through.');
  if (done.status === 200) status.closest('.need-card')?.setAttribute('data-answered', '');
  if (done.status === 200) setTimeout(() => { if (status.isConnected) refresh(); }, 600);
}

function ideaCard(idea, refresh) {
  const status = el('p', { class: 'need-sub', role: 'status' });
  const button = (label, action, extra) => {
    const b = el('button', { class: `${action === 'start-spec' && (idea.band === 'now' || idea.band === 'plan') ? 'btn-primary' : 'btn-quiet'} btn-inline`, type: 'button', text: label });
    b.addEventListener('click', () => decide(planRequest(action, idea, extra), status, refresh, b.closest('.need-card')));
    return b;
  };
  const actions = idea.band === 'stopped' && idea.declined ? [] : [button('Start a spec', 'start-spec'), button('Decline', 'decline'), button('Later', 'later')];
  return el('div', { class: idea.band === 'now' || idea.band === 'plan' ? 'need-card' : 'need-card muted-card' },
    el('span', { class: 'need-title', text: idea.claim }),
    el('p', { class: 'need-sub', text: `From ${idea.project}. ${idea.bandReason}.` }),
    el('p', { class: 'need-sub', text: classWords(idea.effectClass) }),
    idea.goal ? el('p', { class: 'need-sub', text: `A model's reading, not a measurement. Cost of not adopting: ${idea.goal.costOfNotAdopting}` }) : null,
    el('div', { class: 'confirm-row' }, actions),
    status);
}

export async function renderIdeas(main, api) {
  const refresh = () => renderIdeas(main, api);
  const r = await api.get('/ecosystem-ideas?scope=pool', 12_000);
  if (!r.ok) {
    setKids(main, r.reason === 'switched off on this agent'
      ? el('section', {}, el('div', { class: 'eyebrow', text: 'Ideas' }), el('h1', { text: 'The idea review is not switched on for this agent.' }))
      : cantTell(r.reason));
    return;
  }
  const s = r.data;
  const parts = [
    pageHead({ eyebrow: 'Ideas', headline: headline(s), sub: 'A weekly look at similar projects. Advice only: nothing here changes any agent.' }),
    el('p', { text: funnelLine(s.funnel) }),
    el('p', { class: 'need-sub', text: admissionLine(s.admission) }),
  ];
  for (const band of BANDS) {
    const ideas = ideasInBand(s.ideas, band.id);
    if (!ideas.length) continue;
    const title = `${band.label} (${ideas.length})`;
    const cards = el('div', { class: 'detail-card-grid' }, ideas.map((i) => ideaCard(i, refresh)));
    if (band.id === 'unranked') {
      parts.push(el('details', { class: 'ideas-unranked', ontoggle: (event) => {
        const group = event.currentTarget;
        group.toggleAttribute('data-interaction-open', group.open);
      } }, el('summary', { text: title }), el('p', { class: 'need-sub', text: band.note }), cards));
    } else {
      parts.push(el('h2', { class: 'eyebrow section-label', text: title }), el('p', { class: 'need-sub', text: band.note }), cards);
    }
  }
  parts.push(el('h2', { class: 'eyebrow section-label', text: 'Projects we review' }));
  const projectCards = el('div', { class: 'detail-card-grid' });
  parts.push(projectCards);
  for (const w of s.watchlist) {
    const status = el('p', { class: 'need-sub', role: 'status' });
    const row = [el('span', { class: 'need-title', text: w.repo }), el('p', { class: 'need-sub', text: projectLine(w) })];
    if (w.stalled) {
      const retry = el('button', { class: 'btn-quiet btn-inline', type: 'button', text: 'Try again' });
      retry.addEventListener('click', async () => { const d = await send('/ecosystem-ideas/projects/retry', { repo: w.repo }); status.textContent = d.status === 200 ? 'It will try at the next round.' : 'That did not go through.'; });
      row.push(retry);
    }
    projectCards.append(el('div', { class: 'need-card muted-card' }, row, status));
  }
  for (const p of s.proposals) {
    const status = el('p', { class: 'need-sub', role: 'status' });
    const add = el('button', { class: 'btn-primary btn-inline', type: 'button', text: 'Add to the list' });
    add.addEventListener('click', () => decide({ action: 'watchlist-add', repo: p.repo, reason: p.reason }, status, refresh, add.closest('.need-card')));
    projectCards.append(el('div', { class: 'need-card' }, el('span', { class: 'need-title', text: `Suggested: ${p.repo}` }), el('p', { class: 'need-sub', text: p.reason }), add, status));
  }
  if (s.lastTickError) parts.push(note(`The last round had a problem: ${s.lastTickError}`));
  setKids(main, el('div', { class: 'ideas-page' }, parts));
}

export function ideasTile(get) {
  const a = el('a', { class: 'tile', href: '#/work/ideas' },
    el('span', { class: 't-icon', icon: 'layers' }),
    el('span', {}, el('span', { class: 't-name', text: 'Ideas from other projects' }),
      el('span', { class: 't-desc', text: 'What a weekly look at similar projects found, ranked.' })));
  const host = el('div', { class: 'tiles', hidden: true }, a);
  if (!probeResult) probeResult = get('/ecosystem-ideas').then((r) => r.ok).catch(() => false);
  probeResult.then((ok) => { host.hidden = !ok; });
  return host;
}
