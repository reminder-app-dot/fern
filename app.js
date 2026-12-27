import * as E from './engine.js';
import * as S from './store.js';
import * as L from './live.js';

const $ = s => document.querySelector(s), app = $('#app'), sheet = $('#sheet');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
const today = () => E.todayISO();
const fmt = (n, o = { day: 'numeric', month: 'short' }) => new Date((typeof n === 'string' ? E.toN(n) : n) * E.DAY).toLocaleDateString('en-AU', { ...o, timeZone: 'UTC' });
const range = (a, b) => a === b ? fmt(a) : fmt(a, { month: 'short', year: 'numeric' }) === fmt(b, { month: 'short', year: 'numeric' }) ? `${fmt(a, { day: 'numeric' })} to ${fmt(b)}` : `${fmt(a)} to ${fmt(b)}`;
const pct = x => x < 0.01 ? 'under 1%' : `${Math.round(x * 100)}%`;
const uid = () => crypto.randomUUID();
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

let state = null, tab = 'today', month = null, sheetDate = null, unlocked = false, incoming = null, viewing = null, lockedText = null, hiddenAt = 0;
const P = () => state.profiles.find(p => p.id === state.active) || state.profiles[0];
const save = () => { queueSync(); return S.save(state).catch(() => toast('Could not save. Your phone may be out of space.')); };
// A popover sits above open dialogs, so errors inside them stay visible.
const toast = t => { const el = $('#toast'); el.textContent = t; if (el.showPopover) { if (el.matches(':popover-open')) el.hidePopover(); el.showPopover(); } clearTimeout(toast.t); toast.t = setTimeout(() => { el.textContent = ''; if (el.hidePopover && el.matches(':popover-open')) el.hidePopover(); }, 4000); };
const young = p => { const a = E.age(p, today()); return a !== null && a < 16; };
const sharing = !!L.RELAY; // off until a relay address is set in live.js
const showFertility = p => !young(p) && (p.goal === 'conceive' || p.showFertility);

const FLOW = [['spotting', 'Spotting'], ['light', 'Light'], ['medium', 'Medium'], ['heavy', 'Heavy'], ['bleed', 'Not sure']];
const SYMPTOMS = ['Cramps', 'Headache', 'Bloating', 'Tender breasts', 'Back pain', 'Tired', 'Nausea', 'Acne', 'Cravings', 'Trouble sleeping', 'Pelvic pain', 'Dizziness', 'Bleeding after sex'];
const MOODS = ['Calm', 'Happy', 'Energetic', 'Sensitive', 'Irritable', 'Anxious', 'Low'];
const FACTORS = ['Stress', 'Illness', 'Travel', 'Poor sleep', 'Hard exercise', 'New medication'];
const GOALS = [['track', 'Track my cycle'], ['conceive', 'Try for a baby']];
const CONTRA = [['none', 'None, or condoms'], ['copper', 'Copper IUD'], ['hormonal', 'Hormonal (pill, implant, hormonal IUD, injection)'], ['breastfeeding', 'None, but breastfeeding or recently gave birth']];
const opts = (list, v) => list.map(([k, t]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${t}</option>`).join('');
const card = (h, body) => `<section class="card">${h ? `<h2>${h}</h2>` : ''}${body}</section>`;

/* ---------- Today ---------- */
function ribbon(p, f) {
  const W = 340, H = 118, base = 84, last = f.next.hi - f.start + 1, x = d => 6 + (d - 1) * (W - 12) / last, w = (W - 12) / last;
  const fert = showFertility(p), top = Math.max(0.12, ...f.days.map(d => d.chance)), y = c => base - c / top * 66;
  const curve = fert ? `<path class="g" d="M${x(1)} ${base}${f.days.map(d => `L${(x(d.d) + w / 2).toFixed(1)} ${y(d.chance).toFixed(1)}`).join('')}L${x(f.days.length) + w} ${base}Z"/>` : '';
  const blocks = f.days.filter(d => E.isBleed(p.logs[E.toISO(d.n)])).map(d => `<rect class="gp" x="${x(d.d) + 1}" y="${base}" width="${Math.max(2, w - 2)}" height="12" rx="3"/>`).join('');
  const a = f.next.lo - f.start + 1, tx = x(f.cd) + w / 2;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cycle timeline. Today is day ${f.cd}. Next period likely ${range(f.next.lo, f.next.hi)}.${fert && f.window ? ` Likely fertile days ${range(f.window.lo, f.window.hi)}.` : ''}">
  <line class="gb" x1="6" x2="${W - 6}" y1="${base}" y2="${base}"/>${curve}${blocks}
  <rect class="gn" x="${x(a)}" y="${base}" width="${(f.next.hi - f.next.lo + 1) * w}" height="12" rx="3"/>
  <line class="gt" x1="${tx}" x2="${tx}" y1="14" y2="${base + 12}"/><text class="gl" x="${Math.min(W - 24, Math.max(20, tx))}" y="10" text-anchor="middle">Today</text>
  <text x="6" y="${H - 6}">${fmt(f.start)}</text><text x="${W - 6}" y="${H - 6}" text-anchor="end">Period due ${range(f.next.lo, f.next.hi)}</text></svg>`;
}
function headline(p, f) {
  if (!f) return 'Log a period to begin';
  if (f.overdue) return `Day ${f.cd}, period not logged`;
  if (E.isBleed(p.logs[today()])) return `Period, day ${f.cd}`;
  const n = f.next.mid - E.toN(today());
  if (f.lateBy > 0) return `Period about ${plural(f.lateBy, 'day')} later than usual`;
  return n <= 1 ? 'Period may start any day' : `Period in about ${n} days`;
}
function checksCard(p) {
  const c = E.checks(p, today());
  return c.length ? `<section class="note"><h2>Worth raising with a doctor</h2><ul>${c.map(x => `<li>${esc(x.text)} <span class="small">(${x.why})</span></li>`).join('')}</ul><p class="small">This is a prompt, not a diagnosis. Get urgent care for heavy bleeding with dizziness or weakness.</p></section>` : '';
}
function viewToday() {
  const p = P(), t = today();
  if (E.activePregnancy(p)) return viewPregnant(p);
  const f = E.forecast(p, t), pause = E.paused(p), log = p.logs[t] || {};
  const logBtn = `<button class="btn pri wide" data-act="log" data-date="${t}">${Object.keys(log).some(k => k !== 'u') ? 'Edit today’s log' : 'Log today'}</button>`;
  let h = '';
  if (pause) h = `<h1>${log.flow ? 'Bleeding logged today' : 'Tracking without predictions'}</h1><p class="soft">${pause === 'hormonal' ? 'Hormonal contraception changes or stops ovulation, so cycle predictions would be misleading.' : 'Cycles are hard to predict after birth or while breastfeeding, and you can ovulate before your first period returns.'} You can still log everything.</p>${logBtn}`;
  else {
    h = `<h1>${headline(p, f)}</h1>`;
    if (f && !f.overdue) {
      const ph = E.phase(p, f, t); h += `<p class="soft">Cycle day ${f.cd}${ph && ph !== 'Period' && showFertility(p) ? `, ${ph.toLowerCase()}` : ''}</p>` + card('', ribbon(p, f)) + logBtn;
      h += `<div class="two" id="stats"><section class="card"><p class="small soft">Next period</p><p class="big">${range(f.next.lo, f.next.hi)}</p><p class="small soft">8 in 10 chance it starts in this range</p></section>`;
      h += showFertility(p) ? `<section class="card"><p class="small soft">Chance of conceiving today</p><p class="big">${E.band(f.today.chance)}, ${pct(f.today.chance)}</p><p class="small soft">From unprotected sex today</p></section></div>` : `<section class="card"><p class="small soft">Usual cycle</p><p class="big">${Math.round(f.model.mean)} days</p><p class="small soft">${f.model.n ? `From ${plural(f.model.n, 'cycle')} logged` : 'A starting estimate'}</p></section></div>`;
      if (showFertility(p)) h += fertilityCard(p, f);
      if (f.lateBy >= 3 && Object.keys(p.logs).some(d => E.toN(d) >= f.start && p.logs[d].sex === 'unprotected')) h += card('Could you be pregnant?', '<p>Your period is later than usual and you logged unprotected sex. A home pregnancy test can tell you.</p>');
    } else if (f) h += `<p class="soft">It is well past the expected date, so Fern has stopped predicting. If you had a period, add it. If not, consider a pregnancy test.</p>${logBtn}<button class="btn wide" data-act="addperiod">Add a missed period</button>`;
    else if (E.awaitingPeriod(p)) h = `<h1>Predictions are paused</h1><p class="soft">They will restart when you log your next period. Ovulation can return before then.</p><button class="btn pri wide" data-act="log" data-date="${t}">Log today</button>`;
    else h += `<p class="soft">Add the first day of your last period and Fern can estimate what comes next.</p><button class="btn pri wide" data-act="addperiod">Add a past period</button><button class="btn wide" data-act="log" data-date="${t}">Log today</button>`;
  }
  if (!young(p) && Object.entries(p.logs).some(([d, l]) => l.ptest === 'positive' && E.toN(t) - E.toN(d) < 60 && !(p.pregnancies || []).some(x => x.ended && x.ended >= d))) h = card('You logged a positive test', '<p>Switch to pregnancy mode for your weeks, due date and checkups.</p><button class="btn pri wide" data-act="startpreg">Start pregnancy mode</button>') + h;
  return h + checksCard(p) + backupNudge();
}
function fertilityCard(p, f) {
  const c = E.cycleChance(p, f), a = E.age(p, today()), sure = f.ev.length;
  let b = f.window ? `<p class="big">${range(f.window.lo, f.window.hi)}</p><p>Ovulation is most likely around ${fmt(f.ovulation.mid)}, but could be ${range(f.ovulation.lo, f.ovulation.hi)}.</p>` : '<p>Too uncertain to name likely days yet.</p>';
  b += `<p class="small soft">${sure ? `Sharpened by: ${f.ev.map(e => e.kind.toLowerCase()).join(', ')}.` : 'Based on dates alone. Logging ovulation tests, mucus or temperature makes this sharper.'}</p>`;
  if (c !== null) b += `<h3>This cycle so far</h3><p>About <strong>${pct(c)}</strong>, from the unprotected sex you logged. Even with ideal timing, about 37% of cycles led to conception in the main study.</p>`;
  if (p.goal === 'conceive') b += `<h3>What helps</h3><p>Sex every 1 to 2 days across the likely fertile days gives the best chance. 2 to 3 times a week through the cycle is nearly as good.</p>`;
  if (a >= 35) b += '<p class="small soft">These figures come from healthy women of mixed ages. Chances per day at 35 to 39 were about half those at 19 to 26, so yours may be lower.</p>';
  return card('Likely fertile days', b + '<p class="small"><strong>Do not use this as contraception.</strong> “Lower” does not mean safe: ovulation can move without warning, even in regular cycles.</p>');
}
function backupNudge() {
  const n = state.profiles.reduce((s, p) => s + Object.keys(p.logs).length, 0), old = !state.backedUp || Date.now() - state.backedUp > 30 * E.DAY;
  return n > 14 && old ? card('Back up your data', '<p>Everything is stored only on this device. If you lose it, the data is gone.</p><button class="btn wide" data-act="export">Save a backup</button>') : '';
}
function viewPregnant(p) {
  const g = E.pregnancy(p, today()), left = g.due - E.toN(today());
  const v = E.VISITS.map(([a, b, n, d]) => `<li class="${g.week > b ? 'done' : ''}"><strong>${a === b ? `Week ${a}` : `Weeks ${a} to ${b}`}: ${n}</strong>${g.week >= a && g.week <= b ? ' <strong>(now)</strong>' : ''}<br><span class="small">${d}</span></li>`).join('');
  return `<h1>${g.week} weeks and ${plural(g.day, 'day')}</h1><p class="soft">Trimester ${g.trimester}. Due ${fmt(g.due, { day: 'numeric', month: 'long', year: 'numeric' })}${left > 0 ? `, ${plural(left, 'day')} to go` : ''}.</p>
  ${g.byScan ? '' : '<p class="small soft">Estimated from your last period. A dating scan is more accurate; add its date when you have it.</p>'}
  <button class="btn pri wide" data-act="log" data-date="${today()}">Log today</button><button class="btn wide" data-act="editpreg">Due date and pregnancy settings</button>
  <section class="note"><h2>When to call straight away</h2><p><strong>If your baby is moving less or has stopped moving, contact your midwife, maternity unit or doctor now. Do not wait until tomorrow.</strong></p><details><summary>Other warning signs</summary><ul><li>Vaginal bleeding, or clear fluid leaking</li><li>Severe tummy pain, or an injury to your tummy</li><li>Blurred vision, sudden swelling, or a headache that will not go away</li><li>Fever or chills</li><li>Shortness of breath or a racing heartbeat</li><li>Pain or swelling in one leg</li></ul></details>
  <p>Emergency: <a href="tel:000">000</a>. Pregnancy, Birth and Baby: <a href="tel:1800882436">1800 882 436</a>, 7am to midnight AET.</p></section>
  ${card('Checkups and tests', `<ul class="plain">${v}</ul><p class="small soft">A general Australian guide. None are compulsory and your own schedule may differ.</p>`)}${backupNudge()}`;
}

/* ---------- Calendar ---------- */
function viewCalendar() {
  const p = P(), t = E.toN(today()); month ||= today().slice(0, 7);
  const f = E.activePregnancy(p) ? null : E.forecast(p, today()), ok = f && !f.overdue, fert = ok && showFertility(p) && f.window;
  const [y, m] = month.split('-').map(Number), first = E.toN(`${month}-01`), len = new Date(Date.UTC(y, m, 0)).getUTCDate(), pad = (new Date(first * E.DAY).getUTCDay() + 6) % 7;
  let g = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<span>${d}</span>`).join('') + '<span></span>'.repeat(pad);
  for (let i = 0; i < len; i++) {
    const n = first + i, iso = E.toISO(n), l = p.logs[iso], per = E.isBleed(l), pp = ok && !per && n > t && n >= f.next.lo && n <= f.next.hi, fe = fert && n >= f.window.lo && n <= f.window.hi && !per, has = l && Object.keys(l).some(k => k !== 'u' && !(k === 'flow' && per));
    const lab = [fmt(n, { day: 'numeric', month: 'long' }), n === t && 'today', per && 'period', pp && 'period may start', fe && 'likely fertile', has && 'has notes'].filter(Boolean).join(', ');
    g += `<button class="d ${per ? 'per' : ''} ${pp ? 'pp' : ''} ${fe ? 'fe' : ''} ${n === t ? 'now' : ''} ${has ? 'has' : ''}" data-act="log" data-date="${iso}" aria-label="${lab}" ${n > t ? 'disabled' : ''}>${i + 1}</button>`;
  }
  return `<div class="top"><button class="btn" data-act="month" data-by="-1" aria-label="Previous month">‹</button><h1>${fmt(first, { month: 'long', year: 'numeric' })}</h1><button class="btn" data-act="month" data-by="1" aria-label="Next month">›</button></div>
  ${card('', `<div class="cal">${g}</div><div class="key"><span><i class="k1"></i>Period</span>${ok ? '<span><i class="k2"></i>Period may start</span>' : ''}${fert ? '<span><i class="k3"></i>Likely fertile</span>' : ''}<span>Dot: other notes</span></div>`)}
  <p class="soft small">Tap a day to add or change its log.</p><button class="btn wide" data-act="addperiod">Add a past period</button>`;
}

/* ---------- Log sheet ---------- */
function chips(field, list, cur, multi, cls = '') {
  return `<div class="chips">${list.map(o => { const [k, t] = Array.isArray(o) ? o : [o, o], on = multi ? cur?.includes(k) : cur === k; return `<button type="button" class="chip ${cls}" data-act="chip" data-field="${field}" data-val="${esc(k)}" data-multi="${multi ? 1 : ''}" aria-pressed="${!!on}">${esc(t)}</button>`; }).join('')}</div>`;
}
function openLog(d) {
  sheetDate = d; const p = P(), l = p.logs[d] || {}, adult = !young(p), all = [...SYMPTOMS.filter(s => adult || s !== 'Bleeding after sex'), ...(p.custom || [])];
  const preg = !!E.activePregnancy(p), pos = sheet.scrollTop, was = sheet.open;
  sheet.innerHTML = `<div class="shh"><button class="btn" data-act="shift" data-by="-1" aria-label="Previous day">‹</button><h2 id="sheet-title">${d === today() ? 'Today' : fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })}</h2><button class="btn" data-act="shift" data-by="1" aria-label="Next day" ${d >= today() ? 'disabled' : ''}>›</button></div>
  <div class="sh">${preg && l.flow ? '<p class="note"><strong>Bleeding in pregnancy: contact your midwife, doctor or hospital immediately.</strong></p>' : ''}
  <h3>Bleeding</h3>${chips('flow', FLOW, l.flow, false, 'p')}
  <h3>Symptoms</h3>${chips('symptoms', all, l.symptoms, true)}<label class="f">Add your own symptom<input id="custom" maxlength="30" autocomplete="off" enterkeyhint="done"></label><button class="btn" data-act="addsym">Add symptom</button>
  <h3>Pain, 0 to 10</h3>${chips('pain', [...Array(11).keys()].map(String), l.pain, false)}
  <h3>Mood</h3>${chips('mood', MOODS, l.mood, true)}
  <h3>Things that can shift a cycle</h3>${chips('factors', FACTORS, l.factors, true)}
  ${adult ? `<h3>Sex</h3>${chips('sex', [['protected', 'Protected'], ['unprotected', 'Unprotected']], l.sex)}` : ''}
  ${adult && !preg ? `<details ${showFertility(p) || l.lh || l.mucus || l.temp ? 'open' : ''}><summary>Fertility signs</summary>
  <h3>Ovulation test</h3>${chips('lh', [['negative', 'Negative'], ['positive', 'Positive']], l.lh)}
  <h3>Cervical mucus</h3>${chips('mucus', [['dry', 'Dry'], ['sticky', 'Sticky'], ['creamy', 'Creamy'], ['eggwhite', 'Clear, stretchy']], l.mucus)}
  <label class="f">Waking temperature, °C<small>Taken before getting up</small><input data-in="temp" type="number" inputmode="decimal" step="0.01" min="34" max="42" value="${esc(l.temp)}"></label>
  <h3>Ovulation</h3>${chips('ovulation', [['yes', 'Confirmed today (scan or doctor)']], l.ovulation)}</details>` : ''}
  ${adult ? `<h3>Pregnancy test</h3>${chips('ptest', [['negative', 'Negative'], ['positive', 'Positive']], l.ptest)}` : ''}
  <label class="f">Medication or supplements<input data-in="meds" maxlength="200" value="${esc(l.meds)}"></label>
  <label class="f">Notes<textarea data-in="notes" rows="3" maxlength="2000">${esc(l.notes)}</textarea></label>
  <button class="btn pri wide" data-act="close">Done</button></div>`;
  if (!was) sheet.showModal(); else sheet.scrollTop = pos;
}
function setLog(d, k, v) { const l = P().logs[d] ||= {}; if (v === undefined || v === '' || (Array.isArray(v) && !v.length)) delete l[k]; else l[k] = v; l.u = Date.now(); if (Object.keys(l).length === 1) delete P().logs[d]; save(); }
function dialog(title, body) { sheetDate = null; sheet.innerHTML = `<div class="shh"><h2 id="sheet-title">${title}</h2><button class="btn" data-act="close">Close</button></div><div class="sh">${body}</div>`; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }

/* ---------- Insights ---------- */
function viewInsights() {
  const p = P(), c = E.cycles(p), use = c.done.filter(x => x.usable), last = c.done.slice(-8).filter(x => !x.pregnant), m = E.cycleModel(p, today());
  let h = '<h1>Insights</h1>';
  if (!use.length) h += card('', '<p>After two logged periods you will see your cycle lengths and patterns here.</p><button class="btn wide" data-act="addperiod">Add a past period</button>');
  else {
    const max = Math.max(...last.map(x => x.len)), bars = last.map((x, i) => { const w = x.len / max * 215; return `<text x="0" y="${i * 28 + 18}">${fmt(x.start)}</text><rect class="gbar" x="62" y="${i * 28 + 5}" width="${w}" height="18" rx="4"/><text class="gl" x="${68 + w}" y="${i * 28 + 18}">${x.len} days</text>`; }).join('');
    const bl = use.filter(x => x.bleed > 1).map(x => x.bleed), xs = use.slice(-12).map(x => x.len);
    h += card('Your cycles', `<svg class="chart" viewBox="0 0 340 ${last.length * 28 + 4}" role="img" aria-label="Recent cycle lengths: ${last.map(x => `${x.len} days`).join(', ')}">${bars}</svg>
    <table><tr><th scope="row">Average cycle</th><td>${(xs.reduce((a, b) => a + b) / xs.length).toFixed(1)} days</td></tr><tr><th scope="row">Shortest to longest</th><td>${Math.min(...xs)} to ${Math.max(...xs)} days</td></tr>${bl.length ? `<tr><th scope="row">Average period</th><td>${(bl.reduce((a, b) => a + b) / bl.length).toFixed(1)} days</td></tr>` : ''}</table><p class="small soft">Typical adult range: cycles of 24 to 38 days, bleeding for up to 8 days (FIGO).</p>`);
  }
  const cnt = {};
  for (const [d, l] of Object.entries(p.logs)) { const n = E.toN(d), per = c.periods.filter(e => e.start <= n).at(-1), nx = c.periods.find(e => e.start > n); if (!per) continue;
    const slot = E.isBleed(l) ? 0 : nx && nx.start - n <= 7 ? 1 : 2; for (const s of [...(l.symptoms || []), ...(l.mood || [])]) (cnt[s] ||= [0, 0, 0])[slot]++; }
  const rows = Object.entries(cnt).sort((a, b) => b[1].reduce((x, y) => x + y) - a[1].reduce((x, y) => x + y)).slice(0, 10);
  if (rows.length) h += card('When symptoms and moods show up', `<table><thead><tr><th>Days logged</th><th>On period</th><th>Week before</th><th>Other</th></tr></thead><tbody>${rows.map(([s, v]) => `<tr><td>${esc(s)}</td>${v.map(x => `<td>${x || '–'}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
  if (m.n && !E.paused(p)) h += card('How sure Fern is', `<p>Your cycles average about ${Math.round(m.mean)} days, give or take ${m.sd.toFixed(1)}. ${m.n < 3 ? 'With fewer than 3 cycles, ranges stay wide on purpose.' : 'More logs keep refining this.'}</p>`);
  return h + checksCard(p) + '<button class="btn wide" data-act="report">Summary for my doctor</button>';
}
function report() {
  const p = P(), t = today(), c = E.cycles(p), done = c.done.slice(-12), a = E.age(p, t), from = E.toN(t) - 180, sy = {};
  let heavy = 0; for (const [d, l] of Object.entries(p.logs)) if (E.toN(d) >= from) { (l.symptoms || []).forEach(s => sy[s] = (sy[s] || 0) + 1); if (l.flow === 'heavy') heavy++; }
  const pains = Object.entries(p.logs).filter(([d, l]) => E.toN(d) >= from && l.pain).map(([, l]) => +l.pain), lp = c.current;
  const meds = [...new Set(Object.entries(p.logs).filter(([d, l]) => E.toN(d) >= from && l.meds).map(([, l]) => l.meds))];
  app.innerHTML = `<div class="row noprint"><button class="btn" data-act="tab" data-tab="insights">Back</button><button class="btn pri" data-act="print">Print or save PDF</button></div><h1>Cycle summary: ${esc(p.name)}</h1><p>${a ? `Age about ${a}. ` : ''}Prepared ${fmt(t, { day: 'numeric', month: 'long', year: 'numeric' })} from self-logged data.</p>
  <table><tr><th>Last period started</th><td>${lp ? fmt(lp.start) : 'Not logged'}</td></tr><tr><th>Contraception</th><td>${CONTRA.find(x => x[0] === p.contraception)?.[1] || 'Not given'}</td></tr>${p.goal === 'conceive' ? `<tr><th>Trying to conceive since</th><td>${p.tryingSince ? fmt(p.tryingSince, { month: 'long', year: 'numeric' }) : 'Not given'}</td></tr>` : ''}<tr><th>Heavy flow days, 6 months</th><td>${heavy}</td></tr><tr><th>Highest pain, 6 months</th><td>${pains.length ? `${Math.max(...pains)} of 10` : 'Not logged'}</td></tr><tr><th>Medication noted</th><td>${esc(meds.join('; ')) || 'None'}</td></tr></table>
  <h3>Cycles</h3><table><thead><tr><th>Started</th><th>Cycle length</th><th>Bleeding</th></tr></thead><tbody>${done.map(x => `<tr><td>${fmt(x.start, { day: 'numeric', month: 'short', year: 'numeric' })}</td><td>${x.pregnant ? 'Pregnancy' : `${x.len} days`}</td><td>${x.bleed > 1 ? `${x.bleed} days` : 'Start only'}</td></tr>`).join('') || '<tr><td colspan="3">None complete yet</td></tr>'}</tbody></table>
  <h3>Symptoms, last 6 months</h3><table>${Object.entries(sy).sort((a, b) => b[1] - a[1]).map(([s, n]) => `<tr><td>${esc(s)}</td><td>${plural(n, 'day')}</td></tr>`).join('') || '<tr><td>None logged</td></tr>'}</table>${checksCard(p)}<p class="small soft">Private notes and sexual activity are not included.</p>`;
  scrollTo(0, 0);
}

/* ---------- Partner ---------- */
const SHARE = [['next', 'Next period', 'The likely date range'], ['phase', 'Where I am in my cycle', 'For example, on my period'], ['fertile', 'Likely fertile days', 'And the chance by day'], ['how', 'How I feel', 'Symptoms and mood from the last 3 days'], ['preg', 'Pregnancy', 'Weeks, due date and checkups']];
function payload(p) {
  const t = today(), n = E.toN(t), s = p.share || {}, preg = E.pregnancy(p, t), f = preg ? null : E.forecast(p, t), o = { v: 1, id: p.id, name: p.name, made: t };
  if (f && !f.overdue) {
    if (s.next) o.next = [f.next.lo, f.next.hi];
    if (s.phase) o.phase = { start: f.start, period: E.isBleed(p.logs[t]) };
    if (s.fertile && !young(p)) o.fertile = { win: f.window && [f.window.lo, f.window.hi], days: f.days.filter(d => d.n >= n && d.n < n + 21).map(d => [d.n, +d.chance.toFixed(3)]) };
  }
  if (s.how) { const L = [0, 1, 2].map(i => p.logs[E.toISO(n - i)]).filter(Boolean); o.how = { symptoms: [...new Set(L.flatMap(l => l.symptoms || []))].filter(x => x !== 'Bleeding after sex'), mood: [...new Set(L.flatMap(l => l.mood || []))] }; }
  if (s.preg && preg) o.due = preg.due;
  if (p.helps) o.helps = p.helps;
  return o;
}
function viewPartner() {
  const p = P(), s = p.share || {}, got = state.received || [];
  const mine = young(p) ? '' : card(`Share from ${esc(p.name)}`, `<p>You choose what goes in. Sex, tests, temperature and private notes are never shared.</p>${SHARE.map(([k, t, d]) => `<label class="tog"><input type="checkbox" data-share="${k}" ${s[k] ? 'checked' : ''}><span>${t}<small>${d}</small></span></label>`).join('')}
  <label class="f">What helps me<small>In your own words, for your partner to see</small><textarea data-prof="helps" rows="3" maxlength="500">${esc(p.helps)}</textarea></label>
  <button class="btn wide" data-act="preview">Preview what they see</button>
  ${p.live ? `<div class="live"><p><strong>Sharing is on.</strong> Changes reach your partner automatically.</p><p class="small soft" id="syncline">${syncLine(p)}</p></div><button class="btn pri wide" data-act="showlink">Show link and code</button><button class="btn wide bad" data-act="stopshare">Stop sharing</button>` : '<button class="btn pri wide" data-act="startshare">Start sharing</button><p class="small soft">What you tick is encrypted on this phone, then kept on an online relay that cannot read it. Stop at any time.</p>'}`);
  return `<h1>Partner view</h1>${mine}${card('Shared with me', `${got.length ? `<ul class="plain">${got.map((g, i) => `<li><div class="top"><button class="link" data-act="viewgot" data-i="${i}">${esc(g.name)}</button><button class="btn" data-act="delgot" data-i="${i}" aria-label="Remove ${esc(g.name)}">Remove</button></div></li>`).join('')}</ul>` : '<p>When someone shares their link with you, open it or paste it here.</p>'}<label class="f">Paste a share link<input id="paste" autocomplete="off"></label><button class="btn wide" data-act="paste">Open link</button>`)}`;
}
function partnerHTML(o) {
  const t = E.toN(today()), age = t - E.toN(o.made), who = esc(o.name); let h = `<h1>${who}</h1><p class="soft">Updated ${age <= 0 ? 'today' : plural(age, 'day') + ' ago'}</p>`;
  if (age > 7) h += `<p class="note">${who} has not opened Fern for over a week, so this may be out of date.</p>`;
  if (o.due) { const g = 280 - (o.due - t), w = Math.floor(g / 7), v = E.VISITS.find(x => x[1] >= w);
    h += card('Pregnancy', `<p class="big">${w} weeks and ${plural(((g % 7) + 7) % 7, 'day')}</p><p>Due ${fmt(o.due, { day: 'numeric', month: 'long', year: 'numeric' })}</p>${v ? `<p>Coming up, weeks ${v[0]} to ${v[1]}: <strong>${v[2]}</strong></p>` : ''}`) + '<p class="note">If the baby is moving less, or there is bleeding, severe pain or a headache that will not go away, call the midwife, hospital or doctor straight away. Emergency: 000.</p>'; }
  if (o.phase) h += card('Cycle', o.phase.period && age <= 0 ? '<p class="big">On their period today</p>' : o.next && t > o.next[1] ? '<p>A new cycle may have started. It will show here once it is logged.</p>' : `<p class="big">Cycle day ${t - o.phase.start + 1}</p>`);
  if (o.next) h += card('Next period', t > o.next[1] ? '<p>That date range has passed.</p>' : `<p class="big">${range(...o.next)}</p><p class="small soft">An estimate. Dates can move.</p>`);
  if (o.fertile) { const d = o.fertile.days.find(x => x[0] === t), w = o.fertile.win;
    h += card('Likely fertile days', `${w ? (t > w[1] ? '<p>Probably passed for this cycle.</p>' : `<p class="big">${range(...w)}</p>`) : '<p>Too uncertain to say.</p>'}${d ? `<p>Chance of conceiving from sex today: <strong>${E.band(d[1]).toLowerCase()}, ${pct(d[1])}</strong></p>` : ''}<p class="small"><strong>Not contraception.</strong> Lower does not mean safe.</p>`); }
  if (o.how) { const l = [...o.how.symptoms, ...o.how.mood]; h += card('Last few days', l.length ? `<p>${l.map(esc).join(', ')}</p>` : '<p>Nothing logged.</p>'); }
  if (o.helps) h += card('What helps', `<p>${esc(o.helps).replace(/&#10;|\n/g, '<br>')}</p>`);
  return h;
}
// Everything from a link is untrusted, so rebuild it field by field.
function cleanShare(o) {
  const num = x => Number.isInteger(x) && x > 0 && x < 60000, pair = a => Array.isArray(a) && a.length === 2 && a.every(num) ? a : null, strs = a => Array.isArray(a) ? a.filter(x => typeof x === 'string').slice(0, 40).map(x => x.slice(0, 40)) : [];
  if (!o || o.v !== 1 || typeof o.name !== 'string' || !isDate(o.made)) throw Error('bad');
  const r = { v: 1, id: String(o.id).slice(0, 40), name: o.name.slice(0, 40), made: o.made };
  if (pair(o.next)) r.next = o.next; if (o.phase && num(o.phase.start)) r.phase = { start: o.phase.start, period: !!o.phase.period };
  if (o.fertile) r.fertile = { win: pair(o.fertile.win), days: (Array.isArray(o.fertile.days) ? o.fertile.days : []).filter(d => Array.isArray(d) && num(d[0]) && d[1] >= 0 && d[1] <= 1).slice(0, 30) };
  if (o.how) r.how = { symptoms: strs(o.how.symptoms), mood: strs(o.how.mood) }; if (num(o.due)) r.due = o.due; if (typeof o.helps === 'string') r.helps = o.helps.slice(0, 500);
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
  if (changed) { await S.save(state).catch(() => {}); const el = $('#syncline'), p = P(); if (el && p?.live) el.textContent = syncLine(p); }
}
function endShare(p) { if (!p.live) return; (state.stops ||= []).push({ id: p.live.id, token: p.live.token }); delete p.live; }
/** Fetch the latest for everyone who shares with this device. */
let pulling = false;
async function refresh() {
  if (!sharing || pulling || !state || !unlocked || !state.received?.length) return; pulling = true;
  for (const g of [...state.received]) try {
    const raw = await L.pull(g.live.id, g.live.code), i = state.received.indexOf(g); if (i < 0) continue;
    if (!raw) { state.received.splice(i, 1); S.save(state).catch(() => {}); toast(`${g.name} has stopped sharing.`); if (viewing?.o === g) { viewing = null; render(); } else if (!sheet.open && (tab === 'partner' || !state.profiles.length)) render(); continue; }
    const o = { ...cleanShare(raw), live: g.live }; if (JSON.stringify(o) === JSON.stringify(g)) continue;
    state.received[i] = o; S.save(state).catch(() => {}); if (viewing?.o === g) { viewing.o = o; const y = scrollY; render(); scrollTo(0, y); }
  } catch { /* offline: keep showing the last copy */ }
  pulling = false;
}
setInterval(() => { if (!document.hidden && viewing && !viewing.preview) refresh(); }, 60000);
addEventListener('online', () => { sync(); refresh(); });
const incomingHTML = () => `<h1>Someone shared their Fern with you</h1><p>Enter the 12-character code they gave you. You only need to do this once.</p><form data-form="code"><label class="f">Code<input name="code" autocomplete="off" autocapitalize="characters" required></label><button class="btn pri wide">Open</button></form><button class="btn wide" data-act="cancelin">Not now</button>`;

/* ---------- Settings ---------- */
function viewSettings() {
  const p = P(), f = (k, l, h, x) => `<label class="f">${l}${h ? `<small>${h}</small>` : ''}${x.replace('>', ` data-prof="${k}">`)}</label>`;
  return `<h1>Settings</h1>${card('Profile', `${state.profiles.length > 1 ? `<label class="f">Showing<select data-switch>${opts(state.profiles.map(x => [x.id, esc(x.name)]), p.id)}</select></label>` : ''}
  ${f('name', 'Name', '', `<input maxlength="40" value="${esc(p.name)}">`)}${f('birthYear', 'Birth year', 'Adjusts typical ranges and checks', `<input type="number" inputmode="numeric" min="1950" max="2020" value="${esc(p.birthYear)}">`)}
  ${young(p) ? '' : f('goal', 'I want to', '', `<select>${opts(GOALS, p.goal)}</select>`)}${p.goal === 'conceive' ? f('tryingSince', 'Trying since', '', `<input type="date" max="${today()}" value="${esc(p.tryingSince)}">`) : ''}
  ${f('contraception', 'Contraception', '', `<select>${opts(CONTRA, p.contraception)}</select>`)}${f('typicalCycle', 'Usual cycle length, days', 'Optional. Your logs take over as they build up', `<input type="number" inputmode="numeric" min="15" max="90" value="${esc(p.typicalCycle)}">`)}
  ${young(p) || p.goal === 'conceive' ? '' : `<label class="tog"><input type="checkbox" data-prof="showFertility" ${p.showFertility ? 'checked' : ''}><span>Show likely fertile days</span></label>`}
  ${young(p) || E.activePregnancy(p) ? '' : '<button class="btn wide" data-act="startpreg">I’m pregnant</button>'}<button class="btn wide" data-act="addprofile">Add a family member</button>${state.profiles.length > 1 ? `<button class="btn wide bad" data-act="delprofile">Delete ${esc(p.name)}’s profile</button>` : ''}<p class="small soft">Anyone who opens Fern on this device can see every profile.</p>`)}
  ${card('Privacy and backup', `<p>Your data stays on this device. Fern has no accounts, ads or trackers. ${sharing ? 'The one exception is partner sharing: if you turn it on, only what you tick is sent, encrypted so the relay cannot read it.' : 'Nothing you log is sent anywhere.'}</p>
  <button class="btn wide" data-act="${S.isLocked() ? 'unlockoff' : 'lockon'}">${S.isLocked() ? 'Turn off passcode' : 'Set a passcode'}</button><button class="btn wide" data-act="export">Save a backup</button><button class="btn wide" data-act="import">Restore a backup</button><input id="file" type="file" accept=".json,application/json" hidden><button class="btn wide bad" data-act="wipe">Delete everything</button>`)}
  ${card('How Fern works', `<p>Fern estimates when you will ovulate from your cycle history, then narrows it using any signs you log. Chances for each day come from published studies of healthy women, so they are averages, not a personal test result.</p><p><strong>Fern is not a medical device, not contraception and not a substitute for a doctor.</strong></p>
  <details><summary>Sources</summary><ul class="small"><li><a href="https://doi.org/10.1056/NEJM199512073332301" rel="noreferrer">Chance of conception by day, Wilcox 1995</a></li><li><a href="https://doi.org/10.1136/bmj.321.7271.1259" rel="noreferrer">How unpredictable fertile days are, Wilcox 2000</a></li><li><a href="https://doi.org/10.1038/s41746-019-0152-7" rel="noreferrer">612,613 real cycles, Bull 2019</a></li><li><a href="https://doi.org/10.1093/humrep/17.5.1399" rel="noreferrer">Fertility and age, Dunson 2002</a></li><li><a href="https://www.asrm.org/practice-guidance/practice-committee-documents/optimizing-natural-fertility-a-committee-opinion-2021" rel="noreferrer">Trying to conceive, ASRM</a></li><li><a href="https://www.healthdirect.gov.au/menstruation" rel="noreferrer">When to see a doctor, healthdirect</a></li><li><a href="https://www.pregnancybirthbaby.org.au/" rel="noreferrer">Pregnancy, Birth and Baby</a></li></ul></details>`)}`;
}
const onboard = extra => `<h1>${extra ? 'Add a family member' : 'Welcome to Fern'}</h1><p class="soft">${extra ? '' : `Track periods, symptoms, fertility and pregnancy. Your data stays on this device${sharing ? ' unless you choose to share' : ''}.`}</p>
  <form data-form="new"><label class="f">Name<input name="name" required maxlength="40" autocomplete="off"></label><label class="f">Birth year<small>Optional. Improves the estimates</small><input name="birthYear" type="number" inputmode="numeric" min="1950" max="2020"></label>
  <label class="f">I want to<select name="goal">${opts(GOALS)}</select></label><label class="f">Contraception<select name="contraception">${opts(CONTRA)}</select></label>
  <label class="f">First day of last period<small>Leave blank if you are not sure</small><input name="start" type="date" max="${today()}"></label><label class="f">Last day of that period<small>Optional</small><input name="end" type="date" max="${today()}"></label>
  <label class="f">Usual cycle length, days<small>Optional. From the first day of one period to the next</small><input name="typicalCycle" type="number" inputmode="numeric" min="15" max="90"></label>
  <button class="btn pri wide">Start</button></form>${extra ? '<button class="btn wide" data-act="tab" data-tab="settings">Cancel</button>' : '<p class="small soft">Fern gives estimates. It is not contraception or medical advice.</p><button class="link" data-act="import">Restore a backup</button><input id="file" type="file" accept=".json,application/json" hidden>' + (sharing ? '<br><button class="link" data-act="partneronly">I’m only here to see a partner’s view</button>' : '')}`;

function fillPeriod(p, a, b) {
  const s = E.toN(a), e = b ? E.toN(b) : s; if (e < s || e - s > 20 || e > E.toN(today())) return 'Check the dates. The last day must be within 20 days after the first.';
  for (let n = s; n <= e; n++) { const l = p.logs[E.toISO(n)] ||= {}; if (!E.isBleed(l)) l.flow = 'bleed'; l.u = Date.now(); }
}

/* ---------- Render ---------- */
const ICON = { today: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>', calendar: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>', insights: '<path d="M5 20V11M12 20V4M19 20v-6"/>', partner: '<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M3 20c0-6 10-6 10 0M13 15c3-2 8 0 8 5"/>', settings: '<path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.5" cy="7" r="2.3"/><circle cx="8.5" cy="17" r="2.3"/>' };
const VIEWS = { today: viewToday, calendar: viewCalendar, insights: viewInsights, ...(sharing && { partner: viewPartner }), settings: viewSettings };
function render(top) {
  const nav = $('#tabs'); nav.hidden = true;
  if (!unlocked) { app.innerHTML = `<h1>Fern is locked</h1><form data-form="unlock"><label class="f">Passcode<input name="pass" type="password" autocomplete="current-password" required></label><button class="btn pri wide">Unlock</button></form><button class="link bad" data-act="wipe">Forgot it? Delete everything and start again</button>`; return; }
  if (incoming) { app.innerHTML = incomingHTML(); return; }
  if (viewing) { app.innerHTML = `<button class="link" data-act="endview">‹ Back</button>${viewing.preview ? '<p class="note">Preview. This is exactly what your partner would see.</p>' : ''}${partnerHTML(viewing.o)}`; scrollTo(0, 0); return; }
  if (!state.profiles.length && !(sharing && state.partnerOnly)) { app.innerHTML = onboard(false); return; }
  if (!state.profiles.length) { const got = state.received || []; app.innerHTML = `<h1>Partner view</h1>${got.length ? '' : '<p>Open or paste the link your partner sent you.</p>'}${got.map((g, i) => `<button class="btn wide" data-act="viewgot" data-i="${i}">${esc(g.name)}</button>`).join('')}<label class="f">Paste a share link<input id="paste" autocomplete="off"></label><button class="btn pri wide" data-act="paste">Open link</button><button class="link" data-act="partneroff">Set up my own tracking</button>`; return; }
  const p = P(); app.innerHTML = (state.profiles.length > 1 && tab !== 'settings' ? `<p class="small soft">${esc(p.name)}’s profile. Change it in Settings.</p>` : '') + VIEWS[tab]();
  nav.hidden = false; nav.innerHTML = Object.keys(VIEWS).map(k => `<button data-act="tab" data-tab="${k}" ${k === tab ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>${k[0].toUpperCase() + k.slice(1)}</button>`).join('');
  if (top) scrollTo(0, 0);
}
function takeLink(text) { const id = L.linkId(text); if (!id) return false; const i = (state.received || []).findIndex(g => g.live.id === id); if (sheet.open) closeSheet(); if (i >= 0) { viewing = { o: state.received[i] }; incoming = null; refresh(); } else { incoming = id; viewing = null; } render(); return true; }
function readHash() { const h = location.hash; if (sharing && h.startsWith('#s=')) { history.replaceState(null, '', location.pathname); if (!takeLink(h)) toast('That link is incomplete. Ask for it again.'); } }

const pregForm = x => `<form data-form="preg"><label class="f">First day of last period<input name="lmp" type="date" required max="${today()}" value="${esc(x.lmp)}"></label><label class="f">Due date from a scan or doctor<small>Optional. More accurate than your last period</small><input name="due" type="date" value="${esc(x.due)}"></label><button class="btn pri wide">Save</button></form>`;
const ACT = {
  tab: b => { tab = b.dataset.tab; viewing = null; render(true); app.focus({ preventScroll: true }); }, log: b => openLog(b.dataset.date), close: () => closeSheet(),
  month: b => { const [y, m] = month.split('-').map(Number); month = new Date(Date.UTC(y, m - 1 + +b.dataset.by, 1)).toISOString().slice(0, 7); render(); $(`[data-act=month][data-by="${b.dataset.by}"]`).focus(); },
  shift: b => { const n = E.toN(sheetDate) + +b.dataset.by; if (n <= E.toN(today())) openLog(E.toISO(n)); },
  chip: b => { const { field, val, multi } = b.dataset, cur = P().logs[sheetDate]?.[field], on = multi ? cur?.includes(val) : cur === val;
    setLog(sheetDate, field, multi ? (on ? cur.filter(x => x !== val) : [...(cur || []), val]) : on ? undefined : val);
    if (field === 'flow' && E.activePregnancy(P())) return openLog(sheetDate);
    if (!multi) sheet.querySelectorAll(`[data-field="${field}"]`).forEach(x => x.setAttribute('aria-pressed', false)); b.setAttribute('aria-pressed', !on); },
  addsym: () => { const v = $('#custom').value.trim(), p = P(); if (!v) return; const hit = [...SYMPTOMS, ...(p.custom || [])].find(x => x.toLowerCase() === v.toLowerCase()) || v; if (!SYMPTOMS.includes(hit) && !p.custom?.includes(hit)) (p.custom ||= []).push(hit); const cur = p.logs[sheetDate]?.symptoms || []; if (!cur.includes(hit)) setLog(sheetDate, 'symptoms', [...cur, hit]); openLog(sheetDate); },
  addperiod: () => dialog('Add a past period', `<form data-form="period"><label class="f">First day<input name="start" type="date" required max="${today()}"></label><label class="f">Last day<small>Leave blank if you are not sure</small><input name="end" type="date" max="${today()}"></label><button class="btn pri wide">Add period</button></form><p class="small soft">Adding your last 3 or more periods makes estimates much better.</p>`),
  startpreg: () => { const c = E.cycles(P()).current; dialog('Pregnancy', pregForm({ lmp: c ? E.toISO(c.start) : '' })); },
  editpreg: () => dialog('Pregnancy', pregForm(E.activePregnancy(P())) + `<h3>Pregnancy finished</h3><p class="small soft">This returns you to cycle tracking. Your logs are kept${sharing ? ', and your partner’s view stops showing the pregnancy' : ''}.</p><button class="btn wide" data-act="endpreg" data-why="born">My baby was born</button><button class="btn wide" data-act="endpreg" data-why="ended">The pregnancy ended</button>`),
  endpreg: b => { const p = P(), x = E.activePregnancy(p); x.ended = today(); x.outcome = b.dataset.why; p.goal = 'track'; if (p.share) p.share.preg = false; sync(); if (b.dataset.why === 'born') p.contraception = 'breastfeeding'; save(); closeSheet();
    if (b.dataset.why === 'ended') dialog('We’re sorry', '<p>Take whatever time you need. Fern has gone back to simple tracking and will not show pregnancy content.</p><p>If you have heavy bleeding, bad pain or a fever, get medical care now. To talk to a nurse, call Pregnancy, Birth and Baby on <a href="tel:1800882436">1800 882 436</a>, 7am to midnight AET.</p>'); else toast('Congratulations. Predictions are paused for now.'); },
  report, print: () => print(), preview: () => { viewing = { preview: true, o: cleanShare(payload(P())) }; render(); }, startshare: () => { const p = P(); if (!SHARE.some(([k]) => p.share?.[k]) && !p.helps) return toast('Choose at least one thing to share.'); p.live = L.create(); save(); render(); showLink(); sync(); },
  showlink: showLink,
  stopshare: () => { if (confirm('Stop sharing? Your partner’s view will be removed the next time their Fern connects.')) { endShare(P()); save(); render(); sync(); } },
  sendlink: async () => { if (navigator.share) try { return await navigator.share({ title: 'Fern', url: linkOut }); } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(linkOut); toast('Link copied.'); } catch { toast('Could not copy the link.'); } },
  paste: () => { if (!takeLink($('#paste').value)) toast('That does not look like a full Fern link.'); }, cancelin: () => { incoming = null; render(); },
  viewgot: b => { viewing = { o: state.received[b.dataset.i] }; render(); refresh(); }, delgot: b => { state.received.splice(b.dataset.i, 1); save(); render(); }, endview: () => { viewing = null; render(); },
  partneronly: () => { state.partnerOnly = true; save(); render(); }, partneroff: () => { state.partnerOnly = false; save(); render(); },
  addprofile: () => { app.innerHTML = onboard(true); $('#tabs').hidden = true; scrollTo(0, 0); },
  delprofile: () => { const p = P(); if (confirm(`Delete ${p.name}’s profile and all its logs? This cannot be undone.`)) { endShare(p); state.profiles = state.profiles.filter(x => x !== p); state.active = state.profiles[0].id; save(); render(true); } },
  lockon: () => dialog('Set a passcode', '<form data-form="lock"><p>This encrypts your data on this device. <strong>If you forget it, nobody can recover the data</strong>, so save a backup too.</p><label class="f">Passcode<small>At least 6 characters. Longer is safer</small><input name="a" type="password" minlength="6" required autocomplete="new-password"></label><label class="f">Repeat passcode<input name="b" type="password" required autocomplete="new-password"></label><button class="btn pri wide">Turn on</button></form>'),
  unlockoff: async () => { if (confirm('Turn off the passcode? Data on this device will no longer be encrypted by Fern.')) { await S.setLock(null); await save(); render(); } },
  export: () => dialog('Save a backup', '<form data-form="backup"><p>The file is encrypted with a password you choose. Keep it somewhere safe, such as your own cloud drive.</p><label class="f">Backup password<small>At least 8 characters. You need it to restore</small><input name="pass" type="password" minlength="8" required autocomplete="new-password"></label><button class="btn pri wide">Create backup file</button></form>'),
  import: () => $('#file').click(),
  wipe: async () => { if (!confirm('Delete all Fern data on this device? This cannot be undone.')) return;
    if (state) { state.profiles.forEach(endShare); await sync(); if (state.stops?.length && !confirm('Fern is offline, so your partner link could not be removed. Delete anyway? The partner copy would expire after 90 days without updates.')) { await S.save(state); return render(); } }
    else if (sharing && !confirm('If you were sharing with a partner, that link cannot be removed while Fern is locked. It expires after 90 days without updates. Continue?')) return;
    await S.wipe(); location.reload(); }
};
document.addEventListener('click', async e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) { try { await ACT[b.dataset.act](b); } catch (err) { console.error(err); toast('Something went wrong. Please try again.'); } } else if (e.target === sheet) closeSheet(); });
// Clean up at once: the browser's own close event arrives late and could wipe a dialog opened straight after.
function closeSheet() { document.activeElement?.blur?.(); if (sheet.open) sheet.close(); sheet.innerHTML = ''; if (unlocked && state) render(); }
sheet.addEventListener('close', () => { if (!sheet.open && sheet.innerHTML) closeSheet(); });

// Backups are untrusted input too: keep only known fields with sane values.
function cleanState(o) {
  if (!o || o.v !== 1 || !Array.isArray(o.profiles)) throw Error('bad');
  const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : undefined, num = (v, a, b) => +v >= a && +v <= b ? +v : undefined, one = (v, l) => l.includes(v) ? v : undefined, arr = v => Array.isArray(v) ? v.filter(x => typeof x === 'string').slice(0, 60).map(x => x.slice(0, 40)) : undefined, dt = v => typeof v === 'string' && isDate(v) ? v : undefined;
  const live = x => x && /^[\w-]{22}$/.test(x.id) && /^[\w-]{43}$/.test(x.token) && /^[A-Z0-9-]{14}$/.test(x.code) && /^[\w-]{22}$/.test(x.salt) ? { id: x.id, token: x.token, code: x.code, salt: x.salt } : undefined;
  const pack = x => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined));
  const profiles = o.profiles.slice(0, 20).map(p => pack({ id: /^[\w-]{1,40}$/.test(p.id) ? p.id : uid(), name: str(p.name, 40) || 'Me', birthYear: num(p.birthYear, 1950, 2020), goal: one(p.goal, ['track', 'conceive']) || 'track', contraception: one(p.contraception, CONTRA.map(c => c[0])) || 'none', typicalCycle: num(p.typicalCycle, 15, 90), tryingSince: dt(p.tryingSince), showFertility: !!p.showFertility, custom: arr(p.custom), helps: str(p.helps, 500), live: live(p.live), share: Object.fromEntries(SHARE.map(([k]) => [k, !!p.share?.[k]])),
    pregnancies: (Array.isArray(p.pregnancies) ? p.pregnancies : []).filter(x => dt(x?.lmp)).map(x => pack({ lmp: x.lmp, due: dt(x.due), ended: dt(x.ended), outcome: one(x.outcome, ['born', 'ended']) })),
    logs: Object.fromEntries(Object.entries(p.logs || {}).filter(([d, l]) => isDate(d) && l).map(([d, l]) => [d, pack({ flow: one(l.flow, FLOW.map(f => f[0])), symptoms: arr(l.symptoms), mood: arr(l.mood), factors: arr(l.factors), pain: one(l.pain, [...Array(11).keys()].map(String)), sex: one(l.sex, ['protected', 'unprotected']), lh: one(l.lh, ['negative', 'positive']), mucus: one(l.mucus, ['dry', 'sticky', 'creamy', 'eggwhite']), temp: num(l.temp, 34, 42), ovulation: one(l.ovulation, ['yes']), ptest: one(l.ptest, ['negative', 'positive']), meds: str(l.meds, 200), notes: str(l.notes, 2000), u: num(l.u, 0, 1e14) })])) }));
  return { v: 1, profiles, active: profiles.some(p => p.id === o.active) ? o.active : profiles[0]?.id, partnerOnly: !!o.partnerOnly, received: (Array.isArray(o.received) ? o.received : []).flatMap(r => { try { return /^[\w-]{22}$/.test(r.live?.id) && /^[A-Z0-9-]{14}$/.test(r.live?.code) ? [{ ...cleanShare(r), live: { id: r.live.id, code: r.live.code } }] : []; } catch { return []; } }) };
}
const FORM = {
  new: d => { const p = { id: uid(), name: d.name.trim() || 'Me', goal: d.goal, contraception: d.contraception, logs: {}, pregnancies: [], share: { next: true, phase: true } }; if (d.birthYear) p.birthYear = +d.birthYear; if (d.typicalCycle) p.typicalCycle = +d.typicalCycle; if (young(p)) p.goal = 'track';
    if (d.end && !d.start) return toast('Add the first day of that period too.'); if (d.start) { const bad = fillPeriod(p, d.start, d.end); if (bad) return toast(bad); }
    state.profiles.push(p); state.active = p.id; tab = 'today'; save(); navigator.storage?.persist?.(); render(true); },
  period: d => { const bad = fillPeriod(P(), d.start, d.end); if (bad) return toast(bad); save(); closeSheet(); toast('Period added.'); },
  preg: d => { const p = P(); let x = E.activePregnancy(p); if (d.due && Math.abs(E.toN(d.due) - E.toN(d.lmp) - 280) > 45) return toast('Those two dates do not fit together. Please check them.'); if (!x) (p.pregnancies ||= []).push(x = {}); x.lmp = d.lmp; if (d.due) x.due = d.due; else delete x.due; save(); tab = 'today'; closeSheet(); },
  code: async (d, f) => { const b = f.querySelector('button'), id = incoming, code = S.cleanCode(d.code); b.textContent = 'Opening'; let o;
    try { const raw = await L.pull(id, code); if (!raw) { b.textContent = 'Open'; return toast('This link is no longer shared. Ask them for a new one.'); } o = { ...cleanShare(raw), live: { id, code } }; }
    catch (e) { b.textContent = 'Open'; return toast(e.message === 'code' ? 'That code does not match this link.' : 'Could not connect. Check your internet and try again.'); }
    state.received = [...(state.received || []).filter(x => x.id !== o.id), o]; if (!state.profiles.length) state.partnerOnly = true; incoming = null; viewing = { o }; save(); render(); },
  unlock: async (d, f) => { const b = f.querySelector('button'); b.textContent = 'Unlocking'; try { state = await S.unlock(lockedText, d.pass); unlocked = true; } catch { b.textContent = 'Unlock'; return toast('Wrong passcode.'); } render(); readHash(); sync(); refresh(); }, 
  lock: async d => { if (d.a !== d.b) return toast('The passcodes do not match.'); await S.setLock(d.a); await save(); closeSheet(); toast('Passcode is on.'); },
  backup: async d => { const salt = S.newSalt(), txt = JSON.stringify({ fern: 1, enc: await S.seal(state, await S.derive(d.pass, salt), salt) }), file = new File([txt], `fern-backup-${today()}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer:coarse)').matches) try { await navigator.share({ files: [file] }); } catch { return toast('Backup not saved.'); }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); }
    state.backedUp = Date.now(); save(); closeSheet(); toast('Backup created.'); },
  restore: async (d, f) => { let s; try { s = cleanState((await S.open(f.dataset.enc, d.pass)).obj); } catch { return toast('Wrong password, or the file is damaged.'); } if (state.profiles.length && !confirm('Replace everything on this device with the backup?')) return; const keep = new Set(s.profiles.map(p => p.live?.id)), old = [...(state.stops || []), ...state.profiles.filter(p => p.live && !keep.has(p.live.id)).map(p => ({ id: p.live.id, token: p.live.token }))]; state = s; state.stops = old; state.backedUp = Date.now(); await save(); tab = 'today'; closeSheet(); toast('Backup restored.'); }
};
document.addEventListener('submit', async e => { e.preventDefault(); try { await FORM[e.target.dataset.form](Object.fromEntries(new FormData(e.target)), e.target); } catch (err) { console.error(err); toast('Something went wrong. Please try again.'); } });
document.addEventListener('change', async e => {
  const t = e.target, p = state?.profiles.length ? P() : null;
  if (t.id === 'file' && t.files[0]) { try { const j = JSON.parse(await t.files[0].text()); if (j.fern !== 1 || typeof j.enc !== 'string') throw 0; dialog('Restore a backup', `<form data-form="restore" data-enc="${esc(j.enc)}"><label class="f">Backup password<input name="pass" type="password" required autocomplete="off"></label><button class="btn pri wide">Restore</button></form>`); } catch { toast('That is not a Fern backup.'); } t.value = ''; }
  else if (t.dataset.switch !== undefined) { state.active = t.value; save(); render(); }
  else if (t.dataset.share) { (p.share ||= {})[t.dataset.share] = t.checked; save(); }
  else if (t.dataset.in) { if (t.dataset.in === 'temp' && t.value && !t.checkValidity()) return toast('Enter a temperature between 34 and 42 °C.'); setLog(sheetDate, t.dataset.in, t.dataset.in === 'temp' && t.value ? +t.value : t.value.trim()); }
  else if (t.dataset.prof) { const k = t.dataset.prof; if (!t.checkValidity()) return toast('Please check that value.'); const v = t.type === 'checkbox' ? t.checked : t.type === 'number' ? (t.value ? +t.value : undefined) : t.value; if (k === 'name' && !v.trim()) return; p[k] = v; if (young(p)) { p.goal = 'track'; p.showFertility = false; endShare(p); } save(); if (tab === 'settings') render(); }
});
addEventListener('hashchange', () => { if (unlocked) readHash(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (S.isLocked() && Date.now() - hiddenAt > 60000) return location.reload();
  sync(); refresh();
  if (unlocked && !sheet.open && !incoming && !viewing && state.profiles.length && !['partner', 'settings'].includes(tab) && !$('form')) render();
});

(async () => {
  try { const r = await S.load(); if (r?.enc) lockedText = r.enc; else { state = r?.plain || { v: 1, profiles: [], received: [] }; unlocked = true; } }
  catch { app.innerHTML = '<h1>Fern cannot save here</h1><p>Your browser is blocking storage, which can happen in private browsing. Open Fern in a normal window.</p>'; return; }
  render(); if (unlocked) { readHash(); sync(); refresh(); }
  navigator.serviceWorker?.register('sw.js').catch(() => {});
})();
