// Reminders. Everything is worked out, encrypted and signed on the phone: the relay only learns when to pass on
// a sealed message, and cannot read it or write one of its own.
import * as E from './engine.js';
import * as S from './store.js';
const te = new TextEncoder(), DAYS = 60, MAX = 150, KEEP = 10 * 6e4;
const rnd = n => crypto.getRandomValues(new Uint8Array(n)), cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const local = (n, hm) => { const [y, m, d] = E.toISO(n).split('-').map(Number), [h, i] = hm.split(':').map(Number); return new Date(y, m - 1, d, h, i).getTime(); };

/** False on the break days of a 21 or 24 day pack. */
export const pillDay = (r, n) => r.pack === 'daily' || !r.packStart || (((n - E.toN(r.packStart)) % 28) + 28) % 28 < +r.pack;
const due = (p, now) => { const f = E.activePregnancy(p) ? null : E.forecast(p, E.todayISO(new Date(now))); return f && !f.overdue ? f.next.mid : null; };
export const periodDay = (p, now = Date.now()) => { const n = due(p, now); return n === null ? null : n - p.remind.days; };
const WORDS = {
  check: ['Time to check in with Fern.', 'How are you today? Log it in Fern.'],
  pill: ['Your daily reminder.', 'Time to take your pill or medicine.'],
  period: ['Fern has an update for you.', d => `Your period may start in about ${d === 1 ? '1 day' : d + ' days'}.`]
};
const words = (k, r) => { const w = WORDS[k][r.details ? 1 : 0]; return typeof w === 'function' ? w(r.days) : w; };

/** Every notification for the next 60 days, as [time, text]. A period alert replaces that day's check-in, so its time gives nothing away. */
export function plan(profiles, now = Date.now()) {
  const m = new Map(), t0 = E.toN(E.todayISO(new Date(now))), add = (n, hm, text) => { const at = local(n, hm); if (at <= now) return; const s = m.get(at) || new Set(); s.add(n >= t0 + DAYS - 7 ? `${text} Open Fern to keep reminders going.` : text); m.set(at, s); };
  for (const p of profiles) { const r = p.remind; if (r?.by !== 'push') continue; const pd = r.period ? periodDay(p, now) : null;
    for (let n = t0; n < t0 + DAYS; n++) {
      if (n === pd) add(n, r.time, words('period', r)); else if (r.check) add(n, r.time, words('check', r));
      if (r.pill && pillDay(r, n) && !p.logs[E.toISO(n)]?.pill) add(n, r.pillTime, words('pill', r));
    } }
  return [...m].sort((a, b) => a[0] - b[0]).slice(0, MAX).map(([at, s]) => [at, [...s].join(' ')]);
}

/* ---------- Web Push: RFC 8291 encryption, RFC 8292 signatures ---------- */
const hkdf = async (salt, ikm, info, len) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), len * 8));
export async function encrypt(text, sub, { salt = rnd(16), keys, pad = 512 } = {}) {
  keys ||= await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const ua = S.unb64(sub.p256dh), as = new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey)), pub = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, keys.privateKey, 256));
  const ikm = await hkdf(S.unb64(sub.auth), shared, cat(te.encode('WebPush: info\0'), ua, as), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']), iv = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  // Padded to one length, so the size does not show which kind of reminder it is.
  const msg = te.encode(text), body = new Uint8Array(Math.max(pad, msg.length) + 1); body.set(msg); body[msg.length] = 2;
  return cat(salt, [0, 0, 16, 0, 65], as, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, body)));
}
async function sign(key, aud, at) {
  const j = o => S.b64(te.encode(JSON.stringify(o))), h = `${j({ typ: 'JWT', alg: 'ES256' })}.${j({ aud, exp: Math.floor(at / 1000) + 43200, sub: 'https://reminder-app-dot.github.io/fern/' })}`;
  return `${h}.${S.b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(h)))}`;
}
export async function seal(q, sub, items) {
  const key = await crypto.subtle.importKey('jwk', q.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']), aud = new URL(sub.endpoint).origin;
  return { e: sub.endpoint, k: q.pub, i: await Promise.all(items.map(async ([at, b]) => [at, await sign(key, aud, at), S.b64(await encrypt(JSON.stringify({ b, a: at }), sub))])) };
}

/* ---------- This device ---------- */
export const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const reg = () => navigator.serviceWorker.ready;
export async function create() {
  const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return { id: S.b64(rnd(16)), token: S.b64(rnd(32)), jwk: await crypto.subtle.exportKey('jwk', k.privateKey), pub: S.b64(await crypto.subtle.exportKey('raw', k.publicKey)), last: [] };
}
/** The phone's own address for notifications. Null if the user has blocked them. A phone that never answers must not hold up everything else. */
export function address(q, ms = 20000) { let t; return Promise.race([ask(q), new Promise((_, no) => { t = setTimeout(() => no(Error('slow')), ms); })]).finally(() => clearTimeout(t)); }
async function ask(q) {
  if (!supported() || Notification.permission !== 'granted') return null;
  const m = (await reg()).pushManager, opt = { userVisibleOnly: true, applicationServerKey: S.unb64(q.pub) }; let s = await m.getSubscription();
  if (s?.options?.applicationServerKey && S.b64(s.options.applicationServerKey) !== q.pub) { await s.unsubscribe(); s = null; }
  s ||= await m.subscribe(opt); const j = s.toJSON(); return { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth };
}
/** Gives up after 3 seconds: a phone that never answers must not block deleting data or switching reminders. */
export const forget = () => Promise.race([drop(), new Promise(ok => setTimeout(ok, 3000))]);
async function drop() { try { const r = await navigator.serviceWorker?.getRegistration(); await (await r?.pushManager?.getSubscription())?.unsubscribe(); } catch { /* nothing to undo */ } }
/** What to send now, or null if the relay already has it. Reminders due in the last few minutes stay in, in case the relay has not got to them. */
export function pending(q, profiles, endpoint, now = Date.now()) {
  const same = (a, b) => a[0] === b[0] && a[1] === b[1], was = q.last || [], next = plan(profiles, now - KEEP).filter(x => x[0] > now || was.some(y => same(x, y)));
  return q.to === endpoint && JSON.stringify(was.filter(x => x[0] > now - KEEP)) === JSON.stringify(next) ? null : next;
}

/* ---------- Calendar file ---------- */
const TITLE = { check: ['Check in with Fern', 'Log today in Fern'], pill: ['Daily reminder', 'Take your pill or medicine'], period: ['Fern update', d => `Period may start in about ${d === 1 ? '1 day' : d + ' days'}`] };
export function ics(p, only, now = Date.now()) {
  const r = p.remind, t0 = E.toN(E.todayISO(new Date(now))), stamp = new Date(now).toISOString().replace(/[-:]|\.\d+/g, ''), out = [];
  const add = (k, uid, n, hm, rule) => { const w = TITLE[k][r.details ? 1 : 0], t = typeof w === 'function' ? w(r.days) : w;
    out.push('BEGIN:VEVENT', `UID:${uid}-${p.id}@fern`, `DTSTAMP:${stamp}`, `SEQUENCE:${Math.floor(now / 6e4) - 28e6}`, `DTSTART:${E.toISO(n).replace(/-/g, '')}T${hm.replace(':', '')}00`, 'DURATION:PT5M', ...(rule ? [`RRULE:FREQ=DAILY${rule}`] : []), `SUMMARY:${t}`, 'CLASS:PRIVATE', 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${t}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'); };
  if (r.check && !only) add('check', 'check', t0, r.time, ';INTERVAL=1');
  if (r.pill && !only) { if (r.pack === 'daily') add('pill', 'pill', t0, r.pillTime, ';INTERVAL=1'); else for (let n = t0; n < t0 + 28; n++) if (pillDay(r, n)) add('pill', `pill${n - t0}`, n, r.pillTime, ';INTERVAL=28'); }
  const pd = r.period ? periodDay(p, now) : null; if (pd !== null && local(pd, r.time) > now) add('period', `period${E.cycles(p).current.start}`, pd, r.time);
  return out.length ? ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Fern//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...out, 'END:VCALENDAR', ''].join('\r\n') : '';
}
