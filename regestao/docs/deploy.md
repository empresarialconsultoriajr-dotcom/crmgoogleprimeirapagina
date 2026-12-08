# Publicação e infraestrutura

## Estado atual

* **Front-end estático / PWA** publicado na Netlify a partir da pasta `regestao/app` (ver `netlify.toml` na raiz do repositório).
* **Persistência local**: todos os dados ficam no `localStorage` do navegador do dispositivo (espaço de trabalho `demo` e `real` separados).
* **Autenticação local**: contas, convites e sessões ficam no dispositivo; senhas são armazenadas apenas como PBKDF2-SHA256 (120 mil iterações).
* **Supabase**: esquema e políticas RLS preparados em `supabase/migrations/0001_schema.sql`, **não aplicados** (exige projeto e credenciais da proprietária).

## Publicar / republicar na Netlify

1. Com a Netlify CLI: `netlify deploy --prod --dir=regestao/app` (ou `netlify deploy --prod` usando o `netlify.toml`).
2. Pela interface: Site → Deploys → arrastar a pasta `regestao/app`.
3. Pelo Git: conecte o repositório; `publish = regestao/app`, sem comando de build.

Os cabeçalhos em `netlify.toml` aplicam `Cache-Control` curto para `index.html` e `sw.js` e longo para `css/js/icons`, além de cabeçalhos de segurança (`X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, CSP compatível com Google Fonts).

## Rodar localmente

```bash
cd regestao && npm run serve   # http://localhost:8080
```
Service worker só é registrado em `https:` (ou localhost); em `file://` o app funciona sem PWA.

## Alternativas de hospedagem
Qualquer hospedagem estática serve (Vercel, Cloudflare Pages, GitHub Pages, S3+CloudFront). Requisitos: servir `index.html`, `manifest.webmanifest` e `sw.js` com HTTPS.

## Migração para Supabase (quando houver credenciais)

1. Criar projeto no Supabase; executar `supabase/migrations/0001_schema.sql` (SQL Editor ou `supabase db push`).
2. Em Authentication, habilitar e-mail/senha e (opcional) MFA TOTP; desativar cadastro público (convites são criados pela proprietária).
3. Criar a organização e o perfil `owner` da Dra. Renata (`organizations`, `profiles`).
4. Implementar o adaptador remoto em `app/js/core/store.js` (`Store` → `RemoteStore`) usando `@supabase/supabase-js`: mesma interface (`all/get/insert/update/archive/tx`), mapeando coleções para tabelas e `data` jsonb; as políticas RLS replicam a matriz de `permissions.js` (função `rg_can`).
5. Importar os dados: `Configurações → Exportar backup (JSON)` gera o arquivo; um script de importação (a escrever) insere cada coleção na tabela correspondente com `org_id`.
6. Integrações (WhatsApp, Google Calendar, Open Finance, adquirentes, Instagram, e-mail, IA) exigem credenciais próprias; o módulo Integrações lista o requisito de cada uma.

## Variáveis e segredos
Nenhum segredo é necessário na versão atual. Para Supabase: `SUPABASE_URL` e `SUPABASE_ANON_KEY` (públicos por design; a segurança vem do RLS). Nunca colocar service-role key no front-end.

## Versão em nuvem (artefato Claude)
Publicada a partir de `regestao/app` como artefato com as capacidades `db`, `user` e `downloads` (regras owner-only nas coleções privadas). Link: https://claude.ai/artifact/3K4wdm84Gs1jJ1MNTP1v6Q. Para atualizar: republicar os arquivos de `regestao/app` no mesmo artefato (os dados na base são preservados entre versões).

## Publicação atual (Netlify)
* **URL**: https://regestao-renata.netlify.app (HTTPS, HSTS, cabeçalhos de segurança e CSP ativos).
* Projeto Netlify `regestao-renata` (time `empresarialconsultoriajr`), publicado por upload direto em 08/12/2026 a partir deste repositório, usando o `netlify.toml` da raiz (`publish = "regestao/app"`).
* Verificação feita na URL publicada: 53/53 verificações E2E (Playwright/Chromium), manifest, service worker e ícones servidos com os tipos corretos, sem erros de console a 390 px e 1440 px.
* Para atualizar: `netlify deploy --prod` (CLI) ou conectar o repositório GitHub ao projeto em app.netlify.com → Site configuration → Build & deploy (branch `claude/bold-bell-t20spa` ou `main`, sem comando de build, diretório `regestao/app`). Após conectar, cada push publica automaticamente.
