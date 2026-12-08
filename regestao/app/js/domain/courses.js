// RG Education: turmas, matrículas, ponto de equilíbrio e simulador de crescimento educacional.
import { sum, pct } from '../core/money.js';
import { remaining } from './finance.js';

export function classSummary(db, cls) {
  const enrolls = db.all('enrollments').filter((e) => e.classId === cls.id && e.status !== 'cancelled');
  const sales = db.all('sales').filter((s) => s.classId === cls.id && s.status !== 'cancelled');
  const contracted = sum(sales, (s) => s.contractedCents);
  const insts = db.all('installments').filter((i) => sales.some((s) => s.id === i.saleId) && !['cancelled', 'renegotiated'].includes(i.status));
  const received = sum(insts, (i) => i.amountCents - remaining(db, i));
  const costs = db.all('course_costs').filter((c) => c.classId === cls.id);
  const fixed = sum(costs.filter((c) => c.kind !== 'variable'), (c) => c.amountCents) + (cls.fixedCostsCents || 0);
  const variable = (cls.variableCostPerStudentCents || 0) * enrolls.length + sum(costs.filter((c) => c.kind === 'variable'), (c) => c.amountCents);
  const totalCosts = fixed + variable;
  const result = contracted - totalCosts;
  const unitContribution = (cls.priceCents || 0) - (cls.variableCostPerStudentCents || 0);
  const breakeven = unitContribution > 0 ? Math.ceil(fixed / unitContribution) : null;
  const partnerPct = cls.partnerSharePct || 0;
  const partnerShare = Math.round(result > 0 ? result * partnerPct / 100 : 0);
  return { cls, enrolled: enrolls.length, capacity: cls.capacity || 0, available: Math.max(0, (cls.capacity || 0) - enrolls.length), occupancyPct: pct(enrolls.length, cls.capacity), contracted, received, pending: contracted - received, fixed, variable, totalCosts, result, breakeven, breakevenReached: breakeven != null && enrolls.length >= breakeven, partnerShare, ownerShare: result - partnerShare, goalCents: cls.goalCents || 0, goalPct: pct(result, cls.goalCents), enrolls, sales };
}
export function enrollStudent(db, { classId, studentId, contractedCents, plans, date }) {
  const cls = db.get('course_classes', classId); if (!cls) throw new Error('Turma não encontrada.');
  const count = db.all('enrollments').filter((e) => e.classId === classId && e.status !== 'cancelled').length;
  if (cls.capacity && count >= cls.capacity) throw new Error('Turma lotada: capacidade atingida. Utilize a lista de espera ou abra nova turma.');
  if (db.all('enrollments').some((e) => e.classId === classId && e.studentId === studentId && e.status !== 'cancelled')) throw new Error('Aluno já matriculado nesta turma.');
  return { cls, count };
}
// Simulador — considera estrutura real de participação; identifica inviabilidade matemática.
export function simulateEducation(p) {
  const students = p.coursesPerMonth * p.studentsPerClass * (p.occupancyPct / 100);
  const gross = students * p.priceCents;
  const fees = gross * (p.feesPct / 100);
  const net = gross - fees + (p.extraRevenueCents || 0);
  const costs = students * p.costPerStudentCents + p.coursesPerMonth * p.costPerClassCents + p.adminCostsCents;
  const margin = net - costs;
  const individual = margin * (p.sharePct / 100);
  const annual = individual * 12;
  const goal = p.goalCents;
  // preço mínimo: margem necessária para a meta individual dado share e custos
  const needMargin = p.sharePct > 0 ? goal / (p.sharePct / 100) : null;
  const perStudentFactor = (1 - p.feesPct / 100);
  const minPrice = needMargin != null && students > 0 && perStudentFactor > 0 ? (needMargin + costs - (p.extraRevenueCents || 0)) / (students * perStudentFactor) : null;
  const breakevenStudents = (p.priceCents * perStudentFactor - p.costPerStudentCents) > 0 ? Math.ceil((p.coursesPerMonth * p.costPerClassCents + p.adminCostsCents) / (p.priceCents * perStudentFactor - p.costPerStudentCents)) : null;
  const infeasible = [];
  if (p.sharePct <= 0) infeasible.push('Com participação de 0%, nenhum resultado individual é possível.');
  if (students <= 0) infeasible.push('Sem alunos esperados (cursos, alunos por turma ou ocupação zerados).');
  if (perStudentFactor <= 0) infeasible.push('Taxas percentuais iguais ou superiores a 100% tornam a receita líquida nula.');
  if ((p.priceCents * perStudentFactor - p.costPerStudentCents) <= 0 && students > 0) infeasible.push('O custo por aluno supera o preço líquido por aluno: cada matrícula adicional reduz o resultado.');
  return { students: Math.round(students * 100) / 100, gross: Math.round(gross), fees: Math.round(fees), net: Math.round(net), costs: Math.round(costs), margin: Math.round(margin), marginPct: pct(margin, net), individual: Math.round(individual), annual: Math.round(annual), goalPct: pct(individual, goal), minPrice: minPrice != null ? Math.round(minPrice) : null, breakevenStudents, perStudentNeeded: students > 0 ? Math.round(goal / students) : null, infeasible };
}
export const DEFAULT_EDU_SCENARIO = { coursesPerMonth: 2, studentsPerClass: 6, priceCents: 1500000, occupancyPct: 100, costPerStudentCents: 120000, costPerClassCents: 800000, adminCostsCents: 500000, feesPct: 8, extraRevenueCents: 0, sharePct: 50, goalCents: 10000000 };
