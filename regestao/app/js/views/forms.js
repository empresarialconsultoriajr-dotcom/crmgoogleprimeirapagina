// Formulários compartilhados (ação rápida e módulos). Campos mínimos obrigatórios; avançados expansíveis.
import { openForm, toast, modal, closeModal } from '../ui/components.js';
import { esc } from '../ui/dom.js';
import { fmt, parseBRL, fmtInput, applyPct } from '../core/money.js';
import { todayISO, addMonths, timeHM } from '../core/dates.js';
import { PAYMENT_METHODS, EXPENSE_CATEGORIES, CHANNELS, APPT_TYPES, PERSONAL_CATEGORIES, TIME_CATEGORIES } from '../core/schema.js';
import { createSale, receivePayment, remaining, approvalRequired } from '../domain/finance.js';
import { enrollStudent } from '../domain/courses.js';

const opt = (list, label = 'name') => list.map((x) => [x.id, typeof label === 'function' ? label(x) : x[label]]);
const recent = (db, col, field) => [...new Set(db.all(col).slice(-30).map((x) => x[field]).filter(Boolean))].slice(-6);

export function openSaleForm(ctx, preset = {}) {
  const { db } = ctx; const contacts = db.all('contacts'); const procs = db.all('procedures').filter((p) => p.active !== false); const accounts = db.all('financial_accounts'); const emps = db.all('employees'); const units = db.all('units'); const ccs = db.all('cost_centers');
  const fields = [
    { name: 'contactId', label: 'Paciente / identificador', type: 'select', options: opt(contacts), required: true, help: 'Não encontrou? Cadastre em Pacientes.' },
    { name: 'procedureId', label: 'Procedimento', type: 'select', options: opt(procs), required: true },
    { name: 'grossCents', label: 'Valor bruto', type: 'money', required: true, min: 1 },
    { name: 'discountCents', label: 'Desconto', type: 'money' },
    { name: 'contractDate', label: 'Data da contratação', type: 'date', default: todayISO(), required: true },
    { name: 'serviceDate', label: 'Data do serviço', type: 'date', default: todayISO() },
    { name: 'mode', label: 'Forma de pagamento', type: 'chips', options: [['cash', 'À vista'], ['installments', 'Parcelado'], ['mixed', 'Misto']], default: 'cash', span2: true },
    { name: 'method', label: 'Meio (à vista / entrada)', type: 'select', options: PAYMENT_METHODS, default: 'pix', placeholder: false },
    { name: 'accountId', label: 'Conta de destino', type: 'select', options: opt(accounts), default: accounts[0]?.id, placeholder: false },
    { name: 'entryCents', label: 'Valor da entrada (misto)', type: 'money' },
    { name: 'installments', label: 'Nº de parcelas', type: 'number', default: 1, min: 1, max: 24 },
    { name: 'instMethod', label: 'Meio das parcelas', type: 'select', options: PAYMENT_METHODS, default: 'credit', placeholder: false },
    { name: 'firstDue', label: '1º vencimento', type: 'date', default: addMonths(todayISO(), 1) },
    { name: 'feePct', label: 'Taxa do cartão (%)', type: 'number', default: 3.5, step: 0.1 },
    { name: 'professionalId', label: 'Profissional', type: 'select', options: opt(emps), default: emps.find((e) => e.role === 'owner')?.id, advanced: true },
    { name: 'unitId', label: 'Unidade', type: 'select', options: opt(units), default: units[0]?.id, advanced: true },
    { name: 'costCenterId', label: 'Centro de custo', type: 'select', options: opt(ccs), default: ccs[0]?.id, advanced: true },
    { name: 'notes', label: 'Observações', type: 'textarea', advanced: true, span2: true },
  ];
  const { form } = openForm({ title: 'Registrar venda / recebimento', wide: true, fields, values: preset, submitLabel: 'Registrar', intro: 'Uma venda não é necessariamente um recebimento: o sistema separa valor contratado, recebido e a receber.', onSubmit: (v) => {
    const contracted = v.grossCents - (v.discountCents || 0); let plans;
    if (v.mode === 'cash') plans = [{ method: v.method, amountCents: contracted, paidNow: true, accountId: v.accountId, feePct: ['credit', 'debit'].includes(v.method) ? v.feePct : 0 }];
    else if (v.mode === 'installments') plans = [{ method: v.instMethod, amountCents: contracted, installments: v.installments || 1, firstDue: v.firstDue, feePct: v.instMethod === 'credit' ? v.feePct : 0, accountId: v.accountId }];
    else { if (!(v.entryCents > 0) || v.entryCents >= contracted) throw new Error('Informe uma entrada maior que zero e menor que o valor contratado.'); plans = [{ method: v.method, amountCents: v.entryCents, paidNow: true, accountId: v.accountId }, { method: v.instMethod, amountCents: contracted - v.entryCents, installments: v.installments || 1, firstDue: v.firstDue, feePct: v.instMethod === 'credit' ? v.feePct : 0, accountId: v.accountId }]; }
    const proc = db.get('procedures', v.procedureId);
    const sale = createSale(db, { kind: 'procedure', contactId: v.contactId, procedureId: v.procedureId, professionalId: v.professionalId, unitId: v.unitId, costCenterId: v.costCenterId, contractDate: v.contractDate, serviceDate: v.serviceDate || v.contractDate, grossCents: v.grossCents, discountCents: v.discountCents || 0, plans, description: proc?.name, durationMin: proc?.durationMin, notes: v.notes });
    toast(`Venda de ${fmt(sale.contractedCents)} registrada (${sale.status === 'received' ? 'recebida' : 'com parcelas a receber'}).`, 'good');
  } });
  const sync = () => { const mode = form.elements.mode.value; const show = (n, on) => { const f = form.querySelector(`[data-field="${n}"]`); if (f) f.style.display = on ? '' : 'none'; }; show('method', mode !== 'installments'); show('entryCents', mode === 'mixed'); ['installments', 'instMethod', 'firstDue'].forEach((n) => show(n, mode !== 'cash')); show('feePct', true); };
  form.addEventListener('change', (e) => { if (e.target.name === 'procedureId') { const p = db.get('procedures', e.target.value); if (p) { form.elements.grossCents.value = fmtInput(p.priceCents); } } sync(); }); sync();
}
export function openReceiptForm(ctx, preset = {}) {
  const { db } = ctx; const accounts = db.all('financial_accounts');
  const open = db.all('installments').filter((i) => remaining(db, i) > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const label = (i) => { const s = db.get('sales', i.saleId); const who = s?.contactId ? db.get('contacts', s.contactId)?.name : s?.studentId ? db.get('students', s.studentId)?.name : s?.description; return `${who || '—'} · ${i.number}/${i.total} · vence ${i.dueDate.split('-').reverse().join('/')} · saldo ${fmt(remaining(db, i))}`; };
  if (!open.length) { toast('Não há parcelas em aberto para baixar.', 'warn'); return; }
  openForm({ title: 'Baixar recebimento de parcela', fields: [
    { name: 'installmentId', label: 'Parcela', type: 'select', options: open.map((i) => [i.id, label(i)]), required: true, span2: true },
    { name: 'amountCents', label: 'Valor recebido', type: 'money', required: true, min: 1, help: 'Pode ser parcial.' },
    { name: 'date', label: 'Data', type: 'date', default: todayISO(), required: true },
    { name: 'method', label: 'Meio', type: 'select', options: PAYMENT_METHODS, default: 'pix', placeholder: false },
    { name: 'accountId', label: 'Conta', type: 'select', options: opt(accounts), default: accounts[0]?.id, placeholder: false },
    { name: 'feeCents', label: 'Taxa descontada', type: 'money', advanced: true },
    { name: 'note', label: 'Observação', type: 'text', advanced: true, span2: true },
  ], values: preset, submitLabel: 'Baixar', onSubmit: (v) => { receivePayment(db, { installmentIds: [v.installmentId], amountCents: v.amountCents, date: v.date, method: v.method, accountId: v.accountId, feeCents: v.feeCents || 0, note: v.note, idempotencyKey: `ui-${v.installmentId}-${v.amountCents}-${v.date}-${Date.now() >> 12}` }); toast('Recebimento registrado e indicadores atualizados.', 'good'); } });
}
export function openExpenseForm(ctx, preset = {}, existing = null) {
  const { db } = ctx; const sup = db.all('suppliers'); const accounts = db.all('financial_accounts'); const ccs = db.all('cost_centers');
  openForm({ title: existing ? 'Editar despesa' : 'Registrar despesa', fields: [
    { name: 'description', label: 'Descrição', type: 'text', required: true, span2: true, placeholder: 'Ex.: Compra de insumos', list: 'recent-exp' },
    { name: 'amountCents', label: 'Valor', type: 'money', required: true, min: 1 },
    { name: 'category', label: 'Categoria', type: 'select', options: EXPENSE_CATEGORIES, required: true },
    { name: 'dueDate', label: 'Vencimento', type: 'date', default: todayISO(), required: true },
    { name: 'paidNow', label: 'Já foi paga', type: 'checkbox' },
    { name: 'supplierId', label: 'Fornecedor', type: 'select', options: opt(sup), advanced: true },
    { name: 'costCenterId', label: 'Centro de custo', type: 'select', options: opt(ccs), advanced: true },
    { name: 'competence', label: 'Competência', type: 'date', advanced: true, help: 'Mês a que a despesa se refere.' },
    { name: 'accountId', label: 'Conta de origem', type: 'select', options: opt(accounts), default: accounts[0]?.id, advanced: true },
    { name: 'recurrence', label: 'Recorrência', type: 'select', options: [['none', 'Única'], ['monthly', 'Mensal'], ['weekly', 'Semanal'], ['yearly', 'Anual']], default: 'none', advanced: true, placeholder: false },
    { name: 'document', label: 'Documento / NF', type: 'text', advanced: true },
    { name: 'installments', label: 'Parcelas', type: 'number', default: 1, min: 1, advanced: true },
  ], values: existing ? { ...existing, paidNow: existing.status === 'paid' } : preset, submitLabel: existing ? 'Salvar' : 'Registrar', onSubmit: (v) => {
    const base = { description: v.description, amountCents: v.amountCents, category: v.category, dueDate: v.dueDate, supplierId: v.supplierId || null, costCenterId: v.costCenterId || null, competence: v.competence || v.dueDate.slice(0, 7) + '-01', accountId: v.accountId || null, recurrence: v.recurrence || 'none', document: v.document || null };
    if (existing) { db.update('expenses', existing.id, base, { reason: existing.lockedAt ? 'edição autorizada após fechamento' : undefined }); toast('Despesa atualizada.', 'good'); return; }
    const n = Math.max(1, v.installments || 1);
    db.tx(() => { for (let i = 0; i < n; i++) { const amt = n === 1 ? v.amountCents : Math.floor(v.amountCents / n) + (i === n - 1 ? v.amountCents - Math.floor(v.amountCents / n) * n : 0); const rec = { ...base, amountCents: amt, dueDate: addMonths(v.dueDate, i), description: n > 1 ? `${v.description} (${i + 1}/${n})` : v.description, status: 'open', requiresApproval: false }; rec.requiresApproval = approvalRequired(db, rec); if (v.paidNow && i === 0) { if (rec.requiresApproval && !ctx.can('approve', 'finance')) throw new Error('Esta despesa exige aprovação antes do pagamento.'); rec.status = 'paid'; rec.paidDate = v.dueDate; rec.paidCents = amt; rec.approvedBy = rec.requiresApproval ? ctx.user.id : null; } db.insert('expenses', rec); } });
    toast(n > 1 ? `${n} parcelas de despesa registradas.` : 'Despesa registrada.', 'good');
  } });
  const dl = document.createElement('datalist'); dl.id = 'recent-exp'; dl.innerHTML = recent(db, 'expenses', 'description').map((d) => `<option value="${esc(d)}">`).join(''); document.body.appendChild(dl);
}
export function openContactForm(ctx, preset = {}, existing = null) {
  const { db } = ctx; const emps = db.all('employees'); const procs = db.all('procedures');
  openForm({ title: existing ? 'Editar contato' : 'Cadastrar contato', fields: [
    { name: 'name', label: 'Nome', type: 'text', required: true, span2: true },
    { name: 'phone', label: 'Telefone', type: 'text', required: true, placeholder: '(11) 9xxxx-xxxx' },
    { name: 'channel', label: 'Canal de origem', type: 'select', options: CHANNELS, required: true },
    { name: 'interest', label: 'Interesse', type: 'select', options: procs.map((p) => p.name), advanced: !!existing },
    { name: 'city', label: 'Cidade', type: 'text', advanced: true },
    { name: 'ownerId', label: 'Responsável', type: 'select', options: opt(emps), default: emps.find((e) => e.role === 'reception')?.id, advanced: true },
    { name: 'consentContact', label: 'Autorizou contato administrativo (WhatsApp/telefone)', type: 'checkbox', default: true, span2: true },
    { name: 'notes', label: 'Observações administrativas (sem dados clínicos)', type: 'textarea', advanced: true, span2: true },
  ], values: existing || preset, onSubmit: (v) => { if (existing) { db.update('contacts', existing.id, { name: v.name, phone: v.phone, channel: v.channel, city: v.city, consentContact: v.consentContact, notes: v.notes }); toast('Contato atualizado.', 'good'); return; } db.tx(() => { const c = db.insert('contacts', { name: v.name, phone: v.phone, channel: v.channel, city: v.city, consentContact: v.consentContact, notes: v.notes, kind: 'patient' }); const l = db.insert('leads', { contactId: c.id, stage: 'new', channel: v.channel, enteredAt: todayISO(), lastInteraction: todayISO(), ownerId: v.ownerId || null, interest: v.interest || '', estimatedCents: procs.find((p) => p.name === v.interest)?.priceCents || null, nextAction: 'Primeiro contato', nextActionDate: todayISO() }); db.insert('lead_stage_history', { leadId: l.id, from: null, to: 'new', at: todayISO() }); }); toast('Contato cadastrado e incluído no funil.', 'good'); } });
}
export function openAppointmentForm(ctx, preset = {}, existing = null) {
  const { db } = ctx; const contacts = db.all('contacts'); const procs = db.all('procedures'); const emps = db.all('employees'); const units = db.all('units');
  openForm({ title: existing ? 'Editar compromisso' : 'Agendar', fields: [
    { name: 'type', label: 'Tipo', type: 'select', options: APPT_TYPES, default: 'consultation', required: true, placeholder: false },
    { name: 'contactId', label: 'Paciente', type: 'select', options: opt(contacts) },
    { name: 'procedureId', label: 'Procedimento', type: 'select', options: opt(procs) },
    { name: 'title', label: 'Título (para compromissos sem paciente)', type: 'text' },
    { name: 'date', label: 'Data', type: 'date', default: todayISO(), required: true },
    { name: 'start', label: 'Início', type: 'time', default: '09:00', required: true },
    { name: 'durationMin', label: 'Duração (min)', type: 'number', default: 60, min: 10, required: true },
    { name: 'professionalId', label: 'Responsável', type: 'select', options: opt(emps), default: emps.find((e) => e.role === 'owner')?.id },
    { name: 'unitId', label: 'Unidade', type: 'select', options: opt(units), default: units[0]?.id, advanced: true },
    { name: 'location', label: 'Local', type: 'text', advanced: true },
    { name: 'estimatedCents', label: 'Valor previsto', type: 'money', advanced: true },
    { name: 'notes', label: 'Observações', type: 'textarea', advanced: true, span2: true },
  ], values: existing || preset, onSubmit: (v) => {
    const conflict = db.all('appointments').find((a) => a.id !== existing?.id && a.date === v.date && !['cancelled', 'noshow', 'rescheduled'].includes(a.status) && a.professionalId === v.professionalId && overlaps(a.start, a.durationMin, v.start, v.durationMin));
    if (conflict && !v._force) { return new Promise((res) => { modal({ title: 'Conflito de horário', body: `<p>Já existe "${esc(conflict.title)}" às ${esc(conflict.start)} (${conflict.durationMin} min) para o mesmo responsável.</p>`, footer: `<button class="btn" id="cf-cancel">Escolher outro horário</button><button class="btn primary" id="cf-ok">Agendar mesmo assim</button>` }); document.getElementById('cf-cancel').onclick = () => { closeModal(); res(false); }; document.getElementById('cf-ok').onclick = () => { save({ ...v }); closeModal(); res(true); }; }); }
    save(v); return true;
    function save(v2) { const c = db.get('contacts', v2.contactId); const p = db.get('procedures', v2.procedureId); const title = v2.title || (c && p ? `${p.name} — ${c.name}` : c ? `Consulta — ${c.name}` : p ? p.name : 'Compromisso'); const rec = { type: v2.type, contactId: v2.contactId || null, procedureId: v2.procedureId || null, title, date: v2.date, start: v2.start, durationMin: v2.durationMin, professionalId: v2.professionalId || null, unitId: v2.unitId || null, location: v2.location || '', estimatedCents: v2.estimatedCents ?? p?.priceCents ?? null, notes: v2.notes || '', personal: ['family', 'rest', 'personal'].includes(v2.type) }; if (existing) { db.tx(() => { db.update('appointments', existing.id, { ...rec, status: existing.date !== v2.date || existing.start !== v2.start ? 'scheduled' : existing.status }); if (existing.date !== v2.date || existing.start !== v2.start) db.insert('appointment_history', { appointmentId: existing.id, at: new Date().toISOString(), event: `Remarcado de ${existing.date.split('-').reverse().join('/')} ${existing.start} para ${v2.date.split('-').reverse().join('/')} ${v2.start}`, by: ctx.user.id }); }); toast('Compromisso atualizado.', 'good'); } else { db.tx(() => { const a = db.insert('appointments', { ...rec, status: 'scheduled', confirmed: false }); db.insert('appointment_history', { appointmentId: a.id, at: new Date().toISOString(), event: 'Agendado', by: ctx.user.id }); if (rec.contactId) { const lead = db.all('leads').find((l) => l.contactId === rec.contactId && !['won', 'closed'].includes(l.stage)); if (lead && ['new', 'waiting', 'contacted'].includes(lead.stage)) { db.update('leads', lead.id, { stage: 'scheduled', lastInteraction: todayISO() }); db.insert('lead_stage_history', { leadId: lead.id, from: lead.stage, to: 'scheduled', at: todayISO() }); } } }); toast('Agendado.', 'good'); } }
  } });
}
function overlaps(s1, d1, s2, d2) { const m = (t) => { const [hh, mm] = t.split(':').map(Number); return hh * 60 + mm; }; const a = m(s1), b = a + (d1 || 0), c = m(s2), d = c + (d2 || 0); return a < d && c < b; }
export function openTaskForm(ctx, preset = {}, existing = null) {
  const { db } = ctx; const emps = db.all('employees');
  openForm({ title: existing ? 'Editar tarefa' : 'Criar tarefa', fields: [
    { name: 'title', label: 'Título', type: 'text', required: true, span2: true },
    { name: 'assigneeId', label: 'Responsável', type: 'select', options: opt(emps), required: true },
    { name: 'dueDate', label: 'Prazo', type: 'date', default: todayISO(), required: true },
    { name: 'priority', label: 'Prioridade', type: 'select', options: [['high', 'Alta'], ['medium', 'Média'], ['low', 'Baixa']], default: 'medium', placeholder: false },
    { name: 'category', label: 'Categoria', type: 'select', options: ['Financeiro', 'Agenda', 'Comercial', 'Cursos', 'Marketing', 'Administrativo', 'Operação', 'Estoque', 'Pessoal'] },
    { name: 'description', label: 'Descrição', type: 'textarea', span2: true, advanced: true },
    { name: 'recurrence', label: 'Recorrência', type: 'select', options: [['none', 'Única'], ['daily', 'Diária'], ['weekly', 'Semanal'], ['monthly', 'Mensal']], default: 'none', placeholder: false, advanced: true },
    { name: 'checklistText', label: 'Checklist (um item por linha)', type: 'textarea', advanced: true, span2: true },
    { name: 'requiresApproval', label: 'Exige aprovação da proprietária ao concluir', type: 'checkbox', advanced: true, span2: true },
  ], values: existing ? { ...existing, checklistText: (existing.checklist || []).map((c) => c.text).join('\n') } : preset, onSubmit: (v) => { const checklist = (v.checklistText || '').split('\n').map((t) => t.trim()).filter(Boolean).map((text) => ({ text, done: existing?.checklist?.find((c) => c.text === text)?.done || false })); const rec = { title: v.title, assigneeId: v.assigneeId, dueDate: v.dueDate, priority: v.priority, category: v.category || '', description: v.description || '', recurrence: v.recurrence || 'none', checklist, requiresApproval: !!v.requiresApproval }; if (existing) { db.update('tasks', existing.id, rec); toast('Tarefa atualizada.', 'good'); } else { db.insert('tasks', { ...rec, status: 'todo', comments: [], evidence: [] , ...(preset.alertId ? { alertId: preset.alertId, source: 'decision' } : {}) }); if (preset.alertId) { const a = db.get('alerts', preset.alertId); db.update('alerts', preset.alertId, { status: 'in_task', assigneeId: v.assigneeId, dueDate: v.dueDate, history: [...(a.history || []), { at: new Date().toISOString(), event: `Transformado em tarefa para ${db.get('employees', v.assigneeId)?.name || '—'}` }] }, { action: 'recalc' }); } toast('Tarefa criada.', 'good'); } } });
}
export function openStudentForm(ctx, preset = {}, existing = null) {
  const { db } = ctx;
  openForm({ title: existing ? 'Editar aluno' : 'Cadastrar aluno', fields: [
    { name: 'name', label: 'Nome', type: 'text', required: true, span2: true },
    { name: 'phone', label: 'Telefone', type: 'text', required: true },
    { name: 'email', label: 'E-mail', type: 'email' },
    { name: 'profession', label: 'Profissão', type: 'select', options: ['Dermatologista', 'Cirurgião plástico', 'Biomédico', 'Dentista', 'Enfermeiro', 'Farmacêutico', 'Outro'] },
    { name: 'city', label: 'Cidade', type: 'text' },
    { name: 'channel', label: 'Origem', type: 'select', options: CHANNELS, advanced: true },
    { name: 'notes', label: 'Observações', type: 'textarea', advanced: true, span2: true },
  ], values: existing || preset, onSubmit: (v) => { if (existing) db.update('students', existing.id, v); else db.insert('students', v); toast(existing ? 'Aluno atualizado.' : 'Aluno cadastrado.', 'good'); } });
}
export function openEnrollmentForm(ctx, preset = {}) {
  const { db } = ctx; const classes = db.all('course_classes').filter((c) => c.status !== 'cancelled' && c.status !== 'done'); const students = db.all('students'); const accounts = db.all('financial_accounts');
  if (!students.length) { toast('Cadastre um aluno antes de matricular.', 'warn'); return; }
  const { form } = openForm({ title: 'Matricular aluno', fields: [
    { name: 'classId', label: 'Turma', type: 'select', options: classes.map((c) => [c.id, `${c.name} (${c.startDate.split('-').reverse().join('/')})`]), required: true, span2: true },
    { name: 'studentId', label: 'Aluno', type: 'select', options: opt(students), required: true, span2: true },
    { name: 'contractedCents', label: 'Valor contratado', type: 'money', required: true, min: 1 },
    { name: 'date', label: 'Data da matrícula', type: 'date', default: todayISO(), required: true },
    { name: 'mode', label: 'Pagamento', type: 'chips', options: [['cash', 'À vista'], ['installments', 'Parcelado']], default: 'cash', span2: true },
    { name: 'method', label: 'Meio', type: 'select', options: PAYMENT_METHODS, default: 'pix', placeholder: false },
    { name: 'installments', label: 'Parcelas', type: 'number', default: 3, min: 1 },
    { name: 'firstDue', label: '1º vencimento', type: 'date', default: addMonths(todayISO(), 1) },
    { name: 'accountId', label: 'Conta', type: 'select', options: opt(accounts), default: accounts.find((a) => /educ|curso/i.test(a.name))?.id || accounts[0]?.id, placeholder: false, advanced: true },
  ], values: preset, submitLabel: 'Matricular', onSubmit: (v) => { const { cls } = enrollStudent(db, { classId: v.classId, studentId: v.studentId }); const plans = v.mode === 'cash' ? [{ method: v.method, amountCents: v.contractedCents, paidNow: true, accountId: v.accountId }] : [{ method: v.method === 'pix' ? 'credit' : v.method, amountCents: v.contractedCents, installments: v.installments || 1, firstDue: v.firstDue, feePct: 3.9, accountId: v.accountId }]; db.tx(() => { const sale = createSale(db, { kind: 'course', studentId: v.studentId, classId: v.classId, costCenterId: db.all('cost_centers').find((c) => /curso/i.test(c.name))?.id || null, contractDate: v.date, serviceDate: cls.startDate, grossCents: v.contractedCents, discountCents: 0, plans, description: `Matrícula — ${cls.name}` }); db.insert('enrollments', { classId: v.classId, studentId: v.studentId, saleId: sale.id, date: v.date, status: 'active' }); }); toast('Matrícula registrada com o plano de pagamento.', 'good'); } });
  form.addEventListener('change', (e) => { if (e.target.name === 'classId') { const c = db.get('course_classes', e.target.value); if (c) form.elements.contractedCents.value = fmtInput(c.priceCents); } });
}
export function openTimeEntryForm(ctx, preset = {}) {
  const { db } = ctx;
  openForm({ title: 'Registrar atividade (tempo)', fields: [
    { name: 'category', label: 'Categoria', type: 'chips', options: TIME_CATEGORIES, default: 'Atendimento', span2: true, required: true },
    { name: 'date', label: 'Data', type: 'date', default: todayISO(), required: true },
    { name: 'minutes', label: 'Minutos', type: 'number', default: 60, min: 1, required: true },
    { name: 'note', label: 'Nota', type: 'text', span2: true },
  ], values: preset, submitLabel: 'Registrar', onSubmit: (v) => { db.insert('time_entries', v); toast('Atividade registrada.', 'good'); } });
}
export function openPersonalExpenseForm(ctx, preset = {}, existing = null) {
  const { db } = ctx; const accounts = db.all('personal_accounts'); const cards = db.all('personal_cards');
  openForm({ title: existing ? 'Editar lançamento pessoal' : 'Registrar despesa pessoal', fields: [
    { name: 'kind', label: 'Tipo', type: 'chips', options: [['expense', 'Despesa'], ['income', 'Receita'], ['card', 'Compra no cartão']], default: 'expense', span2: true },
    { name: 'description', label: 'Descrição', type: 'text', required: true, span2: true },
    { name: 'amountCents', label: 'Valor', type: 'money', required: true, min: 1 },
    { name: 'category', label: 'Categoria', type: 'select', options: [...PERSONAL_CATEGORIES, 'Pró-labore', 'Distribuição de lucros', 'Outras receitas'], required: true },
    { name: 'date', label: 'Data', type: 'date', default: todayISO(), required: true },
    { name: 'accountId', label: 'Conta', type: 'select', options: opt(accounts), default: accounts[0]?.id },
    { name: 'cardId', label: 'Cartão (para compras)', type: 'select', options: opt(cards) },
    { name: 'installments', label: 'Parcelas (cartão)', type: 'number', default: 1, min: 1 },
    { name: 'recurring', label: 'Recorrente', type: 'checkbox', advanced: true, span2: true },
  ], values: existing || preset, onSubmit: (v) => { if (v.kind === 'card') { if (!v.cardId) throw new Error('Selecione o cartão.'); db.insert('personal_card_purchases', { cardId: v.cardId, category: v.category, description: v.description, amountCents: v.amountCents, installments: v.installments || 1, date: v.date }); } else if (existing) db.update('personal_transactions', existing.id, { kind: v.kind, description: v.description, amountCents: v.amountCents, category: v.category, date: v.date, accountId: v.accountId, recurring: !!v.recurring }); else db.insert('personal_transactions', { kind: v.kind, description: v.description, amountCents: v.amountCents, category: v.category, date: v.date, accountId: v.accountId, recurring: !!v.recurring }); toast('Lançamento pessoal registrado.', 'good'); } });
}
