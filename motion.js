// How Fern responds to touch. Everything here only moves or scales things: a paused animation must never hide content.
const still = matchMedia('(prefers-reduced-motion:reduce)');
const SPRING = 'cubic-bezier(.34,1.5,.5,1)', GLIDE = 'cubic-bezier(.32,.72,0,1)';
const go = (el, frames, o) => { if (el?.animate && !still.matches) return el.animate(frames, o); };

/** Buttons sink under the finger and spring back. Held for a moment so that a quick tap still shows. */
export function presses() {
  let el, at = 0, x = 0, y = 0;
  const up = () => { const e = el; el = null; if (e) setTimeout(() => e.classList.remove('press'), Math.max(0, 110 - (Date.now() - at))); };
  addEventListener('pointerdown', e => { up(); el = e.target.closest?.('button:not(:disabled),a.btn,summary'); if (!el) return; at = Date.now(); x = e.clientX; y = e.clientY; el.classList.add('press'); }, { passive: true });
  addEventListener('pointermove', e => { if (el && Math.hypot(e.clientX - x, e.clientY - y) > 10) up(); }, { passive: true });
  addEventListener('pointerup', up, { passive: true }); addEventListener('pointercancel', up, { passive: true });
}
/** A short tap you can feel, on phones that allow it. iPhone gives this to its own switches only. */
export const buzz = () => { try { navigator.vibrate?.(8); } catch { /* not allowed */ } };
export const pop = el => go(el, [{ transform: 'scale(.72)' }, { transform: 'none' }], { duration: 420, easing: SPRING });
export const slide = (el, by) => go(el, [{ transform: `translateX(${by > 0 ? 28 : -28}px)` }, { transform: 'none' }], { duration: 420, easing: GLIDE });
/** Moves the highlight behind the current tab. */
export function glide(nav) {
  const on = nav.querySelector('[aria-current]'), pill = nav.querySelector('i'); if (!on || !pill || !on.offsetWidth) return;
  pill.style.width = `${on.offsetWidth}px`; pill.style.transform = `translateX(${on.offsetLeft}px)`; if (!pill.classList.contains('set')) requestAnimationFrame(() => pill.classList.add('set'));
}
/** Leaves a picture of the sheet behind that slides away, so the real one can close at once. */
export function leave(sheet) {
  if (still.matches || !sheet.open || !sheet.animate) return;
  const r = sheet.getBoundingClientRect(), g = document.createElement('div'), top = sheet.scrollTop; g.className = 'ghost'; g.inert = true; g.setAttribute('aria-hidden', 'true');
  for (const n of sheet.children) g.append(n.cloneNode(true));
  g.querySelectorAll('form').forEach(f => { const d = document.createElement('div'); d.append(...f.childNodes); f.replaceWith(d); });
  g.querySelectorAll('[id],[data-act],[name]').forEach(n => ['id', 'data-act', 'name'].forEach(k => n.removeAttribute(k)));
  Object.assign(g.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  document.body.append(g); g.scrollTop = top;
  g.animate([{ transform: 'none' }, { transform: `translateY(${innerHeight - r.top + 20}px)` }], { duration: 300, easing: GLIDE, fill: 'forwards' }); setTimeout(() => g.remove(), 290);
}
/** Pull the top of a sheet down to close it. */
export function pull(sheet, close) {
  let y = 0, d = 0, t = 0, id = null, on = false;
  sheet.addEventListener('pointerdown', e => { if (e.target.closest('.shh') && (e.pointerType !== 'mouse' || e.button === 0)) { id = e.pointerId; y = e.clientY; t = Date.now(); d = 0; on = false; } });
  sheet.addEventListener('pointermove', e => { if (e.pointerId !== id) return; d = e.clientY - y; if (!on && d > 8) { on = true; sheet.setPointerCapture(id); } if (on) sheet.style.transform = `translateY(${d > 0 ? d : d / 6}px)`; });
  const end = e => {
    if (e.pointerId !== id) return; id = null; if (!on) return; on = false;
    if (e.type === 'pointerup' && (d > 120 || d > 30 && d / (Date.now() - t) > .5)) { close(); sheet.style.transform = ''; return; }
    sheet.style.transform = ''; go(sheet, [{ transform: `translateY(${Math.max(0, d)}px)` }, { transform: 'none' }], { duration: 380, easing: GLIDE });
  };
  sheet.addEventListener('pointerup', end); sheet.addEventListener('pointercancel', end);
}
