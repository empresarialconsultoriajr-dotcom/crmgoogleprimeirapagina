// Sincronização com a base de dados em nuvem do artefato Claude (capacidades `db` e `user`).
// Estratégia: local-first. O Store continua gravando no dispositivo (resposta imediata e uso offline);
// cada alteração entra numa fila persistente e é enviada à nuvem; ao abrir e periodicamente, a nuvem é lida e fundida
// (registro mais recente por `updatedAt` vence). Só o ambiente real sincroniza; a demonstração fica no aparelho.
import { COLLECTIONS } from './schema.js';
import { globalGet, globalSet, Store } from './store.js';
import { nowISO, todayISO } from './dates.js';
import { KV_SYNC_KEYS, stripSecrets } from './auth.js';

const WS = 'real';
const QUEUE_KEY = 'rg:cloud:queue';
const AUDIT_DOC_KEY = 'rg:cloud:auditdoc';
const PHOTO_KEY = 'rg:owner:photo';
const MAX_AUDIT_DOC_BYTES = 180 * 1024;
const PULL_INTERVAL_MS = 120000;

export const cloud = {
  available: !!(typeof window !== 'undefined' && window.claude && typeof window.claude.use === 'function'),
  mode: 'off', // off | connecting | ready | offline | error
  identity: null, // { id, isOwner, canWrite }
  pending: 0, lastPullAt: null, lastPushAt: null, error: null, pulling: false,
};
let dbc = null; let store = null; let queue = new Map(); let flushing = false; let backoff = 2000; let listeners = new Set();
const colPath = (col) => `${WS}_${col}`;
const kvPath = (key) => `${WS}_kv/${key.replace(/[^A-Za-z0-9_\-.~:@+]/g, '_')}`;

export function onCloudChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { listeners.forEach((f) => { try { f(cloud); } catch (e) { console.error(e); } }); }
function setMode(m, err = null) { cloud.mode = m; cloud.error = err; emit(); }
function withTimeout(p, ms, fallback = null) { return Promise.race([p, new Promise((res) => setTimeout(() => res(fallback), ms))]); }

// ---------- fila persistente ----------
function loadQueue() { try { const arr = JSON.parse(globalGet(QUEUE_KEY) || '[]'); queue = new Map(arr.map((e) => [e.path, e])); } catch { queue = new Map(); } cloud.pending = queue.size; }
function saveQueue() { globalSet(QUEUE_KEY, JSON.stringify([...queue.values()])); cloud.pending = queue.size; emit(); }
function enqueue(path, op, data) { queue.set(path, { path, op, data, at: nowISO() }); }

// ---------- auditoria: um documento por aparelho e dia (sem conflito entre aparelhos) ----------
function auditDoc() {
  let d = null; try { d = JSON.parse(globalGet(AUDIT_DOC_KEY) || 'null'); } catch {}
  const today = todayISO();
  if (!d || d.date !== today) d = { date: today, n: 1, events: [] };
  return d;
}
function appendAudit(events) {
  if (!events.length) return;
  let d = auditDoc();
  for (const ev of events) {
    d.events.push(ev);
    if (JSON.stringify(d.events).length > MAX_AUDIT_DOC_BYTES) { enqueue(`${colPath('audit_events')}/${auditDocId(d)}`, 'set', { date: d.date, device: Store.deviceId(), events: d.events, updatedAt: nowISO() }); d = { date: d.date, n: d.n + 1, events: [] }; }
  }
  globalSet(AUDIT_DOC_KEY, JSON.stringify(d));
  enqueue(`${colPath('audit_events')}/${auditDocId(d)}`, 'set', { date: d.date, device: Store.deviceId(), events: d.events, updatedAt: nowISO() });
}
const auditDocId = (d) => `${d.date}_${Store.deviceId()}_${d.n}`;

// ---------- alterações locais → fila ----------
function onFlush(changes) {
  if (changes.ws !== WS || cloud.mode === 'off') return;
  for (const [col, ids] of changes.records) {
    const arr = store._load(col);
    for (const id of ids) { const rec = arr.find((r) => r.id === id); if (rec) enqueue(`${colPath(col)}/${id}`, 'set', rec); }
  }
  appendAudit(changes.audit);
  saveQueue(); flushQueue();
}
function onKv(key) {
  if (cloud.mode === 'off' || store.ws !== WS) return;
  if (KV_SYNC_KEYS.includes(key)) { let arr = []; try { arr = JSON.parse(globalGet(key) || '[]'); } catch {} enqueue(kvPath(key), 'set', { items: stripSecrets(arr), updatedAt: nowISO() }); }
  else if (key === PHOTO_KEY) { const v = globalGet(PHOTO_KEY); enqueue(kvPath(key), v ? 'set' : 'delete', v ? { value: v, updatedAt: nowISO() } : null); }
  else return;
  saveQueue(); flushQueue();
}

async function flushQueue() {
  if (flushing || !dbc || !queue.size) return; flushing = true;
  try {
    while (queue.size) {
      const batch = [...queue.values()].slice(0, 4);
      const results = await Promise.all(batch.map(async (e) => { try { const ref = dbc.doc(e.path); if (e.op === 'delete') await ref.delete(); else await ref.set(e.data); return { e, ok: true }; } catch (err) { return { e, ok: false, err }; } }));
      let fatal = null; let transient = false;
      for (const r of results) {
        if (r.ok) { if (queue.get(r.e.path) === r.e) queue.delete(r.e.path); continue; }
        const code = r.err?.code || 'unavailable';
        if (code === 'invalid_argument' || code === 'transform_error') { console.error('nuvem: gravação recusada', r.e.path, r.err); queue.delete(r.e.path); }
        else if (code === 'quota_exceeded' || code === 'revoked' || code === 'not_granted' || code === 'capability_disabled' || code === 'capability_removed') { fatal = r.err; }
        else transient = true;
      }
      saveQueue();
      if (fatal) { setMode('error', fatal.message || fatal.code); break; }
      if (transient) { setMode('offline'); await new Promise((r) => setTimeout(r, backoff)); backoff = Math.min(backoff * 2, 60000); continue; }
      backoff = 2000; cloud.lastPushAt = nowISO(); if (cloud.mode !== 'ready') setMode('ready'); else emit();
    }
  } finally { flushing = false; }
}

// ---------- nuvem → local (fusão) ----------
function newer(a, b) { return String(a?.updatedAt || a?.createdAt || '') > String(b?.updatedAt || b?.createdAt || ''); }
async function pullCollection(col) {
  const snap = await dbc.collection(colPath(col)).get();
  if (store.ws !== WS) return;
  if (col === 'audit_events') {
    const remote = []; for (const d of snap.docs) { const data = d.data() || {}; if (Array.isArray(data.events)) remote.push(...data.events); }
    const local = store._load(col); const ids = new Set(remote.map((e) => e.id)); const remoteIds = ids;
    const localOnly = local.filter((e) => !remoteIds.has(e.id));
    const merged = [...remote, ...localOnly].sort((a, b) => String(a.at).localeCompare(String(b.at)));
    if (merged.length > 5000) merged.splice(0, merged.length - 5000);
    store.rawSet(col, merged);
    if (localOnly.length && !remote.length) appendAudit(localOnly); // primeira subida: histórico local vai para a nuvem
    return;
  }
  const local = store._load(col); const byId = new Map(local.map((r) => [r.id, r])); let changed = false;
  for (const d of snap.docs) {
    const rec = d.data(); if (!rec || !rec.id) continue;
    const pendingPath = `${colPath(col)}/${rec.id}`; if (queue.has(pendingPath)) continue; // alteração local ainda não enviada prevalece
    const cur = byId.get(rec.id);
    if (!cur || newer(rec, cur)) { byId.set(rec.id, rec); changed = true; }
  }
  const remoteIds = new Set(snap.docs.map((d) => d.id));
  for (const r of local) if (!remoteIds.has(r.id) && !queue.has(`${colPath(col)}/${r.id}`)) enqueue(`${colPath(col)}/${r.id}`, 'set', r); // registros só locais sobem
  if (changed) store.rawSet(col, [...byId.values()]);
}
async function pullKv() {
  for (const key of [...KV_SYNC_KEYS, PHOTO_KEY]) {
    const snap = await dbc.doc(kvPath(key)).get(); const data = snap.exists ? snap.data() : null;
    if (key === PHOTO_KEY) { if (data?.value && globalGet(PHOTO_KEY) !== data.value) globalSet(PHOTO_KEY, data.value); else if (!data && globalGet(PHOTO_KEY)) enqueue(kvPath(key), 'set', { value: globalGet(PHOTO_KEY), updatedAt: nowISO() }); continue; }
    let local = []; try { local = JSON.parse(globalGet(key) || '[]'); } catch {}
    const remote = Array.isArray(data?.items) ? data.items : [];
    const byId = new Map(local.map((r) => [r.id, r])); let changed = false;
    for (const r of remote) { const cur = byId.get(r.id); if (!cur || newer(r, cur)) { byId.set(r.id, { ...(cur || {}), ...r }); changed = true; } }
    const merged = [...byId.values()];
    if (changed) globalSet(key, JSON.stringify(merged));
    if (local.some((r) => !remote.find((x) => x.id === r.id)) || !snap.exists && local.length) enqueue(kvPath(key), 'set', { items: stripSecrets(merged), updatedAt: nowISO() });
  }
}
let auditPulled = false;
export async function pullAll({ full = false } = {}) {
  if (!dbc || cloud.pulling || store.ws !== WS) return false; cloud.pulling = true; emit();
  try {
    const cols = Object.keys(COLLECTIONS).filter((c) => c !== 'audit_events' || full || !auditPulled); if (cols.includes('audit_events')) auditPulled = true; let i = 0;
    const worker = async () => { while (i < cols.length) { const c = cols[i++]; await pullCollection(c); } };
    await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
    await pullKv();
    cloud.lastPullAt = nowISO(); saveQueue(); store._emit();
    if (cloud.mode !== 'error') setMode(queue.size ? 'offline' : 'ready');
    flushQueue(); return true;
  } catch (e) { console.warn('nuvem: leitura falhou', e); if (cloud.mode === 'connecting') setMode('offline', e?.message); else emit(); return false; }
  finally { cloud.pulling = false; emit(); }
}

// ---------- inicialização ----------
export async function initCloud(theStore) {
  store = theStore;
  if (!cloud.available) { cloud.mode = 'off'; return cloud; }
  setMode('connecting');
  try {
    const [d, u] = await withTimeout(Promise.all([window.claude.use('db'), window.claude.use('user')]), 25000, [null, null]);
    if (!d) { setMode('off', 'A base em nuvem não está disponível nesta visualização (sem login na conta Claude).'); return cloud; }
    dbc = d;
    const me = u ? await withTimeout(u.me(), 8000, null) : null;
    cloud.identity = { id: me?.id || (u ? await withTimeout(u.id(), 5000, null) : null), isOwner: !!(me?.isOwner ?? (u ? await withTimeout(u.isOwner(), 5000, false) : false)), canWrite: u ? await withTimeout(u.can('data.write'), 5000, null) : null, name: me?.name || '' };
    loadQueue();
    store.onFlush = onFlush;
    window.addEventListener('rg:kv', (e) => onKv(e.detail?.key));
    await pullAll();
    setInterval(() => { if (document.visibilityState === 'visible') pullAll(); }, PULL_INTERVAL_MS);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { pullAll(); flushQueue(); } });
    window.addEventListener('online', () => flushQueue());
  } catch (e) { console.error('nuvem', e); setMode('error', e?.message || String(e)); }
  return cloud;
}
export function cloudStatusLabel() {
  switch (cloud.mode) {
    case 'off': return cloud.available ? 'Nuvem indisponível' : 'Somente neste aparelho';
    case 'connecting': return 'Conectando à nuvem…';
    case 'ready': return cloud.pulling ? 'Atualizando…' : cloud.pending ? `Enviando ${cloud.pending}…` : 'Nuvem sincronizada';
    case 'offline': return `Sem conexão · ${cloud.pending} pendente${cloud.pending === 1 ? '' : 's'}`;
    case 'error': return 'Erro na nuvem';
    default: return '';
  }
}
export function cloudSyncNow() { return pullAll({ full: true }).then(() => flushQueue()); }
