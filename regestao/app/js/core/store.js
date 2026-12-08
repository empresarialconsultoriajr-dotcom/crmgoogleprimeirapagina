// Camada de persistência local com namespaces (demo | real), segregação de coleções privadas,
// validação de permissões em cada gravação, auditoria imutável e transações simples.
import { COLLECTIONS } from './schema.js';
import { can } from './permissions.js';
import { nowISO, uid } from './dates.js';

const PREFIX = 'rg';
const listeners = new Set();
let memoryFallback = {};
function lsGet(k) { try { return localStorage.getItem(k); } catch { return memoryFallback[k] ?? null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch { memoryFallback[k] = v; } }
function lsDel(k) { try { localStorage.removeItem(k); } catch { delete memoryFallback[k]; } }
function lsKeys() { try { return Object.keys(localStorage); } catch { return Object.keys(memoryFallback); } }

export class PermissionError extends Error { constructor(msg) { super(msg); this.name = 'PermissionError'; } }

export class Store {
  constructor(workspace) {
    this.ws = workspace; this.cache = new Map(); this.actorProvider = () => null; this.txDepth = 0; this.dirty = new Set(); this.pendingEmit = false;
    this.changed = new Map(); this.changedAudit = []; this.onFlush = null; // hooks de sincronização (nuvem)
  }
  key(col) { const meta = COLLECTIONS[col]; return `${PREFIX}:${this.ws}:${meta?.private ? 'private:' : ''}${col}`; }
  setActorProvider(fn) { this.actorProvider = fn; }
  actor() { return this.actorProvider(); }
  meta(col) { const m = COLLECTIONS[col]; if (!m) throw new Error(`Coleção desconhecida: ${col}`); return m; }
  _load(col) {
    if (!this.cache.has(col)) { const raw = lsGet(this.key(col)); let arr = []; try { arr = raw ? JSON.parse(raw) : []; } catch { arr = []; } this.cache.set(col, arr); }
    return this.cache.get(col);
  }
  _persist(col) { lsSet(this.key(col), JSON.stringify(this.cache.get(col) || [])); }
  _assert(action, col, record) {
    const meta = this.meta(col); if (meta.group === 'system') return;
    const actor = this.actor();
    if (!can(actor, action, meta.group, { record })) {
      this._audit({ action: 'denied', collection: col, recordId: record?.id, detail: { attempted: action } }, true);
      throw new PermissionError(`Sem permissão para ${action} em ${meta.label}.`);
    }
  }
  canRead(col) { const meta = this.meta(col); if (meta.group === 'system') return true; return can(this.actor(), 'view', meta.group); }
  // leitura: devolve [] quando não há permissão (nunca vaza por contagem ou pré-visualização)
  all(col, { includeArchived = false } = {}) {
    if (!this.canRead(col)) return [];
    let arr = this._load(col);
    const actor = this.actor();
    if (actor?.role === 'partner' && this.meta(col).group === 'projects') arr = arr.filter((r) => col !== 'projects' ? this._partnerCanSeeProjectRecord(actor, r) : (r.memberIds || []).includes(actor.id));
    return includeArchived ? arr.slice() : arr.filter((r) => !r.archivedAt);
  }
  _partnerCanSeeProjectRecord(actor, r) { const p = this._load('projects').find((x) => x.id === r.projectId); return !!p && (p.memberIds || []).includes(actor.id); }
  get(col, id) { if (!this.canRead(col)) return null; return this._load(col).find((r) => r.id === id) || null; }
  find(col, pred) { return this.all(col).filter(pred); }
  insert(col, data, ctx = {}) {
    this._assert('create', col, data);
    const actor = this.actor();
    const rec = { ...data, id: data.id || uid(), createdAt: nowISO(), updatedAt: nowISO(), createdBy: actor?.id || 'system' };
    this._load(col).push(rec); this._track(col, rec.id);
    this._audit({ action: 'create', collection: col, recordId: rec.id, after: rec, reason: ctx.reason });
    this._commit(col); return rec;
  }
  update(col, id, patch, ctx = {}) {
    const meta = this.meta(col); if (meta.append) throw new PermissionError('Registros de auditoria são imutáveis.');
    const arr = this._load(col); const i = arr.findIndex((r) => r.id === id); if (i < 0) throw new Error('Registro não encontrado.');
    const before = arr[i];
    this._assert(ctx.action || 'edit', col, before);
    if (before.lockedAt && !ctx.reason) throw new Error('Registro pertence a um fechamento concluído: informe a justificativa da alteração.');
    const after = { ...before, ...patch, updatedAt: nowISO(), updatedBy: this.actor()?.id || 'system' };
    arr[i] = after; this._track(col, id);
    this._audit({ action: ctx.action || 'update', collection: col, recordId: id, before, after, reason: ctx.reason });
    this._commit(col); return after;
  }
  archive(col, id, ctx = {}) {
    const meta = this.meta(col); const rec = this._load(col).find((r) => r.id === id); if (!rec) return null;
    this._assert('archive', col, rec);
    if (meta.financial && rec.status && ['paid', 'confirmed', 'received'].includes(rec.status) && !ctx.force) throw new Error('Registros financeiros confirmados não podem ser apagados: utilize estorno ou cancelamento rastreável.');
    return this.update(col, id, { archivedAt: nowISO(), archiveReason: ctx.reason || null }, { action: 'archive', reason: ctx.reason || 'arquivamento' });
  }
  restore(col, id) { return this.update(col, id, { archivedAt: null }, { action: 'restore', reason: 'restauração' }); }
  // transação: múltiplas gravações com confirmação única e reversão em caso de erro
  tx(fn) {
    const snapshot = new Map([...this.cache].map(([k, v]) => [k, JSON.stringify(v)]));
    this.txDepth++;
    try { const r = fn(); this.txDepth--; if (this.txDepth === 0) this._flush(); return r; }
    catch (e) { this.txDepth--; for (const [k, v] of snapshot) this.cache.set(k, JSON.parse(v)); for (const k of this.cache.keys()) if (!snapshot.has(k)) this.cache.delete(k); this.dirty.clear(); this.changed.clear(); this.changedAudit = []; throw e; }
  }
  idempotent(key, fn) {
    const arr = this._load('idempotency'); if (arr.some((r) => r.key === key)) return { skipped: true };
    const r = fn(); const rec = { id: uid(), key, at: nowISO() }; arr.push(rec); this._track('idempotency', rec.id); this._commit('idempotency'); return { skipped: false, result: r };
  }
  _commit(col) { this.dirty.add(col); if (this.txDepth === 0) this._flush(); }
  _track(col, id) { if (!this.changed.has(col)) this.changed.set(col, new Set()); this.changed.get(col).add(id); }
  _flush() {
    if (!this.dirty.size) return; for (const c of this.dirty) this._persist(c); this.dirty.clear();
    if (this.onFlush && (this.changed.size || this.changedAudit.length)) { const changes = { ws: this.ws, records: this.changed, audit: this.changedAudit }; this.changed = new Map(); this.changedAudit = []; try { this.onFlush(changes); } catch (e) { console.error('sync', e); } }
    else { this.changed = new Map(); this.changedAudit = []; }
    this._emit();
  }
  _audit(ev, system = false) {
    if (this.silent) return;
    const actor = this.actor();
    const arr = this._load('audit_events');
    const strip = (o) => { if (!o) return undefined; const { passwordHash, salt, ...rest } = o; return rest; };
    const event = { id: uid(), at: nowISO(), userId: actor?.id || (system ? 'system' : 'anonymous'), userName: actor?.name || '—', action: ev.action, collection: ev.collection, recordId: ev.recordId, before: strip(ev.before), after: strip(ev.after), reason: ev.reason || null, origin: 'app', detail: ev.detail || null, device: Store.deviceId() };
    arr.push(event); this.changedAudit.push(event);
    if (arr.length > 5000) arr.splice(0, arr.length - 5000);
    this.dirty.add('audit_events');
  }
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
  _emit() { if (this.pendingEmit) return; this.pendingEmit = true; queueMicrotask(() => { this.pendingEmit = false; listeners.forEach((f) => { try { f(); } catch (e) { console.error(e); } }); }); }
  // settings (chave/valor)
  setting(key, fallback = null) { const s = this._load('settings').find((r) => r.key === key); return s ? s.value : fallback; }
  setSetting(key, value) { const arr = this._load('settings'); const i = arr.findIndex((r) => r.key === key); if (i >= 0) { arr[i] = { ...arr[i], value, updatedAt: nowISO() }; this._track('settings', arr[i].id); } else { const rec = { id: uid(), key, value, updatedAt: nowISO() }; arr.push(rec); this._track('settings', rec.id); } this._commit('settings'); }
  // exportação / importação / limpeza
  exportAll({ includePrivate = true } = {}) {
    const out = { workspace: this.ws, exportedAt: nowISO(), collections: {} };
    for (const col of Object.keys(COLLECTIONS)) { if (!includePrivate && COLLECTIONS[col].private) continue; if (!this.canRead(col)) continue; out.collections[col] = this._load(col); }
    return out;
  }
  importAll(json) { for (const [col, arr] of Object.entries(json.collections || {})) { if (!COLLECTIONS[col] || !Array.isArray(arr)) continue; this.cache.set(col, arr); this.dirty.add(col); if (col === 'audit_events') this.changedAudit.push(...arr); else for (const r of arr) if (r && r.id) this._track(col, r.id); } this._flush(); }
  clear() { for (const k of lsKeys()) if (k.startsWith(`${PREFIX}:${this.ws}:`)) lsDel(k); this.cache.clear(); this._emit(); }
  rawSet(col, arr) { this.cache.set(col, arr); this._persist(col); }
  // troca de ambiente sem recarregar a página (nuvem/sandbox): limpa o cache em memória e mantém os ouvintes
  switchWorkspace(ws) { if (ws === this.ws) return; this.ws = ws; this.cache.clear(); this.dirty.clear(); this.changed.clear(); this.changedAudit = []; this._emit(); }
  static deviceId() { let d = lsGet('rg:device'); if (!d) { d = 'dev-' + Math.random().toString(36).slice(2, 10); lsSet('rg:device', d); } return d; }
  sizeBytes() { let n = 0; for (const k of lsKeys()) if (k.startsWith(`${PREFIX}:${this.ws}:`)) n += (lsGet(k) || '').length * 2; return n; }
}
export const globalGet = lsGet; export const globalSet = lsSet; export const globalDel = lsDel;
