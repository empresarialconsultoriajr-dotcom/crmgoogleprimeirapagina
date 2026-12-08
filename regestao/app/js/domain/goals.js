// Goal Intelligence: acompanhamento determinístico de metas.
import { pct } from '../core/money.js';
import { todayISO, businessDays, periodRange, previousRange, monthEnd, monthStart } from '../core/dates.js';
import { contractedRevenue, receivedEffective, salesIn, dre } from './finance.js';

export const GOAL_TYPES = [['revenue', 'Faturamento contratado'], ['receipts', 'Recebimento'], ['profit', 'Resultado gerencial'], ['margin', 'Margem de contribuição (%)'], ['patients', 'Quantidade de pacientes'], ['enrollments', 'Matrículas'], ['courses', 'Cursos realizados'], ['wealth', 'Patrimônio'], ['investments', 'Investimentos'], ['productivity', 'Horas produtivas']];
export function goalRange(goal, today = todayISO()) {
  if (goal.start && goal.end) return { start: goal.start, end: goal.end, label: 'Personalizado' };
  return periodRange(goal.period || 'month', today);
}
export function calendar(db) { return db.setting('calendar', { workdays: [1, 2, 3, 4, 5], holidays: [], blocked: [] }); }
export function goalActual(db, goal, r, costOf) {
  switch (goal.type) {
    case 'revenue': return contractedRevenue(db, r).value;
    case 'receipts': return receivedEffective(db, r).value;
    case 'profit': return dre(db, r, costOf).result;
    case 'margin': return dre(db, r, costOf).contributionPct;
    case 'patients': return new Set(salesIn(db, r).filter((s) => s.kind !== 'course').map((s) => s.contactId)).size;
    case 'enrollments': return db.all('enrollments').filter((e) => e.date >= r.start && e.date <= r.end && e.status !== 'cancelled').length;
    case 'courses': return db.all('course_classes').filter((c) => c.startDate >= r.start && c.startDate <= r.end && c.status !== 'cancelled').length;
    case 'wealth': { const a = db.all('assets'), l = db.all('liabilities'); return a.reduce((s, x) => s + (x.valueCents || 0), 0) - l.reduce((s, x) => s + (x.valueCents || 0), 0); }
    case 'investments': return db.all('assets').filter((a) => a.type === 'investment').reduce((s, x) => s + (x.valueCents || 0), 0);
    case 'productivity': return Math.round(db.all('time_entries').filter((t) => t.date >= r.start && t.date <= r.end && ['Atendimento', 'Procedimento', 'Curso'].includes(t.category)).reduce((s, t) => s + (t.minutes || 0), 0) / 60);
    default: return 0;
  }
}
export function goalProgress(db, goal, { today = todayISO(), costOf } = {}) {
  const r = goalRange(goal, today);
  const actual = goalActual(db, goal, r, costOf);
  const target = goal.target;
  const remainingValue = Math.max(0, target - (actual || 0));
  const cal = calendar(db);
  const futureStart = today > r.start ? today : r.start; const futureDays = today <= r.end ? businessDays(futureStart, r.end, cal) : [];
  const elapsedDays = businessDays(r.start, today < r.end ? today : r.end, cal).length; const totalDays = businessDays(r.start, r.end, cal).length;
  const dailyNeeded = futureDays.length ? remainingValue / futureDays.length : null;
  const pace = elapsedDays ? (actual || 0) / elapsedDays : null;
  const projection = pace != null && totalDays ? Math.round(pace * totalDays) : null;
  const prev = goalActual(db, goal, previousRange(r), costOf);
  const isPct = goal.type === 'margin';
  return { goal, range: r, actual, target, pctDone: pct(actual || 0, target), remaining: remainingValue, businessDaysLeft: futureDays.length, dailyNeeded, dailyNeededLabel: futureDays.length ? null : 'Sem dias úteis restantes: não é possível calcular média diária futura.', projection, deviation: projection != null ? projection - target : null, previous: prev, isPct, elapsedDays, totalDays };
}
// Simulador de metas: cenários com premissas editáveis (simulação, não resultado garantido)
export function simulateScenarios(base, deltas) {
  const run = (f) => { const ticket = base.ticketCents * (1 + f * deltas.ticketPct / 100); const vol = base.volume * (1 + f * deltas.volumePct / 100) * (1 + f * deltas.conversionPct / 100); const rev = Math.round(ticket * vol); const costs = Math.round(base.costsCents * (1 - f * deltas.costsPct / 100)); const margin = Math.min(99, base.marginPct + f * deltas.marginPts); const contribution = Math.round(rev * margin / 100); return { revenue: rev, costs, contribution, result: contribution - costs, volume: Math.round(vol), ticket: Math.round(ticket), margin }; };
  return { conservative: run(0.5), base: run(1), optimistic: run(1.5) };
}
export function currentMonthGoals(db, today = todayISO()) { return db.all('financial_goals').filter((g) => { const r = goalRange(g, today); return today >= r.start && today <= r.end; }); }
export { monthStart, monthEnd };
