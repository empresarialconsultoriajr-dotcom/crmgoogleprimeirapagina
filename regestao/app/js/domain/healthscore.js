// Business Health Score: dimensões com fórmula documentada, pesos editáveis, ausência de dados explícita.
import { pct } from '../core/money.js';
import { todayISO, periodRange, businessDays } from '../core/dates.js';
import * as F from './finance.js';
import { goalProgress, currentMonthGoals } from './goals.js';
import { saleCost } from './procedures.js';

export const DEFAULT_WEIGHTS = { finance: 30, goals: 20, records: 15, operations: 15, commercial: 10, team: 10 };
export const DIMENSIONS = {
  finance: { label: 'Saúde financeira', formula: 'Média de: (1) resultado de caixa do mês ≥ 0 → 100, senão 100 × (1 − |resultado| ÷ recebimentos); (2) 100 − inadimplência%. Sem recebimentos e sem recebíveis: sem dados.' },
  goals: { label: 'Acompanhamento de metas', formula: 'Média do % atingido das metas vigentes (limitado a 100). Sem metas: sem dados.' },
  records: { label: 'Qualidade dos registros', formula: 'Índice de preenchimento do mês (campos obrigatórios presentes ÷ verificados) × 0,7 + % de dias úteis passados com fechamento concluído × 0,3.' },
  operations: { label: 'Organização operacional', formula: 'Taxa de comparecimento do mês (realizados ÷ realizados+faltas+cancelamentos).' },
  commercial: { label: 'Eficiência comercial', formula: 'Conversão de oportunidades criadas nos últimos 90 dias × 2 (limitado a 100) × 0,6 + (100 − % oportunidades aguardando resposta há > 2 dias) × 0,4.' },
  team: { label: 'Execução da equipe', formula: 'Tarefas concluídas no prazo ÷ tarefas com prazo encerrado nos últimos 30 dias.' },
};
export function healthScore(db, today = todayISO()) {
  const weights = db.setting('healthWeights', DEFAULT_WEIGHTS);
  const month = periodRange('month', today);
  const dims = {};
  // finance
  { const rec = F.receivedEffective(db, month).value; const res = F.cashResult(db, month); const d = F.defaultRate(db); if (rec === 0 && d.den === 0) dims.finance = null; else { const a = res >= 0 ? 100 : Math.max(0, 100 * (1 - Math.abs(res) / Math.max(rec, 1))); const b = d.value == null ? null : Math.max(0, 100 - d.value); dims.finance = b == null ? a : (a + b) / 2; } }
  // goals
  { const gs = currentMonthGoals(db, today); if (!gs.length) dims.goals = null; else { const vals = gs.map((g) => Math.min(100, goalProgress(db, g, { today, costOf: (s) => saleCost(db, s) }).pctDone || 0)); dims.goals = vals.reduce((a, b) => a + b, 0) / vals.length; } }
  // records
  { const q = F.fillQuality(db, month); const days = businessDays(month.start, today < month.end ? today : month.end, db.setting('calendar', { workdays: [1, 2, 3, 4, 5], holidays: [], blocked: [] })).filter((d) => d < today); const closed = db.all('daily_closings').filter((c) => c.status === 'closed' && days.includes(c.date)).length; const cp = days.length ? (closed / days.length) * 100 : null; if (q.score == null && cp == null) dims.records = null; else dims.records = (q.score ?? cp) * 0.7 + (cp ?? q.score) * 0.3; }
  // operations
  { const a = db.all('appointments').filter((x) => x.date >= month.start && x.date <= month.end && ['done', 'noshow', 'cancelled'].includes(x.status)); dims.operations = a.length ? pct(a.filter((x) => x.status === 'done').length, a.length) : null; }
  // commercial
  { const start = new Date(today + 'T12:00:00Z'); start.setUTCDate(start.getUTCDate() - 90); const s = start.toISOString().slice(0, 10); const leads = db.all('leads').filter((l) => l.enteredAt >= s); if (!leads.length) dims.commercial = null; else { const conv = Math.min(100, (pct(leads.filter((l) => l.stage === 'won').length, leads.length) || 0) * 2); const waiting = leads.filter((l) => l.stage === 'waiting' && l.lastInteraction && (new Date(today) - new Date(l.lastInteraction)) / 864e5 > 2).length; const w = 100 - (pct(waiting, leads.length) || 0); dims.commercial = conv * 0.6 + w * 0.4; } }
  // team
  { const s30 = new Date(today + 'T12:00:00Z'); s30.setUTCDate(s30.getUTCDate() - 30); const s = s30.toISOString().slice(0, 10); const t = db.all('tasks').filter((x) => x.dueDate && x.dueDate >= s && x.dueDate < today); dims.team = t.length ? pct(t.filter((x) => x.status === 'done' && (!x.doneAt || x.doneAt.slice(0, 10) <= x.dueDate)).length, t.length) : null; }
  let wsum = 0, acc = 0; const rows = [];
  for (const [k, w] of Object.entries(weights)) { const v = dims[k]; rows.push({ key: k, label: DIMENSIONS[k].label, formula: DIMENSIONS[k].formula, weight: w, value: v == null ? null : Math.round(v) }); if (v != null) { wsum += w; acc += v * w; } }
  const totalW = Object.values(weights).reduce((a, b) => a + b, 0);
  return { score: wsum ? Math.round(acc / wsum) : null, completeness: Math.round((wsum / totalW) * 100), rows, weights };
}
