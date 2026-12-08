// Instância ativa do armazenamento (demo | real) e sessão corrente.
import { Store, globalGet, globalSet } from './store.js';
import { DEMO_USERS, currentSession, userByCloudId, ensureCloudOwner } from './auth.js';
import { cloud } from './cloud.js';
export const WS_KEY = 'rg:workspace';
export function activeWorkspace() { return globalGet(WS_KEY) || 'demo'; }
export function setWorkspace(ws) { globalSet(WS_KEY, ws); db.switchWorkspace(ws); }
export const db = new Store(activeWorkspace());
// Modo nuvem (artefato Claude): a identidade vem da conta Claude; não há senha no app.
export function isCloudAuth() { return cloud.available && cloud.mode !== 'off' && !!cloud.identity?.id; }
let currentUser = null;
export function setCurrentUser(u) { currentUser = u; }
export function getCurrentUser() { return currentUser; }
db.setActorProvider(() => currentUser);
export function isDemo() { return db.ws === 'demo'; }
// Persona demo escolhida (somente no workspace demo)
const DEMO_PERSONA_KEY = 'rg:demo:persona';
export function demoPersona() { const id = globalGet(DEMO_PERSONA_KEY); return DEMO_USERS.find((u) => u.id === id) || null; }
export function setDemoPersona(id) { globalSet(DEMO_PERSONA_KEY, id); }
export function resolveSession() {
  if (isDemo()) { const p = demoPersona(); setCurrentUser(p); return p; }
  if (isCloudAuth()) {
    let u = userByCloudId(cloud.identity.id);
    if (!u && cloud.identity.isOwner && cloud.mode !== 'connecting') u = ensureCloudOwner(cloud.identity.id);
    setCurrentUser(u || null); return u || null;
  }
  const s = currentSession(); setCurrentUser(s?.user || null); return s?.user || null;
}
