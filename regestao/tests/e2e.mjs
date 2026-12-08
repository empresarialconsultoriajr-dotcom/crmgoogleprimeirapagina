// E2E (Playwright): jornadas reais, teste obrigatório de venda mista, fechamento com trava, RBAC, larguras 360–1440.
// Uso: npm run serve (porta 8080) e, em outro terminal, npm run e2e. Variável BASE_URL para testar o site publicado.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node-tools/node_modules/playwright/index.js')); }
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8080/index.html';
const results = []; let failures = 0;
function ok(name, cond, detail = '') { results.push({ name, ok: !!cond, detail }); if (!cond) failures++; console.log(`${cond ? '✔' : '✘'} ${name}${detail ? ' — ' + detail : ''}`); }
const ROUTES = ['inicio','briefing','metas','decisoes','inteligencia','financeiro','despesas','fluxo','controladoria','rentabilidade','procedimentos','estoque','fornecedores','conciliacao','fechamento','pacientes','crm','agenda','equipe','tarefas','jornada','avaliacoes','processos','tempo','cursos','alunos','pacientes-modelo','simulador','projetos','marketing','pessoal','cartoes','patrimonio','saude','visao','relatorios','automacoes','anomalias','integracoes','auditoria','permissoes','configuracoes','implantacao','perfil'];
const browser = await chromium.launch();
async function newPage(width = 1440, height = 900) { const ctx = await browser.newContext({ viewport: { width, height } }); const page = await ctx.newPage(); page.errors = []; page.on('pageerror', (e) => page.errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); }); return page; }
async function go(page, hash) { await page.evaluate((h) => { location.hash = '#' + h; }, hash); await page.waitForTimeout(350); }
async function persona(page, id) { await page.goto(BASE, { waitUntil: 'networkidle' }); await page.evaluate(() => { localStorage.setItem('rg:workspace', 'demo'); }); await page.goto(BASE, { waitUntil: 'networkidle' }); await page.evaluate(() => { localStorage.removeItem('rg:demo:persona'); }); await page.goto(BASE, { waitUntil: 'networkidle' }); await page.locator(`[data-act="demoAs"][data-arg="${id}"]`).first().click(); await page.waitForTimeout(1200); }
async function fill(page, name, value) { const el = page.locator(`#gen-form [name="${name}"]`); const tag = await el.evaluate((e) => e.tagName); if (tag === 'SELECT') await el.selectOption(value); else { await el.fill(''); await el.fill(String(value)); } }
async function chip(page, name, value) { await page.locator(`#gen-form [data-chips="${name}"] [data-chip="${value}"]`).click(); }
async function visibleNav(page) { return page.evaluate(() => [...document.querySelectorAll('.nav a[href]')].map((a) => a.getAttribute('href').slice(1))); }

// ---------- 1. Jornada da proprietária ----------
{
  const page = await newPage();
  await persona(page, 'demo-owner');
  ok('Owner: todas as rotas renderizam sem erro', await (async () => { for (const r of ROUTES) { await go(page, r); const t = await page.locator('#page-title').textContent(); if (!t || !t.trim()) return false; } return page.errors.length === 0; })(), page.errors.slice(0, 2).join(' | '));
  await go(page, 'inicio');
  const alerts = await page.evaluate(async () => (await import('./js/core/db.js')).db.all('alerts').length);
  ok('Owner: motor de regras gerou alertas', alerts > 0, `${alerts} alertas`);
  const text = await page.locator('.content').innerText();
  ok('Owner: saudação com a frase da especificação', /Dra\. Renata\. Seus números contam uma história/.test(text));
  ok('Owner: Business Health Score exibido', /Business Health Score/.test(text));
  // venda mista obrigatória: R$ 12.000 = R$ 2.000 Pix + 10 × R$ 1.000 (via formulário real)
  await go(page, 'financeiro'); await page.locator('[data-act="newSale"]').first().click(); await page.waitForTimeout(300);
  const contactId = await page.evaluate(async () => (await import('./js/core/db.js')).db.all('contacts')[0].id);
  const procId = await page.evaluate(async () => (await import('./js/core/db.js')).db.all('procedures')[0].id);
  await fill(page, 'contactId', contactId); await fill(page, 'procedureId', procId); await fill(page, 'grossCents', '12.000,00'); await fill(page, 'discountCents', ''); await chip(page, 'mode', 'mixed'); await fill(page, 'method', 'pix'); await fill(page, 'entryCents', '2.000,00'); await fill(page, 'installments', '10'); await fill(page, 'instMethod', 'credit');
  await page.locator('#modal button[type="submit"]').click(); await page.waitForTimeout(600);
  const sale = await page.evaluate(async () => { const { db } = await import('./js/core/db.js'); const s = db.all('sales').sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]; const insts = db.all('installments').filter((i) => i.saleId === s.id).sort((a, b) => a.number - b.number); return { contracted: s.contractedCents, paid: s.paidCents, pending: s.pendingCents, n: insts.length, pix: insts.filter((i) => i.method === 'pix').length, credit: insts.filter((i) => i.method === 'credit' && i.amountCents === 100000).length, paidInst: insts.filter((i) => i.status === 'paid').length, dues: insts.map((i) => i.dueDate) }; });
  ok('Venda mista R$ 12.000 = 2.000 Pix + 10×1.000', sale.contracted === 1200000 && sale.paid === 200000 && sale.pending === 1000000 && sale.n === 11 && sale.pix === 1 && sale.credit === 10 && sale.paidInst === 1, JSON.stringify(sale));
  ok('Parcelas com vencimentos mensais distintos', new Set(sale.dues).size === 11);
  // baixa de recebimento via formulário
  await page.locator('[data-act="receive"]').first().click(); await page.waitForTimeout(300);
  const instId = await page.evaluate(async () => { const { db } = await import('./js/core/db.js'); const s = db.all('sales').sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]; return db.all('installments').filter((i) => i.saleId === s.id && i.status !== 'paid').sort((a, b) => a.number - b.number)[0].id; });
  await fill(page, 'installmentId', instId); await fill(page, 'amountCents', '1.000,00'); await page.locator('#modal button[type="submit"]').click(); await page.waitForTimeout(500);
  const after = await page.evaluate(async (id) => { const { db } = await import('./js/core/db.js'); const i = db.get('installments', id); const s = db.get('sales', i.saleId); return { st: i.status, paid: s.paidCents }; }, instId);
  ok('Baixa de parcela atualiza venda (recebido 3.000)', after.st === 'paid' && after.paid === 300000, JSON.stringify(after));
  // fechamento diário com trava
  await go(page, 'fechamento'); await page.locator('#closing-form input[type=checkbox]').first().check(); await page.locator('#closing-form button.btn.primary').click(); await page.waitForTimeout(600);
  const closing = await page.evaluate(async () => { const { db } = await import('./js/core/db.js'); const { todayISO } = await import('./js/core/dates.js'); const c = db.all('daily_closings').find((x) => x.date === todayISO()); const p = db.all('payments').filter((x) => x.date === todayISO()); let blocked = false; try { db.update('payments', p[0].id, { note: 'x' }); } catch (e) { blocked = /justificativa/i.test(e.message); } return { status: c?.status, locked: p.every((x) => x.lockedAt), blocked }; });
  ok('Fechamento conclui, trava lançamentos e exige justificativa', closing.status === 'closed' && closing.locked && closing.blocked, JSON.stringify(closing));
  // relatório WhatsApp
  await go(page, 'relatorios'); await page.locator('[data-act="whats"]').click(); await page.waitForTimeout(200); const wa = await page.locator('#wa-txt').inputValue(); ok('Relatório diário gera texto WhatsApp', /RG \| RELATÓRIO/.test(wa) && wa.length > 100);
  await page.keyboard.press('Escape');
  // RG Intelligence
  await go(page, 'inteligencia'); await page.locator('#ask-input').fill('Quanto dinheiro entrou hoje?'); await page.locator('#ask-form button[type=submit], #ask-form .btn.primary').first().click().catch(() => page.locator('#ask-form').evaluate((f) => f.requestSubmit())); await page.waitForTimeout(400);
  ok('RG Intelligence responde com valor e fonte', /R\$/.test(await page.locator('.content').innerText()));
  // busca universal
  await page.keyboard.press('Control+k'); await page.waitForTimeout(200); const sb = page.locator('.search-box input, #search-input').first(); await sb.fill('Harmon'); await page.waitForTimeout(400); const sr = await page.locator('.search-pop, #modal').innerText(); ok('Busca universal encontra registros', /Harmon/i.test(sr)); await page.keyboard.press('Escape');
  ok('Owner: sem erros de console na jornada', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
  await page.close();
}
// ---------- 2. Recepção ----------
{
  const page = await newPage(390, 820); await persona(page, 'demo-reception');
  const nav = await page.evaluate(() => [...document.querySelectorAll('.drawer .nav a[href], .sidebar .nav a[href]')].map((a) => a.getAttribute('href').slice(1)));
  ok('Recepção: não vê controladoria, fluxo, rentabilidade, privado ou auditoria', !nav.some((r) => ['controladoria', 'pessoal', 'patrimonio', 'auditoria', 'fluxo', 'rentabilidade', 'tempo'].includes(r)) && nav.includes('agenda') && nav.includes('crm') && nav.includes('financeiro'), nav.join(','));
  const denied = await page.evaluate(async () => { const { db } = await import('./js/core/db.js'); let rev = 'none'; try { db.update('payments', db.all('payments')[0].id, { note: 'x' }, { reason: 'teste' }); rev = 'allowed'; } catch (e) { rev = e.name || e.message; } return { priv: db.all('personal_transactions').length, assets: db.all('assets').length, canReadPriv: db.canRead('personal_transactions'), edit: rev, audit: db.all('audit_events').length }; });
  ok('Recepção: camada de dados nega dados privados, edição financeira e auditoria', denied.priv === 0 && denied.assets === 0 && denied.canReadPriv === false && /Permission/i.test(denied.edit) && denied.audit === 0, JSON.stringify(denied));
  await go(page, 'agenda'); await page.locator('[data-act="new"]').first().click(); await page.waitForTimeout(300);
  const c = await page.evaluate(async () => (await import('./js/core/db.js')).db.all('contacts')[2].id);
  await fill(page, 'contactId', c); await fill(page, 'date', '2026-12-30'); await fill(page, 'start', '10:00'); await page.locator('#modal button[type="submit"]').click(); await page.waitForTimeout(500);
  const appt = await page.evaluate(async () => (await import('./js/core/db.js')).db.all('appointments').filter((a) => a.date === '2026-12-30' && a.start === '10:00').length);
  ok('Recepção: agenda paciente pelo formulário', appt === 1);
  await page.locator('[data-act="new"]').first().click(); await page.waitForTimeout(300); await fill(page, 'contactId', c); await fill(page, 'date', '2026-12-30'); await fill(page, 'start', '10:30'); await page.locator('#modal button[type="submit"]').click(); await page.waitForTimeout(400);
  ok('Recepção: conflito de horário detectado', /Conflito de horário/.test(await page.locator('#modal').innerText().catch(() => '')));
  await page.keyboard.press('Escape'); await page.waitForTimeout(200); await page.evaluate(() => document.querySelectorAll('#modal').forEach((m) => m.remove()));
  await go(page, 'jornada'); ok('Recepção: Minha jornada com rotina', /Rotina do perfil/.test(await page.locator('.content').innerText()));
  await go(page, 'pessoal'); const t = await page.locator('.content').innerText(); ok('Recepção: rota privada bloqueada', !/Finanças pessoais/.test(t) || /não tem acesso|sem acesso|Acesso negado/i.test(t), t.slice(0, 80));
  const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); ok('Recepção 390px: sem rolagem horizontal', ov <= 0, String(ov));
  ok('Recepção: sem erros de console', page.errors.length === 0, page.errors.slice(0, 2).join(' | ')); await page.close();
}
// ---------- 3. Financeiro ----------
{
  const page = await newPage(1024, 800); await persona(page, 'demo-finance');
  await go(page, 'despesas'); await page.locator('[data-act="new"]').first().click(); await page.waitForTimeout(300);
  await fill(page, 'description', 'Equipamento laser (teste E2E)'); await fill(page, 'amountCents', '18.000,00'); await fill(page, 'category', 'Equipamentos'); await page.locator('#modal button[type="submit"]').click(); await page.waitForTimeout(500);
  const e = await page.evaluate(async () => { const { db } = await import('./js/core/db.js'); return db.all('expenses').find((x) => x.description.includes('teste E2E')); });
  ok('Financeiro: despesa acima do limite exige aprovação', e && e.requiresApproval && !e.approvedBy, JSON.stringify({ req: e?.requiresApproval, app: e?.approvedBy }));
  const pay = await page.evaluate(async (id) => { const { db } = await import('./js/core/db.js'); const F = await import('./js/domain/finance.js'); try { F.payExpense(db, id, { date: '2026-12-08', accountId: db.all('financial_accounts')[0].id }); return 'paid'; } catch (err) { return err.message; } }, e.id);
  ok('Financeiro: pagamento bloqueado sem aprovação', /aprova/i.test(pay), pay);
  const priv = await page.evaluate(async () => { const { db } = await import('./js/core/db.js'); return db.all('assets').length + db.all('personal_cards').length; });
  ok('Financeiro: sem acesso ao patrimônio pessoal', priv === 0);
  await go(page, 'conciliacao'); ok('Financeiro: conciliação com sugestões', /Linhas pendentes/i.test(await page.locator('.content').innerText()));
  await go(page, 'controladoria'); ok('Financeiro: DRE gerencial renderiza', /Receita líquida/.test(await page.locator('.content').innerText()));
  ok('Financeiro: sem erros de console', page.errors.length === 0, page.errors.slice(0, 2).join(' | ')); await page.close();
}
// ---------- 4. Educação ----------
{
  const page = await newPage(768, 1000); await persona(page, 'demo-education');
  await go(page, 'cursos'); ok('Educação: turmas com ocupação e ponto de equilíbrio', /Ponto de equilíbrio/.test(await page.locator('.content').innerText()));
  const full = await page.evaluate(async () => { const { db } = await import('./js/core/db.js'); const { enrollStudent } = await import('./js/domain/courses.js'); const cls = db.all('course_classes').map((c) => ({ c, n: db.all('enrollments').filter((e) => e.classId === c.id && e.status !== 'cancelled').length })).find((x) => x.c.capacity && x.n >= x.c.capacity); if (!cls) return 'no-full-class'; const st = db.all('students').find((s) => !db.all('enrollments').some((e) => e.studentId === s.id && e.classId === cls.c.id)); try { enrollStudent(db, { classId: cls.c.id, studentId: st.id }); return 'allowed'; } catch (err) { return err.message; } });
  ok('Educação: turma lotada recusa matrícula', /lotada/i.test(full), full);
  await go(page, 'simulador'); const sim = await page.locator('.content').innerText(); ok('Educação: simulador explica viabilidade', /Resultado individual/.test(sim) && /(Meta viável|Meta não atingida|inviável)/.test(sim));
  const fin = await page.evaluate(async () => { const { db } = await import('./js/core/db.js'); try { db.update('expenses', db.all('expenses')[0].id, { note: 'x' }); return 'allowed'; } catch (e) { return e.name; } }); ok('Educação: não pode alterar despesas da clínica', /Permission/i.test(fin), fin); const navE = await visibleNav(page); ok('Educação: não vê controladoria nem privado', !navE.some((r) => ['controladoria', 'fluxo', 'pessoal', 'auditoria'].includes(r)), navE.join(','));
  const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); ok('Educação 768px: sem rolagem horizontal', ov <= 0, String(ov));
  ok('Educação: sem erros de console', page.errors.length === 0, page.errors.slice(0, 2).join(' | ')); await page.close();
}
// ---------- 5. Parceiro ----------
{
  const page = await newPage(430, 900); await persona(page, 'demo-partner');
  const nav = await page.evaluate(() => [...document.querySelectorAll('.drawer .nav a[href], .sidebar .nav a[href]')].map((a) => a.getAttribute('href').slice(1)));
  ok('Parceiro: navegação restrita a projetos', nav.includes('projetos') && !nav.includes('financeiro') && !nav.includes('pacientes'), nav.join(','));
  const pr = await page.evaluate(async () => { const { db } = await import('./js/core/db.js'); return { visible: db.all('projects').length, sales: db.all('sales').length }; });
  ok('Parceiro: vê somente o projeto compartilhado', pr.visible === 1 && pr.sales === 0, JSON.stringify(pr));
  await go(page, 'projetos'); await page.locator('.card.flat[data-act="open"]').first().click(); await page.waitForTimeout(300); ok('Parceiro: abre projeto com divisão de resultados', /Divisão de resultados/.test(await page.locator('#modal').innerText()));
  ok('Parceiro: sem erros de console', page.errors.length === 0, page.errors.slice(0, 2).join(' | ')); await page.close();
}
// ---------- 6. Operação real: primeiro acesso, login, convite ----------
{
  const page = await newPage(390, 820); await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('rg:workspace', 'real'); }); await page.goto(BASE, { waitUntil: 'networkidle' }); await page.waitForTimeout(300);
  ok('Real: primeiro acesso exige criar conta (sem senha pré-cadastrada)', /Primeiro acesso/.test(await page.locator('.auth').innerText()));
  await page.fill('#auth-form [name=email]', 'renata@exemplo.com'); await page.fill('#auth-form [name=password]', 'Renata#2027forte'); await page.fill('#auth-form [name=password2]', 'Renata#2027forte').catch(() => {}); await page.locator('#auth-form button.btn.primary').click(); await page.waitForTimeout(2500);
  ok('Real: conta criada e entrou na implantação', /Implantação/.test(await page.locator('#page-title').textContent().catch(() => '')), await page.locator('#page-title').textContent().catch(() => ''));
  const weak = await page.evaluate(async () => (await import('./js/core/auth.js')).passwordStrength('123456').length > 0); ok('Real: senha fraca é rejeitada', weak);
  const stored = await page.evaluate(() => localStorage.getItem('rg:auth:users') || Object.keys(localStorage).filter((k) => /auth|users/.test(k)).map((k) => localStorage.getItem(k)).join(''));
  ok('Real: senha não armazenada em texto puro', stored && !stored.includes('Renata#2027forte'));
  await go(page, 'permissoes'); await page.locator('[data-act="invite"]').click(); await page.waitForTimeout(300); await fill(page, 'name', 'Camila Teste'); await fill(page, 'email', 'camila@exemplo.com'); await fill(page, 'role', 'reception'); await page.locator('#modal button[type="submit"]').click(); await page.waitForTimeout(500);
  const code = await page.evaluate(async () => (await import('./js/core/auth.js')).invites().slice(-1)[0]?.code); ok('Real: convite gerado com código', !!code && code.length >= 8, code);
  await page.evaluate(() => document.querySelectorAll('#modal').forEach((m) => m.remove()));
  await page.evaluate(async () => (await import('./js/core/auth.js')).logout()); await page.goto(BASE, { waitUntil: 'networkidle' }); await page.waitForTimeout(300);
  ok('Real: após sair, volta à tela de login', /Entrar/.test(await page.locator('.auth').innerText()));
  await page.locator('[data-act="authMode"][data-arg="invite"]').click(); await page.waitForTimeout(200); await page.fill('#auth-form [name=code]', code); await page.fill('#auth-form [name=password]', 'Camila#2027forte'); await page.locator('#auth-form button.btn.primary').click(); await page.waitForTimeout(2500);
  const who = await page.evaluate(async () => (await import('./js/core/db.js')).getCurrentUser()); ok('Real: convite aceito, recepção autenticada', who && who.role === 'reception', JSON.stringify(who && { role: who.role, name: who.name }));
  await page.evaluate(async () => (await import('./js/core/auth.js')).logout()); await page.goto(BASE, { waitUntil: 'networkidle' }); await page.waitForTimeout(300);
  await page.fill('#auth-form [name=email]', 'renata@exemplo.com'); await page.fill('#auth-form [name=password]', 'errada-errada-1'); await page.locator('#auth-form button.btn.primary').click(); await page.waitForTimeout(1500);
  ok('Real: senha errada não entra', !(await page.evaluate(async () => (await import('./js/core/db.js')).getCurrentUser())));
  await page.fill('#auth-form [name=password]', 'Renata#2027forte'); await page.locator('#auth-form button.btn.primary').click(); await page.waitForTimeout(2000);
  ok('Real: login da proprietária funciona', (await page.evaluate(async () => (await import('./js/core/db.js')).getCurrentUser()))?.role === 'owner');
  await go(page, 'financeiro'); ok('Real: ambiente real começa vazio (sem dados da demonstração)', (await page.evaluate(async () => (await import('./js/core/db.js')).db.all('sales').length)) === 0);
  ok('Real: sem erros de console', page.errors.length === 0, page.errors.slice(0, 2).join(' | ')); await page.close();
}
// ---------- 7. Larguras ----------
for (const w of [360, 390, 430, 768, 1440]) {
  const page = await newPage(w, w < 800 ? 800 : 900); await persona(page, 'demo-owner'); let over = []; for (const r of ['inicio', 'financeiro', 'crm', 'agenda', 'metas', 'cursos', 'controladoria', 'relatorios']) { await go(page, r); const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (ov > 0) over.push(`${r}:${ov}`); }
  ok(`Largura ${w}px: sem rolagem horizontal nas telas principais`, over.length === 0 && page.errors.length === 0, over.join(',') + page.errors.slice(0, 1).join('')); await page.close();
}
await browser.close();
console.log(`\n${results.length - failures}/${results.length} verificações passaram`);
process.exit(failures ? 1 : 0);
