import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDb } from './helpers.js';
import { createSale, receivePayment, remaining, installmentStatus, reversePayment, cancelSale, renegotiate, anticipateReceivables, payExpense, transfer, receivedEffective, contractedRevenue, cashResult, receivables, defaultRate, averageTicket, accountBalances, performClosing, reopenClosing, dre, cashflowSeries } from '../app/js/domain/finance.js';
import { C, splitInstallments, parseBRL, pct, fmt, allocateProportional } from '../app/js/core/money.js';
import { periodRange, addMonths, addDays, todayISO, businessDays } from '../app/js/core/dates.js';

const T = todayISO();
test('caso obrigatório: venda R$12.000 com Pix R$2.000 + 10x R$1.000', () => {
  const db = makeDb(); const acc = db.insert('financial_accounts', { name: 'Conta', openingBalanceCents: 0 });
  const sale = createSale(db, { grossCents: C(12000), discountCents: 0, contractDate: T, plans: [{ method: 'pix', amountCents: C(2000), paidNow: true, accountId: acc.id }, { method: 'credit', amountCents: C(10000), installments: 10, firstDue: addMonths(T, 1), accountId: acc.id }] });
  assert.equal(sale.contractedCents, C(12000));
  const insts = db.all('installments').filter((i) => i.saleId === sale.id);
  assert.equal(insts.length, 11);
  const r = { start: T, end: T };
  assert.equal(receivedEffective(db, r).value, C(2000), 'recebimento efetivo inicial');
  const rec = receivables(db, T); assert.equal(rec.total, C(10000), 'recebimentos futuros antes de taxas');
  assert.equal(sale.status, 'partial');
  // antecipação: liquida 10 parcelas, taxa 6%, sem duplicidade
  const open = insts.filter((i) => i.method === 'credit').map((i) => i.id);
  anticipateReceivables(db, { installmentIds: open, feeCents: C(600), date: T, accountId: acc.id });
  assert.equal(receivables(db, T).total, 0);
  assert.equal(receivedEffective(db, r).value, C(2000) + C(10000) - C(600));
  assert.equal(receivedEffective(db, r).fees, C(600));
  assert.equal(db.get('sales', sale.id).status, 'received');
  assert.throws(() => receivePayment(db, { saleId: sale.id, amountCents: C(100), date: T }), /Não há saldo/);
});
test('venda à vista e ticket médio', () => { const db = makeDb(); createSale(db, { grossCents: C(3000), contractDate: T, plans: [{ method: 'cash', amountCents: C(3000), paidNow: true }] }); createSale(db, { grossCents: C(5000), discountCents: C(500), contractDate: T, plans: [{ method: 'pix', amountCents: C(4500), paidNow: true }] }); const r = periodRange('today', T); assert.equal(contractedRevenue(db, r).value, C(7500)); assert.equal(averageTicket(db, r).value, C(3750)); assert.equal(averageTicket(db, { start: '2000-01-01', end: '2000-01-02' }).value, null); });
test('divisão de parcelas com arredondamento em centavos', () => { const parts = splitInstallments(10000, 3); assert.deepEqual(parts, [3333, 3333, 3334]); assert.equal(parts.reduce((a, b) => a + b), 10000); assert.deepEqual(allocateProportional(100, [1, 1, 1]).reduce((a, b) => a + b), 100); assert.equal(parseBRL('R$ 1.234,56'), 123456); assert.equal(parseBRL('1234.56'), 123456); assert.equal(parseBRL('-10,00'), -1000); assert.equal(fmt(123456), 'R$ 1.234,56'); });
test('denominador zero → não aplicável', () => { assert.equal(pct(10, 0), null); const db = makeDb(); assert.equal(defaultRate(db).value, null); });
test('pagamento parcial, vencimento, renegociação e estorno', () => {
  const db = makeDb(); const past = addMonths(T, -2);
  const sale = createSale(db, { grossCents: C(4000), contractDate: past, plans: [{ method: 'boleto', amountCents: C(4000), installments: 4, firstDue: addMonths(past, 1) }] });
  const insts = db.all('installments').filter((i) => i.saleId === sale.id).sort((a, b) => a.number - b.number);
  receivePayment(db, { installmentIds: [insts[0].id], amountCents: C(400), date: T, method: 'pix' });
  assert.equal(installmentStatus(db, db.get('installments', insts[0].id)), 'overdue');
  assert.equal(remaining(db, db.get('installments', insts[0].id)), C(600));
  assert.equal(installmentStatus(db, db.get('installments', insts[1].id)), insts[1].dueDate < T ? 'overdue' : 'open');
  assert.equal(db.get('sales', sale.id).status, 'overdue');
  assert.ok(defaultRate(db).value > 0);
  // renegociação do saldo em aberto das parcelas 1 e 2
  const openIds = [insts[0].id, insts[1].id]; const saldo = openIds.reduce((a, id) => a + remaining(db, db.get('installments', id)), 0);
  renegotiate(db, { saleId: sale.id, installmentIds: openIds, newPlans: [{ method: 'pix', amountCents: saldo, installments: 2, firstDue: addMonths(T, 1) }], reason: 'Acordo com paciente' });
  assert.equal(db.get('installments', insts[0].id).status, 'renegotiated');
  assert.equal(db.all('installments').filter((i) => i.saleId === sale.id && i.status === 'open').length, 4);
  // valor total devido permanece 4000 - 400
  assert.equal(receivables(db, T).total, C(3600));
  // estorno do pagamento de 400
  const pay = db.all('payments')[0]; reversePayment(db, { paymentId: pay.id, amountCents: C(400), reason: 'Pagamento indevido' });
  assert.equal(receivedEffective(db, periodRange('today', T)).value, 0);
  assert.throws(() => reversePayment(db, { paymentId: pay.id, amountCents: C(1), reason: 'x' }), /inválido/);
  assert.throws(() => reversePayment(db, { paymentId: pay.id, reason: '' }), /justificativa/);
});
test('cancelamento de venda e idempotência de recebimento', () => { const db = makeDb(); const s = createSale(db, { grossCents: C(1000), contractDate: T, plans: [{ method: 'pix', amountCents: C(1000), installments: 2, firstDue: addMonths(T, 1) }] }); const i = db.all('installments')[0]; receivePayment(db, { installmentIds: [i.id], amountCents: C(500), date: T, idempotencyKey: 'k1' }); assert.throws(() => receivePayment(db, { installmentIds: [i.id], amountCents: C(500), date: T, idempotencyKey: 'k1' }), /idempotência/); assert.throws(() => cancelSale(db, s.id, ''), /justificativa/); cancelSale(db, s.id, 'desistência'); assert.equal(db.get('sales', s.id).status, 'cancelled'); assert.equal(receivables(db, T).total, 0); });
test('despesa paga não duplica; transferência não é receita nem despesa; saldos por conta', () => {
  const db = makeDb(); const a = db.insert('financial_accounts', { name: 'A', openingBalanceCents: C(1000) }); const b = db.insert('financial_accounts', { name: 'B', openingBalanceCents: 0 });
  const e = db.insert('expenses', { description: 'Aluguel', category: 'Aluguel', amountCents: C(500), dueDate: T, status: 'open', competence: T });
  payExpense(db, e.id, { date: T, accountId: a.id }); assert.throws(() => payExpense(db, e.id, { date: T }), /duplicar/);
  transfer(db, { fromAccountId: a.id, toAccountId: b.id, amountCents: C(200), date: T });
  const r = periodRange('today', T); assert.equal(receivedEffective(db, r).value, 0); assert.equal(cashResult(db, r), -C(500));
  const bal = Object.fromEntries(accountBalances(db, T).map((x) => [x.account.name, x.balance])); assert.equal(bal.A, C(300)); assert.equal(bal.B, C(200));
});
test('fechamento diário trava registros; reabertura exige justificativa', () => { const db = makeDb(); createSale(db, { grossCents: C(100), contractDate: T, plans: [{ method: 'pix', amountCents: C(100), paidNow: true }] }); const c = performClosing(db, { date: T, answers: { pix: true }, responsibleId: 'u' }); assert.equal(c.status, 'closed'); const p = db.all('payments')[0]; assert.ok(p.lockedAt); assert.throws(() => db.update('payments', p.id, { note: 'x' }), /justificativa/); db.update('payments', p.id, { note: 'x' }, { reason: 'correção autorizada' }); assert.throws(() => performClosing(db, { date: T, answers: {}, responsibleId: 'u' }), /já foi fechado/); reopenClosing(db, c.id, 'erro de conferência'); assert.equal(db.get('payments', p.id).lockedAt, null); });
test('DRE gerencial e fluxo de caixa projetado', () => { const db = makeDb(); db.setSetting('taxPct', 10); createSale(db, { grossCents: C(1000), discountCents: C(100), contractDate: T, plans: [{ method: 'pix', amountCents: C(900), paidNow: true }] }); db.insert('expenses', { description: 'Mkt', category: 'Marketing', amountCents: C(200), dueDate: addDays(T, 5), competence: T, status: 'open' }); const r = periodRange('month', T); const d = dre(db, r, () => ({ materialsCents: C(100), commissionCents: 0, feesCents: 0 })); assert.equal(d.gross, C(1000)); assert.equal(d.net, C(900) - C(90)); assert.equal(d.contribution, C(810) - C(100)); assert.equal(d.operating, C(710) - C(200)); const cf = cashflowSeries(db, { start: T, end: addDays(T, 6) }); assert.equal(cf.reduce((a, x) => a + x.projOut, 0), C(200)); assert.equal(cf[0].in, C(900)); });
test('dias úteis respeitam feriados e bloqueios', () => { const days = businessDays('2026-12-07', '2026-12-13', { workdays: [1, 2, 3, 4, 5], holidays: ['2026-12-08'], blocked: ['2026-12-11'] }); assert.deepEqual(days, ['2026-12-07', '2026-12-09', '2026-12-10']); });
