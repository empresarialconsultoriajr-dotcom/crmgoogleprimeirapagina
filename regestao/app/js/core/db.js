// Instância ativa do armazenamento (demo | real) e sessão corrente.
import { Store, globalGet, globalSet } from './store.js';
import { DEMO_USERS, currentSession } from './auth.js';
export const WS_KEY = 'rg:workspace';
export function activeWorkspace() { return globalGet(WS_KEY) || 'demo'; }
export function setWorkspace(ws) { globalSet(WS_KEY, ws); }
export const db = new Store(activeWorkspace());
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
  const s = currentSession(); setCurrentUser(s?.user || null); return s?.user || null;
}
