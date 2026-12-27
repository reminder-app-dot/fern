// On-device storage and encryption. No network calls anywhere in this app.
const enc = new TextEncoder(), dec = new TextDecoder();
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
export const b64 = u => { let s = ''; for (const b of new Uint8Array(u)) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export async function derive(pass, salt) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function seal(obj, key, salt) {
  const iv = rnd(12), data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)));
  return `${b64(salt)}.${b64(iv)}.${b64(data)}`;
}
export async function open(text, pass, key) {
  const [s, i, d] = text.split('.').map(unb64); key ||= await derive(pass, s);
  return { obj: JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: i }, key, d))), key, salt: s };
}
export const newSalt = () => rnd(16);
// 12 characters from 32 symbols = 60 random bits. No look-alike letters.
export const newCode = () => [...rnd(12)].map(b => '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[b & 31]).join('').replace(/(.{4})(?=.)/g, '$1-');
export const cleanCode = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(.{4})(?=.)/g, '$1-');

let db;
const conn = () => db ||= new Promise((ok, no) => { const r = indexedDB.open('fern', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, f) => { const d = await conn(); return new Promise((ok, no) => { const t = d.transaction('kv', mode), r = f(t.objectStore('kv')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); };
let lock = null, queue = Promise.resolve();
export const isLocked = () => !!lock;
export const load = () => tx('readonly', s => s.get('state'));
export const unlock = async (text, pass) => { const r = await open(text, pass); lock = { key: r.key, salt: r.salt }; return r.obj; };
export const setLock = async pass => { if (!pass) { lock = null; return; } const salt = newSalt(); lock = { key: await derive(pass, salt), salt }; };
export const save = state => { const snap = structuredClone(state), l = lock; return queue = queue.catch(() => {}).then(async () => { const v = l ? { enc: await seal(snap, l.key, l.salt) } : { plain: snap }; return tx('readwrite', s => s.put(v, 'state')); }); };
export const wipe = () => { lock = null; return tx('readwrite', s => s.clear()); };
