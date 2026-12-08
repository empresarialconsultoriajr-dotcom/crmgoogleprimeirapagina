import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDb } from './helpers.js';
import { PermissionError } from '../app/js/core/store.js';
import { can } from '../app/js/core/permissions.js';
import { compute } from '../app/js/domain/metrics.js';
import { C } from '../app/js/core/money.js';
import { todayISO } from '../app/js/core/dates.js';
import { answer } from '../app/js/domain/intelligence.js';

test('colaborador não acessa dados pessoais (leitura vazia, escrita negada, auditoria registra)', () => { const db = makeDb('owner'); db.insert('personal_transactions', { kind: 'expense', category: 'Viagens', amountCents: C(100), date: todayISO() }); db.as('reception'); assert.deepEqual(db.all('personal_transactions'), []); assert.equal(db.get('personal_transactions', 'x'), null); assert.throws(() => db.insert('personal_transactions', { kind: 'expense', amountCents: 1 }), PermissionError); db.as('owner'); assert.ok(db.all('audit_events').some((e) => e.action === 'denied')); });
test('parceiro só vê projetos autorizados', () => { const db = makeDb('owner'); db.insert('projects', { name: 'Compartilhado', memberIds: ['u-partner'] }); db.insert('projects', { name: 'Privado', memberIds: ['u-owner'] }); db.as('partner'); const vis = db.all('projects'); assert.equal(vis.length, 1); assert.equal(vis[0].name, 'Compartilhado'); assert.throws(() => db.insert('projects', { name: 'novo' }), PermissionError); assert.deepEqual(db.all('sales'), []); });
test('recepção não altera registros financeiros nem exporta', () => { const db = makeDb('finance'); const e = db.insert('expenses', { description: 'x', category: 'Serviços', amountCents: 100, dueDate: todayISO(), status: 'open' }); db.as('reception'); assert.throws(() => db.update('expenses', e.id, { amountCents: 1 }), PermissionError); assert.equal(can({ role: 'reception' }, 'export', 'finance'), false); assert.equal(can({ role: 'finance' }, 'export', 'finance'), true); assert.equal(can({ role: 'auditor' }, 'edit', 'finance'), false); assert.equal(can({ role: 'auditor' }, 'view', 'finance'), true); });
test('métricas privadas negadas a não proprietária; IA respeita permissões', () => { const db = makeDb('admin'); const r = { start: '2026-01-01', end: '2026-12-31' }; assert.equal(compute(db, 'netWorth', r).denied, true); const a = answer(db, 'Quanto gastei em viagens neste ano?'); assert.match(a.text, /não tem acesso/); db.as('owner'); const b = answer(db, 'Quanto gastei em viagens neste ano?'); assert.match(b.text, /Viagens/); });
test('auditoria é imutável e não contém hashes de senha', () => { const db = makeDb('owner'); db.insert('users', { name: 'x', passwordHash: 'h', salt: 's' }); const ev = db.all('audit_events').at(-1); assert.equal(ev.after.passwordHash, undefined); assert.throws(() => db.update('audit_events', ev.id, { action: 'x' }), /imutáveis/); });
test('transação reverte em caso de erro', () => { const db = makeDb('owner'); assert.throws(() => db.tx(() => { db.insert('contacts', { name: 'a' }); throw new Error('boom'); })); assert.equal(db.all('contacts').length, 0); });
