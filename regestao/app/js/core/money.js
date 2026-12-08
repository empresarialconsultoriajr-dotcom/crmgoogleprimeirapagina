// Dinheiro em centavos inteiros. Nenhuma aritmética de ponto flutuante em valores financeiros.
export const C = (reais) => Math.round(Number(reais) * 100);
export function parseBRL(str) {
  if (typeof str === 'number') return Math.round(str * 100);
  if (str == null) return 0;
  let s = String(str).trim().replace(/[R$\s]/g, '');
  if (!s) return 0;
  const neg = s.startsWith('-'); if (neg) s = s.slice(1);
  if (s.includes(',')) { s = s.replace(/\./g, '').replace(',', '.'); }
  else if ((s.match(/\./g) || []).length > 1) { s = s.replace(/\./g, ''); }
  const n = Number(s); if (!Number.isFinite(n)) return NaN;
  const cents = Math.round(n * 100);
  return neg ? -cents : cents;
}
const fmtBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtNum = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
export function fmt(cents, { compact = false, sign = false } = {}) {
  if (cents == null || Number.isNaN(cents)) return '—';
  const v = cents / 100;
  if (compact && Math.abs(v) >= 1000) {
    const abs = Math.abs(v);
    const s = abs >= 1e6 ? (abs / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' mi' : (abs / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
    return (v < 0 ? '-' : sign ? '+' : '') + 'R$ ' + s;
  }
  const out = fmtBRL.format(v);
  return sign && v > 0 ? '+' + out : out;
}
export function fmtInput(cents) { return cents == null ? '' : (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
export function fmtNumber(n, d = 2) { return n == null || Number.isNaN(n) ? '—' : new Intl.NumberFormat('pt-BR', { maximumFractionDigits: d }).format(n); }
export function fmtPct(p, d = 1) { return p == null || Number.isNaN(p) ? 'n/a' : new Intl.NumberFormat('pt-BR', { maximumFractionDigits: d, minimumFractionDigits: 0 }).format(p) + '%'; }
// Percentual seguro: null quando denominador é zero (apresentado como "não aplicável").
export function pct(num, den) { if (!den) return null; return (num / den) * 100; }
export function ratio(num, den) { if (!den) return null; return num / den; }
export const sum = (arr, f = (x) => x) => arr.reduce((a, x) => a + (f(x) || 0), 0);
// Divide um total em n parcelas inteiras; a diferença de arredondamento vai para a última parcela.
export function splitInstallments(totalCents, n) {
  if (n <= 0) return [];
  const base = Math.floor(totalCents / n);
  const parts = Array.from({ length: n }, () => base);
  parts[n - 1] += totalCents - base * n;
  return parts;
}
// Rateio proporcional em centavos, com ajuste do resto na maior parcela.
export function allocateProportional(totalCents, weights) {
  const tw = sum(weights); if (!tw) return weights.map(() => 0);
  const raw = weights.map((w) => Math.floor((totalCents * w) / tw));
  let rest = totalCents - sum(raw);
  const order = weights.map((w, i) => i).sort((a, b) => weights[b] - weights[a]);
  for (let i = 0; rest > 0; i = (i + 1) % order.length) { raw[order[i]] += 1; rest -= 1; }
  return raw;
}
export function applyPct(cents, p) { return Math.round((cents * p) / 100); }
