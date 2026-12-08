import { h, raw, esc, icon, $, $$ } from './dom.js';
import { fmt, fmtInput, parseBRL, fmtPct } from '../core/money.js';
import { fmtDate } from '../core/dates.js';

// ---------- toast ----------
let toastWrap;
export function toast(msg, kind = '') { if (!toastWrap) { toastWrap = document.createElement('div'); toastWrap.className = 'toast-wrap'; toastWrap.setAttribute('role', 'status'); document.body.appendChild(toastWrap); } const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg; toastWrap.appendChild(t); setTimeout(() => t.remove(), 4200); }

// ---------- modal ----------
export function modal({ title, body, footer = '', wide = false, onClose } = {}) {
  closeModal();
  const back = document.createElement('div'); back.className = 'modal-backdrop'; back.id = 'modal';
  back.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-head"><h3 id="modal-title">${esc(title)}</h3><button class="btn ghost icon" data-close aria-label="Fechar">${icon('x').__raw}</button></div><div class="modal-body stack">${body}</div>${footer ? `<div class="modal-foot">${footer}</div>` : ''}</div>`;
  back.addEventListener('click', (e) => { if (e.target === back || e.target.closest('[data-close]')) { closeModal(); onClose && onClose(); } });
  document.body.appendChild(back); document.body.style.overflow = 'hidden';
  const first = back.querySelector('input,select,textarea,button:not([data-close])'); first && setTimeout(() => first.focus(), 30);
  const esc_ = (e) => { if (e.key === 'Escape') { closeModal(); document.removeEventListener('keydown', esc_); } }; document.addEventListener('keydown', esc_);
  return back;
}
export function closeModal() { const m = document.getElementById('modal'); if (m) m.remove(); document.body.style.overflow = ''; }
export function confirmDialog({ title = 'Confirmar', text, okLabel = 'Confirmar', danger = false, requireReason = false }) {
  return new Promise((resolve) => {
    const m = modal({ title, body: `<p class="muted">${esc(text)}</p>${requireReason ? `<div class="field"><label for="confirm-reason">Justificativa <span class="req">*</span></label><input id="confirm-reason" class="input" placeholder="Descreva o motivo"></div>` : ''}`, footer: `<button class="btn" data-close>Cancelar</button><button class="btn ${danger ? 'danger' : 'primary'}" id="confirm-ok">${esc(okLabel)}</button>`, onClose: () => resolve(null) });
    m.querySelector('#confirm-ok').addEventListener('click', () => { const reason = requireReason ? m.querySelector('#confirm-reason').value.trim() : true; if (requireReason && !reason) { m.querySelector('#confirm-reason').classList.add('invalid'); return; } closeModal(); resolve(reason); });
  });
}

// ---------- formulários ----------
export function fieldHTML(f, v) {
  const id = 'f-' + f.name; const req = f.required ? '<span class="req">*</span>' : '';
  const label = `<label for="${id}">${esc(f.label)} ${req}</label>`; const help = f.help ? `<div class="help">${esc(f.help)}</div>` : '';
  let input = '';
  const val = v ?? f.default ?? '';
  switch (f.type) {
    case 'select': input = `<select id="${id}" name="${f.name}" class="input" ${f.required ? 'required' : ''}>${f.placeholder !== false ? `<option value="">${esc(f.placeholder || 'Selecione')}</option>` : ''}${(f.options || []).map((o) => { const [k, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(k)}" ${String(val) === String(k) ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`; break;
    case 'textarea': input = `<textarea id="${id}" name="${f.name}" class="input" rows="${f.rows || 3}" placeholder="${esc(f.placeholder || '')}">${esc(val)}</textarea>`; break;
    case 'money': input = `<input id="${id}" name="${f.name}" class="input num" inputmode="decimal" placeholder="0,00" value="${val === '' ? '' : esc(fmtInput(val))}" ${f.required ? 'required' : ''}>`; break;
    case 'checkbox': return `<label class="check ${f.span2 ? 'span2' : ''}"><input type="checkbox" id="${id}" name="${f.name}" ${val ? 'checked' : ''}> ${esc(f.label)}</label>`;
    case 'number': input = `<input id="${id}" name="${f.name}" class="input num" type="number" step="${f.step || 'any'}" min="${f.min ?? ''}" max="${f.max ?? ''}" value="${esc(val)}" ${f.required ? 'required' : ''}>`; break;
    case 'date': input = `<input id="${id}" name="${f.name}" class="input" type="date" value="${esc(val)}" ${f.required ? 'required' : ''}>`; break;
    case 'time': input = `<input id="${id}" name="${f.name}" class="input" type="time" value="${esc(val)}" ${f.required ? 'required' : ''}>`; break;
    case 'password': input = `<input id="${id}" name="${f.name}" class="input" type="password" autocomplete="${f.autocomplete || 'new-password'}" value="" ${f.required ? 'required' : ''}>`; break;
    case 'email': input = `<input id="${id}" name="${f.name}" class="input" type="email" autocomplete="email" value="${esc(val)}" ${f.required ? 'required' : ''}>`; break;
    case 'chips': input = `<div class="row" data-chips="${f.name}">${(f.options || []).map((o) => { const [k, l] = Array.isArray(o) ? o : [o, o]; return `<button type="button" class="chip btn-chip ${String(val) === String(k) ? 'on' : ''}" data-chip="${esc(k)}">${esc(l)}</button>`; }).join('')}<input type="hidden" name="${f.name}" value="${esc(val)}"></div>`; break;
    default: input = `<input id="${id}" name="${f.name}" class="input" type="text" placeholder="${esc(f.placeholder || '')}" value="${esc(val)}" ${f.required ? 'required' : ''} ${f.list ? `list="${f.list}"` : ''}>`;
  }
  return `<div class="field ${f.span2 ? 'span2' : ''}" data-field="${f.name}">${label}${input}${help}<div class="err" aria-live="polite"></div></div>`;
}
export function readForm(form, fields) {
  const out = {}; const errors = {};
  for (const f of fields) {
    const el = form.elements[f.name]; if (!el) continue;
    let v;
    if (f.type === 'checkbox') v = el.checked; else if (f.type === 'money') { const raw_ = el.value.trim(); v = raw_ === '' ? null : parseBRL(raw_); if (raw_ !== '' && Number.isNaN(v)) errors[f.name] = 'Valor inválido'; } else if (f.type === 'number') v = el.value === '' ? null : Number(el.value); else v = el.value.trim();
    if (f.required && (v === '' || v == null || (f.type === 'money' && v === null))) errors[f.name] = 'Campo obrigatório';
    if (f.type === 'money' && v != null && f.min != null && v < f.min) errors[f.name] = 'Valor abaixo do mínimo';
    if (f.validate && !errors[f.name]) { const e = f.validate(v, out); if (e) errors[f.name] = e; }
    out[f.name] = v;
  }
  $$('.field', form).forEach((d) => { const n = d.dataset.field; const err = d.querySelector('.err'); const inp = d.querySelector('.input'); if (errors[n]) { err.textContent = errors[n]; inp && inp.classList.add('invalid'); } else { err.textContent = ''; inp && inp.classList.remove('invalid'); } });
  return { values: out, errors, ok: Object.keys(errors).length === 0 };
}
export function openForm({ title, fields, values = {}, submitLabel = 'Salvar', onSubmit, extraFooter = '', wide = false, intro = '' }) {
  const basic = fields.filter((f) => !f.advanced), adv = fields.filter((f) => f.advanced);
  const body = `${intro ? `<p class="muted small">${intro}</p>` : ''}<form id="gen-form" novalidate><div class="form-grid">${basic.map((f) => fieldHTML(f, values[f.name])).join('')}</div>${adv.length ? `<details class="adv"><summary>Campos avançados</summary><div class="form-grid" style="margin-top:8px">${adv.map((f) => fieldHTML(f, values[f.name])).join('')}</div></details>` : ''}</form>`;
  const m = modal({ title, body, wide, footer: `${extraFooter}<button class="btn" data-close>Cancelar</button><button class="btn primary" type="submit" form="gen-form">${esc(submitLabel)}</button>` });
  const form = m.querySelector('#gen-form');
  form.addEventListener('click', (e) => { const c = e.target.closest('[data-chip]'); if (c) { const wrap = c.parentElement; wrap.querySelectorAll('.chip').forEach((x) => x.classList.remove('on')); c.classList.add('on'); wrap.querySelector('input[type=hidden]').value = c.dataset.chip; wrap.dispatchEvent(new Event('change', { bubbles: true })); } });
  form.addEventListener('submit', async (e) => { e.preventDefault(); const { values: v, ok } = readForm(form, fields); if (!ok) { toast('Revise os campos destacados.', 'warn'); return; } try { const r = await onSubmit(v, form); if (r !== false) closeModal(); } catch (err) { toast(err.message || String(err), 'bad'); console.error(err); } });
  return { modal: m, form };
}

// ---------- blocos de interface ----------
export function kpi({ label, value, sub = '', delta = null, deltaGood = null, hero = false, act = '', arg = '', tip = '' }) {
  const d = delta == null ? '' : `<div class="kpi-delta ${deltaGood == null ? 'muted' : deltaGood ? 'good' : 'bad'}">${esc(delta)}</div>`;
  return `<div class="card kpi ${hero ? 'hero' : ''}" ${act ? `data-act="${esc(act)}" data-arg="${esc(arg)}" role="button" tabindex="0"` : ''} ${tip ? `title="${esc(tip)}"` : ''}><div class="kpi-label">${esc(label)}</div><div class="kpi-value num">${esc(value)}</div>${sub ? `<div class="kpi-sub">${sub && sub.__raw ? sub.__raw : esc(sub)}</div>` : ""}${d}</div>`;
}
export function card(title, body, { actions = '', cls = '', sub = '' } = {}) { return `<section class="card ${cls}">${title ? `<div class="card-head"><div><h3>${esc(title)}</h3>${sub ? `<div class="small muted">${esc(sub)}</div>` : ''}</div>${actions ? `<div class="actions">${actions}</div>` : ''}</div>` : ''}${body}</section>`; }
export function empty(title, text = '', action = '') { return `<div class="empty"><div class="big">${esc(title)}</div><div class="small">${esc(text)}</div>${action ? `<div style="margin-top:12px">${action}</div>` : ''}</div>`; }
export function chip(text, kind = '') { return `<span class="chip ${kind}">${esc(text)}</span>`; }
export function progress(p, kind = '') { const v = Math.max(0, Math.min(100, p || 0)); return `<div class="progress ${kind}" role="progressbar" aria-valuenow="${Math.round(v)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${v}%"></span></div>`; }
export function tabs(items, active, act = 'tab') { return `<div class="tabs" role="tablist">${items.map(([k, l]) => `<button role="tab" aria-selected="${k === active}" class="${k === active ? 'active' : ''}" data-act="${act}" data-arg="${esc(k)}">${esc(l)}</button>`).join('')}</div>`; }
// tabela responsiva: table no desktop, cards no celular
export function table({ columns, rows, rowAct = '', rowArg = (r) => r.id, empty: emptyText = 'Nenhum registro.', total = null, mobile = null }) {
  if (!rows.length) return empty('Nada por aqui', emptyText);
  const th = columns.map((c) => `<th class="${c.num ? 'num' : ''}">${esc(c.label)}</th>`).join('');
  const tr = rows.map((r) => `<tr class="${rowAct ? 'clickable' : ''}" ${rowAct ? `data-act="${rowAct}" data-arg="${esc(rowArg(r))}"` : ''}>${columns.map((c) => `<td class="${c.num ? 'num' : ''}">${c.html ? c.html(r) : esc(c.get(r))}</td>`).join('')}</tr>`).join('');
  const tot = total ? `<tr class="total">${columns.map((c) => `<td class="${c.num ? 'num' : ''}">${total[c.key ?? c.label] != null ? esc(total[c.key ?? c.label]) : ''}</td>`).join('')}</tr>` : '';
  const m = (mobile || ((r) => ({ title: columns[0].html ? columns[0].html(r) : esc(columns[0].get(r)), sub: columns.slice(1, 3).map((c) => (c.html ? c.html(r) : esc(c.get(r)))).join(' · '), value: columns.find((c) => c.num) ? (columns.find((c) => c.num).html ? columns.find((c) => c.num).html(r) : esc(columns.find((c) => c.num).get(r))) : '' })));
  const cards = rows.map((r) => { const x = m(r); return `<div class="rec" ${rowAct ? `data-act="${rowAct}" data-arg="${esc(rowArg(r))}"` : ''}><div class="meta"><div class="t">${x.title}</div><div class="s">${x.sub}</div></div><div class="v num">${x.value}</div></div>`; }).join('');
  return `<div class="hide-mobile table-wrap"><table><thead><tr>${th}</tr></thead><tbody>${tr}${tot}</tbody></table></div><div class="only-mobile cards-list">${cards}</div>`;
}
export function kv(pairs) { return `<dl class="kv">${pairs.filter((p) => p).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v && v.__raw ? v.__raw : esc(v)}</dd>`).join('')}</dl>`; }
export function sevChip(sev) { return chip({ critical: 'Crítico', attention: 'Atenção', opportunity: 'Oportunidade', info: 'Informação' }[sev] || sev, { critical: 'bad', attention: 'warn', opportunity: 'good', info: 'info' }[sev] || ''); }
export function statusChip(st) { const map = { open: ['A receber', 'info'], received: ['Recebido', 'good'], paid: ['Pago', 'good'], partial: ['Parcial', 'warn'], overdue: ['Vencido', 'bad'], renegotiated: ['Renegociado', ''], cancelled: ['Cancelado', ''], reversed: ['Estornado', ''], scheduled: ['Agendado', 'info'], confirmed: ['Confirmado', 'good'], done: ['Realizado', 'good'], noshow: ['Falta', 'bad'], rescheduled: ['Remarcado', 'warn'], todo: ['A fazer', 'info'], in_progress: ['Em andamento', 'warn'], active: ['Ativo', 'good'], closed: ['Fechado', 'good'], reopened: ['Reaberto', 'warn'], not_configured: ['Não configurada', ''], waiting_auth: ['Aguardando autorização', 'warn'], connected: ['Conectada', 'good'], syncing: ['Sincronizando', 'info'], error: ['Erro', 'bad'], disconnected: ['Desconectada', 'bad'], auto_resolved: ['Resolvido automaticamente', 'good'], resolved: ['Resolvido', 'good'], in_task: ['Em tarefa', 'warn'], dismissed: ['Descartado', ''], sent: ['Enviado', 'info'], no_response: ['Sem resposta', ''], registered: ['Inscrito', 'info'], draft: ['Rascunho', ''] }; const [l, k] = map[st] || [st, '']; return chip(l, k); }
export const money = (c) => `<span class="num">${esc(fmt(c))}</span>`;
export const dateCell = (d) => esc(fmtDate(d));
export function notice(text, kind = '') { return `<div class="notice ${kind}">${text}</div>`; }
export function pctChip(p) { return p == null ? chip('n/a') : chip(fmtPct(p), p >= 100 ? 'good' : p >= 70 ? 'warn' : 'bad'); }
export function periodBar(active, custom) { const opts = [['today', 'Hoje'], ['yesterday', 'Ontem'], ['last7', '7 dias'], ['week', 'Semana'], ['month', 'Mês'], ['lastMonth', 'Mês anterior'], ['quarter', 'Trimestre'], ['semester', 'Semestre'], ['year', 'Ano'], ['custom', 'Personalizado']]; return `<div class="filters" role="group" aria-label="Período">${opts.map(([k, l]) => `<button class="chip btn-chip ${active === k ? 'on' : ''}" data-act="period" data-arg="${k}">${l}</button>`).join('')}${active === 'custom' ? `<input type="date" class="input" data-act-change="customStart" value="${esc(custom?.start || '')}" aria-label="Início"><input type="date" class="input" data-act-change="customEnd" value="${esc(custom?.end || '')}" aria-label="Fim">` : ''}</div>`; }
export function downloadText(filename, text, mime = 'text/plain') {
  try { const blob = new Blob([text], { type: mime + ';charset=utf-8' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); return true; } catch { return false; }
}
export async function copyText(text) { try { await navigator.clipboard.writeText(text); toast('Copiado para a área de transferência.', 'good'); return true; } catch { modal({ title: 'Copie o texto', body: `<textarea class="input" rows="12" readonly>${esc(text)}</textarea>` }); return false; } }
const inClaude = () => !!(window.claude && typeof window.claude.use === 'function');
export function safePrint() { if (inClaude()) { toast('A impressão não está disponível dentro do Claude. Exporte o relatório ou abra o sistema pelo site publicado para imprimir.', 'warn'); return false; } try { window.print(); return true; } catch { toast('Impressão indisponível neste navegador.', 'warn'); return false; } }
export function exportOrShow(filename, text, mime) {
  if (inClaude()) { window.claude.use('downloads').then((d) => d ? d.save({ filename, data: text }).catch(() => showCopy(filename, text)) : showCopy(filename, text)); return; }
  if (!downloadText(filename, text, mime)) showCopy(filename, text);
}
function showCopy(filename, text) { modal({ title: filename, body: `<p class="muted small">Download não disponível aqui. Copie o conteúdo:</p><textarea class="input" rows="12" readonly>${esc(text)}</textarea>`, footer: `<button class="btn" data-close>Fechar</button>` }); }
export function exportOrShowLegacy(filename, text, mime) { if (!downloadText(filename, text, mime)) modal({ title: filename, body: `<p class="muted small">Seu navegador bloqueou o download. Copie o conteúdo:</p><textarea class="input" rows="12" readonly>${esc(text)}</textarea>`, footer: `<button class="btn" data-close>Fechar</button>` }); }
