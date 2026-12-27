import test from 'node:test'; import assert from 'node:assert/strict';
import * as E from './engine.js';
const mk = (starts, extra = {}, len = 5) => { const logs = {}; for (const s of starts) for (let i = 0; i < len; i++) logs[E.toISO(E.toN(s) + i)] = { flow: 'medium' }; return { logs, ...extra }; };
const every = (first, lens) => { let n = E.toN(first); return [first, ...lens.map(l => E.toISO(n += l))]; };
const peak = f => Math.max(...f.days.map(d => d.chance));

test('population peak is near the published 9.7% (2015 benchmark, doi 10.1016/j.contraception.2015.01.002)', () => {
  const v = peak(E.forecast(mk(['2026-01-01']), '2026-01-06')); console.log('population peak', v.toFixed(3)); assert.ok(v > .07 && v < .13);
});
test('population: every day 6-21 has a real chance of being fertile (Wilcox 2000: at least 10%)', () => {
  const f = E.forecast(mk(['2026-01-01']), '2026-01-01'); console.log('days 6-21', f.days.slice(5, 21).map(d => d.fertile.toFixed(2)).join(' '));
  assert.ok(f.days.slice(7, 20).every(d => d.fertile >= .1));
});
test('regular logs narrow the range; irregular logs widen it', () => {
  const w = l => { const f = E.forecast(mk(every('2026-01-01', l)), E.toISO(E.toN('2026-01-01') + l.reduce((a, b) => a + b) + 3)); return f.next.hi - f.next.lo; };
  assert.ok(w([28, 28, 29, 28, 28, 28]) < w([24, 38, 27, 41, 30, 25]));
});
test('ovulation test sharpens the estimate', () => {
  const p = mk(every('2026-01-01', [28, 28, 28])), s = E.toN('2026-01-01') + 84, t = E.toISO(s + 13), a = E.forecast(p, t);
  p.logs[t] = { lh: 'positive' }; const b = E.forecast(p, t);
  assert.ok(peak(b) > peak(a)); assert.ok(Math.abs(b.ovulation.mid - (s + 14)) <= 1); assert.ok(b.today.chance > .2 && peak(b) <= .33);
});
test('temperature shift found', () => {
  const p = mk(['2026-01-01']), s = E.toN('2026-01-01');
  for (let i = 6; i < 20; i++) p.logs[E.toISO(s + i)] = { temp: i < 15 ? 36.4 : 36.7 };
  assert.equal(E.tempShift(p.logs, s, s + 19), s + 14);
});
test('probabilities sum to one, chance never above 0.33', () => {
  const f = E.forecast(mk(['2026-01-01']), '2026-01-20'); assert.ok(Math.abs([...f.ov.values()].reduce((a, b) => a + b) - 1) < 1e-9); assert.ok(peak(f) <= .33);
});
test('very late: no invented forecast', () => assert.equal(E.forecast(mk(['2026-01-01']), '2026-03-20').overdue, true));
test('future or paused: null', () => {
  assert.equal(E.forecast(mk(['2026-01-01'], { contraception: 'hormonal' }), '2026-01-05'), null); assert.equal(E.forecast({ logs: {} }, '2026-01-05'), null);
});
test('mid-cycle bleed is flagged, not a new cycle', () => {
  const p = mk(['2026-01-01']); p.logs['2026-01-14'] = { flow: 'light' }; const c = E.cycles(p);
  assert.equal(c.periods.length, 1); assert.ok(E.checks(p, '2026-01-20').some(x => x.id === 'between'));
});
test('spotting does not start a period', () => assert.equal(E.cycles({ logs: { '2026-01-01': { flow: 'spotting' } } }).periods.length, 0));
test('repeated sex never exceeds the 37% ceiling', () => {
  const p = mk(['2026-01-01']); for (let i = 8; i < 20; i++) p.logs[E.toISO(E.toN('2026-01-01') + i)] = { sex: 'unprotected' };
  const c = E.cycleChance(p, E.forecast(p, '2026-01-21')); assert.ok(c > .1 && c <= .37);
});
test('pregnancy dating: 40 weeks from LMP, longer cycle later, scan wins; pregnancy cycles excluded', () => {
  const p = { logs: {}, pregnancies: [{ lmp: '2026-01-01' }] };
  assert.equal(E.toISO(E.pregnancy(p, '2026-01-01').due), '2026-10-08'); p.typicalCycle = 32;
  assert.equal(E.toISO(E.pregnancy(p, '2026-01-01').due), '2026-10-12'); p.pregnancies[0].due = '2026-10-05';
  const x = E.pregnancy(p, '2026-10-05'); assert.equal(E.toISO(x.due), '2026-10-05'); assert.deepEqual([x.week, x.day], [40, 0]);
  const q = mk(['2026-01-01', '2026-03-10'], { pregnancies: [{ lmp: '2026-01-01', ended: '2026-02-10' }] }); assert.equal(E.cycles(q).done[0].usable, false);
});
test('after a pregnancy ends, wait for the next period before predicting', () => {
  const p = mk(['2026-01-01'], { pregnancies: [{ lmp: '2026-01-01', ended: '2026-02-20' }] });
  assert.equal(E.forecast(p, '2026-02-21'), null); assert.ok(E.awaitingPeriod(p));
  for (let i = 0; i < 4; i++) p.logs[E.toISO(E.toN('2026-03-25') + i)] = { flow: 'medium' };
  assert.ok(E.forecast(p, '2026-03-30').next);
});
test('checks: long period and trying at 35+', () => {
  assert.ok(E.checks(mk(['2026-01-01'], {}, 10), '2026-01-12').some(x => x.id === 'long'));
  assert.ok(E.checks({ logs: {}, birthYear: 1989, goal: 'conceive', tryingSince: '2026-01-01' }, '2026-08-01').some(x => x.id === 'trying'));
});

test('pattern: needs the same symptom near this day in at least half of recent cycles', () => {
  const st = every('2026-01-01', [28, 28, 28, 28]), p = mk(st);
  assert.equal(E.pattern(p, 20), null);
  for (const s of st.slice(0, 3)) (p.logs[E.toISO(E.toN(s) + 19)] ||= {}).symptoms = ['Bloating'];
  assert.deepEqual(E.pattern(p, 20), { name: 'Bloating', hits: 3, of: 4 }); assert.equal(E.pattern(p, 10), null);
});
test('past ovulation: counted back from the next period, or from a logged sign', () => {
  const p = mk(['2026-01-01', '2026-01-29']), c = E.cycles(p).done[0]; assert.equal(E.pastOvulation(p, c) - c.start, 16);
  p.logs['2026-01-12'] = { lh: 'positive' }; assert.equal(E.toISO(E.pastOvulation(p, c)), '2026-01-13');
});
test('care content: every pregnancy week 5 to 40 has text, and every check has sources', async () => {
  const { WEEKS, CHECKS, FACTS } = await import('./care.js'); for (let w = 5; w <= 40; w++) assert.equal(WEEKS[w].length, 2);
  for (const c of CHECKS) assert.ok(c.src.length && c.signs.length); for (const f of FACTS) assert.match(f[2], /^https:/);
});

test('perimenopause stage follows the STRAW+10 bleeding pattern', () => {
  const at = (lens, after = 10, x = {}) => { const st = every('2024-01-01', lens); return E.menopauseStage({ ...mk(st), ...x }, E.toISO(E.toN(st.at(-1)) + after)); };
  assert.equal(at([28, 28]), 'few'); assert.equal(at([28, 29, 27, 28]), 'none'); assert.equal(at([28, 36, 28, 28, 37]), 'early'); assert.equal(at([28, 28, 28, 36]), 'none');
  assert.equal(at([28, 65, 28]), 'late'); assert.equal(at([28, 28, 28], 61), 'late'); assert.equal(at([28, 28, 28], 366), 'post'); assert.equal(at([28, 40, 28], 10, { contraception: 'hormonal' }), null);
});
test('bleeding after 12 months without a period prompts a doctor visit in perimenopause', () => {
  const p = mk(['2025-01-01', '2026-02-01'], { goal: 'peri' }); assert.ok(E.checks(p, '2026-02-05').some(c => c.id === 'post')); assert.ok(!E.checks(mk(['2025-12-01', '2026-01-10'], { goal: 'peri' }), '2026-02-05').some(c => ['vary', 'far', 'none', 'post'].includes(c.id)));
});
