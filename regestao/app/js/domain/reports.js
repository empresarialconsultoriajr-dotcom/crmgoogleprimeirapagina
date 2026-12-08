// Relatórios executivos: geração a partir das métricas; texto para WhatsApp (compartilhamento manual), CSV e impressão.
import { compute, format } from './metrics.js';
import { fmt, fmtPct } from '../core/money.js';
import { fmtDate, todayISO, periodRange, addDays } from '../core/dates.js';
import { closingSnapshot } from './finance.js';
import { goalProgress, currentMonthGoals } from './goals.js';
import { saleCost } from './procedures.js';

export function dailyReportText(db, date = todayISO()) {
  const s = closingSnapshot(db, date); const r = { start: date, end: date };
  const goals = currentMonthGoals(db, date).filter((g) => ['revenue', 'receipts'].includes(g.type)); const gp = goals[0] ? goalProgress(db, goals[0], { today: date, costOf: (x) => saleCost(db, x) }) : null;
  const pend = db.all('alerts').filter((a) => a.status === 'open' && !a.privateOnly);
  const tomorrow = addDays(date, 1); const apptsT = db.all('appointments').filter((a) => a.date === tomorrow && !['cancelled'].includes(a.status)).length;
  const prios = pend.sort((a, b) => ['critical', 'attention', 'opportunity', 'info'].indexOf(a.severity) - ['critical', 'attention', 'opportunity', 'info'].indexOf(b.severity)).slice(0, 3).map((a) => '• ' + a.title);
  return [`RG | RELATÓRIO EXECUTIVO`, ``, `Dra. Renata, segue o panorama de ${fmtDate(date)}.`, ``, `Faturamento contratado: ${fmt(s.contracted)}`, `Recebimentos efetivos: ${fmt(s.received - s.fees)}`, `Despesas pagas: ${fmt(s.expenses)}`, `Resultado de caixa: ${fmt(s.received - s.fees - s.expenses)}`, `Meta atingida: ${gp ? fmtPct(gp.pctDone) : 'sem meta vigente'}`, `Pacientes atendidos: ${s.done}`, `Compromissos cancelados: ${s.cancelled}`, `Pendências: ${pend.length}`, ``, `Prioridades para amanhã (${apptsT} compromissos agendados)`, ...(prios.length ? prios : ['• Nenhuma pendência identificada nos registros.']), ``, `Gerado pelo Regestão Renata a partir dos registros do sistema. Sem dados de pacientes.`].join('\n');
}
export const REPORT_TYPES = [['daily', 'Diário'], ['weekly', 'Semanal'], ['monthly', 'Mensal'], ['quarterly', 'Trimestral'], ['annual', 'Anual'], ['finance', 'Financeiro'], ['profitability', 'Rentabilidade'], ['courses', 'Cursos'], ['marketing', 'Marketing'], ['team', 'Equipe'], ['productivity', 'Produtividade'], ['goals', 'Metas'], ['wealth', 'Patrimonial'], ['personal', 'Pessoal']];
export function reportPeriod(type, custom) { return ({ daily: periodRange('today'), weekly: periodRange('week'), monthly: periodRange('month'), quarterly: periodRange('quarter'), annual: periodRange('year') })[type] || custom || periodRange('month'); }
export function reportMetrics(type) { return ({ finance: ['contracted', 'received', 'receivables', 'overdue', 'expensesPaid', 'cashResult', 'operatingResult', 'managerialResult', 'contributionMargin', 'avgTicket', 'defaultRate'], profitability: ['contracted', 'contributionMargin', 'topProcedure'], courses: ['coursesResult'], marketing: ['newContacts', 'conversionRate'], team: ['pendingTasks'], productivity: ['hoursWorked', 'resultPerHour'], goals: ['contracted', 'received'], wealth: ['netWorth'], personal: ['personalSpending'] })[type] || ['contracted', 'received', 'expensesPaid', 'cashResult', 'receivables', 'overdue', 'avgTicket', 'attendanceRate', 'conversionRate', 'pendingTasks']; }
export function buildReport(db, type, r) { const ids = reportMetrics(type); return { type, period: r, generatedAt: new Date().toISOString(), rows: ids.map((id) => compute(db, id, r)) }; }
export function reportToCSV(rep) { const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"'; const lines = [['Indicador', 'Valor', 'Período início', 'Período fim', 'Fórmula'].map(esc).join(';')]; rep.rows.forEach((m) => lines.push([m.label, format(m), rep.period.start, rep.period.end, m.formula].map(esc).join(';'))); return '﻿' + lines.join('\n'); }
export function recordsToCSV(rows, columns) { const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"'; return '﻿' + [columns.map((c) => esc(c.label)).join(';'), ...rows.map((r) => columns.map((c) => esc(c.get(r))).join(';'))].join('\n'); }
export function reportText(rep) { return [`RG | RELATÓRIO ${rep.type.toUpperCase()}`, `Período: ${fmtDate(rep.period.start)} a ${fmtDate(rep.period.end)}`, '', ...rep.rows.map((m) => `${m.label}: ${format(m)}`), '', 'Gerado pelo Regestão Renata a partir dos registros do sistema.'].join('\n'); }
