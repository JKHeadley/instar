import { el, sheet } from './ui.js';

// Keep the controls on the existing sheet so Escape, focus return and tab order stay shared.
export function pictureSheet(title, box) {
  const stage = el('div', { class: 'chat-picture-stage', tabindex: '0', role: 'group',
    'aria-label': 'Picture. Use plus and minus to zoom, arrow keys to move and zero to fit.' }, box);
  const control = (label, text, onclick) => el('button', { class: 'btn-quiet', type: 'button', 'aria-label': label, text, onclick });
  const less = control('Zoom out', '−', () => zoom(scale / 1.5));
  const fit = control('Fit picture', 'Fit', () => zoom(1));
  const more = control('Zoom in', '+', () => zoom(scale * 1.5));
  const amount = el('output', { 'aria-label': 'Zoom' });
  const panel = sheet({ title }, stage, el('div', { class: 'chat-picture-tools' }, less, amount, more, fit));
  panel.classList.add('chat-picture-sheet');

  let scale = 1;
  const points = new Map();
  // A fitted portrait has empty space at the sides. Do not let a drag lose the picture there.
  function pan(left, top) {
    const image = box.querySelector('img');
    const w = stage.clientWidth, h = stage.clientHeight;
    const ratio = image?.naturalWidth && image.naturalHeight ? image.naturalWidth / image.naturalHeight : 1;
    const limit = (value, size, fitted) => {
      const center = size * (scale - 1) / 2;
      const range = Math.max(0, (fitted * scale - size) / 2);
      return Math.min(center + range, Math.max(center - range, value));
    };
    stage.scrollLeft = limit(left, w, Math.min(w, h * ratio));
    stage.scrollTop = limit(top, h, Math.min(h, w / ratio));
  }
  function zoom(next, x = stage.clientWidth / 2, y = stage.clientHeight / 2) {
    // The loading and Retry button must stay inside the clipped stage.
    if (next !== 1 && !box.querySelector('img')) return;
    const previous = scale;
    scale = Math.min(5, Math.max(1, next));
    const left = (stage.scrollLeft + x) * scale / previous - x;
    const top = (stage.scrollTop + y) * scale / previous - y;
    box.style.width = box.style.height = scale * 100 + '%';
    pan(left, top);
    amount.textContent = Math.round(scale * 100) + '%';
    if ((scale === 1 && document.activeElement === less) || (scale === 5 && document.activeElement === more)) {
      stage.focus({ preventScroll: true });
    }
    less.disabled = scale === 1;
    more.disabled = scale === 5;
  }
  zoom(1);
  panel.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    switch (e.key) {
      case '+': case '=': zoom(scale * 1.5); break;
      case '-': zoom(scale / 1.5); break;
      case '0': zoom(1); break;
      case 'ArrowLeft': pan(stage.scrollLeft - 48, stage.scrollTop); break;
      case 'ArrowRight': pan(stage.scrollLeft + 48, stage.scrollTop); break;
      case 'ArrowUp': pan(stage.scrollLeft, stage.scrollTop - 48); break;
      case 'ArrowDown': pan(stage.scrollLeft, stage.scrollTop + 48); break;
      default: return;
    }
    e.preventDefault();
  });
  stage.addEventListener('wheel', e => {
    if (e.metaKey || !e.deltaY) return;
    e.preventDefault();
    const rect = stage.getBoundingClientRect();
    const factor = e.ctrlKey ? Math.exp(-e.deltaY / 100) : (e.deltaY < 0 ? 1.2 : 1 / 1.2);
    zoom(scale * factor, e.clientX - rect.left, e.clientY - rect.top);
  }, { passive: false });
  stage.addEventListener('pointerdown', e => {
    if (e.button !== 0 || points.size >= 2 || e.target.closest('button')) return;
    stage.setPointerCapture(e.pointerId);
    points.set(e.pointerId, e);
  });
  stage.addEventListener('lostpointercapture', e => points.delete(e.pointerId));
  stage.addEventListener('pointermove', e => {
    const prev = points.get(e.pointerId);
    if (!prev) return;
    points.set(e.pointerId, e);
    if (points.size === 1) {
      pan(stage.scrollLeft + prev.clientX - e.clientX, stage.scrollTop + prev.clientY - e.clientY);
      return;
    }
    const other = [...points.values()].find(p => p.pointerId !== e.pointerId);
    const distance = p => Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY);
    const rect = stage.getBoundingClientRect();
    if (distance(prev)) zoom(scale * distance(e) / distance(prev),
      (e.clientX + other.clientX) / 2 - rect.left, (e.clientY + other.clientY) / 2 - rect.top);
  });
}
