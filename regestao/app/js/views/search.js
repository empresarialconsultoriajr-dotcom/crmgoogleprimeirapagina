// Busca universal: respeita permissões (coleções não autorizadas não entram nem como contagem).
import { esc } from '../ui/dom.js';
import { fmt } from '../core/money.js';
import { fmtDate } from '../core/dates.js';
export function universalSearch(ctx) {
  const { db } = ctx;
  const sources = [
    ['contacts', 'Paciente', (r) => r.name, (r) => r.phone, '#pacientes'], ['students', 'Aluno', (r) => r.name, (r) => r.profession, '#alunos'],
    ['sales', 'Venda', (r) => r.description || 'Venda', (r) => fmt(r.contractedCents) + ' · ' + fmtDate(r.contractDate), '#financeiro'],
    ['payments', 'Recebimento', (r) => fmt(r.amountCents), (r) => r.method + ' · ' + fmtDate(r.date), '#financeiro'],
    ['expenses', 'Despesa', (r) => r.description, (r) => fmt(r.amountCents) + ' · vence ' + fmtDate(r.dueDate), '#despesas'],
    ['course_classes', 'Turma', (r) => r.name, (r) => fmtDate(r.startDate), '#cursos'], ['tasks', 'Tarefa', (r) => r.title, (r) => r.status, '#tarefas'],
    ['projects', 'Projeto', (r) => r.name, (r) => r.status, '#projetos'], ['procedures', 'Procedimento', (r) => r.name, (r) => fmt(r.priceCents), '#procedimentos'],
    ['appointments', 'Compromisso', (r) => r.title, (r) => fmtDate(r.date) + ' ' + r.start, '#agenda'], ['suppliers', 'Fornecedor', (r) => r.name, (r) => r.category, '#fornecedores'],
    ['content_items', 'Conteúdo', (r) => r.title, (r) => r.channel, '#marketing'], ['personal_transactions', 'Lançamento pessoal', (r) => r.description, (r) => fmt(r.amountCents), '#pessoal'], ['assets', 'Ativo', (r) => r.name, (r) => fmt(r.valueCents), '#patrimonio'],
  ].filter(([col]) => db.canRead(col));
  const pop = document.createElement('div'); pop.className = 'search-pop'; pop.innerHTML = `<div class="search-box" role="dialog" aria-label="Busca universal"><input type="search" placeholder="Buscar pacientes, recebimentos, despesas, cursos, tarefas…" aria-label="Buscar" autocomplete="off"><div class="search-res" id="sres"><div class="small faint" style="padding:12px 18px">Digite ao menos 2 caracteres. Atalho: Ctrl+K. Resultados limitados ao seu perfil de acesso.</div></div></div>`;
  document.body.appendChild(pop); const input = pop.querySelector('input'); input.focus();
  const close = () => pop.remove();
  pop.addEventListener('click', (e) => { if (e.target === pop) close(); const a = e.target.closest('a'); if (a) { close(); } });
  let sel = 0;
  const run = () => { const q = input.value.trim().toLowerCase(); const res = pop.querySelector('#sres'); if (q.length < 2) { res.innerHTML = ''; return; } const out = []; for (const [col, kind, t, s, link] of sources) { for (const r of db.all(col)) { const txt = `${t(r)} ${s(r) || ''}`.toLowerCase(); if (txt.includes(q)) out.push({ kind, title: t(r), sub: s(r), link: `${link}?id=${r.id}` }); if (out.length > 40) break; } } sel = 0; res.innerHTML = out.length ? out.slice(0, 40).map((o, i) => `<a href="${o.link}" class="${i === 0 ? 'sel' : ''}"><span><span class="k">${esc(o.kind)}</span> · ${esc(o.title)}</span><span class="k">${esc(o.sub || '')}</span></a>`).join('') : '<div class="small faint" style="padding:12px 18px">Nenhum resultado para o seu perfil.</div>'; };
  input.addEventListener('input', run);
  input.addEventListener('keydown', (e) => { const as = [...pop.querySelectorAll('.search-res a')]; if (e.key === 'Escape') close(); if (e.key === 'ArrowDown') { sel = Math.min(as.length - 1, sel + 1); as.forEach((a, i) => a.classList.toggle('sel', i === sel)); e.preventDefault(); } if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); as.forEach((a, i) => a.classList.toggle('sel', i === sel)); e.preventDefault(); } if (e.key === 'Enter' && as[sel]) { location.hash = as[sel].getAttribute('href'); close(); } });
}
