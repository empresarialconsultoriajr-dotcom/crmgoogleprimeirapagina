// Renata Private: finanças pessoais, cartões (sem dados sensíveis de cartão), orçamentos, patrimônio.
import { sum, pct } from '../core/money.js';
import { inRange, monthKey, addMonths, eachMonth, todayISO, monthEnd } from '../core/dates.js';

export function personalSpending(db, r) { return db.all('personal_transactions').filter((t) => t.kind === 'expense' && inRange(t.date, r.start, r.end)); }
export function personalIncome(db, r) { return db.all('personal_transactions').filter((t) => t.kind === 'income' && inRange(t.date, r.start, r.end)); }
export function spendingByCategory(db, r) { const m = {}; personalSpending(db, r).forEach((t) => { m[t.category] = (m[t.category] || 0) + t.amountCents; }); cardPurchasesIn(db, r).forEach((p) => { m[p.category] = (m[p.category] || 0) + p.amountCents; }); return Object.entries(m).map(([category, cents]) => ({ category, cents })).sort((a, b) => b.cents - a.cents); }
// compras no cartão entram na categoria pela data da compra; o pagamento da fatura (kind=card_payment) NÃO soma em categoria (evita duplicidade)
export function cardPurchasesIn(db, r) { return db.all('personal_card_purchases').filter((p) => inRange(p.date, r.start, r.end)); }
export function budgets(db, month) { return db.all('personal_budgets').filter((b) => !b.month || b.month === month); }
export function budgetStatus(db, month) {
  const r = { start: month + '-01', end: monthEnd(month + '-01') };
  const spend = spendingByCategory(db, r);
  return budgets(db, month).map((b) => { const used = spend.find((s) => s.category === b.category)?.cents || 0; return { budget: b, used, pct: pct(used, b.limitCents), over: used > b.limitCents }; });
}
// Fatura do cartão: compras (parcelas) por ciclo de fechamento
export function cardStatements(db, card, monthsAhead = 3) {
  const purchases = db.all('personal_card_purchases').filter((p) => p.cardId === card.id);
  const items = [];
  for (const p of purchases) { const n = p.installments || 1; const per = Math.floor(p.amountCents / n); for (let i = 0; i < n; i++) { const amt = i === n - 1 ? p.amountCents - per * (n - 1) : per; const d = addMonths(p.date, i); const day = Number(d.slice(8, 10)); let cycle = monthKey(d); if (day > card.closingDay) cycle = monthKey(addMonths(d, 1)); items.push({ purchase: p, installment: i + 1, of: n, amountCents: amt, cycle }); } }
  const today = todayISO(); const cycles = eachMonth(addMonths(today, -2), addMonths(today, monthsAhead));
  const payments = db.all('personal_transactions').filter((t) => t.kind === 'card_payment' && t.cardId === card.id);
  return cycles.map((c) => { const its = items.filter((i) => i.cycle === c); const total = sum(its, (i) => i.amountCents); const paid = sum(payments.filter((p) => p.statementCycle === c), (p) => p.amountCents); return { cycle: c, dueDate: `${c}-${String(card.dueDay).padStart(2, '0')}`, items: its, total, paid, open: total - paid }; }).filter((s) => s.total > 0 || s.paid > 0);
}
export function cardCommitments(db) { return db.all('personal_cards').map((c) => ({ card: c, statements: cardStatements(db, c), used: sum(cardStatements(db, c).filter((s) => s.open > 0), (s) => s.open) })); }
export function spendingInsights(db, rCur, rPrev) {
  const cur = spendingByCategory(db, rCur), prev = spendingByCategory(db, rPrev);
  const growth = cur.map((c) => { const p = prev.find((x) => x.category === c.category)?.cents || 0; return { category: c.category, cur: c.cents, prev: p, deltaPct: pct(c.cents - p, p) }; }).filter((g) => g.prev > 0).sort((a, b) => (b.deltaPct || 0) - (a.deltaPct || 0));
  const recurring = db.all('personal_transactions').filter((t) => t.kind === 'expense' && t.recurring);
  const subs = recurring.filter((t) => t.category === 'Assinaturas');
  const dupSubs = []; const seen = {}; subs.forEach((s) => { const k = (s.description || '').toLowerCase().replace(/\s+/g, ' ').trim(); if (seen[k]) dupSubs.push({ a: seen[k], b: s }); else seen[k] = s; });
  const over = budgetStatus(db, rCur.start.slice(0, 7)).filter((b) => b.over);
  return { growth, recurring, dupSubs, over };
}
export function netWorth(db) {
  const assets = db.all('assets'), liabs = db.all('liabilities');
  const a = sum(assets, (x) => x.valueCents), l = sum(liabs, (x) => x.valueCents);
  const liquid = sum(assets.filter((x) => ['cash', 'reserve', 'investment'].includes(x.type) && x.liquidity !== 'low'), (x) => x.valueCents);
  const byType = (list) => { const m = {}; list.forEach((x) => { m[x.type] = (m[x.type] || 0) + x.valueCents; }); return Object.entries(m).map(([type, cents]) => ({ type, cents })).sort((p, q) => q.cents - p.cents); };
  const history = {}; assets.forEach((x) => (x.history || []).forEach((h) => { history[h.date] = (history[h.date] || 0) + h.cents; })); liabs.forEach((x) => (x.history || []).forEach((h) => { history[h.date] = (history[h.date] || 0) - h.cents; }));
  const series = Object.entries(history).sort(([a1], [b1]) => a1.localeCompare(b1)).map(([date, cents]) => ({ date, cents }));
  const lastUpdate = [...assets, ...liabs].map((x) => x.valuedAt).filter(Boolean).sort().pop() || null;
  return { assets: a, liabilities: l, net: a - l, liquid, assetsByType: byType(assets), liabsByType: byType(liabs), series, lastUpdate };
}
export const ASSET_TYPES = [['cash', 'Dinheiro em conta'], ['reserve', 'Reserva'], ['investment', 'Investimentos'], ['property', 'Imóveis'], ['vehicle', 'Veículos'], ['equity', 'Participações empresariais'], ['other', 'Outros ativos']];
export const LIAB_TYPES = [['financing', 'Financiamentos'], ['loan', 'Empréstimos'], ['card', 'Cartões'], ['other', 'Outras obrigações']];
// Simulação patrimonial simples por premissas (não é recomendação de investimento)
export function simulateWealth({ netCents, monthlySavingCents, annualReturnPct, months, eventCents = 0, eventMonth = 0 }) {
  const r = Math.pow(1 + annualReturnPct / 100, 1 / 12) - 1; let v = netCents; const out = [];
  for (let m = 1; m <= months; m++) { v = v * (1 + r) + monthlySavingCents; if (m === eventMonth) v += eventCents; out.push({ month: m, cents: Math.round(v) }); }
  return out;
}
