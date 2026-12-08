import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDb } from './helpers.js';
import { seedDemo } from '../app/js/domain/seed.js';
import { simulateEducation, DEFAULT_EDU_SCENARIO, classSummary, enrollStudent } from '../app/js/domain/courses.js';
import { procedureSheet, saleCost } from '../app/js/domain/procedures.js';
import { goalProgress } from '../app/js/domain/goals.js';
import { healthScore } from '../app/js/domain/healthscore.js';
import { evaluateAlerts, detectAnomalies, syncAlerts, runAutomations } from '../app/js/domain/alerts.js';
import { compute, METRICS } from '../app/js/domain/metrics.js';
import { cardStatements, netWorth, spendingByCategory } from '../app/js/domain/personal.js';
import { receivables, receivedEffective, remaining } from '../app/js/domain/finance.js';
import { answer } from '../app/js/domain/intelligence.js';
import { dailyReportText } from '../app/js/domain/reports.js';
import { C } from '../app/js/core/money.js';
import { todayISO, periodRange, addDays } from '../app/js/core/dates.js';

const T = todayISO();
test('simulador educacional: 12 alunos e meta R$100 mil → R$8.333,33 por aluno; inviabilidade explicada', () => { const s = simulateEducation({ ...DEFAULT_EDU_SCENARIO, sharePct: 100, costPerStudentCents: 0, costPerClassCents: 0, adminCostsCents: 0, feesPct: 0 }); assert.equal(s.students, 12); assert.equal(s.perStudentNeeded, 833333); assert.equal(s.minPrice, 833333); const t = simulateEducation({ ...DEFAULT_EDU_SCENARIO, sharePct: 50 }); assert.ok(t.minPrice > 833333 * 2, 'preço mínimo sobe com divisão de resultado e custos'); const inf = simulateEducation({ ...DEFAULT_EDU_SCENARIO, sharePct: 0 }); assert.ok(inf.infeasible.length > 0); });
test('ficha de custo: exemplo ilustrativo R$5.000, materiais R$1.200, outros R$300, 2h → margem 3.500 (70%), R$1.750/h', () => { const db = makeDb(); const p = db.insert('procedures', { name: 'X', priceCents: C(5000), durationMin: 120 }); db.insert('procedure_cost_versions', { procedureId: p.id, validFrom: '2020-01-01', items: [{ qty: 1, unitCostCents: C(1200) }], otherDirectCents: C(300), commissionPct: 0, feePct: 0, taxPct: 0, durationMin: 120 }); const s = procedureSheet(db, p, T); assert.equal(s.contribution, C(3500)); assert.equal(Math.round(s.contributionPct), 70); assert.equal(s.perHour, C(1750)); });
test('versionamento de ficha não altera histórico', () => { const db = makeDb(); const p = db.insert('procedures', { name: 'X', priceCents: C(1000), durationMin: 60 }); db.insert('procedure_cost_versions', { procedureId: p.id, validFrom: '2020-01-01', items: [{ qty: 1, unitCostCents: C(100) }] }); db.insert('procedure_cost_versions', { procedureId: p.id, validFrom: T, items: [{ qty: 1, unitCostCents: C(200) }] }); const old = saleCost(db, { procedureId: p.id, serviceDate: addDays(T, -10), contractedCents: C(1000) }); const neu = saleCost(db, { procedureId: p.id, serviceDate: T, contractedCents: C(1000) }); assert.equal(old.materialsCents, C(100)); assert.equal(neu.materialsCents, C(200)); });
test('turma lotada rejeita matrícula', () => { const db = makeDb(); const c = db.insert('course_classes', { name: 'T', capacity: 1, priceCents: C(100) }); db.insert('enrollments', { classId: c.id, studentId: 'a', status: 'active' }); assert.throws(() => enrollStudent(db, { classId: c.id, studentId: 'b' }), /lotada/); assert.throws(() => enrollStudent(db, { classId: c.id, studentId: 'a' }), /já matriculado|lotada/); });
test('seed demo coerente: indicadores calculados dos registros, recebíveis reconciliam', () => {
  const db = makeDb('owner'); seedDemo(db);
  assert.ok(db.all('sales').length > 100, 'vendas geradas'); assert.ok(db.all('contacts').length === 46);
  const rec = receivables(db, T); const manual = db.all('installments').filter((i) => !['cancelled', 'renegotiated'].includes(i.status)).reduce((a, i) => a + remaining(db, i), 0); assert.equal(rec.total, manual);
  // soma das alocações nunca excede parcelas
  for (const i of db.all('installments')) assert.ok(remaining(db, i) >= 0, 'sem recebimento acima da parcela');
  const m = compute(db, 'received', periodRange('month', T)); assert.ok(m.value > 0); assert.equal(m.sources[0].collection, 'payments');
  const soma = m.sources[0].ids.reduce((a, id) => a + db.get('payments', id).netCents, 0) - m.sources[1].ids.reduce((a, id) => a + db.get('reversals', id).amountCents, 0); assert.equal(soma, m.value, 'drill-down reconcilia com indicador');
  const hs = healthScore(db); assert.ok(hs.score != null && hs.score >= 0 && hs.score <= 100); assert.ok(hs.rows.length === 6);
  const alerts = evaluateAlerts(db); assert.ok(alerts.some((a) => a.key.startsWith('overdue-'))); assert.ok(alerts.some((a) => a.key.startsWith('closing-'))); assert.ok(alerts.some((a) => a.key.startsWith('class-occ-')));
  syncAlerts(db); const n1 = db.all('alerts').length; syncAlerts(db); assert.equal(db.all('alerts').length, n1, 'sync idempotente');
  runAutomations(db); const runs = db.all('automation_runs').length; runAutomations(db); assert.equal(db.all('automation_runs').length, runs, 'sem disparos duplicados');
  assert.ok(db.all('tasks').some((t) => t.source === 'automation'));
  const an = detectAnomalies(db); assert.ok(Array.isArray(an));
  const g = db.all('financial_goals')[0]; const gp = goalProgress(db, g, { costOf: (s) => saleCost(db, s) }); assert.ok(gp.pctDone != null);
  for (const id of Object.keys(METRICS)) { const r = compute(db, id, periodRange('month', T)); assert.ok(!r.error, `métrica ${id}: ${r.error}`); }
  const nw = netWorth(db); assert.equal(nw.net, nw.assets - nw.liabilities);
  const card = db.all('personal_cards')[0]; const st = cardStatements(db, card); assert.ok(st.length > 0);
  const sp = spendingByCategory(db, periodRange('year', T)); assert.ok(sp.find((c) => c.category === 'Viagens').cents >= C(35100));
  const a = answer(db, 'Quanto dinheiro entrou hoje?'); assert.match(a.text, /Recebimentos efetivos/);
  const b = answer(db, 'Quanto preciso receber por dia para atingir minha meta?'); assert.match(b.text, /média necessária|Sem dias úteis/);
  const txt = dailyReportText(db, T); assert.match(txt, /RG \| RELATÓRIO EXECUTIVO/);
  const bytes = db.sizeBytes(); assert.ok(bytes < 4.5 * 1024 * 1024, 'cabe no localStorage: ' + bytes);
  console.log('demo size bytes', bytes, 'sales', db.all('sales').length, 'payments', db.all('payments').length, 'alerts', alerts.length, 'anomalies', an.length, 'score', hs.score);
});
