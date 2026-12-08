# Permissões e acessos

Fonte: `app/js/core/permissions.js` (`MATRIX`) — aplicada em **toda** leitura e escrita do `Store` (`canRead`, `can`), não apenas na interface. Tentativas negadas ficam na auditoria (`action: denied`). No Supabase, a função `rg_can` e as políticas RLS replicam a mesma matriz (`supabase/migrations/0001_schema.sql`).

Ações: `view`, `create`, `edit`, `approve`, `reverse` (estornar/cancelar), `archive`, `export`, `share`, `admin`.

| Módulo (grupo) | Proprietária | Admin | Financeiro | Recepção | Marketing | Educação | Parceiro | Auditor |
|---|---|---|---|---|---|---|---|---|
| Administração (configurações, convites) | tudo | ver, criar, editar, arquivar, admin | ver | ver | ver | ver | — | ver |
| Financeiro empresarial (vendas, recebimentos, despesas, conciliação, fechamento) | tudo | ver, criar, editar, aprovar, arquivar, exportar | ver, criar, editar, aprovar, estornar, arquivar, exportar | ver, criar | — | ver | — | ver, exportar |
| Controladoria (DRE, fluxo, rentabilidade) | tudo | ver, exportar | ver, editar, exportar | — | — | — | — | ver, exportar |
| Metas | tudo | CRUD + exportar | CRUD + exportar | ver | ver | ver, criar, editar | — | ver |
| CRM / pacientes | tudo | CRUD + exportar | ver | CRUD | ver, criar, editar | ver | — | — |
| Agenda | tudo | CRUD + exportar | ver | CRUD | ver | ver, criar, editar | — | — |
| Procedimentos / fichas | tudo | CRUD + exportar | ver, editar | ver | ver | ver | — | ver, exportar |
| Estoque | tudo | CRUD + exportar | ver, criar, editar | ver, criar | — | ver | — | ver, exportar |
| Educação | tudo | CRUD + exportar | ver, exportar | ver, criar | ver | ver, criar, editar, aprovar, arquivar, exportar | — | ver, exportar |
| Projetos | tudo | CRUD + exportar | ver | — | ver | ver, criar, editar | ver (somente onde é membro) | ver, exportar |
| Marketing / reputação | tudo | CRUD + exportar | — | ver, criar, editar | ver, criar, editar, aprovar, arquivar, exportar | ver | — | — |
| Equipe / tarefas / processos | tudo | ver, criar, editar, aprovar, arquivar, exportar | ver, criar, editar | ver, criar, editar | ver, criar, editar | ver, criar, editar | ver | ver |
| Renata Time | tudo | ver | — | — | — | — | — | — |
| Renata Private | tudo | — | — | — | — | — | — | — |
| Inteligência (alertas, anomalias) | tudo | ver, criar, editar, arquivar | ver, criar, editar | ver, editar | ver, editar | ver, editar | — | ver |
| Auditoria | tudo | ver, exportar | ver | — | — | — | — | ver, exportar |
| Sistema (automações, integrações, notificações) | todos os perfis (administração de regras exige `admin`) |

Regras adicionais:
* **Parceiro**: além do grupo, o `Store` filtra projetos por `memberIds` (vê apenas os compartilhados) e nada do financeiro da clínica.
* **Privado**: coleções `personal_*`, `assets`, `liabilities`, `health_entries`, `habits`, `personal_goals`, `retrospectives` são `private` e só a proprietária lê/escreve, independentemente do grupo.
* **Registros travados por fechamento**: qualquer edição exige justificativa (`reason`), gravada na auditoria.
* **Registros financeiros confirmados** não podem ser arquivados: use estorno/cancelamento.

## Contas, convites, sessões
* Sem senha pré-cadastrada: a proprietária cria a conta no primeiro acesso.
* Convites com código de 8 caracteres, válidos por 7 dias, revogáveis; a pessoa define a própria senha (política: 10+ caracteres com letras, números e símbolo).
* Senhas: PBKDF2-SHA256, 120 mil iterações, salt aleatório; nunca em texto puro.
* Bloqueio após 5 tentativas (15 min); sessões com expiração (8 h ou 30 dias com "manter conectada"); encerramento individual de sessões; desativação de usuário revoga sessões.
* Recuperação de senha por código gerado pela proprietária (24 h) — não há servidor de e-mail.
* MFA: **não disponível** na versão local (exige backend).
