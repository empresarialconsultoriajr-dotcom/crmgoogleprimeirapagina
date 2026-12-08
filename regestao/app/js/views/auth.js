// Acesso: escolha de ambiente (demonstração separada da operação real), primeiro acesso seguro, login, convite, recuperação.
import { esc, icon } from '../ui/dom.js';
import { isDemo, setWorkspace, setDemoPersona, isCloudAuth } from '../core/db.js';
import { cloud, cloudStatusLabel } from '../core/cloud.js';
import { hasOwner, createOwner, login, acceptInvite, acceptInviteCloud, recoverWithCode, DEMO_USERS, passwordStrength } from '../core/auth.js';
import { ROLES } from '../core/permissions.js';
import { toast } from '../ui/components.js';
import { globalGet } from '../core/store.js';

const WELCOME = `Dra. Renata, grandes resultados não dependem apenas de trabalhar mais. Dependem da capacidade de compreender, organizar e direcionar aquilo que realmente importa.`;
let mode = 'login';
export function authScreen(ctx) {
  const photo = globalGet('rg:owner:photo');
  const left = `<div class="pane"><div class="sig">RG · Regestão Renata</div><h1 style="font-size:clamp(2rem,4vw,3rem)">Private Intelligence<br>&amp; Management System</h1><p class="lead"><strong>${esc(WELCOME)}</strong></p><p class="lead">O Regestão Renata reúne sua clínica, seus negócios, seus projetos, seus objetivos e sua vida pessoal em uma única central de inteligência.</p><div class="row" style="gap:16px;align-items:center">${photo ? `<img class="avatar lg" src="${photo}" alt="Fotografia da Dra. Renata">` : `<div class="avatar lg" aria-label="Monograma">DR</div>`}<div class="small muted">Inteligência. Controle. Liberdade.<br><span class="faint">O controle gera clareza. A clareza gera inteligência. A inteligência gera liberdade.</span></div></div></div>`;
  const demo = isDemo();
  let right;
  if (demo) {
    right = `<div class="pane form"><div class="eyebrow">Modo demonstração</div><h2>Explore com dados fictícios</h2><p class="muted small">Todos os indicadores são calculados a partir de registros fictícios e coerentes. Nada aqui é real, e os dados reais nunca se misturam a este ambiente. Escolha um perfil para ver a experiência correspondente.</p><div class="cards-list">${DEMO_USERS.map((u) => `<button class="rec" data-act="demoAs" data-arg="${u.id}" style="text-align:left;border-color:var(--line);background:var(--surface-2)"><div class="meta"><div class="t">${esc(u.name)}</div><div class="s">${esc(ROLES[u.role].label)} · ${esc(ROLES[u.role].desc)}</div></div><span class="faint">${icon('fwd').__raw}</span></button>`).join('')}</div><div class="row between" style="margin-top:8px"><span class="small faint">Operação real: conta própria, senha definida por você.</span><button class="btn ghost sm" data-act="goReal">Ir para a operação real</button></div></div>`;
  } else if (cloud.available && cloud.mode === 'connecting') {
    right = `<div class="pane form"><div class="eyebrow">Operação real</div><h2>Conectando à nuvem…</h2><p class="muted small">Lendo a base de dados do artefato com a sua conta Claude.</p></div>`;
  } else if (isCloudAuth()) {
    right = `<div class="pane form"><div class="eyebrow">Operação real · nuvem</div><h2>Vincular acesso</h2><p class="muted small">Você está conectada ao claude.ai, mas esta conta ainda não está vinculada a um perfil do Regestão. Informe o código de convite recebido da proprietária.</p><form id="auth-form" data-mode="cloudInvite" class="stack"><div class="field"><label for="a-code">Código do convite</label><input id="a-code" name="code" class="input" required autocomplete="off"></div><button class="btn primary block">Vincular minha conta</button></form><div class="notice small" style="margin-top:8px">A autenticação é feita pela sua conta Claude (${esc(cloudStatusLabel())}). Nenhuma senha é pedida pelo sistema.</div><div class="row between"><span class="small faint">Quer apenas explorar?</span><button class="btn ghost sm" data-act="goDemo">Abrir demonstração</button></div></div>`;
  } else {
    const owner = hasOwner();
    const forms = {
      first: `<h2>Primeiro acesso</h2><p class="muted small">Crie a conta da proprietária. A senha é definida por você e armazenada apenas como derivação criptográfica (PBKDF2) neste dispositivo. Nenhuma senha é pré-cadastrada.</p><form id="auth-form" data-mode="first" class="stack"><div class="field"><label for="a-name">Nome</label><input id="a-name" name="name" class="input" required value="Dra. Renata"></div><div class="field"><label for="a-email">E-mail</label><input id="a-email" name="email" type="email" class="input" required autocomplete="username"></div><div class="field"><label for="a-pass">Senha (mín. 10 caracteres, letras e números)</label><input id="a-pass" name="password" type="password" class="input" required autocomplete="new-password"></div><div class="field"><label for="a-pass2">Confirmar senha</label><input id="a-pass2" name="password2" type="password" class="input" required autocomplete="new-password"></div><button class="btn primary block">Criar conta e entrar</button></form>`,
      login: `<h2>Entrar</h2><form id="auth-form" data-mode="login" class="stack"><div class="field"><label for="a-email">E-mail</label><input id="a-email" name="email" type="email" class="input" required autocomplete="username"></div><div class="field"><label for="a-pass">Senha</label><input id="a-pass" name="password" type="password" class="input" required autocomplete="current-password"></div><label class="check"><input type="checkbox" name="remember"> Manter conectada neste aparelho por 30 dias</label><button class="btn primary block">Entrar</button></form><div class="row between"><button class="btn ghost sm" data-act="authMode" data-arg="invite">Tenho um convite</button><button class="btn ghost sm" data-act="authMode" data-arg="recover">Esqueci a senha</button></div>`,
      invite: `<h2>Aceitar convite</h2><p class="muted small">Informe o código recebido da proprietária e defina sua senha.</p><form id="auth-form" data-mode="invite" class="stack"><div class="field"><label for="a-code">Código do convite</label><input id="a-code" name="code" class="input" required></div><div class="field"><label for="a-pass">Senha</label><input id="a-pass" name="password" type="password" class="input" required autocomplete="new-password"></div><button class="btn primary block">Criar acesso</button></form><button class="btn ghost sm" data-act="authMode" data-arg="login">Voltar</button>`,
      recover: `<h2>Recuperar senha</h2><p class="muted small">Sem servidor de e-mail configurado, a recuperação usa um código gerado pela proprietária em Permissões &amp; acessos.</p><form id="auth-form" data-mode="recover" class="stack"><div class="field"><label for="a-email">E-mail</label><input id="a-email" name="email" type="email" class="input" required></div><div class="field"><label for="a-code">Código de recuperação</label><input id="a-code" name="code" class="input" required></div><div class="field"><label for="a-pass">Nova senha</label><input id="a-pass" name="password" type="password" class="input" required autocomplete="new-password"></div><button class="btn primary block">Redefinir</button></form><button class="btn ghost sm" data-act="authMode" data-arg="login">Voltar</button>`,
    };
    const m = !owner ? 'first' : mode;
    right = `<div class="pane form"><div class="eyebrow">Operação real</div>${forms[m]}<div class="notice small" style="margin-top:8px">${cloud.available ? 'A base em nuvem não está disponível nesta visualização (entre na sua conta Claude e abra o link do artefato). Enquanto isso, os dados ficam apenas neste dispositivo.' : 'Neste endereço os dados da operação real ficam neste dispositivo/navegador. Para sincronizar em nuvem, use o link do artefato Claude (ver Configurações → Dados). Faça backups em Configurações.'}</div><div class="row between"><span class="small faint">Quer apenas explorar?</span><button class="btn ghost sm" data-act="goDemo">Abrir demonstração</button></div></div>`;
  }
  ctx.view = 'auth';
  return `<div class="auth">${left}${right}</div>`;
}
export const authView = {
  title: 'Acesso', actions: {
    demoAs(id) { setDemoPersona(id); location.hash = '#inicio'; window.dispatchEvent(new Event('rg:render')); return 'noRender'; },
    goReal() { setWorkspace('real'); window.dispatchEvent(new Event('rg:render')); return 'noRender'; }, goDemo() { setWorkspace('demo'); window.dispatchEvent(new Event('rg:workspace')); return 'noRender'; },
    authMode(m) { mode = m; },
  },
};
document.addEventListener('submit', async (e) => {
  const f = e.target.closest('#auth-form'); if (!f) return; e.preventDefault(); const d = Object.fromEntries(new FormData(f).entries()); const btn = f.querySelector('button'); btn.disabled = true;
  try {
    if (f.dataset.mode === 'first') { if (d.password !== d.password2) throw new Error('As senhas não coincidem.'); const iss = passwordStrength(d.password); if (iss.length) throw new Error('Senha fraca: ' + iss.join(', ')); await createOwner({ name: d.name, email: d.email, password: d.password }); await login({ email: d.email, password: d.password, remember: true }); toast('Conta criada. Bem-vinda ao Regestão Renata.', 'good'); location.hash = '#implantacao'; }
    else if (f.dataset.mode === 'login') { await login({ email: d.email, password: d.password, remember: !!d.remember }); location.hash = '#inicio'; }
    else if (f.dataset.mode === 'invite') { const u = await acceptInvite({ code: d.code, password: d.password }); await login({ email: u.email, password: d.password }); location.hash = '#jornada'; }
    else if (f.dataset.mode === 'cloudInvite') { acceptInviteCloud({ code: d.code, cloudId: cloud.identity?.id }); toast('Conta vinculada. Bem-vinda à equipe.', 'good'); location.hash = '#jornada'; }
    else if (f.dataset.mode === 'recover') { await recoverWithCode({ email: d.email, code: d.code, password: d.password }); toast('Senha redefinida. Entre com a nova senha.', 'good'); mode = 'login'; }
    window.dispatchEvent(new Event('rg:render'));
  } catch (err) { toast(err.message, 'bad'); } finally { btn.disabled = false; }
});
