import test from 'node:test'; import assert from 'node:assert/strict';
import * as R from './remind.js'; import * as E from './engine.js'; import { b64, unb64 } from './store.js';
const logs = (start, lens) => { const l = {}; let n = E.toN(start); for (const x of [...lens, 0]) { for (let i = 0; i < 5; i++) l[E.toISO(n + i)] = { flow: 'medium' }; n += x; } return l; };
const at = s => new Date(s).getTime(), iso = ms => E.todayISO(new Date(ms));
const base = { by: 'push', check: true, period: true, pill: false, details: false, time: '20:00', pillTime: '08:00', days: 2, pack: 'daily' };
const mk = (r, o = {}) => ({ id: 'p1', contraception: 'none', pregnancies: [], logs: logs('2026-08-01', [28, 28, 28, 28]), remind: { ...base, ...r }, ...o });
const now = at('2026-11-25T12:00');
test('encryption matches the worked example in RFC 8291', async () => {
  const pub = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', d = 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', raw = unb64(pub), alg = { name: 'ECDH', namedCurve: 'P-256' };
  const keys = { privateKey: await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: b64(raw.slice(1, 33)), y: b64(raw.slice(33)), d }, alg, true, ['deriveBits']), publicKey: await crypto.subtle.importKey('raw', raw, alg, true, []) };
  const out = await R.encrypt('When I grow up, I want to be a watermelon', { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }, { salt: unb64('DGv6ra1nlYgDCS1FRnbzlw'), keys, pad: 0 });
  assert.equal(b64(out), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});
test('a period reminder replaces that day\'s check-in, so times look the same every day', () => {
  const p = mk(), a = R.plan([p], now), b = R.plan([mk({ period: false })], now), due = E.toISO(E.forecast(p, '2026-11-25').next.mid - 2);
  assert.equal(a.length, 60); assert.deepEqual(a.map(x => x[0]), b.map(x => x[0]));
  assert.deepEqual(a.filter(x => x[1].startsWith('Fern has an update')).map(x => iso(x[0])), [due]); assert.ok(a.every(x => !/period|pill/i.test(x[1])));
  assert.match(R.plan([mk({ details: true })], now).find(x => iso(x[0]) === due)[1], /period may start in about 2 days/); assert.match(a.at(-1)[1], /Open Fern to keep/);
});
test('no period reminder when Fern is not predicting', () => { for (const o of [{ contraception: 'hormonal' }, { pregnancies: [{ lmp: '2026-10-24' }] }]) assert.equal(R.plan([mk({ check: false }, o)], now).length, 0); });
test('pill reminders skip break days and days already marked', () => {
  const r = { check: false, period: false, pill: true, pack: '21', packStart: '2026-11-01' }, a = R.plan([mk(r)], now).map(x => iso(x[0]));
  assert.ok(!a.includes('2026-11-26') && !a.includes('2026-11-28') && a.includes('2026-11-29') && a.includes('2026-12-19') && !a.includes('2026-12-20'));
  const p = mk({ ...r, pack: 'daily' }); p.logs['2026-11-26'] = { pill: 'taken' }; assert.ok(!R.plan([p], now).some(x => iso(x[0]) === '2026-11-26'));
});
test('times stay on the clock across daylight saving, and two people never clash', () => {
  const a = R.plan([mk({}, {}), mk({ details: true })], at('2026-09-20T12:00')); assert.ok(a.every(x => new Date(x[0]).getHours() === 20)); assert.equal(new Set(a.map(x => x[0])).size, a.length);
  assert.equal(R.plan([mk({ by: 'cal' }), mk({ by: 'off' })], now).length, 0);
});
test('the relay is only updated when the plan changes, and nothing just due is lost', () => {
  const p = mk({ pill: true }), q = { to: 'e', last: R.plan([p], now) }; assert.equal(R.pending(q, [p], 'e', now), null); assert.ok(R.pending(q, [p], 'other', now));
  const t = at('2026-11-25T20:03'); p.logs['2026-11-26'] = { pill: 'taken' }; const n = R.pending(q, [p], 'e', t); assert.equal(n[0][0], at('2026-11-25T20:00')); assert.ok(R.pending(q, [mk({ time: '20:02' })], 'e', t)[0][0] > t);
});
test('calendar file is valid and discreet', () => {
  const t = R.ics(mk({ by: 'cal', pill: true, pack: '21', packStart: '2026-11-25' }), false, now), n = x => t.split(x).length - 1;
  assert.equal(n('BEGIN:VEVENT'), 23); assert.equal(n('BEGIN:VEVENT'), n('END:VEVENT')); assert.equal(n('INTERVAL=28'), 21); assert.ok(!/period may|take your/i.test(t)); assert.ok(t.split('\r\n').every(x => x.length <= 75)); assert.match(t, /DTSTART:20261125T200000\r\n/);
  assert.equal(R.ics(mk({ by: 'cal' }), true, now).split('BEGIN:VEVENT').length, 2); assert.equal(R.ics(mk({ by: 'cal' }, { contraception: 'hormonal' }), true, now), '');
});
const every = [0, 1, 2, 3, 4, 5, 6], own = (o = {}) => ({ id: 'o1', name: 'Take iron', time: '09:00', every: 0, until: '19:00', on: every, ...o }), quiet = { check: false, period: false };
test('your own reminders go out at their times, on their days, with their name', () => {
  assert.deepEqual(R.times(own({ every: 2 })), ['09:00', '11:00', '13:00', '15:00', '17:00', '19:00']); assert.deepEqual(R.times(own({ time: '22:30', every: 1, until: '23:59' })), ['22:30', '23:30']); assert.deepEqual(R.times(own()), ['09:00']);
  const a = R.plan([mk({ ...quiet, own: [own({ on: [1, 4] })] })], now); assert.ok(a.length && a.every(x => [1, 4].includes(new Date(x[0]).getDay()) && new Date(x[0]).getHours() === 9 && x[1].startsWith('Take iron.')));
  const b = R.plan([mk({ ...quiet, own: [own(), own({ id: 'o2', name: 'Take vitamin D' })] })], now); assert.equal(b[0][1], 'Take iron. Take vitamin D.');
});
test('many a day means fewer days ahead, never a silent stop part way through a day', () => {
  const p = mk({ pill: true, own: [own({ name: 'Drink water', every: 1, until: '20:00' })] }), n = R.ahead([p], now), a = R.plan([p], now), days = [...new Set(a.map(x => iso(x[0])))];
  assert.equal(R.busiest([p], now), 13); assert.equal(n, 11); assert.ok(a.length <= 150); assert.equal(days.length, n); assert.match(a.at(-1)[1], /Open Fern to keep/); assert.equal(iso(a.at(-1)[0]), days.at(-1)); assert.equal(new Date(a.at(-1)[0]).getHours(), 20);
  assert.equal(R.ahead([mk({ pill: true })], now), 60);
  const early = at('2026-11-25T07:00'), late = at('2026-11-25T21:00'); assert.equal(R.ahead([p], early), R.ahead([p], late));
});
test('own reminders in the calendar: weekly days, safe names, one at a time', () => {
  const p = mk({ by: 'cal', own: [own({ on: [1, 3], name: 'Iron; vitamin C, zinc \\ é 💊💊💊💊💊💊' }), own({ id: 'o2', name: 'constructor', every: 6 })] }), t = R.ics(p, 'o1', now);
  assert.equal(t.split('BEGIN:VEVENT').length, 2); assert.match(t, /RRULE:FREQ=WEEKLY;BYDAY=MO,WE\r\n/); assert.match(t, /DTSTART:20261125T090000/); assert.ok(t.replace(/\r\n /g, '').includes('SUMMARY:Iron\\; vitamin C\\, zinc \\\\ é 💊'));
  assert.ok(t.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75)); const all = R.ics(p, false, now); assert.equal(all.split('BEGIN:VEVENT').length, 6); assert.match(all, /SUMMARY:constructor/); assert.ok(!R.ics(p, true, now).includes('Iron'));
});
