// Fábrica de telas CRUD: lista com busca/filtros, criação, edição, arquivamento e detalhe — todas as ações funcionam.
import { h, raw, esc, $ } from './dom.js';
import { table, openForm, confirmDialog, toast, card, modal, kv, chip, empty } from './components.js';
import { fmt } from '../core/money.js';
import { fmtDate, fmtDateTime } from '../core/dates.js';

export function crudView(cfg) {
  const state = { q: '', filter: {}, showArchived: false };
  const view = {
    title: cfg.title, group: cfg.group,
    render(ctx) {
      const { db } = ctx; let rows = db.all(cfg.collection, { includeArchived: state.showArchived });
      if (cfg.scope) rows = rows.filter((r) => cfg.scope(r, ctx));
      if (state.q) { const q = state.q.toLowerCase(); rows = rows.filter((r) => cfg.searchText(r, db).toLowerCase().includes(q)); }
      for (const [k, v] of Object.entries(state.filter)) if (v) rows = rows.filter((r) => String(cfg.filters.find((f) => f.key === k).get(r, db)) === v);
      rows = cfg.sort ? rows.sort(cfg.sort) : rows.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      const canCreate = ctx.can('create', cfg.group);
      const head = `<div class="row between"><div><h2>${esc(cfg.title)}</h2>${cfg.subtitle ? `<p class="muted small">${esc(cfg.subtitle)}</p>` : ''}</div><div class="row">${(cfg.extraActions || []).map((a) => `<button class="btn ${a.cls || ''}" data-act="${a.act}">${esc(a.label)}</button>`).join('')}${canCreate ? `<button class="btn primary" data-act="new">+ ${esc(cfg.newLabel || 'Novo')}</button>` : ''}</div></div>`;
      const filters = `<div class="filters"><input class="input" placeholder="Buscar…" value="${esc(state.q)}" data-act-input="q" aria-label="Buscar">${(cfg.filters || []).map((f) => `<select data-act-change="filter:${f.key}" aria-label="${esc(f.label)}"><option value="">${esc(f.label)}: todos</option>${f.options(db).map((o) => { const [k, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(k)}" ${state.filter[f.key] === String(k) ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`).join('')}<label class="check small"><input type="checkbox" data-act-change="archived" ${state.showArchived ? 'checked' : ''}> arquivados</label><span class="faint small">${rows.length} registro(s)</span></div>`;
      const kpis = cfg.kpis ? cfg.kpis(rows, ctx) : '';
      const list = table({ columns: cfg.columns(ctx), rows, rowAct: 'open', empty: cfg.emptyText || 'Nenhum registro encontrado com os filtros atuais.', mobile: cfg.mobile ? (r) => cfg.mobile(r, ctx) : null });
      return `${head}${kpis}${card('', `${filters}<div style="margin-top:12px">${list}</div>`)}`;
    },
    actions: {
      q(v) { state.q = v; }, archived(v, el) { state.showArchived = el.checked; },
      filter(v, el) { state.filter[el.dataset.actChange.split(':')[1]] = v; },
      new(_, __, ctx) { openForm({ title: cfg.newLabel || 'Novo registro', fields: cfg.fields(ctx), values: cfg.defaults ? cfg.defaults(ctx) : {}, onSubmit: (v) => { const rec = cfg.beforeSave ? cfg.beforeSave(v, null, ctx) : v; ctx.db.insert(cfg.collection, rec); toast('Registro criado.', 'good'); cfg.afterSave && cfg.afterSave(rec, ctx); } }); },
      open(id, _, ctx) { const r = ctx.db.get(cfg.collection, id); if (!r) return; detail(r, ctx); },
      edit(id, _, ctx) { const r = ctx.db.get(cfg.collection, id); openForm({ title: 'Editar', fields: cfg.fields(ctx, r), values: cfg.toForm ? cfg.toForm(r) : r, onSubmit: (v) => { const patch = cfg.beforeSave ? cfg.beforeSave(v, r, ctx) : v; ctx.db.update(cfg.collection, id, patch, { reason: r.lockedAt ? 'edição autorizada' : undefined }); toast('Alterações salvas.', 'good'); } }); },
      async archive(id, _, ctx) { const reason = await confirmDialog({ title: 'Arquivar registro', text: 'O registro deixa de aparecer nas listas, mas permanece no histórico e na auditoria.', okLabel: 'Arquivar', danger: true, requireReason: true }); if (!reason) return; try { ctx.db.archive(cfg.collection, id, { reason }); toast('Registro arquivado.', 'good'); } catch (e) { toast(e.message, 'bad'); } },
      restore(id, _, ctx) { ctx.db.restore(cfg.collection, id); toast('Registro restaurado.', 'good'); },
      ...(cfg.actions || {}),
    },
  };
  function detail(r, ctx) {
    const canEdit = ctx.can('edit', cfg.group), canArch = ctx.can('archive', cfg.group);
    const body = cfg.detail ? cfg.detail(r, ctx) : kv(cfg.columns(ctx).map((c) => [c.label, c.html ? raw(c.html(r)) : c.get(r)]));
    const audit = ctx.db.all('audit_events').filter((e) => e.recordId === r.id).slice(-6).reverse();
    modal({ title: cfg.detailTitle ? cfg.detailTitle(r, ctx) : (cfg.title + ' — detalhe'), wide: !!cfg.wideDetail, body: `${body}${r.archivedAt ? `<div class="notice warn">Arquivado em ${fmtDateTime(r.archivedAt)}. Motivo: ${esc(r.archiveReason || '—')}</div>` : ''}${audit.length ? `<details class="adv"><summary>Histórico (${audit.length})</summary><ul class="timeline" style="margin-top:8px">${audit.map((e) => `<li><b>${esc(e.action)}</b> por ${esc(e.userName)} em ${fmtDateTime(e.at)}${e.reason ? ` — ${esc(e.reason)}` : ''}</li>`).join('')}</ul></details>` : ''}`, footer: `${(cfg.detailActions ? cfg.detailActions(r, ctx) : '')}${r.archivedAt ? (canArch ? `<button class="btn" data-act="restore" data-arg="${r.id}" data-close>Restaurar</button>` : '') : `${canArch ? `<button class="btn danger" data-act="archive" data-arg="${r.id}" data-close>Arquivar</button>` : ''}${canEdit ? `<button class="btn primary" data-act="edit" data-arg="${r.id}" data-close>Editar</button>` : ''}`}` });
  }
  view.openDetail = detail;
  return view;
}
