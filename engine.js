// Fern prediction engine. Pure functions, no DOM, no network.
// Every constant is tied to a source in RESEARCH.md, or marked as our own choice.
export const DAY = 864e5;
export const toN = iso => Math.round(Date.parse(iso + 'T00:00:00Z') / DAY);
export const toISO = n => new Date(n * DAY).toISOString().slice(0, 10);
export const todayISO = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Wilcox and Weinberg's daily chances, as printed in Colombo & Masarotto 2000, table 10. Zero outside these six days.
export const DAY_CHANCE = [0.331, 0.312, 0.274, 0.139, 0.155, 0.100]; // index = days before ovulation
export const MAX_CYCLE_CHANCE = 0.37; // Wilcox 1995, daily intercourse
const LUTEAL = { mean: 12.4, sd: 2.4, min: 7, max: 17, within: 1.7 }; // Bull 2019; within one woman, Henry 2024
const POP = { mean: 29.3, sd: 5.2, within: 2.2 };        // Bull 2019; within one woman, fitted to Fehring 2012
const TAIL = 6, GAP = 1.6;                               // fitted to Fehring 2012, see RESEARCH.md
const AGE_MEAN = [[24, 30.3], [29, 29.9], [34, 29.2], [39, 28.2], [99, 27.4]]; // Bull 2019
const BLEED = new Set(['bleed', 'light', 'medium', 'heavy']);
// PMOS (PCOS): longer, less even cycles, and ovulation tests that can be positive without ovulation. These numbers are our own choices.
const PMOS = { mean: 35, sd: 12, within: 8, lhFloor: 0.15 };
/** Longest gap treated as one cycle. */
export const longest = p => p.pmos ? 180 : 90;
const gauss = (x, m, s) => Math.exp(-0.5 * ((x - m) / s) ** 2);
// Fatter tails than a bell curve: real cycles surprise more often than one allows.
const tail = (x, m, s) => (1 + ((x - m) / s) ** 2 / TAIL) ** (-(TAIL + 1) / 2);
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const median = a => [...a].sort((x, y) => x - y)[a.length >> 1];

export const age = (p, today) => p.birthYear ? +today.slice(0, 4) - p.birthYear : null;
export const isBleed = l => !!l && BLEED.has(l.flow);

/** Bleeding episodes; pauses of up to 2 days stay in the same episode. */
export function episodes(logs) {
  const days = Object.keys(logs).filter(d => isBleed(logs[d])).map(toN).sort((a, b) => a - b);
  const eps = [];
  for (const d of days) {
    const e = eps.at(-1);
    if (e && d - e.end <= 3) e.end = d; else eps.push({ start: d, end: d });
  }
  return eps;
}

/** A bleed starting under 15 days after the last period is "between periods", not a new cycle. */
export function cycles(p) {
  const periods = [], between = [];
  for (const e of episodes(p.logs)) {
    const last = periods.at(-1);
    if (last && e.start - last.start < 15) between.push(e); else periods.push(e);
  }
  const preg = (p.pregnancies || []).map(x => [toN(x.lmp), x.ended ? toN(x.ended) : Infinity]);
  const done = [];
  for (let i = 1; i < periods.length; i++) {
    const a = periods[i - 1], b = periods[i], len = b.start - a.start;
    const pregnant = preg.some(([s, e]) => s < b.start && e >= a.start);
    const key = `${toISO(a.start)}/${len}`, said = p.gaps?.[key], missed = said === 'missed';
    // Over 90 days is more likely a missed entry than a cycle to average.
    done.push({ start: a.start, len, bleed: a.end - a.start + 1, usable: !pregnant && !missed && len <= longest(p), pregnant, key, said, missed });
  }
  // About twice the usual length: probably a period nobody logged. Long cycles are expected in perimenopause and PMOS.
  const us = done.filter(c => c.usable).slice(-12);
  if (p.goal !== 'peri' && !p.pmos && us.length > 2) {
    for (const c of us) c.gap = !c.said && c.len >= GAP * median(us.filter(x => x !== c).map(x => x.len));
    // Set it aside until she answers, unless long cycles keep happening, which makes them her real pattern.
    const g = us.filter(c => c.gap); if (g.length === 1 || g.length <= us.length / 4) for (const c of g) c.aside = true;
  }
  return { periods, between, done, current: periods.at(-1) || null };
}

/** Blend this person's cycles with the population: few logs means wider ranges. */
export function cycleModel(p, today) {
  const xs = cycles(p).done.filter(c => c.usable && !c.aside).slice(-12).map(c => c.len);
  const a = age(p, today), n = xs.length;
  const prior = p.typicalCycle || (p.pmos ? PMOS.mean : a ? AGE_MEAN.find(([m]) => a <= m)[1] : POP.mean);
  const m = (prior + xs.reduce((x, y) => x + y, 0)) / (1 + n);
  if (!n) return { n, mean: m, sd: p.pmos ? PMOS.sd : p.typicalCycle ? 4 : POP.sd, xs };
  const xm = mean(xs), ss = xs.reduce((s, x) => s + (x - xm) ** 2, 0);
  const s2 = (3 * (p.pmos ? PMOS : POP).within ** 2 + ss) / (3 + Math.max(0, n - 1));
  return { n, mean: m, sd: Math.sqrt(s2 * (1 + 1 / (1 + n))), xs };
}

/** Days from ovulation to the next period: hers once she has logged tests or temperatures, the population's until then. */
export function lutealModel(p) {
  const xs = [];
  for (const c of cycles(p).done.filter(c => c.usable && !c.aside).slice(-12)) {
    const e = evidence(p, c.start, c.start + c.len - 1).find(e => e.kind !== 'Egg-white mucus' && !e.floor); if (!e) continue;
    const lu = c.len - (e.day - c.start + 1); if (lu >= LUTEAL.min && lu <= LUTEAL.max) xs.push(lu);
  }
  const n = xs.length; if (!n) return { n, mean: LUTEAL.mean, sd: LUTEAL.sd };
  const xm = mean(xs), ss = xs.reduce((s, x) => s + (x - xm) ** 2, 0);
  return { n, mean: (LUTEAL.mean + xm * n) / (1 + n), sd: Math.sqrt((3 * LUTEAL.within ** 2 + ss) / (2 + n) * (1 + 1 / (1 + n))) };
}

/** Three temperatures at least 0.2C above the previous six: the usual "three over six" rule. */
export function tempShift(logs, start, today) {
  const t = [];
  for (let d = start; d <= today; d++) { const v = +logs[toISO(d)]?.temp; if (v) t.push([d, v]); }
  for (let i = 6; i + 2 < t.length; i++) {
    const base = Math.max(...t.slice(i - 6, i).map(x => x[1]));
    if ([0, 1, 2].every(k => t[i + k][1] >= base + 0.2 - 1e-9)) return t[i][0] - 1;
  }
  return null;
}

export function evidence(p, start, today) {
  const ev = []; let lh = null, lhLast = null, egg = null, sure = null;
  for (let d = start; d <= today; d++) {
    const l = p.logs[toISO(d)]; if (!l) continue;
    if (l.lh === 'positive') { if (lh === null || p.pmos && d - lhLast > 2) lh = d; lhLast = d; } // with PMOS, only the latest run counts
    if (l.mucus === 'eggwhite') egg = d;
    if (l.ovulation) sure = d;
  }
  if (sure !== null) return [{ kind: 'You marked ovulation', day: sure, sd: 0.4 }];
  if (lh !== null) ev.push({ kind: 'Positive ovulation test', day: lh + 1, sd: 0.9, ...(p.pmos && { floor: PMOS.lhFloor }) });
  const ts = tempShift(p.logs, start, today);
  if (ts !== null) ev.push({ kind: 'Temperature rise', day: ts, sd: 1.3 });
  if (egg !== null) ev.push({ kind: 'Egg-white mucus', day: egg, sd: 2.5 });
  return p.pmos ? ev.sort((a, b) => (a.floor || 0) - (b.floor || 0)) : ev; // a temperature rise outranks a test
}

export const paused = p => ['hormonal', 'breastfeeding'].includes(p.contraception) ? p.contraception : null;

/** After a pregnancy, dates from before it say nothing about the next cycle, so wait for a new period. */
export const awaitingPeriod = p => { const c = cycles(p).current; return !!c && (p.pregnancies || []).some(x => x.ended && toN(x.ended) >= c.start && toN(x.lmp) <= c.start + 60); };

/** Full forecast for the current cycle. Returns null when there is nothing to forecast from. */
export function forecast(p, todayIso) {
  const today = toN(todayIso), c = cycles(p);
  if (!c.current || paused(p) || awaitingPeriod(p) || c.current.start > today) return null;
  const start = c.current.start, cd = today - start + 1, m = cycleModel(p, todayIso), lut = lutealModel(p);
  const ev = evidence(p, start, today), ov = new Map(), next = new Map();
  let total = 0;
  for (let L = Math.max(15, cd); L <= longest(p); L++) for (let lu = LUTEAL.min; lu <= LUTEAL.max; lu++) {
    const o = L - lu; if (o < 5) continue;
    let w = tail(L, m.mean, m.sd) * gauss(lu, lut.mean, lut.sd);
    for (const e of ev) w *= gauss(start + o - 1, e.day, e.sd) + (e.floor || 1e-6); // floor: evidence can be wrong
    if (!w) continue;
    total += w; ov.set(o, (ov.get(o) || 0) + w); next.set(L, (next.get(L) || 0) + w);
  }
  const lateBy = cd - 1 - Math.round(m.mean);
  // Far past the expected date the curve has no meaning, so say so rather than invent one.
  if (!total || cd - 1 > m.mean + 3 * m.sd) return { start, cd, model: m, overdue: true, lateBy, ev };
  for (const x of [ov, next]) for (const k of x.keys()) x.set(k, x.get(k) / total);
  const q = (map, f) => { let s = 0; for (const k of [...map.keys()].sort((a, b) => a - b)) if ((s += map.get(k)) >= f) return k; };
  const horizon = Math.max(Math.round(m.mean), cd, q(next, 0.9)), days = [];
  for (let d = 1; d <= horizon; d++) {
    let fertile = 0, chance = 0;
    for (const [o, w] of ov) { const b = o - d; if (b >= 0 && b <= 5) { fertile += w; chance += w * DAY_CHANCE[b]; } }
    days.push({ d, n: start + d - 1, fertile, chance });
  }
  const win = days.filter(x => x.fertile >= 0.2);
  return {
    start, cd, model: m, luteal: lut, ev, days, lateBy, overdue: false, ov,
    today: days[cd - 1],
    ovulation: { lo: start + q(ov, .1) - 1, mid: start + q(ov, .5) - 1, hi: start + q(ov, .9) - 1 },
    next: { lo: start + q(next, .1), mid: start + q(next, .5), hi: start + q(next, .9) },
    window: win.length ? { lo: win[0].n, hi: win.at(-1).n } : null
  };
}

// Display bands are ours. "Lower" never means "safe".
export const band = c => c >= 0.09 ? 'Higher' : c >= 0.03 ? 'Moderate' : 'Lower';

/** Chance this cycle from logged unprotected sex. Takes the best-timed day: multiplying days overshoots Wilcox's 37% ceiling. */
export function cycleChance(p, f) {
  if (!f || f.overdue) return null;
  const sex = f.days.filter(x => p.logs[toISO(x.n)]?.sex === 'unprotected').map(x => x.d);
  if (!sex.length) return null;
  let s = 0;
  for (const [o, w] of f.ov) s += w * Math.max(0, ...sex.map(d => DAY_CHANCE[o - d] || 0));
  return Math.min(MAX_CYCLE_CHANCE, s);
}

export function phase(p, f, todayIso) {
  if (isBleed(p.logs[todayIso])) return 'Period';
  if (!f || f.overdue) return null;
  const t = toN(todayIso);
  if (f.window && t >= f.window.lo && t <= f.window.hi) return 'Likely fertile days';
  if (!f.window) return null;
  if (t < f.window.lo) return 'Before ovulation';
  // With PMOS, a test or the calendar alone cannot say that ovulation happened.
  return !p.pmos || f.ev.some(e => !e.floor && e.kind !== 'Egg-white mucus') ? 'After ovulation' : null;
}

/** STRAW+10 bleeding pattern: cycle lengths 7+ days apart, more than once in ten cycles, then a gap of 60+ days, then 12 months. */
export function menopauseStage(p, todayIso) {
  const c = cycles(p); if (paused(p) || activePregnancy(p) || !c.current) return null;
  const gap = toN(todayIso) - c.current.start, xs = c.done.filter(x => !x.pregnant && !x.missed).slice(-10).map(x => x.len);
  if (gap >= 365) return 'post';
  if (gap >= 60 || xs.some(x => x >= 60)) return 'late';
  if (xs.length < 3) return 'few';
  return xs.slice(1).filter((x, i) => Math.abs(x - xs[i]) >= 7).length >= 2 ? 'early' : 'none';
}

/** Best estimate of ovulation in a finished cycle: logged signs if any, else counted back from the next period. */
export function pastOvulation(p, c) {
  const end = c.start + c.len, ev = evidence(p, c.start, end - 1);
  return ev.length ? Math.round(ev[0].day) : end - Math.round(lutealModel(p).mean);
}

/** Replays her own history: what Fern would have said on day 1 of each past cycle, against what happened. */
export function trackRecord(p, last = 6) {
  if (paused(p)) return null;
  const out = [], done = cycles(p).done;
  for (const c of done.slice(1).filter(c => c.usable).slice(-last)) {
    const t = toISO(c.start), f = forecast({ ...p, logs: Object.fromEntries(Object.entries(p.logs).filter(([d]) => d <= t)) }, t);
    if (f && !f.overdue) out.push({ start: c.start, off: c.start + c.len - f.next.mid, hit: c.start + c.len >= f.next.lo && c.start + c.len <= f.next.hi });
  }
  return out.length > 2 ? out : null;
}

/** The latest gap that looks like a forgotten period, for her to confirm. */
export const openGap = p => paused(p) || activePregnancy(p) ? null : cycles(p).done.findLast(c => c.gap) || null;

/** A symptom or mood logged near this cycle day in at least half of the last six cycles, and at least twice (our choice). */
export const pattern = (p, cd) => patterns(p, () => [cd - 2, cd + 1])[0] || null;
/** Every such symptom or mood, most frequent first. `span` gives the first and last day to look at in a cycle, counted from 0. */
export function patterns(p, span) {
  const cs = cycles(p).done.filter(c => c.usable).slice(-6), n = new Map();
  if (cs.length < 2) return [];
  for (const c of cs) {
    const seen = new Set(), [lo, hi] = span(c);
    for (let d = Math.max(0, lo); d <= hi && d < c.len; d++) { const l = p.logs[toISO(c.start + d)]; for (const s of [...(l?.symptoms || []), ...(l?.mood || [])]) seen.add(s); }
    for (const s of seen) n.set(s, (n.get(s) || 0) + 1);
  }
  return [...n].sort((a, b) => b[1] - a[1]).filter(x => x[1] >= 2 && x[1] >= cs.length / 2).map(([name, hits]) => ({ name, hits, of: cs.length }));
}

/** Prompts to see a doctor, using healthdirect's thresholds and FIGO's variation limits. */
export function checks(p, todayIso) {
  const out = [], today = toN(todayIso), c = cycles(p), a = age(p, todayIso);
  const add = (id, text, why) => out.push({ id, text, why });
  if (activePregnancy(p)) return out;
  const recent = c.periods.filter(e => today - e.start < 190);
  if (recent.some(e => e.end - e.start + 1 > 8)) add('long', 'A period lasted more than 8 days.', 'healthdirect');
  if (c.between.some(e => today - e.start < 100)) add('between', 'You logged bleeding between periods.', 'healthdirect');
  if (Object.entries(p.logs).some(([d, l]) => today - toN(d) < 100 && today >= toN(d) && l.symptoms?.includes('Bleeding after sex')))
    add('aftersex', 'You logged bleeding after sex.', 'healthdirect');
  if (p.goal === 'peri' && !paused(p) && c.done.some(x => !x.pregnant && x.len >= 365 && today - x.start - x.len < 200)) add('post', 'You logged bleeding after 12 months without a period.', 'healthdirect');
  // Changing cycles are expected in perimenopause, so these prompts would only repeat that.
  if (!paused(p) && p.goal !== 'peri') {
    const xs = c.done.filter(x => x.usable).slice(-6).map(x => x.len);
    if (xs.some(x => x < 21)) add('short', 'A cycle was shorter than 3 weeks.', 'healthdirect');
    if (!p.pmos && xs.some(x => x > 60)) add('far', 'Periods were more than 2 months apart.', 'healthdirect');
    if (c.current && today - c.current.start >= 90) add('none', p.pmos ? 'No period logged for 3 months or more. Ask even if long gaps are usual for you with PMOS.' : 'No period logged for 3 months or more.', 'healthdirect');
    if (!p.pmos && xs.length >= 3 && a >= 18 && a <= 45) {
      const spread = Math.max(...xs) - Math.min(...xs), lim = a >= 26 && a <= 41 ? 7 : 9;
      if (spread > lim) add('vary', `Your recent cycles vary by ${spread} days. Up to ${lim} is typical at your age.`, 'FIGO');
    }
  }
  if (p.goal === 'conceive' && p.pmos) add('pmostry', 'You have PMOS and are trying for a baby. You can ask for help now, without waiting to see how it goes.', 'healthdirect');
  else if (p.goal === 'conceive' && p.tryingSince) {
    const mo = (today - toN(p.tryingSince)) / 30.44;
    if (a >= 35 ? mo >= 6 : mo >= 12) add('trying', `You have been trying for ${Math.floor(mo)} months. That is a good time to ask for a fertility check.`, 'ASRM');
  }
  return out;
}

/** What a doctor is likely to ask about PMOS, from the last 12 months of logs. */
export function pmosSummary(p, todayIso) {
  const today = toN(todayIso), c = cycles(p), from = today - 365, yr = c.done.filter(x => x.start + x.len > from && !x.pregnant && !x.missed);
  const open = c.current && !activePregnancy(p) ? today - c.current.start : 0;
  return {
    periods: c.periods.filter(e => e.start > from).length, full: !!c.periods.length && c.periods[0].start <= from,
    long: yr.filter(x => x.len > 35).length, of: yr.length, longest: Math.max(open, ...yr.map(x => x.len)),
    temps: yr.filter(x => tempShift(p.logs, x.start, x.start + x.len - 1) !== null).length
  };
}

export const activePregnancy = p => (p.pregnancies || []).find(x => !x.ended) || null;
export function pregnancy(p, todayIso) {
  const x = activePregnancy(p); if (!x) return null;
  const due = x.due ? toN(x.due) : toN(x.lmp) + 280 + ((p.typicalCycle || 28) - 28);
  const g = 280 - (due - toN(todayIso));
  return { due, g, week: Math.floor(g / 7), day: ((g % 7) + 7) % 7, trimester: g < 98 ? 1 : g < 196 ? 2 : 3, byScan: !!x.due };
}

// Pregnancy, Birth and Baby (Australian Government), reviewed Aug 2025. None are compulsory.
export const VISITS = [
  [4, 9, 'First visit', 'Confirm the pregnancy and due date, blood and urine tests, blood pressure. Dating scan if dates are unclear.'],
  [10, 13, 'First trimester screening', 'Routine check. Optional NIPT or combined first trimester screening.'],
  [18, 22, 'Morphology scan', 'Checks the baby’s growth and anatomy, and where the placenta sits.'],
  [20, 28, 'Glucose test and whooping cough vaccine', 'Routine check, glucose tolerance test, pertussis vaccine.'],
  [28, 28, '28 week check', 'Full blood count, RSV vaccine, anti-D if you are Rh negative.'],
  [29, 34, 'Routine check', 'Second anti-D if needed.'],
  [35, 37, 'Position and Group B Strep', 'Swab for Group B Strep and a check of the baby’s position.'],
  [38, 40, 'Routine checks', 'Blood pressure, growth, heartbeat and movements.'],
  [41, 42, '41 week check', 'Routine check and an ultrasound of the fluid around the baby.']
];
