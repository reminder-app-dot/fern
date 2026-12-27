// Live partner sharing. Data is encrypted here, on the phone; the relay only ever holds unreadable text.
import * as S from './store.js';
export const RELAY = ['localhost', '127.0.0.1'].includes(location.hostname) ? location.origin : 'https://fern-relay-au.netlify.app'; // also listed in connect-src in index.html; null switches sharing off
const keys = new Map();
const keyFor = async (code, salt) => { const k = code + S.b64(salt); if (!keys.has(k)) keys.set(k, S.derive(code, salt)); return keys.get(k); };
const rnd = n => S.b64(crypto.getRandomValues(new Uint8Array(n)));
const call = (id, o = {}, kind = 's') => fetch(`${RELAY}/${kind}/${id}`, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(15000), ...o });
const auth = t => ({ authorization: `Bearer ${t}` });

export const create = () => ({ id: rnd(16), token: rnd(32), code: S.newCode(), salt: S.b64(S.newSalt()) });
export const link = l => `${location.origin}${location.pathname}#s=${l.id}`;
export const linkId = t => /#s=([\w-]{22})$/.exec(String(t).trim())?.[1] || null;

/** Send the current snapshot if it differs from the last one sent. */
export async function push(l, obj) {
  const text = JSON.stringify(obj); if (text === l.last) return false;
  const salt = S.unb64(l.salt), r = await call(l.id, { method: 'PUT', headers: { ...auth(l.token), 'content-type': 'text/plain' }, body: await S.seal(obj, await keyFor(l.code, salt), salt) });
  if (!r.ok) throw Error(`relay ${r.status}`);
  l.last = text; l.at = Date.now(); return true;
}
export async function stop(l) { const r = await call(l.id, { method: 'DELETE', headers: auth(l.token) }, l.kind); if (!r.ok) throw Error(`relay ${r.status}`); }
/** Returns the shared data, or null once the owner has stopped sharing. Throws 'code' if the code is wrong. */
export async function pull(id, code) {
  const r = await call(id); if (r.status === 404) return null; if (!r.ok) throw Error(`relay ${r.status}`);
  const text = await r.text(); try { return (await S.open(text, null, await keyFor(code, S.unb64(text.split('.')[0])))).obj; } catch { throw Error('code'); }
}
/** Where a partner's quiz answers go: worked out from the code, so only the two of them can find or read it. */
export async function replyId(l) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`fern-reply|${l.id}|${l.code}`)); return S.b64(new Uint8Array(h).slice(0, 16)); }
export const createReply = async l => ({ id: await replyId(l), token: rnd(32), code: l.code, salt: S.b64(S.newSalt()) });
/** Leave sealed reminders with the relay. Returns what it sent straight away, as { time: status }. */
export async function schedule(q, body) { const r = await call(q.id, { method: 'PUT', headers: { ...auth(q.token), 'content-type': 'text/plain' }, body: JSON.stringify(body) }, 'r'); if (!r.ok) throw Error(`relay ${r.status}`); return r.json(); }
