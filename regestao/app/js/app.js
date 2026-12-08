// Casca do aplicativo: roteador por hash, navegação por ambientes, filtros globais, ação rápida, busca universal, sessão.
import { db, isDemo, resolveSession, setDemoPersona, demoPersona, setWorkspace, activeWorkspace, getCurrentUser, isCloudAuth } from './core/db.js';
import { cloud, initCloud, onCloudChange, cloudStatusLabel, cloudSyncNow } from './core/cloud.js';
import { logout, DEMO_USERS, hasOwner } from './core/auth.js';
import { can, allowedGroups, ROLES } from './core/permissions.js';
import { periodRange, todayISO } from './core/dates.js';
import { h, raw, esc, icon, $, $$ } from './ui/dom.js';
import { toast, modal, closeModal } from './ui/components.js';
import { drawCharts } from './ui/charts.js';
import { seedDemo } from './domain/seed.js';
import { syncAlerts, syncAnomalies, runAutomations } from './domain/alerts.js';
import { globalGet, globalSet } from './core/store.js';
import { VIEWS } from './views/index.js';
import { quickAction } from './views/quick.js';
import { universalSearch } from './views/search.js';
import { authScreen } from './views/auth.js';

export const NAV = [
  { env: 'Executive Command', items: [['inicio', 'Visão geral', 'home'], ['briefing', 'Briefing diário', 'brief'], ['metas', 'Metas', 'target'], ['decisoes', 'Decision Center', 'decide'], ['inteligencia', 'RG Intelligence', 'spark']] },
  { env: 'Business', items: [['financeiro', 'Financeiro da clínica', 'money'], ['despesas', 'Contas a pagar', 'wallet'], ['fluxo', 'Fluxo de caixa', 'flow'], ['controladoria', 'Controladoria', 'pie'], ['rentabilidade', 'Rentabilidade', 'graph'], ['procedimentos', 'Procedimentos', 'seg'], ['estoque', 'Estoque gerencial', 'box'], ['fornecedores', 'Fornecedores', 'truck'], ['conciliacao', 'Conciliação', 'check'], ['fechamento', 'Fechamento diário', 'lock']] },
  { env: 'Operations', items: [['pacientes', 'Pacientes', 'users'], ['crm', 'CRM', 'funnel'], ['agenda', 'Agenda', 'cal'], ['equipe', 'Equipe', 'team'], ['tarefas', 'Tarefas', 'task'], ['jornada', 'Minha jornada', 'check'], ['avaliacoes', 'Reputação', 'star'], ['processos', 'Processos internos', 'task'], ['tempo', 'Renata Time', 'clock']] },
  { env: 'Growth', items: [['cursos', 'RG Education', 'grad'], ['alunos', 'Alunos', 'users'], ['pacientes-modelo', 'Pacientes modelo', 'team'], ['simulador', 'Simulador educacional', 'calc'], ['projetos', 'Parcerias & projetos', 'hands'], ['marketing', 'Marketing & conteúdo', 'mega']] },
  { env: 'Renata Private', items: [['pessoal', 'Finanças pessoais', 'wallet'], ['cartoes', 'Cartões', 'card'], ['patrimonio', 'Wealth Intelligence', 'gem'], ['saude', 'Renata Life', 'heart'], ['visao', 'Vision 2027 & Beyond', 'flag']] },
  { env: 'Intelligence & Security', items: [['relatorios', 'Relatórios', 'report'], ['automacoes', 'Automações', 'bolt'], ['anomalias', 'Anomalias', 'eye'], ['integracoes', 'Integrações', 'plug'], ['auditoria', 'Auditoria', 'shield'], ['permissoes', 'Permissões & acessos', 'key'], ['configuracoes', 'Configurações', 'gear'], ['implantacao', 'Implantação', 'check']] },
];
const FAV_KEY = 'rg:favorites'; const THEME_KEY = 'rg:theme'; const SIDE_KEY = 'rg:side';
const ctx = { db, user: null, periodKey: 'month', custom: null, get period() { return periodRange(this.periodKey, todayISO(), this.custom); }, state: {}, can: (a, g, o) => can(getCurrentUser(), a, g, o), nav: (hash) => { location.hash = hash; }, rerender: () => render(), view: null, params: {} };
function favorites() { try { return JSON.parse(globalGet(FAV_KEY) || '[]'); } catch { return []; } }
let memParams = { name: '', params: {} };
function route() {
  const hsh = (location.hash || '#inicio').slice(1).split('?'); const name = hsh[0] || 'inicio';
  if (hsh[1]) { memParams = { name, params: Object.fromEntries(new URLSearchParams(hsh[1])) }; try { history.replaceState(null, '', '#' + name); } catch {} }
  else if (memParams.name !== name) memParams = { name, params: {} };
  return { name, params: memParams.params };
}
function visibleNav(user) { return NAV.map((g) => ({ ...g, items: g.items.filter(([k]) => { const v = VIEWS[k]; return v && (!v.group || can(user, 'view', v.group)) && (!v.visible || v.visible(user)); }) })).filter((g) => g.items.length); }
function shell(user) {
  const nav = visibleNav(user); const favs = favorites(); const r = route();
  const navHTML = (items) => items.map(([k, l, ic]) => `<a href="#${k}" class="${r.name === k ? 'active' : ''}" data-nav="${k}">${icon(ic).__raw}<span class="lbl">${esc(l)}</span><button class="fav ${favs.includes(k) ? 'on' : ''}" data-act="fav" data-arg="${k}" aria-label="Favoritar ${esc(l)}" title="Favoritar">★</button></a>`).join('');
  const favItems = nav.flatMap((g) => g.items).filter(([k]) => favs.includes(k));
  const side = `<aside class="sidebar"><div class="brand"><div class="mono">RG</div><div class="txt"><div class="name">Regestão Renata</div><div class="sub">Private Intelligence</div></div></div><nav class="nav" aria-label="Módulos">${favItems.length ? `<div class="nav-group"><div class="eyebrow">Favoritos</div>${navHTML(favItems)}</div>` : ''}${nav.map((g) => `<div class="nav-group"><div class="eyebrow">${esc(g.env)}</div>${navHTML(g.items)}</div>`).join('')}</nav><div class="side-foot"><button class="btn ghost sm" data-act="toggleSide" title="Recolher menu">${icon('menu').__raw}<span class="txt">Recolher</span></button><a href="#perfil" class="nav-link row" style="gap:10px;text-decoration:none;color:inherit;padding:6px 8px"><span class="avatar" style="width:32px;height:32px;font-size:.9rem">${userAvatar(user)}</span><span class="txt small"><b>${esc(user.name)}</b><br><span class="faint">${esc(ROLES[user.role]?.label || user.role)}</span></span></a></div></aside>`;
  const bottom = `<nav class="bottomnav" aria-label="Navegação rápida"><a href="#inicio" class="${r.name === 'inicio' ? 'active' : ''}">${icon('home').__raw}Início</a><a href="#agenda" class="${r.name === 'agenda' ? 'active' : ''}">${icon('cal').__raw}Agenda</a><a href="#" class="fab-slot" data-act="quick" aria-label="Lançamento rápido"><span class="fab">+</span></a><a href="#inteligencia" class="${r.name === 'inteligencia' ? 'active' : ''}">${icon('spark').__raw}RG Intel</a><a href="#" data-act="menu">${icon('menu').__raw}Módulos</a></nav>`;
  const drawer = `<div class="drawer-backdrop" data-act="closeMenu"></div><div class="drawer" id="drawer"><div class="brand"><div class="mono">RG</div><div class="txt"><div class="name">Regestão Renata</div><div class="sub">${isDemo() ? 'Demonstração' : 'Operação real'}</div></div></div><nav class="nav" aria-label="Todos os módulos">${nav.map((g) => `<div class="nav-group"><div class="eyebrow">${esc(g.env)}</div>${navHTML(g.items)}</div>`).join('')}</nav><div class="side-foot"><a href="#perfil" class="btn ghost sm">Perfil</a><button class="btn ghost sm" data-act="logout">Sair</button></div></div>`;
  const notif = db.canRead('notifications') ? db.all('notifications').filter((n) => !n.read && (!n.toUserId || n.toUserId === user.id || (n.toUserId === 'owner' && user.role === 'owner'))).length : 0;
  const top = `<header class="topbar"><button class="btn ghost icon only-mobile" data-act="menu" aria-label="Abrir módulos">${icon('menu').__raw}</button><div class="title" id="page-title"></div><div class="spacer"></div><button class="btn ghost icon" data-act="search" aria-label="Busca universal (Ctrl+K)" title="Buscar (Ctrl+K)">${icon('search').__raw}</button><button class="btn ghost icon" data-act="notif" aria-label="Notificações" title="Notificações" style="position:relative">${icon('bell').__raw}${notif ? `<span class="chip gold" style="position:absolute;top:-2px;right:-4px;padding:0 6px;font-size:10px">${notif}</span>` : ''}</button><button class="btn ghost icon" data-act="theme" aria-label="Alternar tema" title="Tema">${icon('sun').__raw}</button>${isDemo() ? `<select class="input hide-mobile" data-act-change="persona" aria-label="Perfil da demonstração" style="width:auto;min-height:36px;padding:4px 10px">${DEMO_USERS.map((u) => `<option value="${u.id}" ${u.id === user.id ? 'selected' : ''}>${esc(u.name)} · ${esc(ROLES[u.role].label)}</option>`).join('')}</select>` : ''}${cloudChip()}${isCloudAuth() && !isDemo() ? '' : '<button class="btn ghost sm hide-mobile" data-act="logout">Sair</button>'}</header>`;
  const ribbon = isDemo() ? `<div class="demo-ribbon">Modo demonstração · dados fictícios · separado da operação real · <button class="btn ghost sm" data-act="toReal" style="min-height:22px;padding:0 8px;color:inherit;text-decoration:underline">ir para operação real</button></div>` : '';
  return `<div class="app ${globalGet(SIDE_KEY) === '1' ? 'collapsed' : ''}">${side}<div class="main">${ribbon}${top}<main class="content" id="content" tabindex="-1"></main></div>${bottom}${drawer}<button class="fab-desktop" data-act="quick" aria-label="Lançamento rápido" title="Lançamento rápido (N)">+</button></div>`;
}
function cloudChip() { if (!cloud.available || isDemo()) return ''; const m = cloud.mode; const cls = m === 'ready' && !cloud.pending ? 'good' : m === 'error' ? 'bad' : m === 'off' ? '' : 'warn'; return `<button class="btn ghost sm cloud-chip" data-act="cloudInfo" aria-label="Estado da nuvem" title="${esc(cloudStatusLabel())}">${icon('cloud').__raw}<span class="chip ${cls}" id="cloud-state" style="margin-left:4px">${esc(cloudStatusLabel())}</span></button>`; }
function userAvatar(user) { if (user.photo) return `<img src="${user.photo}" alt="">`; return esc(user.name.split(' ').filter((x) => x.length > 2).slice(0, 2).map((x) => x[0]).join('').toUpperCase() || 'RG'); }
let shellRendered = false; let currentViewKey = null;
export function render() {
  const user = resolveSession(); const root = document.getElementById('app');
  if (!user) { shellRendered = false; ctx.view = 'auth'; root.innerHTML = authScreen(ctx); drawCharts(root); return; }
  ctx.user = user;
  if (!shellRendered || root.dataset.user !== user.id) { root.innerHTML = shell(user); root.dataset.user = user.id; shellRendered = true; }
  const r = route(); let view = VIEWS[r.name];
  if (!view || (view.group && !can(user, 'view', view.group)) || (view.visible && !view.visible(user))) { view = VIEWS[firstAllowed(user)]; if (location.hash.slice(1) !== firstAllowed(user)) { location.hash = firstAllowed(user); return; } }
  ctx.view = r.name; ctx.params = r.params; ctx.state[r.name] ||= {};
  $$('.nav a, .bottomnav a').forEach((a) => a.classList.toggle('active', a.dataset.nav === r.name || a.getAttribute('href') === '#' + r.name));
  $('#page-title').textContent = view.title;
  document.title = `${view.title} · RG Regestão Renata`;
  const content = $('#content');
  try { content.innerHTML = view.render(ctx); } catch (e) { console.error(e); content.innerHTML = `<div class="notice bad"><b>Não foi possível exibir este módulo.</b><br>${esc(e.message)}<br><button class="btn sm" data-act="reload" style="margin-top:8px">Tentar novamente</button></div>`; }
  drawCharts(content);
  if (currentViewKey !== r.name) { content.scrollTop = 0; window.scrollTo(0, 0); currentViewKey = r.name; }
  view.afterRender && view.afterRender(ctx);
}
function firstAllowed(user) { for (const g of visibleNav(user)) for (const [k] of g.items) return k; return 'perfil'; }
// ----- ações globais -----
const GLOBAL = {
  fav(k, el, ev) { ev.preventDefault(); ev.stopPropagation(); const f = favorites(); const i = f.indexOf(k); if (i >= 0) f.splice(i, 1); else f.push(k); globalSet(FAV_KEY, JSON.stringify(f)); shellRendered = false; render(); },
  toggleSide() { globalSet(SIDE_KEY, globalGet(SIDE_KEY) === '1' ? '0' : '1'); $('.app').classList.toggle('collapsed'); setTimeout(() => drawCharts(), 50); },
  menu(_, __, ev) { ev.preventDefault(); $('#drawer').classList.add('open'); $('.drawer-backdrop').classList.add('open'); },
  closeMenu() { $('#drawer').classList.remove('open'); $('.drawer-backdrop').classList.remove('open'); },
  theme() { const cur = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; document.documentElement.dataset.theme = cur; globalSet(THEME_KEY, cur); },
  quick(_, __, ev) { ev && ev.preventDefault(); quickAction(ctx); },
  search() { universalSearch(ctx); },
  notif() { const n = db.all('notifications').filter((x) => !x.toUserId || x.toUserId === ctx.user.id || (x.toUserId === 'owner' && ctx.user.role === 'owner')).slice(-20).reverse(); modal({ title: 'Notificações', body: n.length ? `<div class="cards-list">${n.map((x) => `<div class="rec" style="cursor:default"><div class="meta"><div class="t">${esc(x.title)}</div><div class="s">${esc(x.body || '')}</div><div class="s faint">${esc(x.source || '')}</div></div>${x.read ? '' : `<button class="btn sm" data-act="readNotif" data-arg="${x.id}">Lida</button>`}</div>`).join('')}</div>` : '<p class="muted">Nenhuma notificação.</p>', footer: '<button class="btn" data-close>Fechar</button>' }); },
  readNotif(id) { db.update('notifications', id, { read: true }); closeModal(); shellRendered = false; render(); },
  logout() { if (isDemo()) { setDemoPersona(''); } else if (isCloudAuth()) { toast('Na nuvem, o acesso é feito pela sua conta Claude: saia da conta Claude para encerrar.', 'info'); return 'noRender'; } else logout(); shellRendered = false; location.hash = '#inicio'; render(); },
  persona(id) { setDemoPersona(id); shellRendered = false; window.dispatchEvent(new Event('rg:render')); return 'noRender'; },
  toReal() { switchTo('real'); return 'noRender'; },
  toDemo() { switchTo('demo'); return 'noRender'; },
  cloudInfo() { const rows = [['Estado', cloudStatusLabel()], ['Identidade', cloud.identity ? (cloud.identity.isOwner ? 'Proprietária do artefato (conta Claude)' : 'Conta Claude convidada') : '—'], ['Pendentes de envio', String(cloud.pending)], ['Última leitura da nuvem', cloud.lastPullAt ? new Date(cloud.lastPullAt).toLocaleString('pt-BR') : '—'], ['Último envio', cloud.lastPushAt ? new Date(cloud.lastPushAt).toLocaleString('pt-BR') : '—']]; if (cloud.error) rows.push(['Detalhe', cloud.error]); modal({ title: 'Base de dados em nuvem', body: `<p class="small muted">Tudo o que é lançado na operação real é gravado neste aparelho e enviado à base de dados do artefato Claude. Ao abrir em outro aparelho com a mesma conta, os dados são lidos da nuvem.</p><dl class="kv">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`, footer: `<button class="btn" data-close>Fechar</button><button class="btn primary" data-act="cloudSync" data-close>Sincronizar agora</button>` }); return 'noRender'; },
  cloudSync() { toast('Sincronizando…', 'info'); cloudSyncNow().then(() => { toast(cloudStatusLabel(), cloud.mode === 'ready' ? 'good' : 'warn'); render(); }); return 'noRender'; },
  reload() { render(); },
  period(k) { ctx.periodKey = k; if (k === 'custom' && !ctx.custom) ctx.custom = { start: periodRange('month').start, end: todayISO() }; render(); },
  customStart(v) { ctx.custom = { ...(ctx.custom || {}), start: v }; render(); }, customEnd(v) { ctx.custom = { ...(ctx.custom || {}), end: v }; render(); },
  navto(hash) { location.hash = hash; },
};
function dispatch(name, arg, el, ev) {
  const view = VIEWS[ctx.view]; const fn = (view && view.actions && view.actions[name]) || GLOBAL[name];
  if (!fn) return false;
  try { const r = fn(arg, el, ctx, ev); if (r && r.then) r.then(() => render()).catch((e) => { console.error(e); toast(e.message || 'Erro', 'bad'); }); else if (r !== 'noRender') render(); } catch (e) { console.error(e); toast(e.message || 'Erro inesperado', 'bad'); }
  return true;
}
function wire() {
  document.addEventListener('click', (e) => { const el = e.target.closest('[data-act]'); if (!el) return; if (el.tagName === 'A' && el.getAttribute('href') && el.getAttribute('href') !== '#' && !el.dataset.act) return; const name = el.dataset.act; if (el.tagName === 'A' && el.getAttribute('href') === '#') e.preventDefault(); const view = VIEWS[ctx.view]; const fn = (view && view.actions && view.actions[name]) || GLOBAL[name]; if (!fn) return; if (el.tagName !== 'A' && name !== 'fav') e.preventDefault(); if (el.hasAttribute('data-close')) closeModal(); dispatch(name, el.dataset.arg, el, e); });
  document.addEventListener('keydown', (e) => { const el = e.target.closest && e.target.closest('[data-act][role=button]'); if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); dispatch(el.dataset.act, el.dataset.arg, el, e); } if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (ctx.user) universalSearch(ctx); } if (e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey && !/input|textarea|select/i.test(e.target.tagName) && ctx.user && !document.getElementById('modal')) { quickAction(ctx); } });
  document.addEventListener('change', (e) => { const el = e.target.closest('[data-act-change]'); if (!el) return; const name = el.dataset.actChange.split(':')[0]; const view = VIEWS[ctx.view]; const fn = (view && view.actions && view.actions[name]) || GLOBAL[name]; if (!fn) return; try { const r = fn(el.value, el, ctx, e); if (r !== 'noRender') render(); } catch (err) { toast(err.message, 'bad'); } });
  let inputT; document.addEventListener('input', (e) => { const el = e.target.closest('[data-act-input]'); if (!el) return; const name = el.dataset.actInput; const view = VIEWS[ctx.view]; const fn = (view && view.actions && view.actions[name]); if (!fn) return; clearTimeout(inputT); inputT = setTimeout(() => { fn(el.value, el, ctx, e); const pos = el.selectionStart; render(); const again = document.querySelector(`[data-act-input="${name}"]`); if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch {} } }, 220); });
  window.addEventListener('hashchange', () => { GLOBAL.closeMenu(); closeModal(); render(); });
  window.addEventListener('rg:workspace', () => { shellRendered = false; setDemoPersona(''); bootstrapDemo(); location.hash = '#inicio'; window.dispatchEvent(new Event('rg:render')); });
  window.addEventListener('rg:render', () => { shellRendered = false; db.setActorProvider(() => getCurrentUser()); resolveSession(); intelligenceCycle(); render(); });
  db.subscribe(() => { if (document.getElementById('modal') && !document.getElementById('modal').dataset.live) return; render(); });
}
function switchTo(ws) { if (activeWorkspace() === ws) return; setWorkspace(ws); shellRendered = false; setDemoPersona(''); bootstrapDemo(); location.hash = '#inicio'; window.dispatchEvent(new Event('rg:render')); if (ws === 'real' && cloud.mode !== 'off') cloudSyncNow(); }
function bootstrapDemo() { if (isDemo() && (!db.setting('seededAt') || (db.setting('demoVersion') || 1) < 2)) { if (db.setting('seededAt')) db.clear(); const prev = db.actor; db.setActorProvider(() => DEMO_USERS[0]); seedDemo(db); db.setActorProvider(() => getCurrentUser()); } }
function intelligenceCycle() { const u = getCurrentUser(); if (!u) return; try { if (can(u, 'view', 'intel')) { const asOwner = u.role === 'owner'; syncAlerts(db); if (asOwner) { syncAnomalies(db); runAutomations(db); } } } catch (e) { console.warn('ciclo de inteligência', e); } }
export async function start() {
  const theme = globalGet(THEME_KEY); if (theme) document.documentElement.dataset.theme = theme;
  if (cloud.available && !globalGet('rg:workspace')) { setWorkspace('real'); }
  bootstrapDemo(); wire();
  if (cloud.available) {
    const root = document.getElementById('app'); root.innerHTML = `<div class="boot"><div class="mono">RG</div><div class="small">Conectando à base de dados em nuvem…</div><div class="small faint" style="margin-top:6px">Operação real sincronizada com a sua conta Claude</div></div>`;
    let lastMode = cloud.mode;
    onCloudChange((c) => { const el = document.getElementById('cloud-state'); if (el) { el.textContent = cloudStatusLabel(); el.className = 'chip ' + (c.mode === 'ready' && !c.pending ? 'good' : c.mode === 'error' ? 'bad' : c.mode === 'off' ? '' : 'warn'); } if (c.mode !== lastMode) { lastMode = c.mode; if (c.mode !== 'connecting') window.dispatchEvent(new Event('rg:render')); } });
    await initCloud(db);
  }
  const u = resolveSession(); if (u) { db.setActorProvider(() => getCurrentUser()); intelligenceCycle(); }
  render();
  db.subscribe(() => { clearTimeout(intelligenceCycle.t); intelligenceCycle.t = setTimeout(() => { const before = JSON.stringify(db.all('alerts').map((a) => a.key + a.status)); intelligenceCycle(); }, 400); });
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !cloud.available) { navigator.serviceWorker.register('./sw.js').catch(() => {}); }
}
export { ctx };
