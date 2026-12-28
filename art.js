// Original drawings for Fern. Colours come from classes in style.css so they follow light and dark.
const svg = (box, body, cls = '') => `<svg class="art ${cls}" viewBox="0 0 ${box}" aria-hidden="true">${body}</svg>`;
const petals = (n, r, len, w, cls) => Array.from({ length: n }, (_, i) => `<ellipse class="${cls}" cx="0" cy="${-r}" rx="${w}" ry="${len}" transform="rotate(${i * 360 / n})"/>`).join('');
const frond = (n, h) => { let s = `<path class="as" d="M0 0C-4 ${-h * .4} 2 ${-h * .7} 10 ${-h}"/>`; for (let i = 1; i <= n; i++) { const t = i / (n + 1), y = -h * t, x = -3 + 13 * t * t, l = 15 * (1 - t * .72); s += `<ellipse class="ag" cx="${x - l * .62}" cy="${y}" rx="${l * .62}" ry="${2.2 + l * .12}" transform="rotate(22 ${x} ${y})"/><ellipse class="ag" cx="${x + l * .62}" cy="${y}" rx="${l * .62}" ry="${2.2 + l * .12}" transform="rotate(-22 ${x} ${y})"/>`; } return s; };
/** One icon family. `t` is the soft layer, the rest is line. */
const I = {
  today: '<circle class="t" cx="14" cy="9.7" r="4.9"/><path d="M10 21.5C7.3 17.8 5.5 14.3 5.5 9.7a6.7 6.7 0 0 1 13.4 0 4.9 4.9 0 0 1-9.8 0 2.9 2.9 0 0 1 5.8 0M9.3 20.4c.5-2.4 2.5-3.7 5.5-3.5-.5 2.5-2.5 3.7-5.5 3.5Z"/>',
  calendar: '<path class="t" d="M12 10.3c1.9 2.2 2.9 3.5 2.9 4.9a2.9 2.9 0 0 1-5.8 0c0-1.4 1-2.7 2.9-4.9Z"/><path d="M8 5H7a3.5 3.5 0 0 0-3.5 3.5V17A3.5 3.5 0 0 0 7 20.5h10a3.5 3.5 0 0 0 3.5-3.5V8.5A3.5 3.5 0 0 0 17 5h-1M8 3v4M16 3v4M11 5h2M12 10.3c1.9 2.2 2.9 3.5 2.9 4.9a2.9 2.9 0 0 1-5.8 0c0-1.4 1-2.7 2.9-4.9Z"/>',
  insights: '<path class="t" d="M3 13.5c2.5 0 3-6 5.7-6s3.3 8.5 6.2 8.5c2.3 0 2.8-3.8 3.6-6.5V20H3Z"/><path d="M3 13.5c2.5 0 3-6 5.7-6s3.3 8.5 6.2 8.5c2.3 0 2.8-3.8 3.6-6.5M3 20.5h18"/><circle class="o" cx="19.2" cy="6.8" r="2.2"/>',
  partner: '<path class="t" d="M12 20.5C5.4 18.3 2.6 13 3.6 5.5c5.9.9 9 5.8 8.4 15Z"/><path d="M12 20.5C5.4 18.3 2.6 13 3.6 5.5c5.9.9 9 5.8 8.4 15ZM12 20.5c6.6-2.2 9.4-7.5 8.4-15-3.6.6-6.2 2.6-7.5 5.7M12 20.5c-.7-3.4-2.1-6.3-4.5-9M14.3 15.2c.6-1.3 1.3-2.5 2.2-3.7"/>',
  settings: '<path class="t" d="M9.05 4.89A3.15 3.15 0 0 1 14.95 4.89A3.15 3.15 0 0 1 19.11 9.05A3.15 3.15 0 0 1 19.11 14.95A3.15 3.15 0 0 1 14.95 19.11A3.15 3.15 0 0 1 9.05 19.11A3.15 3.15 0 0 1 4.89 14.95A3.15 3.15 0 0 1 4.89 9.05A3.15 3.15 0 0 1 9.05 4.89Z"/><path d="M9.05 4.89A3.15 3.15 0 0 1 14.95 4.89A3.15 3.15 0 0 1 19.11 9.05A3.15 3.15 0 0 1 19.11 14.95A3.15 3.15 0 0 1 14.95 19.11A3.15 3.15 0 0 1 9.05 19.11A3.15 3.15 0 0 1 4.89 14.95A3.15 3.15 0 0 1 4.89 9.05A3.15 3.15 0 0 1 9.05 4.89Z"/><circle class="o" cx="12" cy="12" r="2.7"/>',
  feel: '<path class="t" d="M4 11.5a8 7.5 0 1 1 4.6 6.8L4.5 20l1-3.6A7.3 7.3 0 0 1 4 11.5Z"/><path d="M4 11.5a8 7.5 0 1 1 4.6 6.8L4.5 20l1-3.6A7.3 7.3 0 0 1 4 11.5ZM12 14.9c-2.2-1.4-3.2-2.6-3.2-3.9a1.7 1.7 0 0 1 3.2-.8 1.7 1.7 0 0 1 3.2.8c0 1.3-1 2.5-3.2 3.9Z"/>',
  heat: '<path class="t" d="M9 8.5h6c2.2 1 3 2.6 3 5V18a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3v-4.5c0-2.4.8-4 3-5Z"/><path d="M9 8.5h6c2.2 1 3 2.6 3 5V18a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3v-4.5c0-2.4.8-4 3-5ZM9.8 8.5 9.2 5h5.6l-.6 3.5M10.5 5V3h3v2M9.5 13.5c.8-.8 1.7-.8 2.5 0s1.7.8 2.5 0M9.5 17c.8-.8 1.7-.8 2.5 0s1.7.8 2.5 0"/>',
  book: '<path class="t" d="M12 6.5C9.6 4.8 6.6 4.3 3 4.8v13.4c3.6-.5 6.6 0 9 1.8Z"/><path d="M12 6.5C9.6 4.8 6.6 4.3 3 4.8v13.4c3.6-.5 6.6 0 9 1.8 2.4-1.8 5.4-2.3 9-1.8V4.8c-3.6-.5-6.6 0-9 1.7ZM12 6.5V20M6 9c1.2 0 2.2.2 3.2.7M6 12.5c1.2 0 2.2.2 3.2.7M18 9c-1.2 0-2.2.2-3.2.7"/>',
  care: '<path class="t" d="M4.5 4v5a4.5 4.5 0 0 0 9 0V4Z"/><path d="M6.5 3.5h-2V9a4.5 4.5 0 0 0 9 0V3.5h-2M9 13.5V16a4.8 4.8 0 0 0 9.6 0v-2.2"/><circle class="o" cx="18.6" cy="11.5" r="2.3"/>',
  drop: '<path class="t" d="M12 3c4 5 6.5 8.2 6.5 11.7a6.5 6.5 0 0 1-13 0C5.5 11.2 8 8 12 3Z"/><path d="M12 3c4 5 6.5 8.2 6.5 11.7a6.5 6.5 0 0 1-13 0C5.5 11.2 8 8 12 3ZM8.8 14.8a3.2 3.2 0 0 0 2.7 3.2"/>',
  left: '<path d="M14.5 5.5 8 12l6.5 6.5"/>', right: '<path d="M9.5 5.5 16 12l-6.5 6.5"/>', minus: '<path d="M6 12h12"/>', plus: '<path d="M6 12h12M12 6v12"/>'
};
export const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const A = {
  // Cycle stages, shown inside the ring
  period: () => svg('40 40', '<path class="ap" d="M20 4C26.5 12.5 31.5 18.6 31.5 25.2a11.5 11.5 0 0 1-23 0C8.5 18.6 13.5 12.5 20 4Z"/><path class="al" d="M14 25.4a6 6 0 0 0 5.2 6"/>'),
  bud: () => svg('40 40', '<path class="as" d="M20 38V23"/><path class="ag" d="M20 36c-4.8.6-8.3-1.6-9.8-6.2 4.9-.4 8.2 1.7 9.8 6.2Z"/><path class="ab" d="M11.8 9c1.1 8 3.4 12.8 8.2 15 4.8-2.2 7.1-7 8.2-15-3.4.6-6 2.2-8.2 5-2.2-2.8-4.8-4.4-8.2-5Z"/><path class="ap" d="M20 3c4.7 5.2 6 13.3 0 21-6-7.7-4.7-15.8 0-21Z"/>'),
  bloom: () => svg('40 40', `<g transform="translate(20 20)">${petals(6, 10.5, 8, 5.2, 'ab')}<g transform="rotate(30)">${petals(6, 6.5, 5.6, 3.3, 'ap')}</g><circle class="ay" r="3.4"/></g>`),
  leaf: () => svg('40 40', '<path class="as" d="M16.5 38C13.5 31 10.5 25 10.5 17.5a11 11 0 0 1 22 0 8 8 0 0 1-16 0 5.2 5.2 0 0 1 10.4 0 2.6 2.6 0 0 1-5.2 0"/><path class="ag" d="M14.3 32.5C9.5 33.2 6 31 4.5 27c4.6-.7 8 1.2 9.8 5.5ZM16 35.5c1.2-4.6 4.5-7 9.3-6.7-.8 4.6-4.3 7-9.3 6.7Z"/>'),
  // Small icons: a soft tint under a fine line, on the same 24 grid as the tabs
  feel: () => icon('feel', 'art'), pattern: () => icon('insights', 'art'), heat: () => icon('heat', 'art'), calendar: () => icon('calendar', 'art'), book: () => icon('book', 'art'), care: () => icon('care', 'art'), sprig: () => icon('today', 'art'), flower: () => icon('settings', 'art'), drop: () => icon('drop', 'art'),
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
