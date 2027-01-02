// These actions only build a reference to the card. The current web card stays open.
import { el } from './ui.js';

export function checkedCardAppLink(data, cardId) {
  if (!/^wc_[0-9a-f]{16}$/.test(cardId) || typeof data?.url !== 'string') return null;
  const match = /^https:\/\/instar\.sh\/a#v=1&i=([0-9a-f]{64})&t=card&r=(wc_[0-9a-f]{16})$/.exec(data.url);
  if (!match || match[2] !== cardId) return null;
  // Rebuild from checked fields; never navigate to an arbitrary response URL.
  return `https://instar.sh/a#v=1&i=${match[1]}&t=card&r=${cardId}`;
}

export function checkedNeedAppLink(data, linkRef) {
  if (typeof linkRef !== 'string' || typeof data?.url !== 'string') return null;
  const match = /^https:\/\/instar\.sh\/a#v=1&i=([0-9a-f]{64})&t=needs&r=([0-9a-f]{32})$/.exec(data.url);
  if (!match || match[2] !== linkRef) return null;
  return 'https://instar.sh/a#v=1&i=' + match[1] + '&t=needs&r=' + match[2];
}

export function cardAppLinkControl(cardId, send) {
  const status = el('p', { class: 'need-sub', role: 'status' });
  const box = el('div', { class: 'work-app-link' });
  const button = el('button', { type: 'button', class: 'chip', text: 'Open in Instar', onclick: async () => {
    button.disabled = true;
    status.textContent = 'Getting the app link…';
    let result;
    try { result = await send('/agent-links', { target: 'card', ref: cardId }); } catch { result = null; }
    const url = result?.status === 200 ? checkedCardAppLink(result.data, cardId) : null;
    if (!url) {
      status.textContent = 'The app link is unavailable. You can keep reading this card here.';
      button.disabled = false;
      return;
    }
    button.replaceWith(el('a', { class: 'chip', href: url, rel: 'noopener', text: 'Continue in Instar' }));
    status.textContent = 'Open this card in the app, or keep reading it here. You need your own pairing with this agent.';
  } });
  box.append(button, status);
  return box;
}

/** The web address of one exact card. The page takes the card out of its own address once it is open, so it is built here. */
export function cardWebLink(cardId, origin) {
  if (!/^wc_[0-9a-f]{16}$/.test(cardId) || !/^https?:\/\//.test(String(origin))) return null;
  return `${origin}/dashboard/console/#/work/board?card=${cardId}`;
}

export function cardCopyLinkControl(cardId) {
  const link = cardWebLink(cardId, location.origin);
  if (!link) return null;
  const status = el('p', { class: 'need-sub', role: 'status' });
  // Shown only when the browser refuses to copy (it does on a plain http address), so the link can still be taken by hand.
  const byHand = el('input', { class: 'reason-input', type: 'text', readonly: true, hidden: true, value: link, 'aria-label': 'Link to this card' });
  const button = el('button', { type: 'button', class: 'chip', text: 'Copy link', 'data-copy-link': '1', onclick: async () => {
    try {
      await window.navigator.clipboard.writeText(link);
      byHand.hidden = true;
      status.textContent = 'Copied. The link opens this card; whoever opens it needs access to this dashboard.';
    } catch {
      byHand.hidden = false;
      byHand.select();
      status.textContent = 'Copying is blocked here. Select the link above and copy it by hand.';
    }
  } });
  return el('div', { class: 'work-copy-link' }, button, byHand, status);
}
