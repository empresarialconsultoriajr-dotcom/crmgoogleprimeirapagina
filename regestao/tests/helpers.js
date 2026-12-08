import { Store } from '../app/js/core/store.js';
export function makeDb(role = 'owner') { const db = new Store('test-' + Math.random().toString(36).slice(2)); const user = { id: 'u-' + role, name: 'Teste ' + role, role }; db.setActorProvider(() => user); db.as = (r) => { user.role = r; user.id = 'u-' + r; }; return db; }
