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

test('a forgotten period is spotted, set aside, and her answer is respected', () => {
  const p = mk(every('2026-01-01', [28, 29, 28, 57, 28])), t = '2026-06-20', g = E.openGap(p);
  assert.equal(g.len, 57); assert.ok(E.cycleModel(p, t).mean < 29.5);
  const long = { ...p, gaps: { [g.key]: 'long' } }; assert.equal(E.openGap(long), null); assert.ok(E.cycleModel(long, t).mean > 32);
  const missed = { ...p, gaps: { [g.key]: 'missed' } }; assert.equal(E.openGap(missed), null); assert.ok(!E.cycles(missed).done[3].usable);
});
test('repeated long cycles are her pattern, not forgotten periods; perimenopause is never asked', () => {
  const xs = every('2026-01-01', [30, 62, 31, 64, 30, 60]);
  assert.ok(E.cycles(mk(xs)).done.every(c => !c.aside)); assert.equal(E.openGap(mk(every('2026-01-01', [28, 29, 28, 57]), { goal: 'peri' })), null);
});
test('a suspected gap never hides a doctor prompt until she says a period was missed', () => {
  const p = mk(every('2026-01-01', [28, 29, 28, 65])), t = '2026-06-05', far = q => E.checks(q, t).some(c => c.id === 'far');
  assert.ok(far(p)); assert.ok(!far({ ...p, gaps: { [E.openGap(p).key]: 'missed' } }));
});
test('days after ovulation are learned from her own tests', () => {
  const xs = every('2026-01-01', [28, 28, 28, 28]), p = mk(xs); assert.equal(E.lutealModel(p).mean, 12.4);
  for (const s of xs.slice(0, 4)) p.logs[E.toISO(E.toN(s) + 16)] = { lh: 'positive' }; // ovulation day 18, 10 days before the next period
  const m = E.lutealModel(p); assert.equal(m.n, 4); assert.ok(m.mean > 10 && m.mean < 11);
  assert.ok(E.forecast(p, xs[4]).ovulation.mid > E.forecast(mk(xs), xs[4]).ovulation.mid);
});
test('track record replays only what was known at the time', () => {
  assert.equal(E.trackRecord(mk(every('2026-01-01', [28, 28]))), null);
  const r = E.trackRecord(mk(every('2026-01-01', [28, 28, 28, 28, 34]))); assert.equal(r.length, 4); assert.ok(r.at(-1).off >= 5); assert.ok(Math.abs(r[0].off) <= 1);
});

const PM = every('2025-06-01', [38, 52, 41, 65, 36]);
test('PMOS: long cycles stay in, ranges widen, no repeat prompts about irregular cycles', () => {
  const one = mk(every('2026-01-01', [35, 36, 60, 38])), t = '2026-06-19', w = q => { const f = E.forecast(q, t); return f.next.hi - f.next.lo; };
  assert.ok(E.openGap(one)); const q = { ...one, pmos: true }; assert.equal(E.openGap(q), null); assert.ok(w(q) > w(one) + 8, `${w(one)} ${w(q)}`);
  const p = mk(PM, { birthYear: 1996 }), ids = q => E.checks(q, PM.at(-1)).map(c => c.id);
  assert.ok(ids(p).includes('far') && ids(p).includes('vary')); assert.deepEqual(ids({ ...p, pmos: true }), []);
  assert.ok(E.checks({ ...p, pmos: true }, E.toISO(E.toN(PM.at(-1)) + 95)).some(c => c.id === 'none'));
  assert.ok(E.cycles(mk(every('2025-01-01', [120, 40]), { pmos: true })).done[0].usable);
});
test('PMOS: a positive test narrows less, the latest run counts, and a temperature rise outranks it', () => {
  const p = mk(PM), s = E.toN(PM.at(-1)), t = E.toISO(s + 30), w = q => { const f = E.forecast(q, t); return f.ovulation.hi - f.ovulation.lo; };
  p.logs[E.toISO(s + 12)] = { lh: 'positive' }; p.logs[E.toISO(s + 25)] = { lh: 'positive' };
  assert.equal(E.evidence(p, s, s + 30)[0].day, s + 13); assert.equal(E.evidence({ ...p, pmos: true }, s, s + 30)[0].day, s + 26);
  assert.ok(w({ ...p, pmos: true }) > w(p) + 3);
  for (let i = 5; i < 24; i++) (p.logs[E.toISO(s + i)] ||= {}).temp = i < 18 ? 36.3 : 36.7;
  assert.equal(E.evidence({ ...p, pmos: true }, s, s + 30)[0].kind, 'Temperature rise');
});
test('PMOS: doctor summary counts, and the early fertility prompt', () => {
  const r = E.pmosSummary(mk(PM, { pmos: true }), E.toISO(E.toN(PM.at(-1)) + 5)); assert.deepEqual([r.periods, r.long, r.of, r.longest, r.temps], [6, 5, 5, 65, 0]);
  assert.ok(E.checks({ ...mk(PM), pmos: true, goal: 'conceive' }, PM.at(-1)).some(c => c.id === 'pmostry'));
});

test('PMOS: only a temperature rise or a doctor can say ovulation has passed', () => {
  const p = mk(PM, { pmos: true }), s = E.toN(PM.at(-1)), t = E.toISO(s + 45), ph = () => E.phase(p, E.forecast(p, t), t);
  p.logs[E.toISO(s + 14)] = { lh: 'positive' }; assert.notEqual(ph(), 'After ovulation');
  p.logs[E.toISO(s + 15)] = { ovulation: 'yes' }; const e = E.toISO(s + 24); assert.equal(E.phase(p, E.forecast(p, e), e), 'After ovulation');
});
