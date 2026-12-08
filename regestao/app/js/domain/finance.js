// Regras financeiras centralizadas. Todas as telas e relatórios usam estas funções; nenhuma fórmula é replicada em views.
import { sum, splitInstallments, pct, applyPct, allocateProportional } from '../core/money.js';
import { todayISO, addMonths, addDays, inRange, monthKey, eachMonth, eachDay } from '../core/dates.js';
import { DIRECT_COST_CATEGORIES } from '../core/schema.js';

export const SALE_STATUS = { open: 'A receber', received: 'Recebido', partial: 'Parcialmente recebido', overdue: 'Vencido', renegotiated: 'Renegociado', cancelled: 'Cancelado', reversed: 'Estornado' };

// ---------- Vendas ----------
export function createSale(db, input) {
  const { grossCents, discountCents = 0, plans = [] } = input;
  if (!(grossCents > 0)) throw new Error('Informe o valor bruto.');
  const contracted = grossCents - discountCents; if (contracted < 0) throw new Error('Desconto maior que o valor bruto.');
  const planned = sum(plans, (p) => p.amountCents);
  if (plans.length && planned !== contracted) throw new Error(`A soma das formas de pagamento (${planned}) difere do valor contratado (${contracted}).`);
  return db.tx(() => {
    const sale = db.insert('sales', { kind: input.kind || 'procedure', contactId: input.contactId || null, studentId: input.studentId || null, classId: input.classId || null, procedureId: input.procedureId || null, professionalId: input.professionalId || null, unitId: input.unitId || null, costCenterId: input.costCenterId || null, contractDate: input.contractDate || todayISO(), serviceDate: input.serviceDate || input.contractDate || todayISO(), grossCents, discountCents, contractedCents: contracted, description: input.description || '', status: 'open', durationMin: input.durationMin || null, notes: input.notes || '' });
    let n = 0;
    for (const p of plans) {
      const count = Math.max(1, p.installments || 1);
      const parts = splitInstallments(p.amountCents, count);
      parts.forEach((amt, i) => {
        n += 1;
        const single = count === 1 && p.paidNow;
        const due = single ? sale.contractDate : addMonths(p.firstDue || sale.contractDate, i);
        const inst = db.insert('installments', { saleId: sale.id, number: n, total: 0, dueDate: due, amountCents: amt, method: p.method, status: 'open', accountId: p.accountId || null, feePct: p.feePct || 0 });
        if (single) receivePayment(db, { installmentIds: [inst.id], amountCents: amt, date: sale.contractDate, method: p.method, accountId: p.accountId || null, feeCents: applyPct(amt, p.feePct || 0) });
      });
    }
    const insts = db.all('installments').filter((x) => x.saleId === sale.id);
    insts.forEach((x) => db.update('installments', x.id, { total: insts.length }));
    return refreshSaleStatus(db, sale.id);
  });
}
export function receivePayment(db, { installmentIds = [], saleId = null, amountCents, date = todayISO(), method = 'pix', accountId = null, feeCents = 0, anticipation = false, note = '', idempotencyKey = null }) {
  if (!(amountCents > 0)) throw new Error('Valor do recebimento deve ser positivo.');
  const run = () => db.tx(() => {
    let targets = installmentIds.length ? installmentIds.map((id) => db.get('installments', id)) : db.all('installments').filter((i) => i.saleId === saleId);
    targets = targets.filter((i) => i && !['cancelled', 'renegotiated'].includes(i.status)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const open = targets.map((i) => ({ i, rem: remaining(db, i) })).filter((x) => x.rem > 0);
    const openTotal = sum(open, (x) => x.rem);
    if (openTotal === 0) throw new Error('Não há saldo pendente nas parcelas selecionadas.');
    if (amountCents > openTotal) throw new Error(`Valor (${amountCents}) excede o saldo pendente (${openTotal}). Recebimentos não podem duplicar parcelas.`);
    const pay = db.insert('payments', { date, method, accountId, amountCents, feeCents, netCents: amountCents - feeCents, anticipation, note, saleIds: [...new Set(open.map((x) => x.i.saleId))] });
    let left = amountCents;
    for (const { i, rem } of open) { if (left <= 0) break; const a = Math.min(rem, left); db.insert('payment_allocations', { paymentId: pay.id, installmentId: i.id, saleId: i.saleId, amountCents: a }); left -= a; }
    const saleIds = new Set(open.map((x) => x.i.saleId));
    for (const { i } of open) refreshInstallment(db, i.id);
    saleIds.forEach((s) => refreshSaleStatus(db, s));
    return pay;
  });
  if (idempotencyKey) { const r = db.idempotent(idempotencyKey, run); if (r.skipped) throw new Error('Operação já registrada (idempotência).'); return r.result; }
  return run();
}
export function paidOn(db, inst) { const allocs = db.all('payment_allocations').filter((a) => a.installmentId === inst.id); const rev = db.all('reversals').flatMap((r) => r.allocations || []).filter((a) => a.installmentId === inst.id); return sum(allocs, (a) => a.amountCents) - sum(rev, (a) => a.amountCents); }
export function remaining(db, inst) { if (['cancelled', 'renegotiated'].includes(inst.status)) return 0; return Math.max(0, inst.amountCents - paidOn(db, inst)); }
export function installmentStatus(db, inst, today = todayISO()) {
  if (['cancelled', 'renegotiated'].includes(inst.status)) return inst.status;
  const paid = paidOn(db, inst);
  if (paid >= inst.amountCents) return 'paid';
  if (inst.dueDate < today) return 'overdue';
  return paid > 0 ? 'partial' : 'open';
}
function refreshInstallment(db, id) { const i = db.get('installments', id); const st = installmentStatus(db, i); if (st !== i.status && !['cancelled', 'renegotiated'].includes(i.status)) db.update('installments', id, { status: st, paidCents: paidOn(db, i) }, { action: 'recalc' }); else if (i.paidCents !== paidOn(db, i)) db.update('installments', id, { paidCents: paidOn(db, i) }, { action: 'recalc' }); }
export function refreshSaleStatus(db, saleId) {
  const sale = db.get('sales', saleId); if (!sale || sale.status === 'cancelled') return sale;
  const insts = db.all('installments').filter((i) => i.saleId === saleId && !['cancelled', 'renegotiated'].includes(i.status));
  const total = sum(insts, (i) => i.amountCents); const paid = sum(insts, (i) => paidOn(db, i));
  let status = 'open';
  if (total > 0 && paid >= total) status = 'received'; else if (insts.some((i) => installmentStatus(db, i) === 'overdue')) status = 'overdue'; else if (paid > 0) status = 'partial';
  if (sale.status !== status || sale.paidCents !== paid) return db.update('sales', saleId, { status, paidCents: paid, pendingCents: total - paid }, { action: 'recalc' });
  return sale;
}
export function reversePayment(db, { paymentId, amountCents, reason, date = todayISO() }) {
  if (!reason) throw new Error('Estorno exige justificativa.');
  return db.tx(() => {
    const pay = db.get('payments', paymentId); if (!pay) throw new Error('Recebimento não encontrado.');
    const already = sum(db.all('reversals').filter((r) => r.paymentId === paymentId), (r) => r.amountCents);
    const amt = amountCents || pay.amountCents - already;
    if (amt <= 0 || amt > pay.amountCents - already) throw new Error('Valor de estorno inválido.');
    const allocs = db.all('payment_allocations').filter((a) => a.paymentId === paymentId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    let left = amt; const revAllocs = [];
    for (const a of allocs) { if (left <= 0) break; const inst = db.get('installments', a.installmentId); const canRev = Math.min(a.amountCents, paidOn(db, inst), left); if (canRev > 0) { revAllocs.push({ installmentId: a.installmentId, saleId: a.saleId, amountCents: canRev }); left -= canRev; } }
    const rev = db.insert('reversals', { paymentId, date, amountCents: amt, reason, allocations: revAllocs }, { reason, action: 'reverse' });
    revAllocs.forEach((a) => refreshInstallment(db, a.installmentId)); [...new Set(revAllocs.map((a) => a.saleId))].forEach((s) => refreshSaleStatus(db, s));
    return rev;
  });
}
export function cancelSale(db, saleId, reason) {
  if (!reason) throw new Error('Cancelamento exige justificativa.');
  return db.tx(() => {
    db.all('installments').filter((i) => i.saleId === saleId && remaining(db, i) > 0 && paidOn(db, i) === 0).forEach((i) => db.update('installments', i.id, { status: 'cancelled' }, { reason }));
    return db.update('sales', saleId, { status: 'cancelled', cancelReason: reason }, { reason, action: 'cancel' });
  });
}
export function renegotiate(db, { saleId, installmentIds, newPlans, reason }) {
  if (!reason) throw new Error('Renegociação exige justificativa.');
  return db.tx(() => {
    const olds = installmentIds.map((id) => db.get('installments', id)).filter(Boolean);
    const openTotal = sum(olds, (i) => remaining(db, i));
    const planned = sum(newPlans, (p) => p.amountCents);
    if (planned !== openTotal) throw new Error(`Novo plano (${planned}) difere do saldo renegociado (${openTotal}).`);
    olds.forEach((i) => db.update('installments', i.id, { status: 'renegotiated', amountCents: paidOn(db, i) || i.amountCents, renegotiatedAt: todayISO() }, { reason }));
    let n = db.all('installments', { includeArchived: true }).filter((i) => i.saleId === saleId).length;
    for (const p of newPlans) { const parts = splitInstallments(p.amountCents, p.installments || 1); parts.forEach((amt, k) => { n += 1; db.insert('installments', { saleId, number: n, total: 0, dueDate: addMonths(p.firstDue, k), amountCents: amt, method: p.method, status: 'open', renegotiation: true }); }); }
    db.update('sales', saleId, { status: 'renegotiated' }, { reason, action: 'renegotiate' });
    return refreshSaleStatus(db, saleId);
  });
}
// Antecipação de recebíveis: liquida parcelas pelo valor bruto, registrando a taxa; sem duplicidade.
export function anticipateReceivables(db, { installmentIds, feeCents, date = todayISO(), accountId }) {
  const gross = sum(installmentIds.map((id) => remaining(db, db.get('installments', id))));
  if (gross <= 0) throw new Error('Nenhum saldo a antecipar.');
  return receivePayment(db, { installmentIds, amountCents: gross, feeCents, date, method: 'credit', accountId, anticipation: true, note: 'Antecipação de recebíveis' });
}
// ---------- Despesas ----------
export function payExpense(db, expenseId, { date = todayISO(), accountId = null, amountCents = null, reason = null } = {}) {
  const e = db.get('expenses', expenseId); if (!e) throw new Error('Despesa não encontrada.');
  if (e.status === 'paid') throw new Error('Despesa já paga: não é possível duplicar o pagamento.');
  if (e.requiresApproval && !e.approvedBy) throw new Error('Despesa aguarda aprovação.');
  return db.update('expenses', expenseId, { status: 'paid', paidDate: date, paidCents: amountCents ?? e.amountCents, accountId: accountId || e.accountId || null }, { reason, action: 'pay' });
}
export function approvalRequired(db, expense) { const rules = db.setting('approvalRules', { thresholdCents: 500000, categories: ['Equipamentos', 'Investimentos'] }); return expense.amountCents >= rules.thresholdCents || rules.categories.includes(expense.category); }
export function transfer(db, { fromAccountId, toAccountId, amountCents, date = todayISO(), note = '' }) { if (fromAccountId === toAccountId) throw new Error('Contas de origem e destino iguais.'); if (!(amountCents > 0)) throw new Error('Valor inválido.'); return db.insert('transfers', { fromAccountId, toAccountId, amountCents, date, note }); }

// ---------- Agregações de período ----------
export function salesIn(db, r, { by = 'contractDate' } = {}) { return db.all('sales').filter((s) => s.status !== 'cancelled' && inRange(s[by] || s.contractDate, r.start, r.end)); }
export function paymentsIn(db, r) { return db.all('payments').filter((p) => inRange(p.date, r.start, r.end)); }
export function reversalsIn(db, r) { return db.all('reversals').filter((p) => inRange(p.date, r.start, r.end)); }
export function expensesPaidIn(db, r) { return db.all('expenses').filter((e) => e.status === 'paid' && e.paidDate && inRange(e.paidDate, r.start, r.end)); }
export function expensesByCompetence(db, r) { return db.all('expenses').filter((e) => e.status !== 'cancelled' && inRange(e.competence || e.dueDate, r.start, r.end)); }
export function contractedRevenue(db, r) { const s = salesIn(db, r); return { value: sum(s, (x) => x.contractedCents), records: s }; }
export function receivedEffective(db, r) { const p = paymentsIn(db, r); const rv = reversalsIn(db, r); return { value: sum(p, (x) => x.netCents) - sum(rv, (x) => x.amountCents), gross: sum(p, (x) => x.amountCents), fees: sum(p, (x) => x.feeCents), reversals: sum(rv, (x) => x.amountCents), records: p, reversalRecords: rv }; }
export function expensesPaid(db, r) { const e = expensesPaidIn(db, r); return { value: sum(e, (x) => x.paidCents ?? x.amountCents), records: e }; }
export function cashResult(db, r) { return receivedEffective(db, r).value - expensesPaid(db, r).value; }
export function receivables(db, asOf = todayISO()) {
  const insts = db.all('installments').filter((i) => !['cancelled', 'renegotiated'].includes(i.status));
  const items = insts.map((i) => ({ inst: i, rem: remaining(db, i) })).filter((x) => x.rem > 0);
  const overdue = items.filter((x) => x.inst.dueDate < asOf);
  return { total: sum(items, (x) => x.rem), overdue: sum(overdue, (x) => x.rem), count: items.length, overdueCount: overdue.length, items, overdueItems: overdue };
}
export function defaultRate(db, asOf = todayISO()) { const r = receivables(db, asOf); return { value: pct(r.overdue, r.total), num: r.overdue, den: r.total, concept: 'saldo vencido ÷ carteira de recebíveis em aberto' }; }
export function averageTicket(db, r) { const s = salesIn(db, r); return { value: s.length ? Math.round(sum(s, (x) => x.contractedCents) / s.length) : null, count: s.length }; }
export function accountBalances(db, asOf = todayISO()) {
  return db.all('financial_accounts').map((acc) => {
    const inflow = sum(db.all('payments').filter((p) => p.accountId === acc.id && p.date <= asOf), (p) => p.netCents);
    const rev = sum(db.all('reversals').filter((r) => { const p = db.get('payments', r.paymentId); return p && p.accountId === acc.id && r.date <= asOf; }), (r) => r.amountCents);
    const out = sum(db.all('expenses').filter((e) => e.status === 'paid' && e.accountId === acc.id && e.paidDate <= asOf), (e) => e.paidCents ?? e.amountCents);
    const tin = sum(db.all('transfers').filter((t) => t.toAccountId === acc.id && t.date <= asOf), (t) => t.amountCents);
    const tout = sum(db.all('transfers').filter((t) => t.fromAccountId === acc.id && t.date <= asOf), (t) => t.amountCents);
    return { account: acc, balance: (acc.openingBalanceCents || 0) + inflow - rev - out + tin - tout };
  });
}
// Fluxo de caixa realizado por dia/mês + projeção (parcelas em aberto e despesas previstas)
export function cashflowSeries(db, r, { granularity = 'day' } = {}) {
  const keys = granularity === 'day' ? eachDay(r.start, r.end) : eachMonth(r.start, r.end);
  const k = (d) => (granularity === 'day' ? d : monthKey(d));
  const map = Object.fromEntries(keys.map((x) => [x, { key: x, in: 0, out: 0, projIn: 0, projOut: 0 }]));
  paymentsIn(db, r).forEach((p) => { const b = map[k(p.date)]; if (b) b.in += p.netCents; });
  reversalsIn(db, r).forEach((p) => { const b = map[k(p.date)]; if (b) b.in -= p.amountCents; });
  expensesPaidIn(db, r).forEach((e) => { const b = map[k(e.paidDate)]; if (b) b.out += e.paidCents ?? e.amountCents; });
  const today = todayISO();
  db.all('installments').filter((i) => !['cancelled', 'renegotiated'].includes(i.status) && i.dueDate >= today && inRange(i.dueDate, r.start, r.end)).forEach((i) => { const b = map[k(i.dueDate)]; if (b) b.projIn += remaining(db, i); });
  db.all('expenses').filter((e) => e.status !== 'paid' && e.status !== 'cancelled' && e.dueDate >= today && inRange(e.dueDate, r.start, r.end)).forEach((e) => { const b = map[k(e.dueDate)]; if (b) b.projOut += e.amountCents; });
  return Object.values(map);
}
export function upcomingCommitments(db, days, from = todayISO()) { const end = addDays(from, days); return db.all('expenses').filter((e) => e.status !== 'paid' && e.status !== 'cancelled' && inRange(e.dueDate, from, end)).sort((a, b) => a.dueDate.localeCompare(b.dueDate)); }
export function expensesByCategory(db, r, { paidOnly = true } = {}) { const list = paidOnly ? expensesPaidIn(db, r) : expensesByCompetence(db, r); const m = {}; list.forEach((e) => { m[e.category] = (m[e.category] || 0) + (paidOnly ? (e.paidCents ?? e.amountCents) : e.amountCents); }); return Object.entries(m).map(([category, cents]) => ({ category, cents })).sort((a, b) => b.cents - a.cents); }
export function revenueComposition(db, r) { const s = salesIn(db, r); const m = {}; s.forEach((x) => { const key = x.kind === 'course' ? 'Cursos' : x.procedureId ? (db.get('procedures', x.procedureId)?.name || 'Procedimento') : 'Outros'; m[key] = (m[key] || 0) + x.contractedCents; }); return Object.entries(m).map(([label, cents]) => ({ label, cents })).sort((a, b) => b.cents - a.cents); }

// ---------- DRE gerencial (competência) ----------
export function dre(db, r, costOf) {
  const sales = salesIn(db, r, { by: 'serviceDate' });
  const gross = sum(sales, (s) => s.grossCents); const discounts = sum(sales, (s) => s.discountCents);
  const taxPct = db.setting('taxPct', 6); const deductions = applyPct(gross - discounts, taxPct);
  const net = gross - discounts - deductions;
  let materials = 0, commissions = 0, fees = 0;
  for (const s of sales) { const c = costOf ? costOf(s) : null; if (c) { materials += c.materialsCents; commissions += c.commissionCents; fees += c.feesCents; } }
  const directExp = sum(expensesByCompetence(db, r).filter((e) => DIRECT_COST_CATEGORIES.has(e.category) && !e.linkedToSale), (e) => e.amountCents);
  const directCosts = materials + commissions + fees + directExp;
  const contribution = net - directCosts;
  const opex = expensesByCompetence(db, r).filter((e) => !DIRECT_COST_CATEGORIES.has(e.category) && !['Investimentos', 'Impostos'].includes(e.category));
  const opexTotal = sum(opex, (e) => e.amountCents);
  const operating = contribution - opexTotal;
  const financial = -sum(expensesByCompetence(db, r).filter((e) => e.category === 'Impostos' && e.subcategory === 'Juros'), (e) => e.amountCents);
  const provisions = applyPct(net, db.setting('provisionPct', 0));
  const result = operating + financial - provisions;
  return { gross, discounts, deductions, taxPct, net, materials, commissions, fees, directExp, directCosts, contribution, contributionPct: pct(contribution, net), opex: opexTotal, opexByCategory: groupBy(opex, 'category'), operating, financial, provisions, result, salesCount: sales.length, sales };
}
function groupBy(list, k) { const m = {}; list.forEach((e) => { m[e[k]] = (m[e[k]] || 0) + e.amountCents; }); return Object.entries(m).map(([category, cents]) => ({ category, cents })).sort((a, b) => b.cents - a.cents); }

// ---------- Fechamento diário ----------
export function closingSnapshot(db, date) {
  const r = { start: date, end: date };
  const pays = paymentsIn(db, r); const byMethod = {}; pays.forEach((p) => { byMethod[p.method] = (byMethod[p.method] || 0) + p.amountCents; });
  const appts = db.all('appointments').filter((a) => a.date === date);
  const done = appts.filter((a) => a.status === 'done'); const withSale = done.filter((a) => a.saleId || db.all('sales').some((s) => s.contactId === a.contactId && s.contractDate === date));
  const issues = [];
  if (done.length > withSale.length) issues.push({ type: 'attendance_without_sale', text: `${done.length - withSale.length} atendimento(s) realizado(s) sem venda ou registro vinculado.` });
  const pendingAppts = appts.filter((a) => ['scheduled', 'confirmed'].includes(a.status));
  if (pendingAppts.length) issues.push({ type: 'agenda_not_updated', text: `${pendingAppts.length} compromisso(s) do dia ainda sem status final (realizado, cancelado ou falta).` });
  const incomplete = db.all('sales').filter((s) => s.contractDate === date && !s.contactId && !s.studentId);
  if (incomplete.length) issues.push({ type: 'sale_missing_contact', text: `${incomplete.length} venda(s) sem paciente/identificador.` });
  const expenses = expensesPaidIn(db, r);
  const expNoDoc = expenses.filter((e) => !e.document);
  if (expNoDoc.length) issues.push({ type: 'expense_missing_document', text: `${expNoDoc.length} despesa(s) paga(s) sem documento.` });
  const quality = Math.max(0, 100 - issues.length * 15);
  return { date, received: sum(pays, (p) => p.amountCents), fees: sum(pays, (p) => p.feeCents), byMethod, contracted: sum(salesIn(db, r), (s) => s.contractedCents), expenses: sum(expenses, (e) => e.paidCents ?? e.amountCents), appts: appts.length, done: done.length, cancelled: appts.filter((a) => ['cancelled', 'noshow'].includes(a.status)).length, issues, quality };
}
export function performClosing(db, { date, answers, notes, responsibleId }) {
  const snap = closingSnapshot(db, date);
  const existing = db.all('daily_closings').find((c) => c.date === date);
  if (existing && existing.status === 'closed') throw new Error('Este dia já foi fechado. A reabertura exige permissão e justificativa.');
  const payload = { date, answers, notes: notes || '', responsibleId, snapshot: snap, status: 'closed', closedAt: new Date().toISOString(), quality: snap.quality, divergences: snap.issues.map((i) => i.text).concat(Object.entries(answers).filter(([, v]) => v === false).map(([k]) => 'Resposta negativa: ' + k)) };
  return db.tx(() => {
    const rec = existing ? db.update('daily_closings', existing.id, payload, { action: 'close' }) : db.insert('daily_closings', payload);
    // trava registros financeiros do dia
    db.all('payments').filter((p) => p.date === date).forEach((p) => db.update('payments', p.id, { lockedAt: rec.closedAt }, { action: 'lock', reason: 'fechamento diário' }));
    db.all('expenses').filter((e) => e.paidDate === date).forEach((e) => db.update('expenses', e.id, { lockedAt: rec.closedAt }, { action: 'lock', reason: 'fechamento diário' }));
    return rec;
  });
}
export function reopenClosing(db, id, reason) { if (!reason) throw new Error('Reabertura exige justificativa.'); const c = db.get('daily_closings', id); return db.tx(() => { db.all('payments').filter((p) => p.date === c.date).forEach((p) => db.update('payments', p.id, { lockedAt: null }, { action: 'unlock', reason })); db.all('expenses').filter((e) => e.paidDate === c.date).forEach((e) => db.update('expenses', e.id, { lockedAt: null }, { action: 'unlock', reason })); return db.update('daily_closings', id, { status: 'reopened', reopenReason: reason }, { action: 'reopen', reason }); }); }
export function fillQuality(db, r) {
  const sales = salesIn(db, r); const exps = expensesByCompetence(db, r);
  const checks = [
    { label: 'Vendas com paciente/identificador', ok: sales.filter((s) => s.contactId || s.studentId).length, total: sales.length },
    { label: 'Vendas com procedimento/curso', ok: sales.filter((s) => s.procedureId || s.classId).length, total: sales.length },
    { label: 'Vendas com responsável', ok: sales.filter((s) => s.professionalId).length, total: sales.length },
    { label: 'Despesas com documento', ok: exps.filter((e) => e.document).length, total: exps.length },
    { label: 'Despesas com centro de custo', ok: exps.filter((e) => e.costCenterId).length, total: exps.length },
  ];
  const ok = sum(checks, (c) => c.ok), total = sum(checks, (c) => c.total);
  return { checks, score: pct(ok, total) };
}
// Conciliação: sugestão de correspondência entre extrato e registros internos
export function reconciliationSuggestions(db, accountId) {
  const bank = db.all('bank_transactions').filter((b) => b.accountId === accountId && !b.reconciledWith);
  const pays = db.all('payments').filter((p) => p.accountId === accountId); const exps = db.all('expenses').filter((e) => e.status === 'paid' && e.accountId === accountId);
  const used = new Set(db.all('reconciliations').map((r) => r.internalId));
  return bank.map((b) => {
    const cands = b.amountCents > 0 ? pays.filter((p) => !used.has(p.id) && Math.abs(p.netCents - b.amountCents) <= 100 && Math.abs(new Date(p.date) - new Date(b.date)) <= 3 * 864e5).map((p) => ({ type: 'payment', rec: p, score: 100 - Math.abs(p.netCents - b.amountCents) - Math.abs(new Date(p.date) - new Date(b.date)) / 864e5 * 10 }))
      : exps.filter((e) => !used.has(e.id) && Math.abs((e.paidCents ?? e.amountCents) + b.amountCents) <= 100 && Math.abs(new Date(e.paidDate) - new Date(b.date)) <= 3 * 864e5).map((e) => ({ type: 'expense', rec: e, score: 100 }));
    const dup = bank.filter((o) => o.id !== b.id && o.amountCents === b.amountCents && o.date === b.date && o.description === b.description).length > 0;
    return { bank: b, candidates: cands.sort((a, c) => c.score - a.score), possibleDuplicate: dup };
  });
}
export function confirmReconciliation(db, { bankId, internalType, internalId, note = '' }) { return db.tx(() => { db.update('bank_transactions', bankId, { reconciledWith: internalId, reconciledType: internalType }); return db.insert('reconciliations', { bankId, internalType, internalId, note, confirmedAt: new Date().toISOString() }); }); }
export function registerDivergence(db, { bankId, note }) { return db.insert('reconciliations', { bankId, internalType: 'divergence', internalId: null, note, confirmedAt: new Date().toISOString(), divergence: true }); }
export function parseBankCSV(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()); if (lines.length < 2) return [];
  const sep = lines[0].includes(';') ? ';' : ','; const head = lines[0].split(sep).map((h) => h.trim().toLowerCase());
  const di = head.findIndex((h) => /data|date/.test(h)), vi = head.findIndex((h) => /valor|amount|value/.test(h)), de = head.findIndex((h) => /descri|memo|hist/.test(h));
  return lines.slice(1).map((l) => { const c = l.split(sep); const rawD = (c[di] || '').trim(); const d = /\d{2}\/\d{2}\/\d{4}/.test(rawD) ? rawD.split('/').reverse().join('-') : rawD.slice(0, 10); const v = (c[vi] || '0').trim(); const cents = v.includes(',') ? Math.round(Number(v.replace(/\./g, '').replace(',', '.')) * 100) : Math.round(Number(v) * 100); return { date: d, amountCents: cents, description: (c[de] || '').trim() }; }).filter((x) => x.date && Number.isFinite(x.amountCents));
}
