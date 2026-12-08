// Renata Time: tempo é patrimônio.
import { sum, pct } from '../core/money.js';
import { inRange } from '../core/dates.js';
import { receivedEffective } from './finance.js';
export const PRODUCTIVE = new Set(['Atendimento', 'Procedimento', 'Curso']);
export const PERSONAL = new Set(['Família', 'Saúde', 'Descanso', 'Atividades pessoais']);
export function entriesIn(db, r) { return db.all('time_entries').filter((t) => inRange(t.date, r.start, r.end) && t.minutes > 0); }
export function timeSummary(db, r) {
  const es = entriesIn(db, r); const total = sum(es, (t) => t.minutes);
  const byCat = {}; es.forEach((t) => { byCat[t.category] = (byCat[t.category] || 0) + t.minutes; });
  const cats = Object.entries(byCat).map(([category, minutes]) => ({ category, minutes, pct: pct(minutes, total) })).sort((a, b) => b.minutes - a.minutes);
  const productive = sum(es.filter((t) => PRODUCTIVE.has(t.category)), (t) => t.minutes);
  const management = sum(es.filter((t) => ['Gestão', 'Reunião'].includes(t.category)), (t) => t.minutes);
  const personal = sum(es.filter((t) => PERSONAL.has(t.category)), (t) => t.minutes);
  const received = receivedEffective(db, r).value;
  const revenuePerHour = productive ? Math.round((received * 60) / productive) : null;
  const planned = sum(db.all('appointments').filter((a) => inRange(a.date, r.start, r.end) && a.status !== 'cancelled'), (a) => a.durationMin || 0);
  return { total, cats, productive, management, personal, revenuePerHour, planned, entries: es };
}
export function decisionMatrix(summary) {
  return summary.cats.map((c) => { let rec = 'Manter'; if (['Gestão', 'Deslocamento'].includes(c.category) && c.pct > 20) rec = 'Delegar'; else if (['Reunião'].includes(c.category) && c.pct > 15) rec = 'Otimizar'; else if (['Gravação', 'Estudo'].includes(c.category) && c.pct > 25) rec = 'Reavaliar'; if (PERSONAL.has(c.category)) rec = 'Preservar'; return { ...c, recommendation: rec }; });
}
