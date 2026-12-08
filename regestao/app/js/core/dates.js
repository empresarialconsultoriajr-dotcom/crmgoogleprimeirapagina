// Datas de negócio: strings YYYY-MM-DD no fuso America/Sao_Paulo. Timestamps: ISO UTC.
export const TZ = 'America/Sao_Paulo';
const dtf = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const tf = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
export function toISODate(d = new Date()) { return dtf.format(d); }
export function todayISO() { return toISODate(new Date()); }
export function nowISO() { return new Date().toISOString(); }
export function timeHM(d = new Date()) { return tf.format(d); }
export function hourNow() { return Number(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', hour12: false }).format(new Date())); }
export function parseISO(s) { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, 12)); }
export function addDays(iso, n) { const d = parseISO(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
export function addMonths(iso, n) { const d = parseISO(iso); const day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last)); return d.toISOString().slice(0, 10); }
export function diffDays(a, b) { return Math.round((parseISO(b) - parseISO(a)) / 86400000); }
export function monthKey(iso) { return iso.slice(0, 7); }
export function monthStart(iso) { return iso.slice(0, 7) + '-01'; }
export function monthEnd(iso) { const d = parseISO(monthStart(iso)); const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)); return last.toISOString().slice(0, 10); }
export function weekStart(iso) { const d = parseISO(iso); const wd = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - wd); return d.toISOString().slice(0, 10); }
export function dow(iso) { return parseISO(iso).getUTCDay(); }
export function fmtDate(iso) { if (!iso) return '—'; const [y, m, d] = iso.slice(0, 10).split('-'); return `${d}/${m}/${y}`; }
export function fmtDateShort(iso) { if (!iso) return '—'; const [, m, d] = iso.slice(0, 10).split('-'); return `${d}/${m}`; }
export function fmtDateTime(ts) { if (!ts) return '—'; const d = new Date(ts); return new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, dateStyle: 'short', timeStyle: 'short' }).format(d); }
export function fmtMonth(key) { const [y, m] = key.split('-'); const names = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']; return `${names[Number(m) - 1]}/${y.slice(2)}`; }
export function fmtMonthLong(key) { const [y, m] = key.split('-'); const names = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']; return `${names[Number(m) - 1]} de ${y}`; }
export const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export function weekdayName(iso) { return WEEKDAYS[dow(iso)]; }
export function inRange(iso, start, end) { return iso >= start && iso <= end; }
// Períodos globais do painel.
export function periodRange(key, today = todayISO(), custom = null) {
  const y = today.slice(0, 4); const m = Number(today.slice(5, 7));
  switch (key) {
    case 'today': return { start: today, end: today, label: 'Hoje' };
    case 'yesterday': { const d = addDays(today, -1); return { start: d, end: d, label: 'Ontem' }; }
    case 'last7': return { start: addDays(today, -6), end: today, label: 'Últimos 7 dias' };
    case 'week': return { start: weekStart(today), end: addDays(weekStart(today), 6), label: 'Semana atual' };
    case 'month': return { start: monthStart(today), end: monthEnd(today), label: 'Mês atual' };
    case 'lastMonth': { const s = addMonths(monthStart(today), -1); return { start: s, end: monthEnd(s), label: 'Mês anterior' }; }
    case 'quarter': { const qs = `${y}-${String(Math.floor((m - 1) / 3) * 3 + 1).padStart(2, '0')}-01`; return { start: qs, end: monthEnd(addMonths(qs, 2)), label: 'Trimestre' }; }
    case 'semester': { const ss = `${y}-${m <= 6 ? '01' : '07'}-01`; return { start: ss, end: monthEnd(addMonths(ss, 5)), label: 'Semestre' }; }
    case 'year': return { start: `${y}-01-01`, end: `${y}-12-31`, label: 'Ano' };
    case 'custom': return { start: custom?.start || monthStart(today), end: custom?.end || today, label: 'Personalizado' };
    default: return { start: monthStart(today), end: monthEnd(today), label: 'Mês atual' };
  }
}
export function previousRange(r) { const len = diffDays(r.start, r.end) + 1; return { start: addDays(r.start, -len), end: addDays(r.start, -1), label: 'Período anterior' }; }
export function eachDay(start, end) { const out = []; let d = start; while (d <= end) { out.push(d); d = addDays(d, 1); } return out; }
export function eachMonth(start, end) { const out = []; let k = monthKey(start); while (k <= monthKey(end)) { out.push(k); k = monthKey(addMonths(k + '-01', 1)); } return out; }
// Dias úteis considerando calendário real de atendimento (dias da semana ativos + feriados/indisponibilidades).
export function businessDays(start, end, cal = { workdays: [1, 2, 3, 4, 5], holidays: [], blocked: [] }) {
  if (start > end) return [];
  const off = new Set([...(cal.holidays || []), ...(cal.blocked || [])]);
  return eachDay(start, end).filter((d) => cal.workdays.includes(dow(d)) && !off.has(d));
}
export function uid() { return (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36)); }
