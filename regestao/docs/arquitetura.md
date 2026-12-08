# Arquitetura

## Visão geral
PWA estática (HTML + CSS + ES Modules), sem etapa de build e sem dependências de runtime. Publicada em CDN (Netlify). Todo o processamento ocorre no navegador; os dados ficam no dispositivo (`localStorage`) até que o backend Supabase seja ativado (migração pronta em `supabase/migrations/0001_schema.sql`).

```
app/
  index.html            shell, fontes, manifest, boot
  sw.js                 service worker (cache do shell; nunca dados)
  manifest.webmanifest  PWA (ícones, cor, standalone)
  css/app.css           design system (tokens, componentes, responsivo)
  js/
    app.js              roteador por hash, sessão, ciclo de inteligência, shell (topbar, drawer, busca, ação rápida)
    core/
      schema.js         coleções, flags (financial, private, locked)
      db.js             persistência (localStorage) por workspace (demo / real), versionamento
      store.js          camada de acesso: RBAC em cada leitura/escrita, auditoria imutável, tx(), idempotent()
      permissions.js    matriz de permissões (perfil × grupo × ação)
      auth.js           contas locais (PBKDF2), convites, sessões, bloqueio, recuperação; identidade Claude (modo nuvem)
      cloud.js          sincronização com a base do artefato Claude (fila persistente, fusão por updatedAt, auditoria por aparelho/dia)
      money.js / dates.js  centavos, formatação pt-BR, dias úteis, feriados
    domain/
      finance.js        vendas, parcelas, recebimentos, estornos, despesas, transferências, fechamento, conciliação, DRE, fluxo
      goals.js          Goal Intelligence
      procedures.js     fichas de custo versionadas, rentabilidade
      courses.js        turmas, matrículas, ponto de equilíbrio, simulador
      personal.js       finanças pessoais, cartões, patrimônio
      time.js           Renata Time
      metrics.js        registro único de indicadores (METRICS)
      healthscore.js    Business Health Score
      alerts.js         motor de alertas + anomalias
      intelligence.js   RG Intelligence (regras; respostas com fonte)
      reports.js        relatórios, CSV, texto WhatsApp
      seed.js           dados de demonstração (rotulados)
    ui/
      dom.js            h/esc/raw/icon
      components.js     kpi, card, table, kv, chip, progress, tabs, modal, openForm, confirmDialog, periodBar
      charts.js         SVG: barras, linhas, donut, sparkline, anel
      crud.js           fábrica crudView
    views/
      index.js          registro de rotas → view
      auth.js exec.js business.js ops.js growth.js private.js intel.js quick.js search.js forms.js
```

## Fluxo de uma ação
Clique (`data-act`) → `app.js` resolve a ação na view ou nas ações globais → função de domínio → `Store` valida permissão, trava de fechamento e invariantes → grava via `tx()` (atômico; reverte em erro) → `audit_events` recebe before/after → `rg:render` reexecuta `intelligenceCycle()` (alertas, anomalias, automações, health score) e renderiza a view.

## Nuvem
Quando a página roda dentro do artefato Claude (`window.claude.use`), `cloud.js` liga o Store à base de dados do artefato: cada flush do Store enfileira os registros alterados; `pullAll` lê e funde as coleções. Fora do artefato (Netlify), o módulo fica inativo e tudo permanece local. Detalhes em `nuvem.md`.

## Workspaces
`demo` (dados ilustrativos, faixa visível, reset a qualquer momento) e `real` (começa vazio; conta criada no primeiro acesso). Nunca se misturam: chaves de armazenamento distintas e seed só no demo.

## Camada de dados remota (preparada)
Supabase/Postgres com RLS espelhando a matriz (`rg_can`), trigger que proíbe update/delete em `audit_events`, tabelas privadas com `owner_id = auth.uid()`. A troca do adaptador `db.js` por um cliente Supabase mantém `Store` e domínio intactos (interfaces `list/get/insert/update/setSetting`). Passos em `docs/deploy.md`.

## Decisões
* **Sem framework**: menor superfície, carregamento < 300 KB sem fontes, auditável linha a linha.
* **Centavos inteiros**: elimina erro de ponto flutuante em dinheiro.
* **Cálculo único por indicador**: `METRICS` é a fonte para painéis, relatórios, IA e drill-down.
* **Regras explicáveis**: toda resposta da RG Intelligence cita o indicador e o período; não há modelo de linguagem embutido.
* **Falha visível**: erros de ação exibem toast com a causa; estados vazios explicam o próximo passo; nenhum dado inventado.
