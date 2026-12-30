// "How you might feel" messages. Her own logged patterns come first, then what is common before and during a period.
// They never name the period, and leave out intimate symptoms and anything she typed herself, because they show on a lock screen.
import * as E from './engine.js';
const BODY = {
  'Cramps': 'feel crampy', 'Headache': 'get a headache', 'Migraine': 'be more prone to a migraine', 'Back pain': 'have a sore back', 'Joint pain': 'have achy joints', 'Muscle aches': 'feel achy',
  'Bloating': 'feel bloated', 'Nausea': 'feel a bit queasy', 'Cravings': 'have cravings', 'Bigger appetite': 'feel extra hungry', 'Smaller appetite': 'feel less hungry than usual',
  'Tired': 'feel tired', 'Trouble sleeping': 'find it harder to sleep', 'Vivid dreams': 'have vivid dreams', 'Brain fog': 'feel foggy', 'Forgetful': 'feel forgetful', 'Poor concentration': 'find it hard to concentrate',
  'Hot flushes': 'feel hot and flushed', 'Swelling': 'feel puffy', 'Acne': 'notice a few spots', 'Oily skin': 'notice oilier skin'
};
const MOOD = {
  'Calm': 'feel calm', 'Happy': 'feel happy', 'Energetic': 'feel energetic', 'Confident': 'feel confident', 'Hopeful': 'feel hopeful', 'Excited': 'feel excited', 'Loving': 'feel loving', 'Focused': 'feel focused',
  'Sensitive': 'feel more sensitive than usual', 'Irritable': 'feel irritable', 'Mood swings': 'notice your mood going up and down', 'Tearful': 'feel tearful', 'Angry': 'feel short-tempered', 'Anxious': 'feel on edge',
  'Stressed': 'feel stressed', 'Overwhelmed': 'feel overwhelmed', 'Low': 'feel a bit low', 'Unmotivated': 'feel unmotivated', 'Restless': 'feel restless'
};
// Symptom facts: healthdirect and the US Office on Women's Health. See RESEARCH.md.
const BEFORE = [ // index = days to the expected period, less one
  'You might feel tired and a bit low today. An early night could help.',
  'You might get a headache or feel irritable today. Go easy on yourself.',
  'You might feel more sensitive than usual today. It is a good day to be kind to yourself.',
  'You might feel extra hungry or have cravings today. That is common.',
  'You might feel bloated today. A walk or some gentle movement may help.'
];
const DURING = [
  'You might feel crampy and tired today. A heat pack or a warm bath can help.',
  'You might still feel crampy or achy today. Rest if you can.',
  'You might still feel low on energy today. Take it at your own pace.'
];
const WIDE = 20; // our own choice: with a wider range than this, "before your period" is a guess
const lower = t => t.replace(/^feel /, '');
const first = (list, m) => list.find(x => Object.hasOwn(m, x.name)), used = list => [first(list, BODY), first(list, MOOD)].filter(Boolean).map(x => x.name);
function own(list) {
  const b = first(list, BODY), m = first(list, MOOD); if (!b && !m) return null;
  const x = b && BODY[b.name], y = m && MOOD[m.name];
  return `You might ${x && y ? `${x} and ${x.startsWith('feel ') ? lower(y) : y}` : x || y} today. You have often logged this around now.`;
}

/** Messages for this cycle as a map of day number to text. Worked out from day 1 every time, so opening Fern does not repeat or reshuffle them. */
export function feelings(p, todayIso) {
  const out = new Map(); if (E.activePregnancy(p)) return out; const f = E.forecast(p, todayIso); if (!f) return out;
  for (let d = 1; d <= 3; d++) out.set(f.start + d - 1, own(E.patterns(p, c => [d - 1, d - 1])) || DURING[d - 1]);
  // Late or hard to predict: stay quiet about the days before a period.
  if (f.overdue || f.lateBy > 0 || f.next.hi - f.next.lo > WIDE) return out;
  const said = new Map(), week = new Map(); let last = -9;
  for (let n = f.start + 3; n < f.next.mid; n++) {
    const k = f.next.mid - n;
    // The week before is matched by days to the next period, because that is when these changes happen, whatever the cycle length.
    if (k <= 7) { // each of her patterns at most every third day, so the same words do not come day after day
      const near = E.patterns(p, c => [c.len - k - 1, c.len - k + 1]).filter(x => !(n - week.get(x.name) < 3)), t = own(near) || BEFORE[k - 1];
      if (t) out.set(n, t); for (const x of used(near)) week.set(x, n); continue; }
    if (n - last < 3) continue; // the rest of the month: her own patterns only, and not often
    const d = n - f.start, fresh = E.patterns(p, c => [d - 1, d + 1]).filter(x => !(n - said.get(x.name) < 10)), t = own(fresh);
    if (t) { out.set(n, t); last = n; for (const x of fresh) said.set(x.name, n); }
  }
  return out;
}
