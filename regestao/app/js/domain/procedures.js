// Rentabilidade por procedimento com fichas de custo versionadas (mudança de preço de insumo não altera histórico).
import { sum, pct, applyPct } from '../core/money.js';
import { salesIn } from './finance.js';

export function costVersionAt(db, procedureId, date) {
  const versions = db.all('procedure_cost_versions').filter((v) => v.procedureId === procedureId && v.validFrom <= date).sort((a, b) => b.validFrom.localeCompare(a.validFrom));
  return versions[0] || null;
}
export function versionCost(version) {
  if (!version) return { materialsCents: 0, otherDirectCents: 0, commissionPct: 0, feePct: 0, taxPct: 0, durationMin: 60 };
  const materialsCents = sum(version.items || [], (it) => Math.round(it.qty * it.unitCostCents));
  return { materialsCents, otherDirectCents: version.otherDirectCents || 0, commissionPct: version.commissionPct || 0, feePct: version.feePct || 0, taxPct: version.taxPct || 0, durationMin: version.durationMin || 60, indirectCents: version.indirectCents || 0 };
}
// Custo de uma venda específica, pela ficha vigente na data do serviço
export function saleCost(db, sale) {
  if (!sale.procedureId) return null;
  const v = costVersionAt(db, sale.procedureId, sale.serviceDate || sale.contractDate);
  const c = versionCost(v);
  const commissionCents = applyPct(sale.contractedCents, c.commissionPct);
  const feesCents = applyPct(sale.contractedCents, c.feePct);
  const taxCents = applyPct(sale.contractedCents, c.taxPct);
  const direct = c.materialsCents + commissionCents + feesCents + taxCents + c.otherDirectCents;
  const net = sale.contractedCents - taxCents - feesCents;
  const contribution = sale.contractedCents - direct;
  const minutes = sale.durationMin || c.durationMin;
  return { version: v, materialsCents: c.materialsCents, commissionCents, feesCents, taxCents, otherDirectCents: c.otherDirectCents, directCents: direct, netCents: net, contributionCents: contribution, contributionPct: pct(contribution, sale.contractedCents), minutes, perHourCents: minutes ? Math.round((contribution * 60) / minutes) : null, indirectCents: c.indirectCents, resultCents: contribution - c.indirectCents };
}
// Ficha unitária (preço de tabela) para exibição
export function procedureSheet(db, proc, date) {
  const v = costVersionAt(db, proc.id, date); const c = versionCost(v);
  const price = proc.priceCents; const commission = applyPct(price, c.commissionPct), fees = applyPct(price, c.feePct), tax = applyPct(price, c.taxPct);
  const direct = c.materialsCents + commission + fees + tax + c.otherDirectCents; const contribution = price - direct;
  return { version: v, price, materials: c.materialsCents, commission, fees, tax, other: c.otherDirectCents, direct, contribution, contributionPct: pct(contribution, price), minutes: c.durationMin, perHour: c.durationMin ? Math.round((contribution * 60) / c.durationMin) : null, indirect: c.indirectCents, result: contribution - c.indirectCents };
}
export function profitabilityRanking(db, r) {
  const sales = salesIn(db, r, { by: 'serviceDate' }).filter((s) => s.procedureId);
  const m = {};
  for (const s of sales) {
    const c = saleCost(db, s); const k = s.procedureId;
    m[k] ||= { procedureId: k, name: db.get('procedures', k)?.name || '—', count: 0, revenue: 0, contribution: 0, minutes: 0, direct: 0 };
    m[k].count++; m[k].revenue += s.contractedCents; m[k].contribution += c.contributionCents; m[k].minutes += c.minutes; m[k].direct += c.directCents;
  }
  return Object.values(m).map((x) => ({ ...x, marginPct: pct(x.contribution, x.revenue), perHour: x.minutes ? Math.round((x.contribution * 60) / x.minutes) : null, hours: x.minutes / 60 }));
}
export function marginTrend(db, procedureId, rCurrent, rPrevious) {
  const f = (r) => { const s = salesIn(db, r, { by: 'serviceDate' }).filter((x) => x.procedureId === procedureId); const rev = sum(s, (x) => x.contractedCents); const con = sum(s, (x) => saleCost(db, x).contributionCents); return pct(con, rev); };
  return { current: f(rCurrent), previous: f(rPrevious) };
}
