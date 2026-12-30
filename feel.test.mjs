import test from 'node:test'; import assert from 'node:assert/strict';
import * as E from './engine.js'; import * as R from './remind.js'; import { feelings } from './feel.js';
const T = '2026-11-25', t0 = E.toN(T);
/** Cycles of the given lengths, the current one on day `cd` at T. `add(start, len, logs)` puts in symptoms. */
const mk = (cd, lens, add, o = {}) => { const logs = {}; let s = t0 - cd + 1; const st = [[s, null]]; for (const l of [...lens].reverse()) { s -= l; st.push([s, l]); }
  for (const [x, l] of st) { for (let i = 0; i < 5 && x + i <= t0; i++) logs[E.toISO(x + i)] = { flow: 'medium' }; if (l) add?.(x, l, logs); }
  return { id: 'p', contraception: 'none', pregnancies: [], logs, remind: { by: 'push', feel: true, feelTime: '08:30', time: '20:00', pillTime: '08:00', days: 2, pack: 'daily' }, ...o }; };
const put = (logs, n, o) => { logs[E.toISO(n)] = { ...logs[E.toISO(n)], ...o }; };
const next = p => E.forecast(p, T).next.mid;
test('with no patterns: the five days before a period and its first three days, nothing else', () => {
  const p = mk(12, [28, 28, 28]), m = feelings(p, T), s = t0 - 11, x = next(p);
  assert.deepEqual([...m.keys()], [s, s + 1, s + 2, x - 5, x - 4, x - 3, x - 2, x - 1]); assert.match(m.get(x - 5), /bloated/); assert.match(m.get(x - 4), /hungry/); assert.match(m.get(x - 3), /sensitive/);
});
test('her own pattern comes first, matched by days before the period even when lengths differ', () => {
  const p = mk(12, [26, 31, 28, 30], (s, l, g) => put(g, s + l - 3, { symptoms: ['Headache'], mood: ['Tearful'] })), m = feelings(p, T), x = next(p);
  assert.doesNotMatch(m.get(x - 3), /often logged/); // not two days running
  assert.equal(m.get(x - 4), 'You might get a headache and feel tearful today. You have often logged this around now.'); assert.doesNotMatch(m.get(x - 5), /often logged/);
});
test('two "feel" phrases read as one sentence', () => {
  const p = mk(12, [28, 28, 28], (s, l, g) => put(g, s + l - 3, { symptoms: ['Bloating'], mood: ['Sensitive'] })); assert.match(feelings(p, T).get(next(p) - 4), /^You might feel bloated and more sensitive than usual today\./);
});
test('intimate symptoms, typed symptoms and odd names never reach the lock screen', () => {
  const p = mk(12, [28, 28, 28], (s, l, g) => { for (let i = 0; i < l; i++) put(g, s + i, { symptoms: ['Pain during sex', 'Higher sex drive', 'My secret', 'constructor'], mood: ['toString'] }); });
  const m = feelings(p, T); assert.equal(m.size, 8); assert.doesNotMatch([...m.values()].join(), /sex|secret|function|undefined|period|often logged/i);
});
test('mid-cycle: own patterns only, and something logged every day does not become a daily message', () => {
  const once = mk(6, [28, 28, 28], (s, l, g) => put(g, s + 12, { mood: ['Energetic'] })), k = [...feelings(once, T)].filter(([, t]) => /energetic/.test(t)); assert.equal(k.length, 1); assert.ok(Math.abs(k[0][0] - (t0 - 5) - 12) <= 1);
  const daily = mk(6, [28, 28, 28], (s, l, g) => { for (let i = 0; i < l; i++) put(g, s + i, { mood: ['Happy'] }); }), x = next(daily); assert.ok([...feelings(daily, T).keys()].filter(n => n > t0 - 3 && n < x - 7).length <= 2);
});
test('opening Fern on another day does not change what was planned', () => {
  const add = (s, l, g) => { put(g, s + 12, { mood: ['Energetic'] }); put(g, s + 15, { symptoms: ['Bloating'] }); }, p = mk(8, [28, 28, 28], add); assert.deepEqual([...feelings(p, T)], [...feelings(p, E.toISO(t0 + 3))]);
});
test('quiet when late, hard to predict, on hormones or pregnant', () => {
  const before = p => [...feelings(p, T).keys()].filter(n => n >= t0).length;
  assert.equal(before(mk(31, [28, 28, 28])), 0); assert.equal(before(mk(12, [25, 60, 33], null, { pmos: true })), 0);
  assert.equal(feelings(mk(12, [28, 28], null, { contraception: 'hormonal' }), T).size, 0); assert.equal(feelings(mk(12, [28, 28], null, { pregnancies: [{ lmp: '2026-11-14' }] }), T).size, 0); assert.equal(feelings({ logs: {}, pregnancies: [] }, T).size, 0);
});
test('sent at the chosen time, only when switched on, and never in the past', () => {
  const now = new Date(T + 'T12:00').getTime(), p = mk(12, [28, 28, 28]), a = R.plan([p], now); assert.equal(a.length, 5); assert.ok(a.every(x => { const d = new Date(x[0]); return d.getHours() === 8 && d.getMinutes() === 30; }));
  assert.equal(E.toN(E.todayISO(new Date(a[0][0]))), R.nextFeel(p, now)); p.remind.feel = false; assert.equal(R.plan([p], now).length, 0);
});
