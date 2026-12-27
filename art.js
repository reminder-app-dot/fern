// Original drawings for Fern. Colours come from classes in style.css so they follow light and dark.
const svg = (box, body, cls = '') => `<svg class="art ${cls}" viewBox="0 0 ${box}" aria-hidden="true">${body}</svg>`;
const petals = (n, r, len, w, cls) => Array.from({ length: n }, (_, i) => `<ellipse class="${cls}" cx="0" cy="${-r}" rx="${w}" ry="${len}" transform="rotate(${i * 360 / n})"/>`).join('');
const frond = (n, h) => { let s = `<path class="as" d="M0 0C-4 ${-h * .4} 2 ${-h * .7} 10 ${-h}"/>`; for (let i = 1; i <= n; i++) { const t = i / (n + 1), y = -h * t, x = -3 + 13 * t * t, l = 15 * (1 - t * .72); s += `<ellipse class="ag" cx="${x - l * .62}" cy="${y}" rx="${l * .62}" ry="${2.2 + l * .12}" transform="rotate(22 ${x} ${y})"/><ellipse class="ag" cx="${x + l * .62}" cy="${y}" rx="${l * .62}" ry="${2.2 + l * .12}" transform="rotate(-22 ${x} ${y})"/>`; } return s; };
const A = {
  // Cycle stages, shown inside the ring
  period: () => svg('40 40', '<path class="ap" d="M20 5C27 15 31 20 31 26a11 11 0 0 1-22 0C9 20 13 15 20 5Z"/><path class="al" d="M14.5 26a5.5 5.5 0 0 0 5 5.5"/>'),
  bud: () => svg('40 40', '<path class="as" d="M20 38V21"/><ellipse class="ag" cx="14" cy="29" rx="6" ry="3" transform="rotate(28 14 29)"/><path class="ap" d="M20 4c7 6 8 13 0 19-8-6-7-13 0-19Z"/><path class="ab" d="M20 9c3 5 3 9 0 14-3-5-3-9 0-14Z"/>'),
  bloom: () => svg('40 40', `<g transform="translate(20 20)">${petals(8, 10, 8, 4.4, 'ab')}${petals(6, 6, 5.5, 3.6, 'ap')}<circle class="ay" r="4"/></g>`),
  leaf: () => svg('40 40', '<g transform="translate(16 38)">' + frond(5, 33) + '</g>'),
  // Cards
  feel: () => svg('60 44', '<circle class="ab" cx="30" cy="22" r="18"/><circle class="ai" cx="24" cy="19" r="1.8"/><circle class="ai" cx="36" cy="19" r="1.8"/><path class="aj" d="M23 27c4 5 10 5 14 0"/>'),
  pattern: () => svg('60 44', '<path class="aj" d="M4 30c7-22 13-22 18-6s11 16 16 0 11-14 18 2"/><circle class="ap" cx="13" cy="14" r="4"/><circle class="ap" cx="47" cy="17" r="4"/>'),
  heat: () => svg('60 44', '<rect class="ap" x="14" y="18" width="32" height="22" rx="8"/><rect class="ab" x="24" y="12" width="12" height="8" rx="2"/><path class="aj" d="M22 8c-3-3 3-4 0-7M30 8c-3-3 3-4 0-7M38 8c-3-3 3-4 0-7"/>'),
  calendar: () => svg('60 44', '<rect class="ab" x="12" y="6" width="36" height="34" rx="7"/><path class="ap" d="M12 13a7 7 0 0 1 7-7h22a7 7 0 0 1 7 7v3H12Z"/><circle class="ag" cx="22" cy="25" r="3"/><circle class="ag" cx="31" cy="25" r="3"/><circle class="ap" cx="40" cy="33" r="3"/>'),
  book: () => svg('60 44', '<path class="ab" d="M30 12C22 6 12 7 6 9v27c8-2 17-2 24 3Z"/><path class="ap" d="M30 12c8-6 18-5 24-3v27c-8-2-17-2-24 3Z"/><path class="aj" d="M13 17c4-1 8 0 11 1M13 24c4-1 8 0 11 1"/>'),
  care: () => svg('60 44', '<path class="ap" d="M30 40C10 27 8 17 14 11c5-5 12-3 16 4 4-7 11-9 16-4 6 6 4 16-16 29Z"/><path class="ak" d="M30 17v12M24 23h12"/>'),
  garden: () => svg('300 120', `<ellipse class="ah" cx="150" cy="116" rx="140" ry="12"/><g transform="translate(70 114)"><g class="sway">${frond(7, 74)}</g></g><g transform="translate(150 114)"><g class="sway b">${frond(8, 100)}</g></g><g transform="translate(222 114)"><g class="sway">${frond(6, 62)}</g></g><g transform="translate(108 84)">${petals(8, 9, 7, 4, 'ab')}${petals(6, 5, 5, 3, 'ap')}<circle class="ay" r="3.4"/></g><g transform="translate(193 92)">${petals(7, 7, 6, 3.4, 'ap')}<circle class="ay" r="3"/></g>`, 'wide')
};
export const art = n => A[n] ? A[n]() : '';
/** A simple picture that grows with the weeks. Not to scale. */
export function baby(week) {
  const k = Math.min(1, .42 + .58 * Math.max(0, week - 8) / 32);
  const early = '<g class="sway"><path class="as" d="M80 104V72"/><ellipse class="ag" cx="68" cy="74" rx="13" ry="6" transform="rotate(24 68 74)"/><ellipse class="ag" cx="92" cy="70" rx="13" ry="6" transform="rotate(-24 92 70)"/></g><ellipse class="ap" cx="80" cy="106" rx="11" ry="8"/>';
  const body = `<g class="float"><g transform="translate(82 82) scale(${k.toFixed(2)})"><path class="aj" d="M-4 14C-26 22 -50 26 -40 44S-10 52 -14 60"/><path class="body" d="M-2 -6C30 -14 42 22 12 32"/><path class="limb" d="M10 34L-15 20L-13 40"/><circle class="as3" cx="-14" cy="-28" r="23"/><path class="limb arm" d="M2 -2L-10 10L-22 2"/><path class="line" d="M-32 -26c2.5 2.5 6 2.5 8 0M-6 -30c5 -3 7 5 1 6"/><circle class="ac" cx="-29" cy="-18" r="3.4"/></g></g>`;
  return svg('160 160', `<circle class="ah" cx="80" cy="80" r="76"/><circle class="ab" cx="80" cy="80" r="64"/>${week < 9 ? early : body}`, 'baby');
}
