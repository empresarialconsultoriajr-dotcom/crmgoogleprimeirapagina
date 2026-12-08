// Teste da sincronização com a base em nuvem usando uma nuvem simulada (window.claude falso, dados guardados no Node).
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node-tools/node_modules/playwright/index.js')); }
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8080/index.html';
let failures = 0; const ok = (n, c, d = '') => { if (!c) failures++; console.log(`${c ? '✔' : '✘'} ${n}${d ? ' — ' + d : ''}`); };
const cloudStore = new Map(); let failWrites = false; let writes = 0;
const browser = await chromium.launch();
async function newPage(identity) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }); const page = await ctx.newPage(); page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  await page.exposeFunction('__cloudCall', async (op, path, data) => {
    if (op === 'get') { const d = cloudStore.get(path); return d ? { exists: true, data: d } : { exists: false }; }
    if (op === 'list') { const pre = path + '/'; return [...cloudStore.entries()].filter(([k]) => k.startsWith(pre) && !k.slice(pre.length).includes('/')).map(([k, v]) => ({ id: k.slice(pre.length), data: v })); }
    if (op === 'set') { if (failWrites) throw new Error('unavailable'); writes++; cloudStore.set(path, JSON.parse(JSON.stringify(data))); return true; }
    if (op === 'delete') { if (failWrites) throw new Error('unavailable'); cloudStore.delete(path); return true; }
  });
  await page.addInitScript((id) => {
    const snap = (r) => ({ id: r.path.split('/').pop(), exists: r.exists, data: () => r.data, metadata: { fromCache: false, hasPendingWrites: false } });
    const wrap = (p) => p.catch((e) => { const err = new Error(e.message); err.code = /unavailable/.test(e.message) ? 'unavailable' : 'invalid_argument'; throw err; });
    const doc = (path) => ({ id: path.split('/').pop(), path, get: async () => snap({ ...(await window.__cloudCall('get', path)), path }), set: (d) => wrap(window.__cloudCall('set', path, d)), delete: () => wrap(window.__cloudCall('delete', path)), collection: (c) => col(path + '/' + c) });
    const col = (path) => ({ path, doc: (idd) => doc(path + '/' + (idd || Math.random().toString(36).slice(2))), get: async () => { const rows = await window.__cloudCall('list', path); return { docs: rows.map((r) => snap({ path: path + '/' + r.id, exists: true, data: r.data })), size: rows.length, empty: !rows.length }; } });
    window.__downloads = [];
    const caps = {
      db: { doc, collection: col },
      user: { id: async () => id.id, isOwner: async () => id.isOwner, canEdit: async () => id.isOwner, can: async () => true, me: async () => ({ id: id.id, isOwner: id.isOwner, canEdit: id.isOwner, name: id.name, avatarUrl: '', color: '#000', email: null }) },
      downloads: { save: async ({ filename }) => { window.__downloads.push(filename); } },
    };
    window.claude = { use: async (n) => caps[n] || null };
  }, identity);
  return page;
}
const OWNER = { id: 'u_owner', isOwner: true, name: 'Renata' }; const STAFF = { id: 'u_staff', isOwner: false, name: 'Camila' };
const wait = (page, ms) => page.waitForTimeout(ms);
async function waitFor(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 150)); } return false; }

// 1. proprietária: reconhecida pela conta Claude, ambiente real por padrão, nuvem sincronizada
{
  const page = await newPage(OWNER);
  await page.goto(BASE, { waitUntil: 'networkidle' }); await wait(page, 1200);
  const ws = await page.evaluate(() => localStorage.getItem('rg:workspace'));
  ok('Nuvem: ambiente real é o padrão no artefato', ws === 'real');
  const title = await page.locator('#page-title').textContent().catch(() => '');
  ok('Nuvem: proprietária reconhecida sem senha (dashboard renderizado)', !!title && title.trim().length > 0, title);
  const chipTxt = await page.locator('#cloud-state').textContent().catch(() => '');
  ok('Nuvem: indicador mostra sincronização', /sincronizada|Enviando/.test(chipTxt), chipTxt);
  ok('Nuvem: conta da proprietária foi gravada na nuvem', await waitFor(() => cloudStore.has('real_kv/rg:auth:users')));
  // lançamento real → nuvem
  const saleId = await page.evaluate(async () => { const { db } = await import('./js/core/db.js'); const Fin = await import('./js/domain/finance.js'); const { C } = await import('./js/core/money.js'); const { todayISO, addMonths } = await import('./js/core/dates.js'); const T = todayISO(); const acc = db.insert('financial_accounts', { name: 'Conta teste', type: 'bank', openingCents: 0 }); const s = Fin.createSale(db, { grossCents: C(12000), discountCents: 0, contractDate: T, plans: [{ method: 'pix', amountCents: C(2000), paidNow: true, accountId: acc.id }, { method: 'credit', amountCents: C(10000), installments: 10, firstDue: addMonths(T, 1), accountId: acc.id }] }); return s.id; });
  ok('Nuvem: venda enviada à base', await waitFor(() => cloudStore.has('real_sales/' + saleId)), saleId);
  ok('Nuvem: 11 parcelas enviadas', await waitFor(() => [...cloudStore.keys()].filter((k) => k.startsWith('real_installments/')).length === 11));
  ok('Nuvem: auditoria enviada (documento por aparelho/dia)', await waitFor(() => [...cloudStore.keys()].some((k) => k.startsWith('real_audit_events/') && (cloudStore.get(k).events || []).some((e) => e.collection === 'sales'))));
  await waitFor(async () => (await page.locator('#cloud-state').textContent()) === 'Nuvem sincronizada');
  ok('Nuvem: fila zerada após envio', (await page.locator('#cloud-state').textContent()) === 'Nuvem sincronizada');
  // convite para colaboradora
  const code = await page.evaluate(async () => { const A = await import('./js/core/auth.js'); return A.createInvite({ name: 'Camila', email: 'camila@clinica.com', role: 'reception', createdBy: 'owner' }).code; });
  ok('Nuvem: convite enviado à base', await waitFor(() => (cloudStore.get('real_kv/rg:auth:invites')?.items || []).some((i) => i.code === code)));
  // exportação via capacidade downloads
  await page.evaluate(() => { location.hash = '#financeiro'; }); await wait(page, 500);
  await page.locator('[data-act="exportSales"]').first().click().catch(() => {}); await wait(page, 500);
  const dl = await page.evaluate(() => window.__downloads);
  ok('Nuvem: exportação usa a capacidade downloads', dl.length > 0, dl.join(','));
  // offline: gravações falham → pendentes; depois voltam
  failWrites = true;
  await page.evaluate(async () => { const { db } = await import('./js/core/db.js'); db.insert('contacts', { name: 'Paciente Offline', phone: '11999990000' }); });
  ok('Nuvem: sem conexão mostra pendentes', await waitFor(async () => /Sem conexão|Enviando/.test(await page.locator('#cloud-state').textContent())), await page.locator('#cloud-state').textContent());
  failWrites = false;
  ok('Nuvem: pendentes enviados quando a conexão volta', await waitFor(() => [...cloudStore.values()].some((v) => v.name === 'Paciente Offline'), 15000));
  ok('Nuvem: sem erros de console (proprietária)', page.errors.length === 0, page.errors.join(' | ').slice(0, 300));
  // 2. novo aparelho (localStorage vazio) → dados restaurados da nuvem
  const page2 = await newPage(OWNER);
  await page2.goto(BASE, { waitUntil: 'networkidle' }); await wait(page2, 1500);
  const restored = await page2.evaluate(async () => { const { db } = await import('./js/core/db.js'); return { sales: db.all('sales').length, inst: db.all('installments').length, contacts: db.all('contacts').length, audit: db.all('audit_events').length, user: (await import('./js/core/db.js')).getCurrentUser()?.role }; });
  ok('Nuvem: outro aparelho lê venda, parcelas e contato da nuvem', restored.sales === 1 && restored.inst === 11 && restored.contacts === 1, JSON.stringify(restored));
  ok('Nuvem: auditoria restaurada', restored.audit > 0, String(restored.audit));
  ok('Nuvem: mesma proprietária (perfil owner) no outro aparelho', restored.user === 'owner');
  const usersCloud = cloudStore.get('real_kv/rg:auth:users').items;
  ok('Nuvem: um único perfil de proprietária (sem duplicar entre aparelhos)', usersCloud.filter((u) => u.role === 'owner').length === 1, String(usersCloud.length));
  ok('Nuvem: nenhum hash de senha na base', !JSON.stringify(usersCloud).includes('passwordHash'));
  // 3. colaboradora com conta Claude: precisa vincular convite
  const page3 = await newPage(STAFF);
  await page3.goto(BASE, { waitUntil: 'networkidle' }); await wait(page3, 1500);
  const t3 = await page3.locator('body').innerText();
  ok('Nuvem: conta não vinculada vê tela de vínculo (sem senha)', /Vincular acesso/.test(t3) && !/Senha/.test(t3));
  await page3.locator('#auth-form [name="code"]').fill(code); await page3.locator('#auth-form button').click(); await wait(page3, 1200);
  const t3b = await page3.locator('#page-title').textContent().catch(() => '');
  ok('Nuvem: convite vinculado, recepção entra na jornada', /jornada/i.test(t3b), t3b);
  const navs = await page3.evaluate(() => [...document.querySelectorAll('.nav a[href]')].map((a) => a.getAttribute('href').slice(1)));
  ok('Nuvem: recepção não vê controladoria nem privado', !navs.includes('controladoria') && !navs.includes('pessoal'));
  ok('Nuvem: vínculo da colaboradora gravado na base', await waitFor(() => (cloudStore.get('real_kv/rg:auth:users')?.items || []).some((u) => u.cloudId === 'u_staff' && u.role === 'reception')));
  ok('Nuvem: sem erros de console (colaboradora)', page3.errors.length === 0, page3.errors.join(' | ').slice(0, 300));
  // 4. demonstração continua local e não sincroniza
  const before = writes;
  await page2.evaluate(() => { document.querySelector('[data-act="toDemo"]') ? document.querySelector('[data-act="toDemo"]').click() : (location.hash = '#configuracoes'); }); await wait(page2, 800);
  await page2.evaluate(async () => { const m = await import('./js/core/db.js'); if (m.activeWorkspace() !== 'demo') { m.setWorkspace('demo'); window.dispatchEvent(new Event('rg:workspace')); } }); await wait(page2, 1500);
  const demoOk = await page2.evaluate(async () => { const m = await import('./js/core/db.js'); m.setDemoPersona('demo-owner'); window.dispatchEvent(new Event('rg:render')); await new Promise((r) => setTimeout(r, 300)); return m.isDemo() && m.db.all('sales').length > 1 && /demonstração/i.test(document.body.innerText); });
  ok('Nuvem: demonstração continua disponível (semeada localmente)', demoOk);
  ok('Nuvem: demonstração não envia nada à base', !([...cloudStore.keys()].some((k) => k.startsWith('demo_'))));
}
await browser.close();
console.log(`\n${failures ? 'FALHAS: ' + failures : 'Nuvem simulada: todos os testes passaram'}`); process.exit(failures ? 1 : 0);
