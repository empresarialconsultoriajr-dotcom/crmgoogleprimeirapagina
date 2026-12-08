import { modal, closeModal } from '../ui/components.js';
import { icon } from '../ui/dom.js';
import * as F from './forms.js';
export function quickAction(ctx) {
  const items = [
    ['Registrar recebimento', 'money', 'finance', 'create', () => F.openReceiptForm(ctx)],
    ['Registrar venda', 'graph', 'finance', 'create', () => F.openSaleForm(ctx)],
    ['Registrar despesa', 'wallet', 'finance', 'create', () => F.openExpenseForm(ctx)],
    ['Cadastrar contato', 'users', 'crm', 'create', () => F.openContactForm(ctx)],
    ['Agendar paciente', 'cal', 'agenda', 'create', () => F.openAppointmentForm(ctx)],
    ['Criar tarefa', 'task', 'team', 'create', () => F.openTaskForm(ctx)],
    ['Cadastrar aluno', 'grad', 'education', 'create', () => F.openStudentForm(ctx)],
    ['Registrar atividade', 'clock', 'time', 'create', () => F.openTimeEntryForm(ctx)],
    ['Despesa pessoal', 'heart', 'private', 'create', () => F.openPersonalExpenseForm(ctx)],
  ].filter(([, , g, a]) => ctx.can(a, g));
  const m = modal({ title: 'Lançamento rápido', body: `<p class="muted small">Campos mínimos obrigatórios; detalhes avançados ficam recolhidos. Indicadores atualizam após salvar.</p><div class="quick-grid">${items.map((it, i) => `<button type="button" data-q="${i}"><span class="ic">${icon(it[1]).__raw}</span>${it[0]}</button>`).join('')}</div>`, footer: '<button class="btn" data-close>Fechar</button>' });
  m.addEventListener('click', (e) => { const b = e.target.closest('[data-q]'); if (!b) return; closeModal(); items[Number(b.dataset.q)][4](); });
}
