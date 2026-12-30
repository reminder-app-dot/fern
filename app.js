import * as E from './engine.js';
import * as S from './store.js';
import * as L from './live.js';
import { WEEKS, FACTS, CHECKS, PERI, STAGES, PERI_SRC, ARTICLES, QUIZ } from './care.js';
import { art, baby, icon } from './art.js';
import * as M from './motion.js';
import * as R from './remind.js';

const $ = s => document.querySelector(s), app = $('#app'), sheet = $('#sheet');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
const today = () => E.todayISO();
const fmt = (n, o = { day: 'numeric', month: 'short' }) => new Date((typeof n === 'string' ? E.toN(n) : n) * E.DAY).toLocaleDateString('en-AU', { ...o, timeZone: 'UTC' });
const range = (a, b) => a === b ? fmt(a) : fmt(a, { month: 'short', year: 'numeric' }) === fmt(b, { month: 'short', year: 'numeric' }) ? `${fmt(a, { day: 'numeric' })} to ${fmt(b)}` : `${fmt(a)} to ${fmt(b)}`;
const pct = x => x < 0.01 ? 'under 1%' : `${Math.round(x * 100)}%`;
const uid = () => crypto.randomUUID();
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

let state = null, tab = 'today', month = null, sheetDate = null, unlocked = false, incoming = null, viewing = null, year = false, editing = null, lockedText = null, hiddenAt = 0;
const P = () => state.profiles.find(p => p.id === state.active) || state.profiles[0];
const save = () => { queueSync(); return S.save(state).catch(() => toast('Could not save. Your phone may be out of space.')); };
// A popover sits above open dialogs, so errors inside them stay visible.
const toast = t => { const el = $('#toast'); el.textContent = t; if (el.showPopover) { if (el.matches(':popover-open')) el.hidePopover(); el.showPopover(); } clearTimeout(toast.t); toast.t = setTimeout(() => { el.textContent = ''; if (el.hidePopover && el.matches(':popover-open')) el.hidePopover(); }, 4000); };
const young = p => { const a = E.age(p, today()); return a !== null && a < 16; };
const sharing = !!L.RELAY; // off if no relay address is set in live.js
// Weight tracking can be harmful for some teenagers, so it is for adults only.
const grown = p => { const a = E.age(p, today()); return a === null || a >= 18; };
const showFertility = p => !young(p) && (p.goal === 'conceive' || p.showFertility);

const FLOW = [['spotting', 'Spotting'], ['light', 'Light'], ['medium', 'Medium'], ['heavy', 'Heavy'], ['bleed', 'Not sure']];
const GROUPS = [
  ['Pain', ['Cramps', 'Headache', 'Migraine', 'Back pain', 'Pelvic pain', 'Tender breasts', 'Joint pain', 'Muscle aches', 'Leg pain', 'Ovulation pain']],
  ['Tummy', ['Bloating', 'Nausea', 'Vomiting', 'Constipation', 'Diarrhoea', 'Gas', 'Heartburn', 'Cravings', 'Bigger appetite', 'Smaller appetite']],
  ['Energy, sleep and focus', ['Tired', 'Trouble sleeping', 'Vivid dreams', 'Dizziness', 'Fainting', 'Brain fog', 'Forgetful', 'Poor concentration']],
  ['Heat, heart and swelling', ['Hot flushes', 'Night sweats', 'Chills', 'Racing heart', 'Swelling']],
  ['Skin and hair', ['Acne', 'Oily skin', 'Dry skin', 'Itchy skin', 'Hair loss', 'Extra hair growth', 'Dark skin patches']],
  ['Intimate and bladder', ['Unusual discharge', 'Itching', 'Dryness', 'Bleeding after sex', 'Pain during sex', 'Higher sex drive', 'Lower sex drive', 'Weeing often', 'Pain when weeing', 'Leaking urine']]];
const SYMPTOMS = GROUPS.flatMap(g => g[1]);
const ADULT = ['Bleeding after sex', 'Pain during sex', 'Higher sex drive', 'Lower sex drive'];
// Sent to a partner only when "Intimate symptoms" is ticked.
const PRIVATE = [...new Set([...ADULT, ...GROUPS.at(-1)[1]])];
const PMOS_SIGNS = ['Acne', 'Oily skin', 'Extra hair growth', 'Hair loss', 'Dark skin patches', 'Tired'];
// These would point to PMOS, so they stay off the partner view once the setting is on.
const PMOS_PRIVATE = ['Extra hair growth', 'Hair loss', 'Dark skin patches'];
const MOODS = ['Calm', 'Happy', 'Energetic', 'Confident', 'Hopeful', 'Grateful', 'Excited', 'Loving', 'Focused', 'Sensitive', 'Irritable', 'Mood swings', 'Tearful', 'Angry', 'Anxious', 'Stressed', 'Overwhelmed', 'Low', 'Lonely', 'Unmotivated', 'Restless', 'Bored', 'Numb'];
const ENERGY = [['1', 'Very low'], ['2', 'Low'], ['3', 'Okay'], ['4', 'Good'], ['5', 'High']];
const LIMITS = { temp: [34, 42, 'a temperature between 34 and 42 °C'], weight: [30, 300, 'a weight between 30 and 300 kg'], sleep: [0, 24, 'hours between 0 and 24'] };
const FACTORS = ['Stress', 'Illness', 'Travel', 'Poor sleep', 'Hard exercise', 'New medication'];
const GOALS = [['track', 'Track my cycle'], ['conceive', 'Try for a baby'], ['peri', 'Track perimenopause']];
const CONTRA = [['none', 'None, or condoms'], ['copper', 'Copper IUD'], ['hormonal', 'Hormonal (pill, implant, hormonal IUD, injection)'], ['breastfeeding', 'None, but breastfeeding or recently gave birth']];
const opts = (list, v) => list.map(([k, t]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${t}</option>`).join('');
const card = (h, body) => `<section class="card">${h ? `<h2>${h}</h2>` : ''}${body}</section>`;

/* ---------- Look ---------- */
// Kept outside the encrypted data so the lock screen matches. It says nothing about health.
const dark = matchMedia('(prefers-color-scheme:dark)');
function theme() { let v = 'light'; try { v = localStorage.getItem('fern-theme') || 'light'; } catch { /* storage blocked */ } const on = v === 'dark' || v === 'auto' && dark.matches; document.documentElement.dataset.theme = on ? 'dark' : 'light'; $('meta[name=theme-color]').content = on ? '#3a252d' : '#fbe6ea'; return v; }
theme(); dark.addEventListener('change', theme);

/* ---------- Today ---------- */
const arc = (a, b, r = 92) => { const q = x => { const t = (x * 360 - 90) * Math.PI / 180; return `${(110 + r * Math.cos(t)).toFixed(1)} ${(110 + r * Math.sin(t)).toFixed(1)}`; }; return `M${q(a)}A${r} ${r} 0 ${(b - a) * 360 > 180 ? 1 : 0} 1 ${q(b)}`; };
/** The whole cycle as a circle. `segs` are [class, first day, last day], counted from 0. */
function ring(len, segs, at, label, inner) {
  const c = v => Math.min(1, Math.max(0, v / len)), deg = c(at + .5) * 360, cap = .0145, day = (x, r = 92) => { const t = (x * 360 - 90) * Math.PI / 180; return `${(110 + r * Math.cos(t)).toFixed(1)} ${(110 + r * Math.sin(t)).toFixed(1)}`; };
  const runs = []; for (const [k, x, y] of segs.filter(([, x, y]) => y >= x)) { const l = runs.at(-1); if (l && l[0] === k && x <= l[2] + 1) l[2] = Math.max(l[2], y); else runs.push([k, x, y]); }
  // Rounded ends reach past the line, so each stretch is drawn a little short.
  const seg = ([k, x, y]) => { let p = c(x) + cap, q = c(y + 1) - cap; if (q - p < .001) { p = (c(x) + c(y + 1)) / 2; q = p + .001; } return `<path class="${k}" d="${arc(p, q)}"/>`; };
  const dots = len <= 70 ? `<path class="rd" d="${Array.from({ length: len }, (_, n) => `M${day((n + .5) / len)}h0`).join('')}"/>` : '';
  return `<div class="ring"><svg viewBox="0 0 220 220" role="img" aria-label="${esc(label)}"><defs><linearGradient id="gp" gradientUnits="userSpaceOnUse" x1="118" y1="10" x2="195" y2="110"><stop class="s1" offset="0"/><stop class="s2" offset="1"/></linearGradient><linearGradient id="gx" gradientUnits="userSpaceOnUse" x1="20" y1="125" x2="100" y2="12"><stop class="s3" offset="0"/><stop class="s4" offset="1"/></linearGradient><linearGradient id="gf" gradientUnits="userSpaceOnUse" x1="200" y1="90" x2="60" y2="200"><stop class="s5" offset="0"/><stop class="s6" offset="1"/></linearGradient></defs><circle class="rt" cx="110" cy="110" r="92"/><path class="r1" d="M110 32v5"/>${dots}${runs.map(seg).join('')}<g transform="rotate(${deg.toFixed(1)} 110 110)"><g class="hand"><circle class="rs" cx="110" cy="18" r="14"/><circle class="rs" cx="110" cy="18" r="12.6"/><circle class="rn" cx="110" cy="18" r="11.5"/><circle class="rc" cx="110" cy="18" r="4"/></g></g></svg><div class="rin">${inner}</div></div>`;
}
const hero = ([a, b], sub, pic = '') => `${pic}<h1${b.length < 10 ? ' class="xl"' : ''}><small>${a}</small> ${b}</h1><p class="soft small">${sub}</p>`;
/** Marks for one day, shared by the week strip and the calendar. */
function mark(p, f, n) {
  const l = p.logs[E.toISO(n)], t = E.toN(today()), per = E.isBleed(l), ok = f && !f.overdue, pp = ok && !per && n > t && n >= f.next.lo && n <= f.next.hi, ex = pp && n === f.next.mid, fe = ok && showFertility(p) && f.window && n >= f.window.lo && n <= f.window.hi && !per, has = l && Object.keys(l).some(k => k !== 'u' && !(k === 'flow' && per));
  return { cls: `d ${per ? 'per' : ''} ${pp ? 'pp' : ''} ${ex ? 'px' : ''} ${fe ? 'fe' : ''} ${n === t ? 'now' : ''} ${has ? 'has' : ''}`, label: [fmt(n, { weekday: 'long', day: 'numeric', month: 'long' }), n === t && 'today', per && 'period', ex ? 'period expected' : pp && 'period may start', fe && 'likely fertile', has && 'has notes'].filter(Boolean).join(', ') };
}
function week(p, f) {
  const t = E.toN(today());
  return `<div class="cal week">${[-4, -3, -2, -1, 0, 1, 2].map(i => { const n = t + i, m = mark(p, f, n); return `<div><span aria-hidden="true">${i ? fmt(n, { weekday: 'short' }) : 'Today'}</span><button class="${m.cls}" data-act="log" data-date="${E.toISO(n)}" aria-label="${m.label}" ${i > 0 ? 'disabled' : ''}>${fmt(n, { day: 'numeric' })}</button></div>`; }).join('')}</div>`;
}
const tile = (h, body, cls = '', pic = '') => `<li class="tile ${cls}"><span class="badge">${art(pic)}</span><h3>${h}</h3>${body}</li>`;
const PAIN_TIP = '<p>Heat and gentle exercise both eased period pain in a review of 23 trials.</p><p class="small"><a href="https://doi.org/10.1186/s12906-019-2433-8" rel="noreferrer">Armour 2019</a></p>';
function tiles(p, f) {
  const t = E.toN(today()), out = [], l = p.logs[today()] || {}, ph = E.phase(p, f, today()), soon = f && !f.overdue && t >= f.next.lo - 7 && !E.isBleed(l), feel = [...(l.symptoms || []), ...(l.mood || [])];
  out.push(tile('How are you today?', `<p>${feel.length ? feel.slice(0, 4).map(esc).join(', ') + (feel.length > 4 ? ` and ${feel.length - 4} more` : '') : 'Add symptoms, mood and anything else.'}</p><button class="btn" data-act="log" data-date="${today()}">${feel.length ? 'Edit' : 'Add'}</button>`, 'a', 'feel'));
  const pat = f && !f.overdue && E.pattern(p, f.cd); if (pat) out.push(tile('Your pattern', `<p><strong>${esc(pat.name)}</strong> around this point in ${pat.hits} of your last ${pat.of} cycles.</p>`, 'b', 'pattern'));
  if (E.isBleed(l) || (l.symptoms || []).includes('Cramps')) out.push(tile('Easing cramps', PAIN_TIP, 'c', 'heat'));
  else if (soon) out.push(tile('Before your period', '<p>Some people notice changes in mood or body in the days before a period. Logging them shows whether you have a pattern.</p><p class="small"><a href="https://www.healthdirect.gov.au/premenstrual-syndrome-pms" rel="noreferrer">healthdirect on PMS</a></p>', 'c', 'calendar'));
  if (showFertility(p) && ph === 'Likely fertile days') out.push(tile('Why these days', '<p>Pregnancy is possible from sex on about six days: the five before ovulation and the day itself.</p><p class="small"><a href="https://doi.org/10.1056/NEJM199512073332301" rel="noreferrer">Wilcox 1995</a></p>', 'd', 'flower'));
  else if (ph && ph !== 'Period') out.push(tile('Why dates move', '<p>Most of the difference between cycles comes from the days before ovulation, so your next period is a range, not a date.</p><p class="small"><a href="https://doi.org/10.1038/s41746-019-0152-7" rel="noreferrer">Bull 2019</a></p>', 'd', 'calendar'));
  const fact = FACTS[t % FACTS.length]; out.push(tile('Today’s fact', `<p>${fact[0]}</p><p class="small"><a href="${fact[2]}" rel="noreferrer">${fact[1]}</a></p>`, 'b', 'sprig'));
  const rd = readable()[t % readable().length]; out.push(tile('Worth a read', `<p>${rd.t}</p><button class="btn" data-act="article" data-id="${rd.id}">Read</button>`, 'd', 'book'));
  out.push(tile('Something not right?', '<p>Check whether your symptoms are worth a doctor’s visit.</p><button class="btn" data-act="symcheck">Check symptoms</button>', 'a', 'care'));
  return `<ul class="tiles" tabindex="0" aria-label="For today">${out.join('')}</ul>`;
}
function periodButton(p, f) {
  const t = E.toN(today()); if (E.isBleed(p.logs[today()])) return '';
  const on = [1, 2].some(i => E.isBleed(p.logs[E.toISO(t - i)]));
  return on || !f || f.cd >= 15 ? `<button class="btn per wide" data-act="bleedtoday">${on ? 'Still on my period' : 'My period started today'}</button>` : '';
}
function ribbon(p, f) {
  const W = 340, H = 118, base = 84, last = f.next.hi - f.start + 1, x = d => 6 + (d - 1) * (W - 12) / last, w = (W - 12) / last;
  const fert = showFertility(p), top = Math.max(0.12, ...f.days.map(d => d.chance)), y = c => base - c / top * 66;
  const curve = fert ? `<path class="g" d="M${x(1)} ${base}${f.days.map(d => `L${(x(d.d) + w / 2).toFixed(1)} ${y(d.chance).toFixed(1)}`).join('')}L${x(f.days.length) + w} ${base}Z"/>` : '';
  const blocks = f.days.filter(d => E.isBleed(p.logs[E.toISO(d.n)])).map(d => `<rect class="gp" x="${x(d.d) + 1}" y="${base}" width="${Math.max(2, w - 2)}" height="12" rx="3"/>`).join('');
  const a = f.next.lo - f.start + 1, tx = x(f.cd) + w / 2;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cycle timeline. Today is day ${f.cd}. Next period expected ${fmt(f.next.mid)}.${fert ? ` Ovulation expected ${fmt(f.ovulation.mid)}.` : ''}">
  <line class="gb" x1="6" x2="${W - 6}" y1="${base}" y2="${base}"/>${curve}${blocks}
  <rect class="gn" x="${x(a)}" y="${base}" width="${(f.next.hi - f.next.lo + 1) * w}" height="12" rx="3"/>
  <line class="gt" x1="${tx}" x2="${tx}" y1="14" y2="${base + 12}"/><text class="gl" x="${Math.min(W - 24, Math.max(20, tx))}" y="10" text-anchor="middle">Today</text>
  <text x="6" y="${H - 6}">${fmt(f.start)}</text><text x="${W - 6}" y="${H - 6}" text-anchor="end">Period expected ${fmt(f.next.mid)}</text></svg>`;
}
/** One date for each estimate, with how far out it could be. */
const dayName = n => fmt(n, { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
const give = ([lo, hi], mid) => plural(Math.max(1, hi - mid, mid - lo), 'day');
const expected = (n, t) => n - t <= 1 ? ['Period expected', 'Any day now'] : ['Period expected', dayName(n)];
const until = (n, t) => n - t > 1 ? `In ${plural(n - t, 'day')}<br>` : '';
function headline(p, f) {
  if (E.isBleed(p.logs[today()])) return ['Period', `Day ${f.cd}`];
  if (f.lateBy > 0 && !p.pmos) return ['Later than usual by about', plural(f.lateBy, 'day')];
  return expected(f.next.mid, E.toN(today()));
}
function gapCard(p) {
  const g = E.openGap(p); if (!g) return '';
  return `<section class="note" id="gap"><h2>Did you forget to log a period?</h2><p>There are ${g.len} days between the periods you logged on ${fmt(g.start)} and ${fmt(g.start + g.len)}, much longer than usual for you.</p><button class="btn wide" data-act="addperiod">Add the missing period</button><button class="btn wide" data-act="gap" data-k="${g.key}" data-v="missed">I forgot, and don’t know the dates</button><button class="btn wide" data-act="gap" data-k="${g.key}" data-v="long">No, it was one long cycle</button></section>`;
}
function recordCard(p) {
  const r = E.trackRecord(p); if (!r) return '';
  const say = o => o === 0 ? 'on the day' : `${plural(Math.abs(o), 'day')} ${o > 0 ? 'later' : 'earlier'}`, near = r.filter(x => Math.abs(x.off) <= 2).length;
  return `<h3>Track record</h3><p><strong>${near} of your last ${r.length}</strong> periods came within 2 days of the date Fern gave.</p><ul class="plain small">${r.map(x => `<li>Cycle from ${fmt(x.start)}: period came ${say(x.off)}</li>`).reverse().join('')}</ul><p class="small soft">Worked out on this device by replaying your logs: what today’s Fern would have said on day 1 of each cycle.</p>`;
}
function checksCard(p) {
  const c = E.checks(p, today());
  return c.length ? `<section class="note"><h2>Worth raising with a doctor</h2><ul>${c.map(x => `<li>${esc(x.text)} <span class="small">(${x.why})</span></li>`).join('')}</ul><p class="small">This is a prompt, not a diagnosis. Get urgent care for heavy bleeding with dizziness or weakness.</p></section>` : '';
}
function viewToday() {
  const p = P(), t = today();
  if (E.activePregnancy(p)) return viewPregnant(p);
  const f = E.forecast(p, t), pause = E.paused(p), log = p.logs[t] || {};
  const logBtn = `<button class="btn pri wide" data-act="log" data-date="${t}">${Object.keys(log).some(k => k !== 'u') ? 'Edit today’s log' : 'Log today'}</button>` + pillCard(p);
  let h = '';
  if (pause) h = `<h1>${log.flow ? 'Bleeding logged today' : 'Tracking without predictions'}</h1><p class="soft">${pause === 'hormonal' ? 'Hormonal contraception changes or stops ovulation, so cycle predictions would be misleading.' : 'Cycles are hard to predict after birth or while breastfeeding, and you can ovulate before your first period returns.'} You can still log everything.</p>${logBtn}`;
  else {
    if (f && !f.overdue) {
      const ph = E.phase(p, f, t), len = f.next.hi - f.start + 1, bl = f.days.filter(d => E.isBleed(p.logs[E.toISO(d.n)])).map(d => d.d - 1), fert = showFertility(p) && f.window;
      const segs = [...(fert ? [['rf', f.window.lo - f.start, f.window.hi - f.start]] : []), ['rx', f.next.lo - f.start, len - 1], ...bl.map(d => ['rp', d, d])];
      h = `<p class="date">${fmt(t, { weekday: 'long', day: 'numeric', month: 'long' })}</p>${week(p, f)}` + ring(len, segs, f.cd - 1, `Cycle day ${f.cd}. Next period expected ${fmt(f.next.mid)}.${fert ? ` Ovulation expected ${fmt(f.ovulation.mid)}.` : ''}`, hero(headline(p, f), `${ph === 'Period' || f.lateBy > 0 && !p.pmos ? '' : until(f.next.mid, E.toN(t))}Cycle day ${f.cd}${ph && ph !== 'Period' && showFertility(p) ? `<br>${ph}` : ''}`, art(ph === 'Period' ? 'period' : ph === 'Likely fertile days' && showFertility(p) ? 'bloom' : ph === 'After ovulation' ? 'leaf' : 'bud')))
        + `<div class="key mid"><span><i class="k1"></i>Period</span>${fert ? '<span><i class="k5"></i>Likely fertile</span>' : ''}<span><i class="k4"></i>Period may start</span></div>` + periodButton(p, f) + logBtn + tiles(p, f) + (p.goal === 'peri' ? periCard(p) : '');
      h += `<div class="two" id="stats"><section class="card"><p class="small soft">Next period</p><p class="big">${dayName(f.next.mid)}</p><p class="small soft">Give or take ${give([f.next.lo, f.next.hi], f.next.mid)}</p></section>`;
      h += showFertility(p) ? `<section class="card"><p class="small soft">Chance of conceiving today</p><p class="big">${E.band(f.today.chance)}, ${pct(f.today.chance)}</p><p class="small soft">From unprotected sex today</p></section></div>` : `<section class="card"><p class="small soft">Usual cycle</p><p class="big">${Math.round(f.model.mean)} days</p><p class="small soft">${f.model.n ? `From ${plural(f.model.n, 'cycle')} logged` : 'A starting estimate'}</p></section></div>`;
      if (showFertility(p)) h += fertilityCard(p, f);
      if (f.lateBy >= 3 && Object.keys(p.logs).some(d => E.toN(d) >= f.start && p.logs[d].sex === 'unprotected')) h += card('Could you be pregnant?', '<p>Your period is later than usual and you logged unprotected sex. A home pregnancy test can tell you.</p>');
    } else if (f) h = `<h1>Day ${f.cd}, period not logged</h1>${week(p, f)}<p class="soft">It is well past the expected date, so Fern has stopped predicting. If you had a period, add it. If not, consider a pregnancy test.${p.goal === 'peri' ? ' Skipped periods are common in perimenopause.' : ''}</p>${periodButton(p, f)}${logBtn}<button class="btn wide" data-act="addperiod">Add a missed period</button>`;
    else if (E.awaitingPeriod(p)) h = `<h1>Predictions are paused</h1><p class="soft">They will restart when you log your next period. Ovulation can return before then.</p><button class="btn pri wide" data-act="log" data-date="${t}">Log today</button>`;
    else h = `${art('garden')}<h1>Log a period to begin</h1><p class="soft">Add the first day of your last period and Fern can estimate what comes next.</p><button class="btn pri wide" data-act="addperiod">Add a past period</button><button class="btn wide" data-act="log" data-date="${t}">Log today</button>`;
  }
  h = gapCard(p) + h;
  if (p.goal === 'peri' && !(f && !f.overdue)) h += periCard(p);
  if (!young(p) && Object.entries(p.logs).some(([d, l]) => l.ptest === 'positive' && E.toN(t) - E.toN(d) < 60 && !(p.pregnancies || []).some(x => x.ended && x.ended >= d))) h = card('You logged a positive test', '<p>Switch to pregnancy mode for your weeks, due date and checkups.</p><button class="btn pri wide" data-act="startpreg">Start pregnancy mode</button>') + h;
  return h + calendarNudge(p) + checksCard(p) + backupNudge();
}
/** Simple line chart. Points are [x, value]; `lab` turns an x into its label. */
function line(pts, label, lab, dp = 1) {
  const vs = pts.map(x => x[1]), pad = Math.max(.1, (Math.max(...vs) - Math.min(...vs)) * .08), lo = Math.min(...vs) - pad, hi = Math.max(...vs) + pad, a = pts[0][0], z = pts.at(-1)[0], x = d => 42 + (d - a) / Math.max(1, z - a) * 286, y = v => 84 - (v - lo) / (hi - lo) * 74;
  return `<svg class="chart" viewBox="0 0 340 104" role="img" aria-label="${label}, from ${Math.min(...vs)} to ${Math.max(...vs)}"><text x="0" y="16">${Math.max(...vs).toFixed(dp)}</text><text x="0" y="84">${Math.min(...vs).toFixed(dp)}</text><polyline class="tl" points="${pts.map(q => `${x(q[0]).toFixed(1)},${y(q[1]).toFixed(1)}`).join(' ')}"/>${pts.map(q => `<circle class="tp" cx="${x(q[0]).toFixed(1)}" cy="${y(q[1]).toFixed(1)}" r="3"/>`).join('')}<text x="42" y="102">${lab(a)}</text><text x="328" y="102" text-anchor="end">${lab(z)}</text></svg>`;
}
function tempChart(p, f) {
  const pts = f.days.filter(d => +p.logs[E.toISO(d.n)]?.temp).map(d => [d.d, +p.logs[E.toISO(d.n)].temp]); if (pts.length < 3) return '';
  return `<h3>Temperature, °C</h3>${line(pts, 'Waking temperature', d => `Day ${d}`)}<p class="small soft">${f.ev.some(e => e.kind === 'Temperature rise') ? 'A lasting rise shows, which suggests you have ovulated.' : 'No lasting rise yet. A rise that stays up for 3 days suggests ovulation has happened.'}</p>`;
}
function fertilityCard(p, f) {
  const c = E.cycleChance(p, f), a = E.age(p, today()), sure = f.ev.length;
  let b = ribbon(p, f) + `<p class="small soft">${f.ovulation.mid < E.toN(today()) ? 'Ovulation was probably' : 'Ovulation expected'}</p><p class="big">${dayName(f.ovulation.mid)}</p><p>Give or take ${give([f.ovulation.lo, f.ovulation.hi], f.ovulation.mid)}. The two days before it and the day itself usually have the highest chance.</p>`;
  b += `<p class="small soft">${sure ? `Sharpened by: ${f.ev.map(e => e.kind.toLowerCase()).join(', ')}.` : 'Based on dates alone. Logging ovulation tests, mucus or temperature makes this sharper.'}${f.luteal.n ? ` Uses your own time from ovulation to period, about ${plural(Math.round(f.luteal.mean), 'day')}, learned from ${plural(f.luteal.n, 'cycle')}.` : ''}</p>`;
  const t = E.toN(today()), next = f.days.filter(d => d.n >= t && d.n < t + 7), best = Math.max(...next.map(d => d.chance));
  if (next.length > 1) b += `<h3>Chance for the next ${next.length} days</h3><ul class="bars">${next.map(d => `<li><span>${d.n === t ? 'Today' : fmt(d.n, { weekday: 'short', day: 'numeric' })}</span><svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><rect class="hb" width="100" height="8" rx="4"/><rect class="hf" width="${Math.min(100, d.chance / .33 * 100)}" height="8" rx="4"/></svg><strong>${pct(d.chance)}</strong></li>`).join('')}</ul>${best >= .03 ? `<p class="small soft">Highest in this list: ${fmt(next.find(d => d.chance === best).n, { weekday: 'long', day: 'numeric', month: 'short' })}. A full bar is 33%, the highest day in the main study.</p>` : ''}`;
  b += tempChart(p, f);
  const past = E.cycles(p).done.filter(x => x.usable).slice(-6).map(x => E.pastOvulation(p, x) - x.start + 1);
  if (past.length > 1) b += `<h3>Your past cycles</h3><p>Ovulation was probably between day ${Math.min(...past)} and day ${Math.max(...past)}. ${Math.max(...past) - Math.min(...past) > 4 ? 'That moves a fair bit, so ovulation tests or temperature would help.' : 'That is fairly steady.'}</p><p class="small soft">Worked out from your logged signs, or counted back from the next period.</p>`;
  if (c !== null) b += `<h3>This cycle so far</h3><p>About <strong>${pct(c)}</strong>, from the unprotected sex you logged. Even with ideal timing, about 37% of cycles led to conception in the main study.</p>`;
  if (p.pmos) b += '<h3>With PMOS</h3><p>These chances assume you ovulate this cycle. With PMOS some cycles have no ovulation, so your real chance may be lower.</p><p>Ovulation tests can be positive without ovulation, so Fern gives them less weight. A temperature rise is better evidence that it happened.</p>';
  if (p.goal === 'conceive') b += `<h3>What helps</h3><p>Sex every 1 to 2 days across the likely fertile days gives the best chance. 2 to 3 times a week through the cycle is nearly as good.</p>`;
  if (a >= 35) b += '<p class="small soft">These figures come from healthy women of mixed ages. Chances per day at 35 to 39 were about half those at 19 to 26, so yours may be lower.</p>';
  return card('Likely fertile days', b + '<p class="small"><strong>Do not use this as contraception.</strong> “Lower” does not mean safe: ovulation can move without warning, even in regular cycles.</p>');
}
function backupNudge() {
  const n = state.profiles.reduce((s, p) => s + Object.keys(p.logs).length, 0), old = !state.backedUp || Date.now() - state.backedUp > 30 * E.DAY;
  return n > 14 && old ? card('Back up your data', '<p>Everything is stored only on this device. If you lose it, the data is gone.</p><button class="btn wide" data-act="export">Save a backup</button>') : '';
}
function weekCard(w, now = w) {
  const x = WEEKS[w]; if (!x) return '';
  return `<section class="card" id="week"><div class="top"><button class="btn" data-act="pweek" data-w="${w - 1}" data-now="${now}" aria-label="Previous week" ${WEEKS[w - 1] ? '' : 'disabled'}>${icon('left')}</button><h2>Week ${w}${w === now ? '' : w < now ? ', past' : ', ahead'}</h2><button class="btn" data-act="pweek" data-w="${w + 1}" data-now="${now}" aria-label="Next week" ${WEEKS[w + 1] ? '' : 'disabled'}>${icon('right')}</button></div><div class="pic">${baby(w)}</div><p class="small soft mid">A simple drawing, not to scale</p><h3>Your baby</h3><p>${x[0]}</p><h3>You</h3><p>${x[1]}</p><p class="small"><a href="https://www.pregnancybirthbaby.org.au/pregnancy-at-week-${w}" target="_blank" rel="noreferrer">More on week ${w} from Pregnancy, Birth and Baby</a></p></section>`;
}
function viewPregnant(p) {
  const g = E.pregnancy(p, today()), left = g.due - E.toN(today());
  const v = E.VISITS.map(([a, b, n, d]) => `<li class="${g.week > b ? 'done' : ''}"><strong>${a === b ? `Week ${a}` : `Weeks ${a} to ${b}`}: ${n}</strong>${g.week >= a && g.week <= b ? ' <strong>(now)</strong>' : ''}<br><span class="small">${d}</span></li>`).join('');
  return `<p class="date">${fmt(today(), { weekday: 'long', day: 'numeric', month: 'long' })}</p>${ring(280, [['rg', 0, Math.min(279, Math.max(0, g.g))]], Math.min(279, Math.max(0, g.g)), `${g.week} weeks of 40`, hero(['Pregnant', `${g.week} weeks`], `and ${plural(g.day, 'day')}<br>Trimester ${g.trimester}`))}
  <p class="mid">Due <strong>${fmt(g.due, { day: 'numeric', month: 'long', year: 'numeric' })}</strong>${left > 0 ? `, ${plural(left, 'day')} to go` : ''}</p>
  ${g.byScan ? '' : '<p class="small soft">Estimated from your last period. A dating scan is more accurate; add its date when you have it.</p>'}
  <button class="btn pri wide" data-act="log" data-date="${today()}">Log today</button><button class="btn wide" data-act="editpreg">Due date and pregnancy settings</button>
  ${weekCard(g.week)}
  <section class="note"><h2>When to call straight away</h2><p><strong>If your baby is moving less or has stopped moving, contact your midwife, maternity unit or doctor now. Do not wait until tomorrow.</strong></p><details><summary>Other warning signs</summary><ul><li>Vaginal bleeding, or clear fluid leaking</li><li>Severe tummy pain, or an injury to your tummy</li><li>Blurred vision, sudden swelling, or a headache that will not go away</li><li>Fever or chills</li><li>Shortness of breath or a racing heartbeat</li><li>Pain or swelling in one leg</li></ul></details>
  <p>Emergency: <a href="tel:000">000</a>. Pregnancy, Birth and Baby: <a href="tel:1800882436">1800 882 436</a>, 7am to midnight AET.</p></section>
  ${card('Checkups and tests', `<ul class="plain">${v}</ul><p class="small soft">A general Australian guide. None are compulsory and your own schedule may differ.</p>`)}${backupNudge()}`;
}

/* ---------- Calendar ---------- */
function viewCalendar() {
  const p = P(), t = E.toN(today()); month ||= today().slice(0, 7);
  const preg = E.activePregnancy(p), f = preg ? null : E.forecast(p, today()), ok = f && !f.overdue, fert = ok && showFertility(p) && f.window;
  if (preg) editing = null;
  const sw = `<div class="seg" role="group" aria-label="Calendar view"><button data-act="calview" aria-pressed="${!year}">Month</button><button data-act="calview" data-year="1" aria-pressed="${year}">Year</button></div>`;
  if (year) return sw + viewYear(p, f);
  const [y, m] = month.split('-').map(Number), first = E.toN(`${month}-01`), len = new Date(Date.UTC(y, m, 0)).getUTCDate(), pad = (new Date(first * E.DAY).getUTCDay() + 6) % 7;
  let g = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<span>${d}</span>`).join('') + '<span></span>'.repeat(pad);
  for (let i = 0; i < len; i++) {
    const n = first + i, k = mark(p, f, n);
    g += `<button class="${k.cls}" data-act="${editing ? 'toggle' : 'log'}" data-date="${E.toISO(n)}" aria-label="${k.label}" ${n > t ? 'disabled' : ''}>${i + 1}</button>`;
  }
  return `${sw}<div class="top"><button class="btn" data-act="month" data-by="-1" aria-label="Previous month">${icon('left')}</button><h1>${fmt(first, { month: 'long', year: 'numeric' })}</h1><button class="btn" data-act="month" data-by="1" aria-label="Next month">${icon('right')}</button></div>
  ${card('', `<div class="cal">${g}</div><div class="key"><span><i class="k1"></i>Period</span>${ok ? '<span><i class="k2 px"></i>Period expected</span><span><i class="k2"></i>Could also start</span>' : ''}${fert ? '<span><i class="k3"></i>Likely fertile</span>' : ''}<span>Dot: other notes</span></div>`)}
  <p class="soft small" role="status">${editing ? 'Tap each day you had your period. Tap again to clear it.' : 'Tap a day to add or change its log.'}</p>${preg ? '' : `<button class="btn wide ${editing ? 'pri' : 'per'}" data-act="editdays">${editing ? 'Done' : 'Edit period days'}</button>`}`;
}
function viewYear(p, f) {
  const [y] = month.split('-').map(Number), t = E.toN(today()); let h = '';
  for (let m = 0; m < 12; m++) {
    const first = Date.UTC(y, m, 1) / E.DAY, len = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), pad = (new Date(first * E.DAY).getUTCDay() + 6) % 7; let c = '', n = 0;
    for (let i = 0; i < len; i++) { const k = mark(p, f, first + i).cls.split(' '), on = ['per', 'pp', 'fe'].find(x => k.includes(x)) || ''; if (on === 'per') n++; c += `<rect class="y ${on} ${first + i === t ? 'yt' : ''}" x="${((i + pad) % 7) * 14 + 1.5}" y="${Math.floor((i + pad) / 7) * 14 + 1.5}" width="11" height="11" rx="5.5"/>`; }
    h += `<button class="mon" data-act="gomonth" data-m="${y}-${String(m + 1).padStart(2, '0')}" aria-label="${fmt(first, { month: 'long', year: 'numeric' })}, ${plural(n, 'period day')}"><strong>${fmt(first, { month: 'short' })}</strong><svg viewBox="0 0 98 84" aria-hidden="true">${c}</svg></button>`;
  }
  return `<div class="top"><button class="btn" data-act="month" data-by="-12" aria-label="Previous year">${icon('left')}</button><h1>${y}</h1><button class="btn" data-act="month" data-by="12" aria-label="Next year">${icon('right')}</button></div>${card('', `<div class="year">${h}</div>`)}<p class="soft small">Tap a month to open it.</p>`;
}

/* ---------- Log sheet ---------- */
function chips(field, list, cur, multi, cls = '') {
  return `<div class="chips">${list.map(o => { const [k, t] = Array.isArray(o) ? o : [o, o], on = multi ? cur?.includes(k) : cur === k; return `<button type="button" class="chip ${cls}" data-act="chip" data-field="${field}" data-val="${esc(k)}" data-multi="${multi ? 1 : ''}" aria-pressed="${!!on}">${esc(t)}</button>`; }).join('')}</div>`;
}
function openLog(d) {
  sheetDate = d; const p = P(), l = p.logs[d] || {}, adult = !young(p), groups = [...(p.pmos ? [['PMOS signs', PMOS_SIGNS]] : []), ...GROUPS.map(([g, x]) => [g, x.filter(s => (adult || !ADULT.includes(s)) && !(p.pmos && PMOS_SIGNS.includes(s)))]), ...(p.custom?.length ? [['Your own', p.custom]] : [])];
  const preg = !!E.activePregnancy(p), pos = sheet.scrollTop, was = sheet.open;
  sheet.innerHTML = `<div class="shh"><button class="btn" data-act="shift" data-by="-1" aria-label="Previous day">${icon('left')}</button><h2 id="sheet-title" tabindex="-1" autofocus>${d === today() ? 'Today' : fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })}</h2><button class="btn" data-act="shift" data-by="1" aria-label="Next day" ${d >= today() ? 'disabled' : ''}>${icon('right')}</button></div>
  <div class="sh">${preg && l.flow ? '<p class="note"><strong>Bleeding in pregnancy: contact your midwife, doctor or hospital immediately.</strong></p>' : ''}
  <h3>Bleeding</h3>${chips('flow', FLOW, l.flow, false, 'p')}
  <h3>Symptoms</h3><div class="find"><input id="custom" type="search" maxlength="30" autocomplete="off" enterkeyhint="done" aria-label="Find or add a symptom" placeholder="Find or add a symptom"><button class="btn" data-act="addsym">Add</button></div>
  <div id="syms">${groups.map(([g, x], i) => { const n = x.filter(q => l.symptoms?.includes(q)).length; return `<details ${n || !i || g === 'Your own' ? 'open' : ''}><summary>${g}${n ? ` (${n})` : ''}</summary>${chips('symptoms', x, l.symptoms, true)}</details>`; }).join('')}<p class="small soft" id="nosym" hidden>Not in the list. Tap Add to create it.</p></div>
  <h3>Pain, 0 to 10</h3>${chips('pain', [...Array(11).keys()].map(String), l.pain, false)}
  <h3>Mood</h3>${chips('mood', MOODS, l.mood, true)}
  <h3>Energy</h3>${chips('energy', ENERGY, l.energy)}
  <details ${l.sleep || l.water || l.weight ? 'open' : ''}><summary>Sleep, water${grown(p) ? ' and weight' : ''}</summary>
  <label class="f">Sleep, hours<input data-in="sleep" type="number" inputmode="decimal" step="0.25" min="0" max="24" value="${esc(l.sleep)}"></label>
  <div class="top"><span><strong>Water</strong>, glasses</span><span class="step"><button class="btn" data-act="water" data-by="-1" aria-label="One glass less">${icon('minus')}</button><output id="water">${l.water || 0}</output><button class="btn" data-act="water" data-by="1" aria-label="One glass more">${icon('plus')}</button></span></div>
  ${grown(p) ? `<label class="f">Weight, kg<small>Optional. Never shared</small><input data-in="weight" type="number" inputmode="decimal" step="0.1" min="30" max="300" value="${esc(l.weight)}"></label>` : ''}</details>
  <h3>Things that can shift a cycle</h3>${chips('factors', FACTORS, l.factors, true)}
  ${adult ? `<h3>Sex</h3>${chips('sex', [['protected', 'Protected'], ['unprotected', 'Unprotected']], l.sex)}` : ''}
  ${adult && !preg ? `<details ${showFertility(p) || l.lh || l.mucus || l.temp ? 'open' : ''}><summary>Fertility signs</summary>
  <h3>Ovulation test</h3>${chips('lh', [['negative', 'Negative'], ['positive', 'Positive']], l.lh)}
  <h3>Cervical mucus</h3>${chips('mucus', [['dry', 'Dry'], ['sticky', 'Sticky'], ['creamy', 'Creamy'], ['eggwhite', 'Clear, stretchy']], l.mucus)}
  <label class="f">Waking temperature, °C<small>Taken before getting up</small><input data-in="temp" type="number" inputmode="decimal" step="0.01" min="34" max="42" value="${esc(l.temp)}"></label>
  <h3>Ovulation</h3>${chips('ovulation', [['yes', 'Confirmed today (scan or doctor)']], l.ovulation)}</details>` : ''}
  ${adult ? `<h3>Pregnancy test</h3>${chips('ptest', [['negative', 'Negative'], ['positive', 'Positive']], l.ptest)}` : ''}
  ${p.remind?.pill || l.pill ? `<h3>Pill or medicine</h3>${chips('pill', [['taken', 'Taken'], ['missed', 'Missed']], l.pill)}` : ''}
  <label class="f">Medication or supplements<input data-in="meds" maxlength="200" value="${esc(l.meds)}"></label>
  <label class="f">Notes<textarea data-in="notes" rows="3" maxlength="2000">${esc(l.notes)}</textarea></label>
  <button class="btn pri wide" data-act="close">Done</button></div>`;
  if (!was) sheet.showModal(); else sheet.scrollTop = pos;
}
function setLog(d, k, v) { const l = P().logs[d] ||= {}; if (v === undefined || v === '' || (Array.isArray(v) && !v.length)) delete l[k]; else l[k] = v; l.u = Date.now(); if (Object.keys(l).length === 1) delete P().logs[d]; save(); }
function dialog(title, body) { sheetDate = null; sheet.innerHTML = `<div class="shh"><h2 id="sheet-title" tabindex="-1" autofocus>${title}</h2><button class="btn" data-act="close">Close</button></div><div class="sh">${body}</div>`; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }

/* ---------- Symptom check ---------- */
// Answers stay on screen only; nothing here is saved or shared.
function symList() {
  if (E.activePregnancy(P())) return dialog('Symptom check', '<p>This check is not made for pregnancy. For any bleeding, severe pain, fever or change in your baby’s movements, contact your midwife, doctor or hospital now.</p><p>For other worries, call Pregnancy, Birth and Baby on <a href="tel:1800882436">1800 882 436</a>.</p>');
  dialog('Symptom check', `<p>Choose what is bothering you. This shows when to get care, using Australian Government advice. It cannot tell you what is wrong.</p>${CHECKS.map(c => `<button class="btn wide" data-act="symtopic" data-id="${c.id}">${c.name}</button>`).join('')}<p class="small soft">Very unwell now? Call <a href="tel:000">000</a>. To talk to a nurse at any hour, call healthdirect on <a href="tel:1800022222">1800 022 222</a>.</p>`);
}
function symTopic(id) {
  const c = CHECKS.find(x => x.id === id), kid = young(P());
  dialog(c.name, `<p>Tick anything that is true for you.</p>${c.signs.filter(x => !kid || !x[2]).map(([lv, t]) => `<label class="tog"><input type="checkbox" switch data-sym="${lv}"><span>${t}</span></label>`).join('')}<div id="symres" role="status">${symResult(c, 0)}</div><p class="small soft">Your answers are not saved. From healthdirect: ${c.src.map(([n, u]) => `<a href="${u}" target="_blank" rel="noreferrer">${n}</a>`).join(', ')}.</p><button class="btn wide" data-act="symcheck">Check something else</button>`);
  sheet.querySelector('#symres').dataset.id = id;
}
function symResult(c, lv) {
  if (lv === 3) return '<section class="note urgent"><h2>Get help now</h2><p>If you are in immediate danger, call <a href="tel:000">000</a>. To talk to someone now, call Lifeline on <a href="tel:131114">13 11 14</a> or Suicide Call Back Service on <a href="tel:1300659467">1300 659 467</a>.</p></section>';
  if (lv === 2) return '<section class="note urgent"><h2>Get care today</h2><p>Go to a Medicare Urgent Care Clinic or a hospital emergency department. If you collapse or feel very unwell, call <a href="tel:000">000</a>.</p><p>Not sure? Call healthdirect on <a href="tel:1800022222">1800 022 222</a>, any time.</p></section>';
  if (lv === 1) return `<section class="note"><h2>Book a doctor</h2><p>What you ticked is worth a visit. You could ask about ${c.ask}.</p><p>Take your cycle summary from Insights with you.</p></section>`;
  return '<p class="soft">Nothing ticked yet. If you are worried, see a doctor even if nothing here fits.</p>';
}

/* ---------- Insights ---------- */
function bodyCard(p) {
  const t = E.toN(today()), rows = Object.entries(p.logs).map(([d, l]) => [E.toN(d), l]).filter(([n]) => n > t - 90 && n <= t).sort((a, b) => a[0] - b[0]), get = k => rows.filter(([, l]) => l[k] !== undefined).map(([n, l]) => [n, +l[k]]), avg = a => a.reduce((x, y) => x + y[1], 0) / a.length;
  const kg = grown(p) ? get('weight') : [], en = get('energy'), sl = get('sleep'), wa = get('water'); if (kg.length < 2 && en.length < 3 && sl.length < 3 && wa.length < 3) return '';
  let h = ''; if (en.length >= 3) { const on = en.filter(([n]) => E.isBleed(p.logs[E.toISO(n)])), off = en.filter(([n]) => !E.isBleed(p.logs[E.toISO(n)])), w = v => ENERGY[Math.round(v) - 1][1].toLowerCase(); h += `<h3>Energy</h3>${line(en, 'Energy, 1 to 5', n => fmt(n), 0)}${on.length > 1 && off.length > 1 ? (w(avg(on)) === w(avg(off)) ? '<p>About the same on your period as on other days.</p>' : `<p>Usually ${w(avg(on))} on your period and ${w(avg(off))} on other days.</p>`) : ''}`; }
  if (kg.length >= 2) h += `<h3>Weight, kg</h3>${line(kg, 'Weight in kilograms', n => fmt(n))}`;
  const r = [sl.length >= 3 && ['Average sleep', `${avg(sl).toFixed(1)} hours`], wa.length >= 3 && ['Average water', `${avg(wa).toFixed(1)} glasses`]].filter(Boolean); if (r.length) h += `<table>${r.map(([a, b]) => `<tr><th scope="row">${a}</th><td>${b}</td></tr>`).join('')}</table>`;
  return card('Body, last 90 days', h);
}
/* ---------- Perimenopause ---------- */
function periCard(p) {
  const st = E.menopauseStage(p, today()), t = E.toN(today()), a = E.age(p, today()), mon = t - (new Date(t * E.DAY).getUTCDay() + 6) % 7, wk = Array.from({ length: 12 }, (_, i) => { const s = mon - (11 - i) * 7; let n = 0; for (let d = s; d < s + 7; d++) { const l = p.logs[E.toISO(d)]; if ([...(l?.symptoms || []), ...(l?.mood || [])].some(x => PERI.includes(x))) n++; } return n; });
  const cnt = {}; for (const [d, l] of Object.entries(p.logs)) if (E.toN(d) > t - 84) for (const x of [...(l.symptoms || []), ...(l.mood || [])]) if (PERI.includes(x)) cnt[x] = (cnt[x] || 0) + 1;
  const top = Object.entries(cnt).sort((x, y) => y[1] - x[1]).slice(0, 4);
  return card('Perimenopause', `${st ? `<p class="big">${STAGES[st][0]}</p><p>${STAGES[st][1]}</p>${['early', 'late'].includes(st) ? '<p class="small soft">Only if every period is logged. Other things can cause this too, so it is a pattern to discuss, not a diagnosis.</p>' : ''}` : `<p>${E.paused(p) ? 'Hormonal contraception and breastfeeding change bleeding, so Fern cannot read a pattern from your periods.' : 'Log your periods to see how your cycles are changing.'} You can still track symptoms.</p>`}
  <h3>Days with symptoms, last 12 weeks</h3><svg class="chart" viewBox="0 0 340 78" role="img" aria-label="Days with symptoms each week, oldest first: ${wk.join(', ')}">${wk.map((n, i) => `<rect class="hb" x="${i * 28 + 4}" y="4" width="20" height="56" rx="6"/>${n ? `<rect class="gp" x="${i * 28 + 4}" y="${60 - n * 8}" width="20" height="${n * 8}" rx="6"/>` : ''}`).join('')}<text x="4" y="75">12 weeks ago</text><text x="332" y="75" text-anchor="end">This week</text></svg>
  ${top.length ? `<p>Most often: ${top.map(([x, n]) => `${x.toLowerCase()} (${plural(n, 'day')})`).join(', ')}.</p>` : ''}
  <p><strong>Pregnancy is still possible</strong> until menopause is confirmed.</p>${a !== null && a < 45 && ['early', 'late', 'post'].includes(st) ? '<p class="note">You are under 45, so it is worth seeing a doctor about changing or missing periods.</p>' : ''}
  <button class="btn wide" data-act="article" data-id="peri">Understand perimenopause</button><p class="small soft">${PERI_SRC.map(([n, u]) => `<a href="${u}" target="_blank" rel="noreferrer">${n}</a>`).join(', ')}</p>`);
}

/* ---------- Articles ---------- */
const readable = () => ARTICLES.filter(a => !a.adult || !young(P()));
const learnCard = () => card('Learn', `<ul class="plain learn">${readable().map(a => `<li><button data-act="article" data-id="${a.id}"><span class="badge">${art({ leaf: 'sprig', bloom: 'flower', bud: 'sprig', period: 'drop' }[a.pic] || a.pic)}</span><span>${a.t}</span>${icon('right', 'go')}</button></li>`).join('')}</ul>`);
function openArticle(id) {
  const a = readable().find(x => x.id === id); if (!a) return;
  dialog(a.t, `<div class="pic">${art(a.pic)}</div>${a.p.map(x => `<p>${x}</p>`).join('')}<p class="small soft">General information, not medical advice. Sources: ${a.s.map(([n, u]) => `<a href="${u}" target="_blank" rel="noreferrer">${n}</a>`).join(', ')}.</p>`);
}

/* ---------- Questions for two ---------- */
const cleanQuiz = q => Object.fromEntries(QUIZ.filter(([k, , o]) => Number.isInteger(q?.[k]) && q[k] >= 0 && q[k] < o.length).map(([k]) => [k, q[k]]));
/** Someone's answer stays hidden until you have answered too. `side` is mine or got. */
function quizCard(mine, theirs, who, side) {
  mine ||= {}; theirs ||= {}; const done = QUIZ.filter(([k]) => k in mine), next = QUIZ.filter(([k]) => !(k in mine)).sort((a, b) => (b[0] in theirs) - (a[0] in theirs))[0];
  return `<section class="card" id="quiz"><h2>Questions for two</h2>${next ? `<h3>${next[1]}</h3>${next[0] in theirs ? `<p class="small soft">${who} has answered. Answer to see it.</p>` : ''}<div class="chips">${next[2].map((o, i) => `<button class="chip" data-act="quiz" data-side="${side}" data-q="${next[0]}" data-v="${i}">${o}</button>`).join('')}</div>` : '<p>You have answered them all.</p>'}
  ${done.length ? `<details><summary>Answers (${done.length})</summary><ul class="plain">${done.map(([k, q, o]) => `<li><strong>${q}</strong><br>You: ${o[mine[k]]}<br>${who}: ${k in theirs ? o[theirs[k]] : 'not answered yet'} <button class="link" data-act="quizclear" data-side="${side}" data-q="${k}">Change mine</button></li>`).join('')}</ul></details>` : ''}<p class="small soft">Your answers go to ${who}, encrypted.</p></section>`;
}

/** Which cycle days each common symptom falls on, over the last six cycles. */
function symptomMap(p) {
  const c = E.cycles(p), cs = [...c.done.filter(x => x.usable).slice(-6), ...(c.current && !E.activePregnancy(p) ? [{ start: c.current.start, len: E.toN(today()) - c.current.start + 1 }] : [])], m = {}; let max = 28;
  for (const x of cs) { if (x.len <= 45) max = Math.max(max, x.len); for (let d = 0; d < Math.min(x.len, 45); d++) { const l = p.logs[E.toISO(x.start + d)]; for (const s of [...(l?.symptoms || []), ...(l?.mood || [])]) (m[s] ||= {})[d] = (m[s][d] || 0) + 1; } }
  const tot = o => Object.values(o).reduce((a, b) => a + b, 0), rows = Object.entries(m).filter(([, o]) => tot(o) > 1).sort((a, b) => tot(b[1]) - tot(a[1])).slice(0, 6); if (!rows.length || cs.length < 2) return '';
  const w = 236 / max; return `<svg class="chart" viewBox="0 0 340 ${rows.length * 24 + 20}" role="img" aria-label="${rows.map(([s, o]) => `${esc(s)}: cycle days ${Object.keys(o).map(d => +d + 1).join(', ')}`).join('. ')}">${rows.map(([s, o], i) => `<text class="gl" x="0" y="${i * 24 + 15}">${esc(s.length > 15 ? s.slice(0, 14) + '…' : s)}</text><rect class="hb" x="100" y="${i * 24 + 3}" width="236" height="16" rx="5"/>${Object.entries(o).map(([d, n]) => `<rect class="h${n / cs.length >= .5 ? 3 : n / cs.length >= .25 ? 2 : 1}" x="${100 + d * w}" y="${i * 24 + 3}" width="${w}" height="16"/>`).join('')}`).join('')}<text x="100" y="${rows.length * 24 + 14}">Day 1</text><text x="336" y="${rows.length * 24 + 14}" text-anchor="end">Day ${max}</text></svg>`;
}
function viewInsights() {
  const p = P(), c = E.cycles(p), use = c.done.filter(x => x.usable), last = c.done.slice(-8).filter(x => !x.pregnant), m = E.cycleModel(p, today());
  let h = '<h1>Insights</h1>';
  if (!use.length) h += card('', '<p>After two logged periods you will see your cycle lengths and patterns here.</p><button class="btn wide" data-act="addperiod">Add a past period</button>');
  else {
    const cur = c.current && !E.paused(p) && !E.activePregnancy(p) && !E.awaitingPeriod(p) ? [{ start: c.current.start, len: E.toN(today()) - c.current.start + 1, bleed: c.current.end - c.current.start + 1, now: true }] : [], fert = showFertility(p);
    const rows = [...last.filter(x => x.len <= E.longest(p)), ...cur.filter(x => x.len <= E.longest(p))].reverse(), max = Math.max(...rows.map(x => x.len)), w = 336 / max;
    const hist = rows.map(x => { const o = fert && !x.now && !x.missed ? E.pastOvulation(p, x) - x.start : null;
      return `<li><p><strong>${plural(x.len, 'day')}${x.now ? ' so far' : ''}</strong> <span class="soft small">from ${fmt(x.start)}${x.missed ? ', one period not logged' : ''}</span></p><svg class="chart" viewBox="0 0 340 14" role="img" aria-label="Period ${plural(x.bleed, 'day')}${o === null ? '' : `, estimated ovulation day ${o + 1}`}"><rect class="hb" x="2" width="${x.len * w}" height="14" rx="7"/>${o === null ? '' : `<rect class="hf" x="${2 + Math.max(x.bleed, o - 5) * w}" width="${Math.max(0, o + 1 - Math.max(x.bleed, o - 5)) * w}" height="14" rx="7"/>`}<rect class="gp" x="2" width="${Math.max(14, x.bleed * w)}" height="14" rx="7"/></svg></li>`; }).join('');
    const bl = use.filter(x => x.bleed > 1).map(x => x.bleed), xs = use.slice(-12).map(x => x.len);
    h += card('Cycle history', `<ul class="plain hist">${hist}</ul><div class="key"><span><i class="k1"></i>Period</span>${fert ? '<span><i class="k5"></i>Fertile days, estimated</span>' : ''}</div>
    <table><tr><th scope="row">Average cycle</th><td>${(xs.reduce((a, b) => a + b) / xs.length).toFixed(1)} days</td></tr><tr><th scope="row">Shortest to longest</th><td>${Math.min(...xs)} to ${Math.max(...xs)} days</td></tr>${bl.length ? `<tr><th scope="row">Average period</th><td>${(bl.reduce((a, b) => a + b) / bl.length).toFixed(1)} days</td></tr>` : ''}</table><p class="small soft">Typical adult range: cycles of 24 to 38 days, bleeding for up to 8 days (FIGO).</p><button class="btn wide" data-act="addperiod">Add a past period</button>`);
  }
  const cnt = {};
  for (const [d, l] of Object.entries(p.logs)) { const n = E.toN(d), per = c.periods.filter(e => e.start <= n).at(-1), nx = c.periods.find(e => e.start > n); if (!per) continue;
    const slot = E.isBleed(l) ? 0 : nx && nx.start - n <= 7 ? 1 : 2; for (const s of [...(l.symptoms || []), ...(l.mood || [])]) (cnt[s] ||= [0, 0, 0])[slot]++; }
  const rows = Object.entries(cnt).sort((a, b) => b[1].reduce((x, y) => x + y) - a[1].reduce((x, y) => x + y)).slice(0, 10);
  if (rows.length) h += card('When symptoms and moods show up', `<table><thead><tr><th>Days logged</th><th>On period</th><th>Week before</th><th>Other</th></tr></thead><tbody>${rows.map(([s, v]) => `<tr><td>${esc(s)}</td>${v.map(x => `<td>${x || '–'}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
  h += bodyCard(p);
  const sm = symptomMap(p); if (sm) h += card('Symptoms through your cycle', sm + '<p class="small soft">Darker means it came up on that day in more of your cycles.</p>');
  if (m.n && !E.paused(p)) h += card('How sure Fern is', `<p>Your cycles average about ${Math.round(m.mean)} days, give or take ${m.sd.toFixed(1)}. ${p.pmos ? 'Ranges are wider because you have PMOS.' : m.n < 3 ? 'With fewer than 3 cycles, ranges stay wide on purpose.' : 'More logs keep refining this.'}</p>${recordCard(p)}`);
  return h + checksCard(p) + '<button class="btn wide" data-act="symcheck">Check my symptoms</button><button class="btn pri wide" data-act="report">Summary for my doctor</button>' + learnCard();
}
function pmosReport(p, t, sy) {
  const r = E.pmosSummary(p, t), signs = PMOS_SIGNS.filter(s => sy[s]);
  return `<h3>PMOS (PCOS), last 12 months</h3><p class="small">${esc(p.name)} has told Fern they have PMOS.</p><table><tr><th>Periods logged</th><td>${r.periods}${r.full ? '' : ' (less than a full year of logs)'}</td></tr><tr><th>Cycles over 35 days</th><td>${r.long} of ${r.of}</td></tr><tr><th>Longest gap between periods</th><td>${r.longest} days</td></tr><tr><th>Cycles with a temperature rise</th><td>${r.temps} of ${r.of}</td></tr><tr><th>Signs logged, 6 months</th><td>${signs.map(s => `${s} (${plural(sy[s], 'day')})`).join(', ') || 'None'}</td></tr></table>`;
}
function report() {
  const p = P(), t = today(), c = E.cycles(p), done = c.done.slice(-12), a = E.age(p, t), from = E.toN(t) - 180, sy = {};
  let heavy = 0; for (const [d, l] of Object.entries(p.logs)) if (E.toN(d) >= from) { (l.symptoms || []).forEach(s => sy[s] = (sy[s] || 0) + 1); if (l.flow === 'heavy') heavy++; }
  const pains = Object.entries(p.logs).filter(([d, l]) => E.toN(d) >= from && l.pain).map(([, l]) => +l.pain), lp = c.current;
  const ok = done.filter(x => x.usable), xs = ok.map(x => x.len), bs = ok.filter(x => x.bleed > 1).map(x => x.bleed), map = symptomMap(p);
  const meds = [...new Set(Object.entries(p.logs).filter(([d, l]) => E.toN(d) >= from && l.meds).map(([, l]) => l.meds))];
  app.innerHTML = `<div class="row noprint"><button class="btn" data-act="tab" data-tab="insights">Back</button><button class="btn pri" data-act="print">Print or save PDF</button></div><h1>Cycle summary: ${esc(p.name)}</h1><p>${a ? `Age about ${a}. ` : ''}Prepared ${fmt(t, { day: 'numeric', month: 'long', year: 'numeric' })} from self-logged data.</p>
  <table>${xs.length ? `<tr><th>Average cycle</th><td>${(xs.reduce((q, z) => q + z) / xs.length).toFixed(1)} days, from ${plural(xs.length, 'cycle')}</td></tr><tr><th>Shortest to longest</th><td>${Math.min(...xs)} to ${Math.max(...xs)} days</td></tr>` : ''}${bs.length ? `<tr><th>Average bleeding</th><td>${(bs.reduce((q, z) => q + z) / bs.length).toFixed(1)} days</td></tr>` : ''}<tr><th>Last period started</th><td>${lp ? fmt(lp.start) : 'Not logged'}</td></tr><tr><th>Contraception</th><td>${CONTRA.find(x => x[0] === p.contraception)?.[1] || 'Not given'}</td></tr>${p.goal === 'conceive' ? `<tr><th>Trying to conceive since</th><td>${p.tryingSince ? fmt(p.tryingSince, { month: 'long', year: 'numeric' }) : 'Not given'}</td></tr>` : ''}<tr><th>Heavy flow days, 6 months</th><td>${heavy}</td></tr><tr><th>Highest pain, 6 months</th><td>${pains.length ? `${Math.max(...pains)} of 10` : 'Not logged'}</td></tr><tr><th>Medication noted</th><td>${esc(meds.join('; ')) || 'None'}</td></tr></table>
  <h3>Cycles</h3><table><thead><tr><th>Started</th><th>Cycle length</th><th>Bleeding</th></tr></thead><tbody>${done.map(x => `<tr><td>${fmt(x.start, { day: 'numeric', month: 'short', year: 'numeric' })}</td><td>${x.pregnant ? 'Pregnancy' : `${x.len} days`}</td><td>${x.bleed > 1 ? `${x.bleed} days` : 'Start only'}</td></tr>`).join('') || '<tr><td colspan="3">None complete yet</td></tr>'}</tbody></table>
  <h3>Symptoms, last 6 months</h3><table>${Object.entries(sy).sort((a, b) => b[1] - a[1]).map(([s, n]) => `<tr><td>${esc(s)}</td><td>${plural(n, 'day')}</td></tr>`).join('') || '<tr><td>None logged</td></tr>'}</table>${map ? `<h3>When symptoms happen, by cycle day</h3>${map}` : ''}${p.pmos ? pmosReport(p, t, sy) : ''}${p.goal === 'peri' && E.menopauseStage(p, t) ? `<h3>Perimenopause pattern (STRAW+10 bleeding criteria)</h3><p>${STAGES[E.menopauseStage(p, t)][0]}. ${STAGES[E.menopauseStage(p, t)][1]}</p>` : ''}${checksCard(p)}<p class="small soft">Private notes, weight and sexual activity are not included.</p>`;
  scrollTo(0, 0);
}

/* ---------- Partner ---------- */
const SHARE = [['next', 'Next period', 'The expected date, and how far out it could be'], ['phase', 'Where I am in my cycle', 'For example, on my period'], ['fertile', 'Likely fertile days', 'And the chance by day'], ['mood', 'Mood', 'From the last 3 days'], ['how', 'Symptoms', 'From the last 3 days, without intimate ones'], ['preg', 'Pregnancy', 'Weeks, due date and checkups'], ['quiz', 'Questions for two', 'You both answer, then see each other’s answers'],
  ['intimate', 'Intimate symptoms', 'Such as discharge, itching, sex drive or pain during sex. Last 3 days', 1], ['sex', 'Sex', 'Each day you log it, and whether it was protected. Last 7 days', 1], ['lh', 'Ovulation tests and temperature', 'Results from the last 7 days', 1], ['ptest', 'Pregnancy tests', 'Results from the last 14 days, as soon as you log them', 1]];
// "How I feel" used to cover mood too, so anyone who had it on keeps sharing mood until they change it.
const shares = p => ({ ...p.share, mood: p.share?.mood ?? !!p.share?.how });
function payload(p) {
  const t = today(), n = E.toN(t), s = shares(p), preg = E.pregnancy(p, t), f = preg ? null : E.forecast(p, t), o = { v: 1, id: p.id, name: p.name, made: t };
  if (f && !f.overdue) {
    if (s.next) { o.next = [f.next.lo, f.next.hi]; o.day = f.next.mid; }
    if (s.phase) o.phase = { start: f.start, period: E.isBleed(p.logs[t]) };
    if (s.fertile && !young(p)) o.ovu = [f.ovulation.mid, Math.max(1, f.ovulation.hi - f.ovulation.mid, f.ovulation.mid - f.ovulation.lo)];
    if (s.fertile && !young(p)) o.fertile = { win: f.window && [f.window.lo, f.window.hi], days: f.days.filter(d => d.n >= n && d.n < n + 21).map(d => [d.n, +d.chance.toFixed(3)]) };
  }
  const L = [0, 1, 2].map(i => p.logs[E.toISO(n - i)]).filter(Boolean), sy = [...new Set(L.flatMap(l => l.symptoms || []))].filter(x => !(p.pmos && PMOS_PRIVATE.includes(x)));
  if (s.how || s.mood) o.how = { symptoms: s.how ? sy.filter(x => !PRIVATE.includes(x)) : [], mood: s.mood ? [...new Set(L.flatMap(l => l.mood || []))] : [] };
  if (!young(p)) {
    const past = (days, k) => Array.from({ length: days }, (_, i) => [n - i, p.logs[E.toISO(n - i)]?.[k]]).filter(x => x[1]);
    if (s.intimate) o.intimate = sy.filter(x => PRIVATE.includes(x));
    if (s.sex) o.sex = past(7, 'sex');
    if (s.lh) { o.lh = past(7, 'lh'); o.temp = past(7, 'temp').map(([d, v]) => [d, +v]); }
    if (s.ptest) o.ptest = past(14, 'ptest');
  }
  if (s.preg && preg) o.due = preg.due;
  if (p.helps) o.helps = p.helps; if (s.quiz) o.quiz = p.quiz || {};
  return o;
}
function viewPartner() {
  const p = P(), s = shares(p), got = state.received || [], tick = ([k, t, d]) => `<label class="tog"><input type="checkbox" switch data-share="${k}" ${s[k] ? 'checked' : ''}><span>${t}<small>${d}</small></span></label>`;
  const mine = young(p) ? '' : card(`Share from ${esc(p.name)}`, `<p>You choose what goes in, and can change it at any time. Private notes, weight, pain scores, medication and the PMOS setting are never shared.</p>${SHARE.filter(x => !x[3]).map(tick).join('')}
  <h3>More personal</h3><p class="small soft">Off unless you turn them on.</p>${SHARE.filter(x => x[3]).map(tick).join('')}
  <label class="f">What helps me<small>In your own words, for your partner to see</small><textarea data-prof="helps" rows="3" maxlength="500">${esc(p.helps)}</textarea></label>
  <button class="btn wide" data-act="preview">Preview what they see</button>
  ${p.live ? `<div class="live"><p><strong>Sharing is on.</strong> Changes reach your partner automatically.</p><p class="small soft" id="syncline">${syncLine(p)}</p></div><button class="btn pri wide" data-act="showlink">Show link and code</button><button class="btn wide bad" data-act="stopshare">Stop sharing</button>` : '<button class="btn pri wide" data-act="startshare">Start sharing</button><p class="small soft">What you tick is encrypted on this phone, then kept on an online relay that cannot read it. Stop at any time.</p>'}`);
  return `<h1>Partner view</h1>${mine}${p.live && s.quiz && !young(p) ? quizCard(p.quiz, p.theirs, 'Your partner', 'mine') : ''}${card('Shared with me', `${got.length ? `<ul class="plain">${got.map((g, i) => `<li><div class="top"><button class="link" data-act="viewgot" data-i="${i}">${esc(g.name)}</button><button class="btn" data-act="delgot" data-i="${i}" aria-label="Remove ${esc(g.name)}">Remove</button></div></li>`).join('')}</ul>` : '<p>When someone shares their link with you, open it or paste it here.</p>'}<label class="f">Paste a share link<input id="paste" autocomplete="off"></label><button class="btn wide" data-act="paste">Open link</button>`)}`;
}
function support(o, t, on) {
  const who = esc(o.name), feel = o.how ? [...o.how.symptoms, ...o.how.mood] : [];
  const tip = on || feel.includes('Cramps') ? `<p>Offer a heat pack, or suggest a gentle walk together. Both eased period pain in a review of 23 trials (<a href="https://doi.org/10.1186/s12906-019-2433-8" rel="noreferrer">Armour 2019</a>).</p>`
    : o.next && t >= o.next[0] - 7 && t <= o.next[1] ? `<p>${who}’s period may be close. Some people feel different in the days before. Ask how ${who} is doing rather than guessing.</p>` : '';
  return tip && card('How you can help', tip);
}
/** Three weeks from Monday, showing only what was shared. View only. */
function ahead(o, t, on) {
  const a = t - (new Date(t * E.DAY).getUTCDay() + 6) % 7, w = o.fertile?.win; let g = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<span>${d}</span>`).join('');
  for (let n = a; n < a + 21; n++) { const pp = o.next && n >= o.next[0] && n <= o.next[1] && n >= t, fe = w && n >= w[0] && n <= w[1]; g += `<div class="d ${n === t && on ? 'per' : pp ? (n === o.day ? 'pp px' : 'pp') : ''} ${fe ? 'fe' : ''} ${n === t ? 'now' : ''}">${fmt(n, { day: 'numeric' })}</div>`; }
  const say = [o.next && t <= o.next[1] && `Period expected ${fmt(o.day)}.`, w && t <= w[1] && `Likely fertile ${range(...w)}.`].filter(Boolean).join(' ');
  return `<div class="cal" role="img" aria-label="${say}">${g}</div><div class="key">${o.next ? '<span><i class="k2 px"></i>Period expected</span><span><i class="k2"></i>Could also start</span>' : ''}${w ? '<span><i class="k3"></i>Likely fertile</span>' : ''}</div>`;
}
function partnerHTML(o) {
  const t = E.toN(today()), age = t - E.toN(o.made), who = esc(o.name); let h = `<h1>${who}</h1><p class="soft">Updated ${age <= 0 ? 'today' : plural(age, 'day') + ' ago'}</p>`;
  if (age > 7) h += `<p class="note">${who} has not opened Fern for over a week, so this may be out of date.</p>`;
  if (o.due) { const g = 280 - (o.due - t), w = Math.floor(g / 7), v = E.VISITS.find(x => x[1] >= w);
    h += card('Pregnancy', `<p class="big">${w} weeks and ${plural(((g % 7) + 7) % 7, 'day')}</p><p>Due ${fmt(o.due, { day: 'numeric', month: 'long', year: 'numeric' })}</p>${v ? `<p>Coming up, weeks ${v[0]} to ${v[1]}: <strong>${v[2]}</strong></p>` : ''}${WEEKS[w] ? `<h3>The baby this week</h3><p>${WEEKS[w][0]}</p>` : ''}`) + '<p class="note">If the baby is moving less, or there is bleeding, severe pain or a headache that will not go away, call the midwife, hospital or doctor straight away. Emergency: 000.</p>'; }
  if (o.next) o.day ??= Math.round((o.next[0] + o.next[1]) / 2); // a view saved before dates were sent
  const live = o.phase && o.next && t <= o.next[1] && t >= o.phase.start, on = o.phase?.period && age <= 0, win = o.fertile?.win, cd = o.phase ? t - o.phase.start + 1 : 0;
  if (live) { const len = o.next[1] - o.phase.start + 1, say = on ? ['On their period', 'Today'] : expected(o.day, t);
    h += ring(len, [...(win ? [['rf', win[0] - o.phase.start, win[1] - o.phase.start]] : []), ['rx', o.next[0] - o.phase.start, len - 1], ...(on ? [['rp', 0, cd - 1]] : [])], cd - 1, `Cycle day ${cd}. Next period expected ${fmt(o.day)}.`, hero(say, `${on ? '' : until(o.day, t)}Cycle day ${cd}`)); }
  if (!o.due) h += support(o, t, on);
  if (o.next && t <= o.next[1] || win && t <= win[1]) h += card('Coming up', ahead(o, t, on));
  if (o.phase && !live) h += card('Cycle', o.phase.period && age <= 0 ? '<p class="big">On their period today</p>' : o.next && t > o.next[1] ? '<p>A new cycle may have started. It will show here once it is logged.</p>' : `<p class="big">Cycle day ${t - o.phase.start + 1}</p>`);
  if (o.next) h += card('Next period', t > o.next[1] ? '<p>That date has passed.</p>' : `<p class="big">${o.day < t ? 'Any day now' : dayName(o.day)}</p><p class="small soft">Give or take ${give(o.next, o.day)}</p>`);
  if (o.fertile) { const d = o.fertile.days.find(x => x[0] === t), w = o.fertile.win;
    h += card('Likely fertile days', `${o.ovu ? `<p class="small soft">${o.ovu[0] < t ? 'Ovulation was probably' : 'Ovulation expected'}</p><p class="big">${dayName(o.ovu[0])}</p><p class="small soft">Give or take ${plural(o.ovu[1], 'day')}</p>` : w ? (t > w[1] ? '<p>Probably passed for this cycle.</p>' : `<p class="big">${range(...w)}</p>`) : '<p>Too uncertain to say.</p>'}${d ? `<p>Chance of conceiving from sex today: <strong>${E.band(d[1]).toLowerCase()}, ${pct(d[1])}</strong></p>` : ''}<p class="small"><strong>Not contraception.</strong> Lower does not mean safe.</p>`); }
  if (o.how || o.intimate) { const l = [['Mood', o.how?.mood], ['Symptoms', o.how?.symptoms], ['Intimate symptoms', o.intimate]].filter(x => x[1]?.length); h += card('Last few days', l.map(([k, v]) => `<p><strong>${k}:</strong> ${v.map(esc).join(', ')}</p>`).join('') || '<p>Nothing logged.</p>'); }
  const when = (l, say) => l.length ? `<ul class="plain">${l.map(([d, v]) => `<li>${fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })}: ${say(v)}</li>`).join('')}</ul>` : '<p>Nothing logged.</p>';
  if (o.ptest) h += card('Pregnancy tests, last 14 days', when(o.ptest, v => v));
  if (o.lh) h += card('Ovulation tests, last 7 days', when(o.lh, v => v) + (o.temp?.length ? `<h3>Waking temperature</h3>${when(o.temp, v => `${v} °C`)}` : ''));
  if (o.sex) h += card('Sex, last 7 days', when(o.sex, v => v));
  if (o.quiz && o.live) h += quizCard(o.mine, o.quiz, who, 'got');
  if (o.helps) h += card('What helps', `<p>${esc(o.helps).replace(/&#10;|\n/g, '<br>')}</p>`);
  return h;
}
// Everything from a link is untrusted, so rebuild it field by field.
function cleanShare(o) {
  const num = x => Number.isInteger(x) && x > 0 && x < 60000, pair = a => Array.isArray(a) && a.length === 2 && a.every(num) ? a : null, strs = a => Array.isArray(a) ? a.filter(x => typeof x === 'string').slice(0, 40).map(x => x.slice(0, 40)) : [];
  if (!o || o.v !== 1 || typeof o.name !== 'string' || !isDate(o.made)) throw Error('bad');
  const r = { v: 1, id: String(o.id).slice(0, 40), name: o.name.slice(0, 40), made: o.made };
  if (pair(o.next)) { r.next = o.next; r.day = num(o.day) && o.day >= o.next[0] && o.day <= o.next[1] ? o.day : Math.round((o.next[0] + o.next[1]) / 2); } if (pair(o.ovu)) r.ovu = o.ovu; if (o.phase && num(o.phase.start)) r.phase = { start: o.phase.start, period: !!o.phase.period };
  if (o.fertile) r.fertile = { win: pair(o.fertile.win), days: (Array.isArray(o.fertile.days) ? o.fertile.days : []).filter(d => Array.isArray(d) && num(d[0]) && d[1] >= 0 && d[1] <= 1).slice(0, 30) };
  if (o.how) r.how = { symptoms: strs(o.how.symptoms), mood: strs(o.how.mood) }; if (num(o.due)) r.due = o.due;
  const days = (l, good) => Array.isArray(l) ? l.filter(x => Array.isArray(x) && x.length === 2 && num(x[0]) && good(x[1])).slice(0, 14).map(x => [x[0], x[1]]) : undefined, word = (...w) => v => w.includes(v);
  for (const [k, good] of [['sex', word('protected', 'unprotected')], ['lh', word('positive', 'negative')], ['ptest', word('positive', 'negative')], ['temp', v => typeof v === 'number' && v >= 34 && v <= 42]]) { const l = days(o[k], good); if (l) r[k] = l; }
  if (Array.isArray(o.intimate)) r.intimate = strs(o.intimate); if (typeof o.helps === 'string') r.helps = o.helps.slice(0, 500); if (o.quiz && typeof o.quiz === 'object') r.quiz = cleanQuiz(o.quiz);
  return r;
}
let linkOut = '';
function showLink() {
  const l = P().live; linkOut = L.link(l);
  dialog('Your partner link', `<p><strong>1. Send the link.</strong></p><button class="btn pri wide" data-act="sendlink">Send link</button><p><strong>2. Tell them this code</strong> in person or in a different app. Without it the link shows nothing.</p><code class="k">${l.code}</code>
  <p class="small soft">They only do this once. After that their view updates by itself. Anyone with both the link and the code can see what you share, so stop sharing if either gets out.</p>`);
}
const syncLine = p => p.live.err ? 'Waiting for a connection. Will update when you are back online.' : p.live.at ? `Last sent ${new Date(p.live.at).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` : 'Sending now';
let syncT, syncing = null;
function queueSync() { clearTimeout(syncT); syncT = setTimeout(sync, 1500); }
// One sync at a time; a request during a run is followed by another run.
function sync() { return syncing = (syncing || Promise.resolve()).then(runSync, runSync); }
async function runSync() {
  if (!sharing || !state || !unlocked) return; let changed = false;
  for (const x of [...(state.stops || [])]) try { await L.stop(x); state.stops = state.stops.filter(y => y !== x); changed = true; } catch { /* offline: tried again later */ }
  for (const p of [...state.profiles]) { const l = p.live; if (!l) continue; const was = l.err;
    try { if (await L.push(l, cleanShare(payload(p)))) changed = true; l.err = false; } catch { l.err = true; }
    // Sharing may have been stopped while the send was in flight; make sure the relay copy goes too.
    if (p.live !== l) { (state.stops ||= []).push({ id: l.id, token: l.token }); changed = true; queueSync(); }
    if (was !== l.err) changed = true; }
  for (const g of [...(state.received || [])]) if (g.mine && g.reply) try { const r = g.reply; if (await L.push(r, { v: 1, quiz: g.mine })) changed = true; if (!state.received.some(x => x.reply?.id === r.id)) { endReply(g); changed = true; queueSync(); } } catch { /* offline: sent next time */ }
  if (await syncPush()) changed = true;
  if (changed) { await S.save(state).catch(() => {}); const el = $('#syncline'), p = P(); if (el && p?.live) el.textContent = syncLine(p); }
}
function endShare(p) { if (!p.live) return; (state.stops ||= []).push({ id: p.live.id, token: p.live.token }); delete p.live; delete p.theirs; }
/** When a share goes, the partner's own quiz answers are removed from the relay too. */
function endReply(g) { if (g?.reply) (state.stops ||= []).push({ id: g.reply.id, token: g.reply.token }); }
/** Fetch the latest for everyone who shares with this device. */
let pulling = false;
async function refresh() {
  if (!sharing || pulling || !state || !unlocked) return; pulling = true;
  for (const p of state.profiles) if (p.live && p.share?.quiz) try { const l = p.live, raw = await L.pull(await L.replyId(l), l.code), q = raw ? cleanQuiz(raw.quiz) : undefined; if (p.live === l && JSON.stringify(q) !== JSON.stringify(p.theirs)) { if (q) p.theirs = q; else delete p.theirs; S.save(state).catch(() => {}); if (tab === 'partner' && p === P() && !viewing && $('#quiz')) $('#quiz').outerHTML = quizCard(p.quiz, p.theirs, 'Your partner', 'mine'); } } catch { /* offline, or not answered */ }
  for (const g of [...(state.received || [])]) try {
    const raw = await L.pull(g.live.id, g.live.code), i = state.received.indexOf(g); if (i < 0) continue;
    if (!raw) { state.received.splice(i, 1); endReply(g); queueSync(); S.save(state).catch(() => {}); toast(`${g.name} has stopped sharing.`); if (viewing?.o === g) { viewing = null; render(); } else if (!sheet.open && (tab === 'partner' || !state.profiles.length)) render(); continue; }
    const o = { ...cleanShare(raw), live: g.live, ...(g.mine && { mine: g.mine, reply: g.reply }) }; if (JSON.stringify(o) === JSON.stringify(g)) continue;
    state.received[i] = o; S.save(state).catch(() => {}); if (viewing?.o === g) { viewing.o = o; const y = scrollY; render(); scrollTo(0, y); }
  } catch { /* offline: keep showing the last copy */ }
  pulling = false;
}
setInterval(() => { if (!document.hidden && (viewing ? !viewing.preview : tab === 'partner')) refresh(); }, 60000);
addEventListener('online', () => { sync(); refresh(); });
setInterval(() => { if (!document.hidden && state?.push?.err === 'slow') sync(); }, 60000);
const incomingHTML = () => `<h1>Someone shared their Fern with you</h1><p>Enter the 12-character code they gave you. You only need to do this once.</p><form data-form="code"><label class="f">Code<input name="code" autocomplete="off" autocapitalize="characters" required></label><button class="btn pri wide">Open</button></form><button class="btn wide" data-act="cancelin">Not now</button>`;

/* ---------- Reminders ---------- */
const BEFORE = [['1', '1 day before'], ['2', '2 days before'], ['3', '3 days before'], ['5', '5 days before'], ['7', '7 days before']], PACKS = [['daily', 'Every day'], ['21', '21 days, then 7 off'], ['24', '24 days, then 4 off']];
const iPhone = /iPhone|iPad/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
const clock = hm => new Date(`2000-01-01T${hm}`).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' });
const EVERY = [['0', 'Once a day'], ['1', 'Every hour'], ['2', 'Every 2 hours'], ['3', 'Every 3 hours'], ['4', 'Every 4 hours'], ['6', 'Every 6 hours']], WEEK = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']], OWN_MAX = 20, DAY_MAX = 14;
const hm = (v, d) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : d;
const cleanOwn = o => { const name = typeof o?.name === 'string' ? [...o.name.replace(/[\s\p{Cc}]+/gu, ' ').trim()].slice(0, 40).join('') : '', on = WEEK.map(w => w[0]).filter(d => Array.isArray(o?.on) && o.on.includes(d)); return name && on.length ? { id: /^[\w-]{1,40}$/.test(o.id) ? o.id : uid(), name, time: hm(o.time, '09:00'), every: EVERY.some(e => +e[0] === +o.every) ? +o.every : 0, until: hm(o.until, '19:00'), on } : null; };
const cleanRemind = r => { return r && typeof r === 'object' ? { by: ['push', 'cal'].includes(r.by) ? r.by : 'off', check: !!r.check, period: !!r.period, pill: !!r.pill, feel: !!r.feel, details: !!r.details, time: hm(r.time, '20:00'), pillTime: hm(r.pillTime, '08:00'), feelTime: hm(r.feelTime, '08:30'), days: BEFORE.some(b => +b[0] === +r.days) ? +r.days : 2, pack: PACKS.some(x => x[0] === r.pack) ? r.pack : 'daily', ...(isDate(r.packStart) && { packStart: r.packStart }), ...(Array.isArray(r.own) && r.own.length && { own: r.own.slice(0, OWN_MAX).map(cleanOwn).filter(Boolean) }), ...(Number.isInteger(r.made) && { made: r.made }), ...(r.given === true && { given: true }) } : undefined; };
const ownWhen = o => { const t = R.times(o); return `${t.length > 1 ? `${EVERY.find(e => +e[0] === o.every)[1]}, ${clock(t[0])} to ${clock(t.at(-1))}` : clock(o.time)}${o.on.length > 6 ? '' : ', ' + WEEK.filter(w => o.on.includes(w[0])).map(w => w[1]).join(', ')}`; };
/** How often Fern must be opened so notifications never run out. */
const topUp = () => { const n = R.ahead(state.profiles); return n >= 45 ? 'once a month' : `every ${plural(Math.max(1, Math.floor(n / 2)), 'day')}`; };
const feelNext = p => { const n = R.nextFeel(p); return n !== null ? `Next on ${fmt(n)}` : E.paused(p) || E.activePregnancy(p) ? 'Paused while Fern is not predicting periods' : 'None due yet. Log your next period to get more'; };
function remindCard(p) {
  const r = p.remind, on = r && r.by !== 'off', q = state.push, list = on ? [r.check && `Daily check-in, ${clock(r.time)}`, r.period && `Period, ${plural(r.days, 'day')} before, ${clock(r.time)}`, r.pill && `Pill or medicine, ${clock(r.pillTime)}`, r.feel && r.by === 'push' && `How you might feel, ${clock(r.feelTime)}<br><small class="soft">${feelNext(p)}</small>`].filter(Boolean) : [];
  const line = !on ? '' : r.by === 'cal' ? r.given ? 'From your phone calendar, once you have added them.' : '<strong>Not in your calendar yet.</strong> Add them with the button below.' : !q || q.err === 'perm' ? '<strong>Notifications are blocked on this device.</strong> Allow them for Fern in your phone settings, then set up reminders again.' : q.err === 'slow' ? '<strong>Not on yet.</strong> Your phone’s notification service did not answer. Fern will keep trying while it is open.' : q.err ? 'Waiting for a connection to update your reminders.' : !q.to ? 'Turning on notifications.' : `Sent as Fern notifications. Open Fern at least ${topUp()} to keep them going.`;
  const own = r?.own || [];
  return card('Reminders', `${on ? `${list.length ? `<ul class="plain">${list.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}${own.length ? `<div class="own">${own.map(o => `<button class="btn wide" data-act="own" data-id="${o.id}"><span><strong>${esc(o.name)}</strong><small>${ownWhen(o)}</small></span>${icon('right')}</button>`).join('')}</div>` : ''}<p class="small soft" id="remindline">${line}</p>` : `<p>Get a nudge to log, take a pill, drink water or expect your period, or a note on how you might feel.</p>${own.length ? '<p class="small soft">Your own reminders are saved, but off.</p>' : ''}`}<button class="btn wide" data-act="own">Add your own reminder</button><button class="btn wide" data-act="remind">${on ? 'Change reminders' : 'Set up reminders'}</button>${on && r.by === 'cal' ? `<button class="btn wide" data-act="calfile">${r.given ? 'Add to calendar again' : 'Add to calendar'}</button>` : ''}${on && r.by === 'push' && q?.to && !q.err ? '<button class="btn wide" data-act="testpush">Send a test</button>' : ''}`);
}
const byChoice = (by, can, off) => { const rad = (v, t, h, no) => `<label class="tog"><input type="radio" name="by" value="${v}" ${by === v ? 'checked' : ''} ${no ? 'disabled' : ''}><span>${t}<small>${h}</small></span></label>`;
  return `<h3>Remind me with</h3>
  ${rad('push', 'Fern notifications', can ? 'Follow your predictions. The relay holds your phone’s notification address, the times and sealed messages it cannot read.' : iPhone ? 'On iPhone, first tap Share, then Add to Home Screen, and open Fern from there. That copy starts empty, so save a backup here and restore it there.' : 'This browser does not support them.', !can)}
  ${rad('cal', 'My phone calendar', 'Nothing goes to the relay. Anyone who can see your calendar can see the events, and dates do not move by themselves.')}${off ? rad('off', 'Off', 'No reminders') : ''}`; };
const canPush = () => sharing && R.supported(), byNow = r => !r || r.by === 'off' ? (canPush() ? 'push' : 'cal') : r.by;
const IDEAS = [['Drink water', 2], ['Take iron', 0], ['Take folic acid', 0], ['Take vitamin D', 0], ['Take magnesium', 0]];
function openOwn(id) {
  const r = P().remind, o = r?.own?.find(x => x.id === id); if (!o && r?.own?.length >= OWN_MAX) return toast(`You can have up to ${OWN_MAX} of your own reminders.`);
  const v = o || { name: '', time: '09:00', every: 0, until: '19:00', on: WEEK.map(w => w[0]) };
  dialog(o ? 'Edit reminder' : 'Your own reminder', `<form data-form="own" data-id="${o ? o.id : ''}">${o ? '' : `<div class="chips ideas">${IDEAS.map(([n, e]) => `<button type="button" class="chip" data-act="idea" data-n="${n}" data-e="${e}">${n}</button>`).join('')}</div>`}
  <label class="f">Remind me to<small>Shown on your screen exactly as you type it</small><input name="name" maxlength="40" required autocomplete="off" placeholder="For example, Take iron" value="${esc(v.name)}"></label>
  <label class="f">How often<select name="every">${opts(EVERY, String(v.every))}</select></label>
  <div class="two"><label class="f">Time<input name="time" type="time" required value="${v.time}"></label><label class="f uf">Until<input name="until" type="time" required value="${v.until}"></label></div>
  <fieldset class="days"><legend>Days</legend>${WEEK.map(([d, t]) => `<label><input type="checkbox" name="d${d}" ${v.on.includes(d) ? 'checked' : ''}><span>${t}</span></label>`).join('')}</fieldset>
  ${r && r.by !== 'off' ? '' : byChoice(byNow(r), canPush())}
  <p class="small soft">For supplements and medicine, follow the label or what your doctor or pharmacist told you. Notifications can be late, so set a phone alarm for anything that must be on time.</p>
  <button class="btn pri wide">Save</button>${o ? '<button type="button" class="btn wide" data-act="ownoff">Delete reminder</button>' : ''}</form>`);
}
function openRemind() {
  const p = P(), r = p.remind || cleanRemind({ check: true, period: true }), by = byNow(r), box = (n, t, h = '') => `<label class="tog"><input type="checkbox" switch name="${n}" ${r[n] ? 'checked' : ''}><span>${t}${h ? `<small>${h}</small>` : ''}</span></label>`;
  dialog('Reminders', `<form data-form="remind">${byChoice(by, canPush(), true)}
  <div class="rf"><h3>What for</h3>${box('check', 'Daily check-in')}${box('period', 'Period coming up')}<label class="f">Time<input name="time" type="time" required value="${r.time}"></label><label class="f">Period reminder<select name="days">${opts(BEFORE, String(r.days))}</select></label>
  <p class="small soft">With both on, the period reminder takes the place of that day’s check-in, so its timing gives nothing away.</p>
  ${box('pill', 'Pill or medicine')}<div class="pf"><label class="f">Pill time<input name="pillTime" type="time" required value="${r.pillTime}"></label><label class="f">Pill days<select name="pack">${opts(PACKS, r.pack)}</select></label><label class="f">First day of your current pack<small>Only needed if you have days off</small><input name="packStart" type="date" max="${today()}" value="${esc(r.packStart)}"></label>
  <p class="small soft">Notifications can be several minutes late or fail to arrive. For a pill that must be on time, set a phone alarm too.</p></div>
  <div class="fw">${box('feel', 'How you might feel', 'Such as bloated, extra hungry or sensitive. Sent around your period, and at other times if your log shows a pattern. Anyone who sees your screen can read these, whatever you choose under Wording.')}<div class="ff"><label class="f">Time<input name="feelTime" type="time" required value="${r.feelTime}"></label></div></div>
  <h3>Wording</h3>${box('details', 'Say what the reminder is for', 'Off: “Time to check in with Fern.” On: anyone who sees your screen can read it. Your own reminders always show the name you gave them.')}</div>
  <button class="btn pri wide">Save</button></form>`);
}
/** Keeps the relay's copy of this phone's reminders up to date. Returns true if anything changed. */
async function syncPush() {
  const q = state.push; if (!state.profiles.some(p => p.remind?.by === 'push')) { if (!q) return false; endPush(); await R.forget(); queueSync(); return true; }
  if (!q) return false; const was = q.err; let sent = false;
  try { const to = await R.address(q); if (!to) q.err = 'perm'; else { const items = R.pending(q, state.profiles, to.endpoint); if (items) { await L.schedule(q, await R.seal(q, to, items)); q.last = items; q.to = to.endpoint; sent = true; } delete q.err; } } catch (e) { q.err = e.message === 'slow' ? 'slow' : 'net'; }
  if (state.push !== q) { (state.stops ||= []).push({ id: q.id, token: q.token, kind: 'r' }); queueSync(); return true; } // switched off meanwhile
  if ((was !== q.err || sent) && tab === 'settings' && !sheet.open && !viewing && !$('form')) { const y = scrollY; render(); scrollTo(0, y); }
  return sent || was !== q.err;
}
/** Saves reminders and turns on whichever way of sending them was chosen. */
async function startRemind(p, r, only, edited) {
    if (r.by === 'push') { const most = R.busiest(state.profiles.map(x => x === p ? { ...p, remind: r } : x)); if (most > DAY_MAX) return toast(`That makes ${most} notifications a day. Fern can send up to ${DAY_MAX}.`); if (await Notification.requestPermission() !== 'granted') return toast('Notifications are blocked. Allow them for Fern in your phone settings.'); state.push ||= await R.create(); }
    p.remind = r; await save(); closeSheet(); if (r.by === 'cal') { sync(); if (await makeCalendar(p, only) && only && edited) toast(`${iPhone ? 'Tap Allow, then Add All. ' : ''}If you then see two in your calendar, delete the old one.`); return; } // file first: iPhone only opens the share sheet right after a tap
    if (r.by === 'push') toast('Turning on notifications.'); await sync(); if (tab === 'settings' && !sheet.open) render(); toast(r.by === 'off' ? 'Reminders are off.' : state.push?.err === 'perm' ? 'This device did not allow notifications.' : state.push?.err === 'slow' ? 'Saved, but notifications are not on yet.' : state.push?.err ? 'Saved. Reminders start once you are online.' : 'Reminders are on.');
}
function endPush() { const q = state.push; if (q) { (state.stops ||= []).push({ id: q.id, token: q.token, kind: 'r' }); delete state.push; } }
async function giveFile(file) {
  if (iPhone && file.type === 'text/calendar') { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); return true; } // opened, not shared: only this gives iPhone's own Add to Calendar screen
  if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer:coarse)').matches) try { await navigator.share({ files: [file] }); return true; } catch { return false; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); return true;
}
async function makeCalendar(p, only) {
  const text = R.ics(p, only); if (!text) return toast('There is no date to add yet.');
  if (!await giveFile(new File([text], 'fern-reminders.ics', { type: 'text/calendar' }))) { render(); return toast('Calendar file not saved.'); }
  const n = p.remind.period ? R.periodDay(p) : null; if (typeof only === 'string') { /* the period date was not in this file */ } else if (n !== null) p.remind.made = n; else delete p.remind.made; p.remind.given = true; save(); render(); toast(iPhone ? 'Tap Allow, then Add All.' : 'Open the file to add it to your calendar.'); return true;
}
/** A calendar cannot follow the prediction, so ask for a new date when it has moved. */
function calendarNudge(p) {
  const r = p.remind; if (r?.by !== 'cal' || !r.period) return ''; const n = R.periodDay(p); if (n === null || n <= E.toN(today()) || r.made !== undefined && Math.abs(n - r.made) < 2) return '';
  return card('Update your calendar', `<p>Your period reminder should now be on ${fmt(n)}.${r.made > E.toN(today()) ? ` Delete the old one on ${fmt(r.made)}.` : ''}</p><button class="btn wide" data-act="recal">Add the new date</button>`);
}
function pillCard(p) {
  const r = p.remind, l = p.logs[today()]?.pill; if (!r?.pill || r.by === 'off') return ''; if (!R.pillDay(r, E.toN(today()))) return card('Pill', '<p>A day off in your pack today.</p>');
  return `<section class="card top" id="pill"><span><strong>Pill or medicine</strong><br><span class="small soft">${l === 'taken' ? 'Taken today' : l === 'missed' ? 'Marked as missed. Follow the leaflet in your pack or ask a pharmacist' : `Due ${clock(r.pillTime)}`}</span></span><button class="btn" data-act="pill">${l === 'taken' ? 'Undo' : 'Taken'}</button></section>`;
}

/* ---------- Settings ---------- */
function viewSettings() {
  const p = P(), f = (k, l, h, x) => `<label class="f">${l}${h ? `<small>${h}</small>` : ''}${x.replace('>', ` data-prof="${k}">`)}</label>`;
  return `<h1>Settings</h1>${card('Profile', `${state.profiles.length > 1 ? `<label class="f">Showing<select data-switch>${opts(state.profiles.map(x => [x.id, esc(x.name)]), p.id)}</select></label>` : ''}
  ${f('name', 'Name', '', `<input maxlength="40" value="${esc(p.name)}">`)}${f('birthYear', 'Birth year', 'Adjusts typical ranges and checks', `<input type="number" inputmode="numeric" min="1950" max="2020" value="${esc(p.birthYear)}">`)}
  ${young(p) ? '' : f('goal', 'I want to', '', `<select>${opts(GOALS, p.goal)}</select>`)}${p.goal === 'conceive' ? f('tryingSince', 'Trying since', '', `<input type="date" max="${today()}" value="${esc(p.tryingSince)}">`) : ''}
  ${f('contraception', 'Contraception', '', `<select>${opts(CONTRA, p.contraception)}</select>`)}${f('typicalCycle', 'Usual cycle length, days', 'From the first day of one period to the first day of the next. Not how long you bleed. Leave blank if unsure', `<input type="number" inputmode="numeric" min="15" max="90" value="${esc(p.typicalCycle)}">`)}
  ${young(p) || p.goal === 'conceive' ? '' : `<label class="tog"><input type="checkbox" switch data-prof="showFertility" ${p.showFertility ? 'checked' : ''}><span>Show likely fertile days</span></label>`}
  <label class="tog"><input type="checkbox" switch data-prof="pmos" ${p.pmos ? 'checked' : ''}><span>I have PMOS<small>Also called PCOS. Allows for longer, uneven cycles. Never shown to your partner</small></span></label>
  ${young(p) || E.activePregnancy(p) ? '' : '<button class="btn wide" data-act="startpreg">I’m pregnant</button>'}<button class="btn wide" data-act="addprofile">Add a family member</button>${state.profiles.length > 1 ? `<button class="btn wide bad" data-act="delprofile">Delete ${esc(p.name)}’s profile</button>` : ''}<p class="small soft">Anyone who opens Fern on this device can see every profile.</p>`)}
  ${remindCard(p)}
  ${card('Look', `<label class="f">Colours<select data-theme-pick>${opts([['light', 'Light'], ['dark', 'Dark'], ['auto', 'Match my phone']], theme())}</select></label>`)}
  ${card('Privacy and backup', `<p>Your data stays on this device. Fern has no accounts, ads or trackers. ${sharing ? 'There are two exceptions, both off until you turn them on. Partner sharing sends only what you tick. Fern notifications send your phone’s notification address and reminder times. The contents of both are encrypted, so the relay cannot read them.' : 'Nothing you log is sent anywhere.'}</p>
  <button class="btn wide" data-act="${S.isLocked() ? 'unlockoff' : 'lockon'}">${S.isLocked() ? 'Turn off passcode' : 'Set a passcode'}</button><button class="btn wide" data-act="export">Save a backup</button><button class="btn wide" data-act="import">Restore a backup</button><input id="file" type="file" accept=".json,application/json" hidden><button class="btn wide bad" data-act="wipe">Delete everything</button>`)}
  ${card('How Fern works', `<p>Fern estimates when you will ovulate from your cycle history, then narrows it using any signs you log. Chances for each day come from published studies of healthy women, so they are averages, not a personal test result.</p><p>Tested on 813 real cycles from 77 women not used to tune it, period estimates were 1.9 days out on average. Irregular cycles are harder.</p><p><strong>Fern is not a medical device, not contraception and not a substitute for a doctor.</strong></p>
  <details><summary>Sources</summary><ul class="small"><li><a href="https://doi.org/10.1056/NEJM199512073332301" rel="noreferrer">Chance of conception by day, Wilcox 1995</a>, with daily values from <a href="https://doi.org/10.4054/DemRes.2000.3.5" rel="noreferrer">Colombo 2000</a></li><li><a href="https://epublications.marquette.edu/data_nfp/7" rel="noreferrer">Real cycles used for testing, Fehring 2012</a></li><li><a href="https://doi.org/10.1093/humrep/deae215" rel="noreferrer">Days after ovulation vary, Henry 2024</a></li><li><a href="https://doi.org/10.1136/bmj.321.7271.1259" rel="noreferrer">How unpredictable fertile days are, Wilcox 2000</a></li><li><a href="https://doi.org/10.1038/s41746-019-0152-7" rel="noreferrer">612,613 real cycles, Bull 2019</a></li><li><a href="https://doi.org/10.1093/humrep/17.5.1399" rel="noreferrer">Fertility and age, Dunson 2002</a></li><li><a href="https://www.asrm.org/practice-guidance/practice-committee-documents/optimizing-natural-fertility-a-committee-opinion-2021" rel="noreferrer">Trying to conceive, ASRM</a></li><li><a href="https://www.healthdirect.gov.au/menstruation" rel="noreferrer">When to see a doctor, healthdirect</a></li><li><a href="https://www.pregnancybirthbaby.org.au/" rel="noreferrer">Pregnancy, Birth and Baby</a></li></ul></details>`)}`;
}
const onboard = extra => `${extra ? '' : art('garden')}<h1>${extra ? 'Add a family member' : 'Welcome to Fern'}</h1><p class="soft">${extra ? '' : `Track periods, symptoms, fertility and pregnancy. Your data stays on this device${sharing ? ' unless you choose to share' : ''}.`}</p>
  <form data-form="new"><label class="f">Name<input name="name" required maxlength="40" autocomplete="off"></label><label class="f">Birth year<small>Optional. Improves the estimates</small><input name="birthYear" type="number" inputmode="numeric" min="1950" max="2020"></label>
  <label class="f">I want to<select name="goal">${opts(GOALS)}</select></label><label class="f">Contraception<select name="contraception">${opts(CONTRA)}</select></label>
  <label class="f">First day of last period<small>Leave blank if you are not sure</small><input name="start" type="date" max="${today()}"></label><label class="f">Last day of that period<small>Optional</small><input name="end" type="date" max="${today()}"></label>
  <label class="f">Usual cycle length, days<small>From the first day of one period to the first day of the next. Not how long you bleed. Leave blank if unsure</small><input name="typicalCycle" type="number" inputmode="numeric" min="15" max="90"></label>
  <button class="btn pri wide">Start</button></form>${extra ? '<button class="btn wide" data-act="tab" data-tab="settings">Cancel</button>' : '<p class="small soft">Fern gives estimates. It is not contraception or medical advice.</p><button class="link" data-act="import">Restore a backup</button><input id="file" type="file" accept=".json,application/json" hidden>' + (sharing ? '<br><button class="link" data-act="partneronly">I’m only here to see a partner’s view</button>' : '')}`;

function fillPeriod(p, a, b) {
  const s = E.toN(a), e = b ? E.toN(b) : s; if (e < s || e - s > 20 || e > E.toN(today())) return 'Check the dates. The last day must be within 20 days after the first.';
  for (let n = s; n <= e; n++) { const l = p.logs[E.toISO(n)] ||= {}; if (!E.isBleed(l)) l.flow = 'bleed'; l.u = Date.now(); }
}

/* ---------- Render ---------- */
const VIEWS = { today: viewToday, calendar: viewCalendar, insights: viewInsights, ...(sharing && { partner: viewPartner }), settings: viewSettings };
function render(top) {
  const nav = $('#tabs'); nav.hidden = true; app.classList.toggle('anim', !!top);
  if (!unlocked) { app.innerHTML = `<h1>Fern is locked</h1><form data-form="unlock"><label class="f">Passcode<input name="pass" type="password" autocomplete="current-password" required></label><button class="btn pri wide">Unlock</button></form><button class="link bad" data-act="wipe">Forgot it? Delete everything and start again</button>`; return; }
  if (incoming) { app.innerHTML = incomingHTML(); return; }
  if (viewing) { app.innerHTML = `<button class="link" data-act="endview">${icon('left')}${viewing.preview || state.profiles.length ? 'Back' : 'Partner links'}</button>${viewing.preview ? '<p class="note">Preview. This is exactly what your partner would see.</p>' : ''}${partnerHTML(viewing.o)}`; scrollTo(0, 0); return; }
  if (!state.profiles.length && !(sharing && state.partnerOnly)) { app.innerHTML = onboard(false); return; }
  if (!state.profiles.length) { const got = state.received || []; app.innerHTML = `<h1>Partner view</h1>${got.length ? '' : '<p>Open or paste the link your partner sent you.</p>'}${got.map((g, i) => `<button class="btn wide" data-act="viewgot" data-i="${i}">${esc(g.name)}</button>`).join('')}<label class="f">Paste a share link<input id="paste" autocomplete="off"></label><button class="btn pri wide" data-act="paste">Open link</button><button class="link" data-act="partneroff">Set up my own tracking</button>`; return; }
  const p = P(); app.innerHTML = (state.profiles.length > 1 && tab !== 'settings' ? `<p class="small soft">${esc(p.name)}’s profile. Change it in Settings.</p>` : '') + VIEWS[tab]();
  // The bar stays put so the highlight can travel from tab to tab.
  if (!nav.firstChild) nav.innerHTML = '<i></i>' + Object.keys(VIEWS).map(k => `<button data-act="tab" data-tab="${k}">${icon(k)}${k[0].toUpperCase() + k.slice(1)}</button>`).join('');
  nav.hidden = false; nav.querySelectorAll('button').forEach(b => { if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }); M.glide(nav);
  if (top) scrollTo(0, 0);
}
/** Someone who only follows a partner goes straight to that view. The newest link wins if there are several. */
function openPartner() { const g = state.received?.at(-1); if (sharing && g && !viewing && !incoming && !state.profiles.some(p => Object.keys(p.logs).length)) viewing = { o: g }; }
function takeLink(text) { const id = L.linkId(text); if (!id) return false; const i = (state.received || []).findIndex(g => g.live.id === id); if (sheet.open) closeSheet(); if (i >= 0) { viewing = { o: state.received[i] }; incoming = null; refresh(); } else { incoming = id; viewing = null; } render(); return true; }
function readHash() { const h = location.hash; if (sharing && h.startsWith('#s=')) { history.replaceState(null, '', location.pathname); if (!takeLink(h)) toast('That link is incomplete. Ask for it again.'); } }

const pregForm = x => `<form data-form="preg"><label class="f">First day of last period<input name="lmp" type="date" required max="${today()}" value="${esc(x.lmp)}"></label><label class="f">Due date from a scan or doctor<small>Optional. More accurate than your last period</small><input name="due" type="date" value="${esc(x.due)}"></label><button class="btn pri wide">Save</button></form>`;
const ACT = {
  tab: b => { if (tab === b.dataset.tab && !viewing && scrollY > 40) return scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); tab = b.dataset.tab; if (tab === 'partner') refresh(); viewing = null; editing = null; render(true); app.focus({ preventScroll: true }); }, log: b => openLog(b.dataset.date), close: () => closeSheet(),
  month: b => { const [y, m] = month.split('-').map(Number); month = new Date(Date.UTC(y, m - 1 + +b.dataset.by, 1)).toISOString().slice(0, 7); render(); M.slide($('.cal') || $('.year'), +b.dataset.by); $(`[data-act=month][data-by="${b.dataset.by}"]`).focus(); },
  pweek: b => { const d = document.createElement('div'); d.innerHTML = weekCard(+b.dataset.w, +b.dataset.now); $('#week').replaceWith(d.firstChild); $(`#week [aria-label="${b.getAttribute('aria-label')}"]`).focus(); },
  symcheck: () => symList(), symtopic: b => symTopic(b.dataset.id),
  article: b => openArticle(b.dataset.id),
  remind: () => openRemind(), own: b => openOwn(b.dataset.id), idea: b => { const f = b.form; f.elements.name.value = b.dataset.n; f.elements.every.value = b.dataset.e; }, ownoff: async b => { const p = P(), r = p.remind; r.own = r.own.filter(o => o.id !== b.form.dataset.id); if (!r.own.length) { delete r.own; if (!r.check && !r.period && !r.pill && !(r.feel && r.by === 'push')) r.by = 'off'; } const cal = r.by === 'cal' || r.given; await save(); closeSheet(); render(); toast(cal ? 'Deleted here. Delete it from your calendar too.' : 'Reminder deleted.'); await sync(); },
  recal: () => makeCalendar(P(), true), calfile: () => makeCalendar(P()),
  pill: () => { const y = scrollY; setLog(today(), 'pill', P().logs[today()]?.pill === 'taken' ? undefined : 'taken'); render(); scrollTo(0, y); },
  testpush: async b => { const q = state.push; b.disabled = true; b.textContent = 'Sending'; let ok = false;
    try { const to = await R.address(q), at = Math.floor(Date.now() / 1000) * 1000; if (to) { const s = await L.schedule(q, await R.seal(q, to, [[at, 'This is a test. Reminders are working.'], ...R.plan(state.profiles)])); q.last = R.plan(state.profiles); q.to = to.endpoint; ok = s[at] >= 200 && s[at] < 300; save(); } } catch { /* reported below */ }
    b.disabled = false; b.textContent = 'Send a test'; toast(ok ? 'Test sent. It should arrive in a few seconds.' : 'The test could not be sent. Check your connection and try again.'); },
  water: b => { const v = Math.min(30, Math.max(0, (P().logs[sheetDate]?.water || 0) + +b.dataset.by)); setLog(sheetDate, 'water', v || undefined); $('#water').textContent = v; },
  quiz: async b => { const { q, v, side } = b.dataset, y = scrollY; if (side === 'mine') (P().quiz ||= {})[q] = +v; else { const g = viewing.o; g.reply ||= await L.createReply(g.live); (g.mine ||= {})[q] = +v; } save(); render(); scrollTo(0, y); refresh(); },
  quizclear: b => { const y = scrollY; delete (b.dataset.side === 'mine' ? P().quiz : viewing.o.mine)[b.dataset.q]; save(); render(); scrollTo(0, y); },
  calview: b => { year = !!b.dataset.year; editing = null; render(true); $(`.seg [aria-pressed=true]`)?.focus(); }, gomonth: b => { month = b.dataset.m; year = false; render(true); },
  bleedtoday: () => { setLog(today(), 'flow', 'bleed'); M.buzz(); render(true); toast('Period logged for today.'); },
  // `editing` remembers each day's flow, so clearing a day by mistake and tapping it again brings it back.
  gap: b => { (P().gaps ||= {})[b.dataset.k] = b.dataset.v; save(); render(); scrollTo(0, 0); toast(b.dataset.v === 'missed' ? 'Thanks. Fern will leave that gap out.' : 'Thanks. Fern will count it as one cycle.'); },
  editdays: () => { editing = editing ? null : {}; render(); $('[data-act=editdays]').focus(); },
  toggle: b => { const d = b.dataset.date, l = P().logs[d]; if (E.isBleed(l)) { editing[d] = l.flow; setLog(d, 'flow'); } else setLog(d, 'flow', editing[d] || 'bleed'); const y = scrollY; render(); scrollTo(0, y); const c = $(`.cal [data-date="${d}"]`); c.focus({ preventScroll: true }); M.pop(c); M.buzz(); },
  shift: b => { const n = E.toN(sheetDate) + +b.dataset.by; if (n <= E.toN(today())) { openLog(E.toISO(n)); M.slide($('#sheet .sh'), +b.dataset.by); } },
  chip: b => { const { field, val, multi } = b.dataset, cur = P().logs[sheetDate]?.[field], on = multi ? cur?.includes(val) : cur === val;
    setLog(sheetDate, field, multi ? (on ? cur.filter(x => x !== val) : [...(cur || []), val]) : on ? undefined : val);
    if (field === 'flow' && E.activePregnancy(P())) return openLog(sheetDate);
    if (!multi) sheet.querySelectorAll(`[data-field="${field}"]`).forEach(x => x.setAttribute('aria-pressed', false)); b.setAttribute('aria-pressed', !on); M.buzz(); },
  addsym: () => { const v = $('#custom').value.trim(), p = P(); if (!v) return; const hit = [...SYMPTOMS, ...(p.custom || [])].find(x => x.toLowerCase() === v.toLowerCase()) || v; if (!SYMPTOMS.includes(hit) && !p.custom?.includes(hit)) (p.custom ||= []).push(hit); const cur = p.logs[sheetDate]?.symptoms || []; if (!cur.includes(hit)) setLog(sheetDate, 'symptoms', [...cur, hit]); openLog(sheetDate); },
  addperiod: () => dialog('Add a past period', `<form data-form="period"><label class="f">First day<input name="start" type="date" required max="${today()}"></label><label class="f">Last day<small>Leave blank if you are not sure</small><input name="end" type="date" max="${today()}"></label><button class="btn pri wide">Add period</button></form><p class="small soft">Adding your last 3 or more periods makes estimates much better.</p>`),
  startpreg: () => { const c = E.cycles(P()).current; dialog('Pregnancy', pregForm({ lmp: c ? E.toISO(c.start) : '' })); },
  editpreg: () => dialog('Pregnancy', pregForm(E.activePregnancy(P())) + `<h3>Pregnancy finished</h3><p class="small soft">This returns you to cycle tracking. Your logs are kept${sharing ? ', and your partner’s view stops showing the pregnancy' : ''}.</p><button class="btn wide" data-act="endpreg" data-why="born">My baby was born</button><button class="btn wide" data-act="endpreg" data-why="ended">The pregnancy ended</button>`),
  endpreg: b => { const p = P(), x = E.activePregnancy(p); x.ended = today(); x.outcome = b.dataset.why; p.goal = 'track'; if (p.share) p.share.preg = false; sync(); if (b.dataset.why === 'born') p.contraception = 'breastfeeding'; save(); closeSheet();
    if (b.dataset.why === 'ended') dialog('We’re sorry', '<p>Take whatever time you need. Fern has gone back to simple tracking and will not show pregnancy content.</p><p>If you have heavy bleeding, bad pain or a fever, get medical care now. To talk to a nurse, call Pregnancy, Birth and Baby on <a href="tel:1800882436">1800 882 436</a>, 7am to midnight AET.</p>'); else toast('Congratulations. Predictions are paused for now.'); },
  report, print: () => print(), preview: () => { viewing = { preview: true, o: cleanShare(payload(P())) }; render(); }, startshare: () => { const p = P(); if (!SHARE.some(([k]) => shares(p)[k]) && !p.helps) return toast('Choose at least one thing to share.'); p.live = L.create(); save(); render(); showLink(); sync(); },
  showlink: showLink,
  stopshare: () => { if (confirm('Stop sharing? Your partner’s view will be removed the next time their Fern connects.')) { endShare(P()); save(); render(); sync(); } },
  sendlink: async () => { if (navigator.share) try { return await navigator.share({ title: 'Fern', url: linkOut }); } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(linkOut); toast('Link copied.'); } catch { toast('Could not copy the link.'); } },
  paste: () => { if (!takeLink($('#paste').value)) toast('That does not look like a full Fern link.'); }, cancelin: () => { incoming = null; render(); },
  viewgot: b => { viewing = { o: state.received[b.dataset.i] }; render(); refresh(); }, delgot: b => { endReply(state.received.splice(b.dataset.i, 1)[0]); save(); render(); }, endview: () => { viewing = null; render(); },
  partneronly: () => { state.partnerOnly = true; save(); render(); }, partneroff: () => { state.partnerOnly = false; save(); render(); },
  addprofile: () => { app.innerHTML = onboard(true); $('#tabs').hidden = true; scrollTo(0, 0); },
  delprofile: () => { const p = P(); if (confirm(`Delete ${p.name}’s profile and all its logs? This cannot be undone.`)) { endShare(p); state.profiles = state.profiles.filter(x => x !== p); state.active = state.profiles[0].id; save(); render(true); } },
  lockon: () => dialog('Set a passcode', '<form data-form="lock"><p>This encrypts your data on this device. <strong>If you forget it, nobody can recover the data</strong>, so save a backup too.</p><label class="f">Passcode<small>At least 6 characters. Longer is safer</small><input name="a" type="password" minlength="6" required autocomplete="new-password"></label><label class="f">Repeat passcode<input name="b" type="password" required autocomplete="new-password"></label><button class="btn pri wide">Turn on</button></form>'),
  unlockoff: async () => { if (confirm('Turn off the passcode? Data on this device will no longer be encrypted by Fern.')) { await S.setLock(null); await save(); render(); } },
  export: () => dialog('Save a backup', '<form data-form="backup"><p>The file is encrypted with a password you choose. Keep it somewhere safe, such as your own cloud drive.</p><label class="f">Backup password<small>At least 8 characters. You need it to restore</small><input name="pass" type="password" minlength="8" required autocomplete="new-password"></label><button class="btn pri wide">Create backup file</button></form>'),
  import: () => $('#file').click(),
  wipe: async () => { if (!confirm('Delete all Fern data on this device? This cannot be undone.')) return;
    if (state) { state.profiles.forEach(p => { endShare(p); delete p.remind; }); (state.received || []).splice(0).forEach(endReply); await sync(); await sync(); if (state.stops?.length && !confirm('Fern is offline, so its encrypted copies on the relay could not be removed. Delete anyway? They would expire after 90 days without updates.')) { await S.save(state); return render(); } }
    else if (sharing && !confirm('If you were sharing with a partner, that link cannot be removed while Fern is locked. It expires after 90 days without updates. Continue?')) return;
    await R.forget(); await S.wipe(); localStorage.removeItem('fern-theme'); location.reload(); }
};
document.addEventListener('click', async e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) { try { await ACT[b.dataset.act](b); } catch (err) { console.error(err); toast('Something went wrong. Please try again.'); } } else if (e.target === sheet) closeSheet(); });
// Clean up at once: the browser's own close event arrives late and could wipe a dialog opened straight after.
function closeSheet() { document.activeElement?.blur?.(); M.leave(sheet); if (sheet.open) sheet.close(); sheet.innerHTML = ''; if (unlocked && state) render(); }
M.presses(); M.pull(sheet, closeSheet); addEventListener('resize', () => M.glide($('#tabs')));
document.documentElement.classList.toggle('sw', 'switch' in HTMLInputElement.prototype);
sheet.addEventListener('close', () => { if (!sheet.open && sheet.innerHTML) closeSheet(); });

// Backups are untrusted input too: keep only known fields with sane values.
function cleanState(o) {
  if (!o || o.v !== 1 || !Array.isArray(o.profiles)) throw Error('bad');
  const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : undefined, num = (v, a, b) => +v >= a && +v <= b ? +v : undefined, one = (v, l) => l.includes(v) ? v : undefined, arr = v => Array.isArray(v) ? v.filter(x => typeof x === 'string').slice(0, 60).map(x => x.slice(0, 40)) : undefined, dt = v => typeof v === 'string' && isDate(v) ? v : undefined;
  const live = x => x && /^[\w-]{22}$/.test(x.id) && /^[\w-]{43}$/.test(x.token) && /^[A-Z0-9-]{14}$/.test(x.code) && /^[\w-]{22}$/.test(x.salt) ? { id: x.id, token: x.token, code: x.code, salt: x.salt } : undefined;
  const pack = x => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined));
  const profiles = o.profiles.slice(0, 20).map(p => pack({ id: /^[\w-]{1,40}$/.test(p.id) ? p.id : uid(), name: str(p.name, 40) || 'Me', birthYear: num(p.birthYear, 1950, 2020), goal: one(p.goal, GOALS.map(g => g[0])) || 'track', contraception: one(p.contraception, CONTRA.map(c => c[0])) || 'none', typicalCycle: num(p.typicalCycle, 15, 90), tryingSince: dt(p.tryingSince), showFertility: !!p.showFertility, pmos: !!p.pmos || undefined, custom: arr(p.custom), gaps: p.gaps && typeof p.gaps === 'object' ? Object.fromEntries(Object.entries(p.gaps).filter(([k, v]) => /^\d{4}-\d\d-\d\d\/\d{1,3}$/.test(k) && ['missed', 'long'].includes(v)).slice(-50)) : undefined, helps: str(p.helps, 500), remind: p.remind && { ...cleanRemind(p.remind), ...(p.remind.by === 'push' && { by: 'off' }) }, live: live(p.live), quiz: p.quiz ? cleanQuiz(p.quiz) : undefined, share: Object.fromEntries(SHARE.map(([k]) => [k, !!shares(p)[k]])),
    pregnancies: (Array.isArray(p.pregnancies) ? p.pregnancies : []).filter(x => dt(x?.lmp)).map(x => pack({ lmp: x.lmp, due: dt(x.due), ended: dt(x.ended), outcome: one(x.outcome, ['born', 'ended']) })),
    logs: Object.fromEntries(Object.entries(p.logs || {}).filter(([d, l]) => isDate(d) && l).map(([d, l]) => [d, pack({ flow: one(l.flow, FLOW.map(f => f[0])), symptoms: arr(l.symptoms), mood: arr(l.mood), factors: arr(l.factors), pain: one(l.pain, [...Array(11).keys()].map(String)), sex: one(l.sex, ['protected', 'unprotected']), lh: one(l.lh, ['negative', 'positive']), mucus: one(l.mucus, ['dry', 'sticky', 'creamy', 'eggwhite']), temp: num(l.temp, 34, 42), weight: num(l.weight, 30, 300), sleep: num(l.sleep, 0, 24), water: num(l.water, 0, 30), energy: one(l.energy, ENERGY.map(x => x[0])), ovulation: one(l.ovulation, ['yes']), ptest: one(l.ptest, ['negative', 'positive']), pill: one(l.pill, ['taken', 'missed']), meds: str(l.meds, 200), notes: str(l.notes, 2000), u: num(l.u, 0, 1e14) })])) }));
  return { v: 1, profiles, active: profiles.some(p => p.id === o.active) ? o.active : profiles[0]?.id, partnerOnly: !!o.partnerOnly, received: (Array.isArray(o.received) ? o.received : []).flatMap(r => { try { return /^[\w-]{22}$/.test(r.live?.id) && /^[A-Z0-9-]{14}$/.test(r.live?.code) ? [{ ...cleanShare(r), live: { id: r.live.id, code: r.live.code }, ...(live({ ...r.reply }) && r.mine && { mine: cleanQuiz(r.mine), reply: live(r.reply) }) }] : []; } catch { return []; } }) };
}
const FORM = {
  remind: async d => { const p = P(), r = cleanRemind({ ...d, own: p.remind?.own, check: 'check' in d, period: 'period' in d, pill: 'pill' in d, feel: 'feel' in d, details: 'details' in d });
    if (r.by !== 'off' && !r.check && !r.period && !r.pill && !(r.feel && r.by === 'push') && !r.own?.length) return toast(r.feel ? 'How you might feel only works with Fern notifications. Choose those, or another reminder.' : 'Choose at least one reminder.'); if (r.by !== 'off' && r.pill && r.pack !== 'daily' && !r.packStart) return toast('Add the first day of your current pack.');
    return startRemind(p, r); },
  own: async (d, f) => { const p = P(), was = p.remind, id = f.dataset.id, o = cleanOwn({ ...d, id: id || uid(), on: WEEK.map(w => w[0]).filter(x => 'd' + x in d) });
    if (!d.name.trim()) return toast('Give the reminder a name.'); if (!o) return toast('Choose at least one day.'); if (o.every && o.until <= o.time) return toast('Choose an “Until” time later than the first time.');
    const own = was?.own || [], r = { ...(was || cleanRemind({})), ...(d.by && { by: d.by, check: false, period: false, pill: false, feel: false }), /* turning reminders on here must not bring back others that were off */ own: id ? own.map(x => x.id === id ? o : x) : [...own, o] };
    return startRemind(p, r, r.by === 'cal' && was?.by === 'cal' && was.given ? o.id : undefined, !!id); },
  new: d => { const p = { id: uid(), name: d.name.trim() || 'Me', goal: d.goal, contraception: d.contraception, logs: {}, pregnancies: [], share: { next: true, phase: true } }; if (d.birthYear) p.birthYear = +d.birthYear; if (d.typicalCycle) p.typicalCycle = +d.typicalCycle; if (young(p)) p.goal = 'track';
    if (d.end && !d.start) return toast('Add the first day of that period too.'); if (d.start) { const bad = fillPeriod(p, d.start, d.end); if (bad) return toast(bad); }
    state.profiles.push(p); state.active = p.id; tab = 'today'; save(); navigator.storage?.persist?.(); render(true); },
  period: d => { const bad = fillPeriod(P(), d.start, d.end); if (bad) return toast(bad); save(); closeSheet(); toast('Period added.'); },
  preg: d => { const p = P(); let x = E.activePregnancy(p); if (d.due && Math.abs(E.toN(d.due) - E.toN(d.lmp) - 280) > 45) return toast('Those two dates do not fit together. Please check them.'); if (!x) (p.pregnancies ||= []).push(x = {}); x.lmp = d.lmp; if (d.due) x.due = d.due; else delete x.due; save(); tab = 'today'; closeSheet(); },
  code: async (d, f) => { const b = f.querySelector('button'), id = incoming, code = S.cleanCode(d.code); b.textContent = 'Opening'; let o;
    try { const raw = await L.pull(id, code); if (!raw) { b.textContent = 'Open'; return toast('This link is no longer shared. Ask them for a new one.'); } o = { ...cleanShare(raw), live: { id, code } }; }
    catch (e) { b.textContent = 'Open'; return toast(e.message === 'code' ? 'That code does not match this link.' : 'Could not connect. Check your internet and try again.'); }
    (state.received || []).filter(x => x.id === o.id).forEach(endReply); state.received = [...(state.received || []).filter(x => x.id !== o.id), o]; if (!state.profiles.length) state.partnerOnly = true; incoming = null; viewing = { o }; save(); render(); },
  unlock: async (d, f) => { const b = f.querySelector('button'); b.textContent = 'Unlocking'; try { state = await S.unlock(lockedText, d.pass); unlocked = true; } catch { b.textContent = 'Unlock'; return toast('Wrong passcode.'); } openPartner(); render(); readHash(); sync(); refresh(); }, 
  lock: async d => { if (d.a !== d.b) return toast('The passcodes do not match.'); await S.setLock(d.a); await save(); closeSheet(); toast('Passcode is on.'); },
  backup: async d => { const salt = S.newSalt(), txt = JSON.stringify({ fern: 1, enc: await S.seal(state, await S.derive(d.pass, salt), salt) }), file = new File([txt], `fern-backup-${today()}.json`, { type: 'application/json' });
    if (!await giveFile(file)) return toast('Backup not saved.');
    state.backedUp = Date.now(); save(); closeSheet(); toast('Backup created.'); },
  restore: async (d, f) => { let s; try { s = cleanState((await S.open(f.dataset.enc, d.pass)).obj); } catch { return toast('Wrong password, or the file is damaged.'); } if (state.profiles.length && !confirm('Replace everything on this device with the backup?')) return; const keep = new Set(s.profiles.map(p => p.live?.id)), old = [...(state.stops || []), ...state.profiles.filter(p => p.live && !keep.has(p.live.id)).map(p => ({ id: p.live.id, token: p.live.token })), ...(state.push ? [{ id: state.push.id, token: state.push.token, kind: 'r' }] : [])], pushed = state.profiles.some(p => p.remind?.by === 'push'); if (state.push) R.forget(); state = s; state.stops = old; state.backedUp = Date.now(); await save(); tab = 'today'; closeSheet(); toast(pushed ? 'Backup restored. Set up reminders again in Settings.' : 'Backup restored.'); }
};
document.addEventListener('input', e => { if (e.target.id !== 'custom') return; const q = e.target.value.trim().toLowerCase(); let any = false;
  document.querySelectorAll('#syms details').forEach(s => { s.dataset.was ??= s.open ? 1 : 0; let n = 0; s.querySelectorAll('.chip').forEach(c => { c.hidden = !c.textContent.toLowerCase().includes(q); n += !c.hidden; }); s.hidden = !n; s.open = q ? n > 0 : s.dataset.was === '1'; any ||= n > 0; }); $('#nosym').hidden = any; });
document.addEventListener('keydown', e => { if (e.target.id === 'custom' && e.key === 'Enter') { e.preventDefault(); ACT.addsym(); } });
document.addEventListener('submit', async e => { e.preventDefault(); try { await FORM[e.target.dataset.form](Object.fromEntries(new FormData(e.target)), e.target); } catch (err) { console.error(err); toast('Something went wrong. Please try again.'); } });
document.addEventListener('change', async e => {
  const t = e.target, p = state?.profiles.length ? P() : null;
  if (t.id === 'file' && t.files[0]) { try { const j = JSON.parse(await t.files[0].text()); if (j.fern !== 1 || typeof j.enc !== 'string') throw 0; dialog('Restore a backup', `<form data-form="restore" data-enc="${esc(j.enc)}"><label class="f">Backup password<input name="pass" type="password" required autocomplete="off"></label><button class="btn pri wide">Restore</button></form>`); } catch { toast('That is not a Fern backup.'); } t.value = ''; }
  else if (t.dataset.themePick !== undefined) { localStorage.setItem('fern-theme', t.value); theme(); }
  else if (t.dataset.switch !== undefined) { state.active = t.value; save(); render(); }
  else if (t.dataset.sym) { const r = $('#symres'), lv = Math.max(0, ...[...sheet.querySelectorAll('[data-sym]:checked')].map(x => +x.dataset.sym)); r.innerHTML = symResult(CHECKS.find(c => c.id === r.dataset.id), lv); if (lv > 1 && t.checked) r.scrollIntoView({ block: 'nearest' }); }
  else if (t.dataset.share) { p.share = { ...shares(p), [t.dataset.share]: t.checked }; save(); }
  else if (t.dataset.in) { const k = t.dataset.in, m = LIMITS[k]; if (m && (t.validity.badInput || t.value && !(+t.value >= m[0] && +t.value <= m[1]))) return toast(`Enter ${m[2]}.`); setLog(sheetDate, k, m && t.value ? +t.value : t.value.trim()); }
  else if (t.dataset.prof) { const k = t.dataset.prof; if (!t.checkValidity()) return toast('Please check that value.'); const v = t.type === 'checkbox' ? t.checked : t.type === 'number' ? (t.value ? +t.value : undefined) : t.value; if (k === 'name' && !v.trim()) return; p[k] = v; if (young(p)) { p.goal = 'track'; p.showFertility = false; endShare(p); } save(); if (tab === 'settings') render(); }
});
addEventListener('hashchange', () => { if (unlocked) readHash(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (S.isLocked() && Date.now() - hiddenAt > 60000) return location.reload();
  sync(); refresh(); swReg?.update().catch(() => {}); if (fresh) applyUpdate();
  if (unlocked && viewing && !viewing.preview && !sheet.open) { const y = scrollY; render(); scrollTo(0, y); } // the day may have changed
  if (unlocked && !sheet.open && !incoming && !viewing && state.profiles.length && !['partner', 'settings'].includes(tab) && !$('form')) render();
});

/* ---------- Updates ---------- */
// A new version loads by itself. Everything saved stays, and nothing open or half typed is interrupted.
let swReg = null, fresh = false;
async function applyUpdate() {
  if (!unlocked || S.isLocked() || sheet.open || incoming || viewing?.preview || editing || $('form') || $('.noprint') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
  try { await S.save(state); if (viewing) sessionStorage.setItem('fern-open', (state.received || []).findIndex(g => g.id === viewing.o.id)); } catch { return; }
  location.reload();
}
(async () => {
  try { const r = await S.load(); if (r?.enc) lockedText = r.enc; else { state = r?.plain || { v: 1, profiles: [], received: [] }; unlocked = true; } }
  catch { app.innerHTML = '<h1>Fern cannot save here</h1><p>Your browser is blocking storage, which can happen in private browsing. Open Fern in a normal window.</p>'; return; }
  try { const i = sessionStorage.getItem('fern-open'), g = i !== null && state?.received?.[+i]; sessionStorage.removeItem('fern-open'); if (unlocked && g) viewing = { o: g }; } catch { /* storage blocked */ }
  if (unlocked) openPartner();
  render(true); if (unlocked) { readHash(); sync(); refresh(); }
  // Ask the browser not to clear Fern's data. Partners need this too, or they would have to enter the code again.
  if (state?.profiles?.length || state?.received?.length || lockedText) navigator.storage?.persist?.().catch(() => {});
  const sw = navigator.serviceWorker; if (!sw) return;
  if (sw.controller) sw.addEventListener('controllerchange', () => { fresh = true; applyUpdate(); });
  sw.register('sw.js', { updateViaCache: 'none' }).then(r => { swReg = r; }).catch(() => {});
})();
