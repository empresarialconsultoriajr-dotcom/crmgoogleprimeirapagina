// Autenticação local: senhas com PBKDF2-SHA256 (WebCrypto), sessões com expiração, convites e revogação.
// Honestidade operacional: a validação ocorre no dispositivo; multiusuário entre aparelhos exige o backend (Supabase) documentado.
import { globalGet, globalSet, globalDel } from './store.js';
import { nowISO, uid } from './dates.js';
import { ROLES } from './permissions.js';

const USERS_KEY = 'rg:auth:users'; const INVITES_KEY = 'rg:auth:invites'; const SESS_KEY = 'rg:auth:session'; const SESSIONS_KEY = 'rg:auth:sessions'; const ATTEMPTS_KEY = 'rg:auth:attempts';
const enc = new TextEncoder();
function b64(buf) { return btoa(String.fromCharCode(...new Uint8Array(buf))); }
function unb64(s) { return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); }
export async function hashPassword(password, saltB64 = null) {
  const salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 120000 }, key, 256);
  return { hash: b64(bits), salt: b64(salt) };
}
function load(k) { try { return JSON.parse(globalGet(k) || '[]'); } catch { return []; } }
// Ao salvar, carimba updatedAt nos registros alterados (necessário para a fusão entre aparelhos na nuvem) e avisa a camada de nuvem.
function save(k, v) {
  const prev = load(k); const stamped = v.map((r) => { const p = prev.find((x) => x.id === r.id); if (p && JSON.stringify(p) === JSON.stringify(r)) return r; return { ...r, updatedAt: nowISO() }; });
  globalSet(k, JSON.stringify(stamped)); try { window.dispatchEvent(new CustomEvent('rg:kv', { detail: { key: k } })); } catch {}
}
export const KV_SYNC_KEYS = [USERS_KEY, INVITES_KEY];
// Acesso pela identidade Claude (modo nuvem): a proprietária do artefato é reconhecida automaticamente; os demais entram com o código de convite.
export function userByCloudId(cloudId) { return cloudId ? publicUser(users().find((u) => u.cloudId === cloudId && u.active) || null) : null; }
export function ensureCloudOwner(cloudId) {
  const found = users().find((u) => u.role === 'owner' && u.active);
  if (found) { if (found.cloudId !== cloudId) save(USERS_KEY, users().map((u) => (u.id === found.id ? { ...u, cloudId } : u))); return publicUser({ ...found, cloudId }); }
  const u = { id: uid(), name: 'Dra. Renata', email: '', role: 'owner', cloudId, active: true, createdAt: nowISO(), mfa: false, authMode: 'claude' };
  save(USERS_KEY, [...users(), u]); return publicUser(u);
}
export function acceptInviteCloud({ code, cloudId }) {
  if (!cloudId) throw new Error('Identidade da conta Claude indisponível.');
  const inv = invites().find((i) => i.code === code.trim().toUpperCase() && !i.usedAt && !i.revokedAt);
  if (!inv) throw new Error('Convite inválido ou já utilizado.');
  if (new Date(inv.expiresAt) < new Date()) throw new Error('Convite expirado.');
  const u = { id: uid(), name: inv.name, email: inv.email, role: inv.role, cloudId, active: true, createdAt: nowISO(), invitedBy: inv.createdBy, authMode: 'claude' };
  save(USERS_KEY, [...users(), u]); save(INVITES_KEY, invites().map((i) => (i.id === inv.id ? { ...i, usedAt: nowISO(), usedBy: u.id } : i)));
  return publicUser(u);
}
export const users = () => load(USERS_KEY);
export const invites = () => load(INVITES_KEY);
export function hasOwner() { return users().some((u) => u.role === 'owner' && u.active); }
export function passwordStrength(p) { const issues = []; if (!p || p.length < 10) issues.push('mínimo de 10 caracteres'); if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) issues.push('letras e números'); if (/^(.)\1+$/.test(p || '')) issues.push('não repetir o mesmo caractere'); return issues; }
export async function createOwner({ name, email, password }) {
  if (hasOwner()) throw new Error('A conta da proprietária já existe.');
  const issues = passwordStrength(password); if (issues.length) throw new Error('Senha fraca: ' + issues.join(', ') + '.');
  const { hash, salt } = await hashPassword(password);
  const u = { id: uid(), name, email: email.trim().toLowerCase(), role: 'owner', passwordHash: hash, salt, active: true, createdAt: nowISO(), mfa: false };
  save(USERS_KEY, [...users(), u]); return publicUser(u);
}
export function createInvite({ name, email, role, createdBy }) {
  if (!ROLES[role] || role === 'owner') throw new Error('Papel inválido.');
  const code = Array.from(crypto.getRandomValues(new Uint8Array(8))).map((b) => (b % 36).toString(36)).join('').toUpperCase();
  const inv = { id: uid(), code, name, email: email.trim().toLowerCase(), role, createdBy, createdAt: nowISO(), expiresAt: new Date(Date.now() + 7 * 864e5).toISOString(), usedAt: null, revokedAt: null };
  save(INVITES_KEY, [...invites(), inv]); return inv;
}
export function revokeInvite(id) { save(INVITES_KEY, invites().map((i) => (i.id === id ? { ...i, revokedAt: nowISO() } : i))); }
export async function acceptInvite({ code, password }) {
  const inv = invites().find((i) => i.code === code.trim().toUpperCase() && !i.usedAt && !i.revokedAt);
  if (!inv) throw new Error('Convite inválido ou já utilizado.');
  if (new Date(inv.expiresAt) < new Date()) throw new Error('Convite expirado.');
  const issues = passwordStrength(password); if (issues.length) throw new Error('Senha fraca: ' + issues.join(', ') + '.');
  const { hash, salt } = await hashPassword(password);
  const u = { id: uid(), name: inv.name, email: inv.email, role: inv.role, passwordHash: hash, salt, active: true, createdAt: nowISO(), invitedBy: inv.createdBy };
  save(USERS_KEY, [...users(), u]); save(INVITES_KEY, invites().map((i) => (i.id === inv.id ? { ...i, usedAt: nowISO() } : i)));
  return publicUser(u);
}
function attempts() { try { return JSON.parse(globalGet(ATTEMPTS_KEY) || '{}'); } catch { return {}; } }
export async function login({ email, password, remember }) {
  const e = email.trim().toLowerCase(); const a = attempts(); const rec = a[e] || { n: 0, until: 0 };
  if (rec.until > Date.now()) throw new Error(`Muitas tentativas. Aguarde ${Math.ceil((rec.until - Date.now()) / 60000)} min.`);
  const u = users().find((x) => x.email === e && x.active);
  const ok = u && (await hashPassword(password, u.salt)).hash === u.passwordHash;
  if (!ok) { rec.n += 1; if (rec.n >= 5) { rec.until = Date.now() + 10 * 60000; rec.n = 0; } a[e] = rec; globalSet(ATTEMPTS_KEY, JSON.stringify(a)); throw new Error('E-mail ou senha incorretos.'); }
  delete a[e]; globalSet(ATTEMPTS_KEY, JSON.stringify(a));
  const sess = { id: uid(), userId: u.id, createdAt: nowISO(), expiresAt: new Date(Date.now() + (remember ? 30 : 1) * 864e5).toISOString(), ua: navigator.userAgent.slice(0, 80), remember: !!remember };
  save(SESSIONS_KEY, [...load(SESSIONS_KEY).filter((s) => new Date(s.expiresAt) > new Date()), sess]);
  (remember ? globalSet : (k, v) => sessionStorage.setItem(k, v))(SESS_KEY, sess.id);
  return publicUser(u);
}
export function currentSession() {
  let sid = null; try { sid = sessionStorage.getItem(SESS_KEY); } catch {} if (!sid) sid = globalGet(SESS_KEY);
  if (!sid) return null;
  const s = load(SESSIONS_KEY).find((x) => x.id === sid && !x.revokedAt); if (!s || new Date(s.expiresAt) < new Date()) return null;
  const u = users().find((x) => x.id === s.userId && x.active); return u ? { session: s, user: publicUser(u) } : null;
}
export function logout() { const cur = currentSession(); if (cur) revokeSession(cur.session.id); try { sessionStorage.removeItem(SESS_KEY); } catch {} globalDel(SESS_KEY); }
export function sessions(userId) { return load(SESSIONS_KEY).filter((s) => s.userId === userId); }
export function revokeSession(id) { save(SESSIONS_KEY, load(SESSIONS_KEY).map((s) => (s.id === id ? { ...s, revokedAt: nowISO() } : s))); }
export function deactivateUser(id) { save(USERS_KEY, users().map((u) => (u.id === id ? { ...u, active: false } : u))); save(SESSIONS_KEY, load(SESSIONS_KEY).map((s) => (s.userId === id ? { ...s, revokedAt: nowISO() } : s))); }
export async function changePassword(userId, current, next) {
  const u = users().find((x) => x.id === userId); if (!u) throw new Error('Usuário não encontrado.');
  if ((await hashPassword(current, u.salt)).hash !== u.passwordHash) throw new Error('Senha atual incorreta.');
  const issues = passwordStrength(next); if (issues.length) throw new Error('Senha fraca: ' + issues.join(', ') + '.');
  const { hash, salt } = await hashPassword(next); save(USERS_KEY, users().map((x) => (x.id === userId ? { ...x, passwordHash: hash, salt } : x)));
}
// Recuperação de senha: sem servidor de e-mail, usa código de recuperação gerado pela proprietária.
export function createRecoveryCode(userId) { const code = Array.from(crypto.getRandomValues(new Uint8Array(6))).map((b) => (b % 36).toString(36)).join('').toUpperCase(); save(USERS_KEY, users().map((u) => (u.id === userId ? { ...u, recovery: { code, expiresAt: new Date(Date.now() + 864e5).toISOString() } } : u))); return code; }
export async function recoverWithCode({ email, code, password }) {
  const u = users().find((x) => x.email === email.trim().toLowerCase() && x.recovery && x.recovery.code === code.trim().toUpperCase());
  if (!u || new Date(u.recovery.expiresAt) < new Date()) throw new Error('Código de recuperação inválido ou expirado.');
  const issues = passwordStrength(password); if (issues.length) throw new Error('Senha fraca: ' + issues.join(', ') + '.');
  const { hash, salt } = await hashPassword(password); save(USERS_KEY, users().map((x) => (x.id === u.id ? { ...x, passwordHash: hash, salt, recovery: null } : x)));
}
export function updateProfile(userId, patch) { const allowed = (({ name, email, photo, mfa }) => ({ name, email, photo, mfa }))(patch); Object.keys(allowed).forEach((k) => allowed[k] === undefined && delete allowed[k]); save(USERS_KEY, users().map((u) => (u.id === userId ? { ...u, ...allowed } : u))); }
export function publicUser(u) { if (!u) return null; const { passwordHash, salt, recovery, ...rest } = u; return rest; }
export function stripSecrets(arr) { return (arr || []).map((u) => { const { passwordHash, salt, recovery, ...rest } = u; return rest; }); }
export function allUsersPublic() { return users().map(publicUser); }
// Personas da demonstração (sem senha; identificadas permanentemente como demo)
export const DEMO_USERS = [
  { id: 'demo-owner', name: 'Dra. Renata', role: 'owner', email: 'renata@demo.rg' },
  { id: 'demo-admin', name: 'Marina (administração)', role: 'admin', email: 'marina@demo.rg' },
  { id: 'demo-finance', name: 'Paula (financeiro)', role: 'finance', email: 'paula@demo.rg' },
  { id: 'demo-reception', name: 'Camila (recepção)', role: 'reception', email: 'camila@demo.rg' },
  { id: 'demo-education', name: 'Bruno (gestor educacional)', role: 'education', email: 'bruno@demo.rg' },
  { id: 'demo-marketing', name: 'Lívia (marketing)', role: 'marketing', email: 'livia@demo.rg' },
  { id: 'demo-partner', name: 'Dr. Henrique (parceiro)', role: 'partner', email: 'henrique@demo.rg' },
  { id: 'demo-auditor', name: 'Contador (auditor)', role: 'auditor', email: 'auditor@demo.rg' },
];
