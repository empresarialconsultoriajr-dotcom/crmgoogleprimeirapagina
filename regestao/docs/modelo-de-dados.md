# Modelo de dados

Coleções locais (`app/js/core/schema.js`) ↔ tabelas Postgres (`supabase/migrations/0001_schema.sql`). Todo registro tem `id`, `createdAt`, `updatedAt`, `archivedAt?`, `archiveReason?`; financeiros têm `lockedAt?` após fechamento.

```mermaid
erDiagram
  ORGANIZATION ||--o{ UNIT : possui
  ORGANIZATION ||--o{ PROFILE : "usuários (owner, admin, finance, reception, marketing, education, partner, auditor)"
  PROFILE ||--o{ INVITE : convida
  ORGANIZATION ||--o{ FINANCIAL_ACCOUNT : contas
  ORGANIZATION ||--o{ COST_CENTER : "centros de custo"
  CONTACT ||--o{ LEAD : "jornada CRM"
  LEAD ||--o{ LEAD_STAGE_HISTORY : etapas
  CONTACT ||--o{ INTERACTION : interações
  CONTACT ||--o{ APPOINTMENT : agenda
  APPOINTMENT ||--o{ APPOINTMENT_HISTORY : eventos
  CONTACT ||--o{ WAITLIST : espera
  CONTACT ||--o{ SALE : contrata
  STUDENT ||--o{ SALE : "matrícula gera venda"
  PROCEDURE ||--o{ SALE : procedimento
  PROCEDURE ||--o{ PROCEDURE_COST_VERSION : "fichas versionadas"
  PROCEDURE_COST_VERSION }o--o{ INVENTORY_ITEM : insumos
  INVENTORY_ITEM ||--o{ INVENTORY_MOVEMENT : movimentos
  SUPPLIER ||--o{ INVENTORY_MOVEMENT : fornece
  SUPPLIER ||--o{ EXPENSE : cobra
  SALE ||--|{ INSTALLMENT : parcelas
  PAYMENT ||--|{ PAYMENT_ALLOCATION : aloca
  INSTALLMENT ||--o{ PAYMENT_ALLOCATION : recebe
  PAYMENT ||--o{ REVERSAL : estornos
  FINANCIAL_ACCOUNT ||--o{ PAYMENT : entra
  FINANCIAL_ACCOUNT ||--o{ EXPENSE : sai
  FINANCIAL_ACCOUNT ||--o{ TRANSFER : "de / para"
  FINANCIAL_ACCOUNT ||--o{ BANK_TRANSACTION : extrato
  BANK_TRANSACTION ||--o| RECONCILIATION : concilia
  DAILY_CLOSING }o--|| PROFILE : responsável
  FINANCIAL_GOAL }o--|| ORGANIZATION : metas
  COURSE ||--o{ COURSE_CLASS : turmas
  COURSE_CLASS ||--o{ ENROLLMENT : matrículas
  STUDENT ||--o{ ENROLLMENT : aluno
  ENROLLMENT ||--|| SALE : venda
  COURSE_CLASS ||--o{ COURSE_COST : custos
  COURSE_CLASS ||--o{ MODEL_PATIENT_REGISTRATION : "pacientes modelo"
  PROJECT ||--o{ PROJECT_ENTRY : lançamentos
  PROJECT ||--o{ PROJECT_DECISION : decisões
  PROJECT }o--o{ PROFILE : membros
  PROJECT_ENTRY }o--o| COURSE_CLASS : "turma vinculada"
  EMPLOYEE ||--o{ TASK : responsável
  TASK ||--o{ TASK_EVENT : histórico
  ROUTINE }o--|| EMPLOYEE : "por perfil"
  CONTENT_ITEM }o--|| EMPLOYEE : responsável
  MARKETING_METRIC }o--|| ORGANIZATION : mensal
  REVIEW_REQUEST }o--|| CONTACT : avaliação
  ALERT ||--o| TASK : "vira tarefa"
  AUTOMATION_RULE ||--o{ AUTOMATION_RUN : execuções
  ANOMALY }o--o{ PAYMENT : referencia
  PROFILE ||--o{ TIME_ENTRY : "Renata Time (owner)"
  PROFILE ||--o{ PERSONAL_ACCOUNT : "privado (owner)"
  PERSONAL_ACCOUNT ||--o{ PERSONAL_TRANSACTION : lançamentos
  PERSONAL_CARD ||--o{ PERSONAL_CARD_PURCHASE : compras
  PERSONAL_TRANSACTION }o--o| PERSONAL_CARD : "pagamento de fatura"
  PROFILE ||--o{ ASSET : ativos
  PROFILE ||--o{ LIABILITY : passivos
  PROFILE ||--o{ HEALTH_ENTRY : saúde
  PROFILE ||--o{ HABIT : hábitos
  PROFILE ||--o{ PERSONAL_GOAL : "Vision 2027"
  PROFILE ||--o{ RETROSPECTIVE : mensal
  ORGANIZATION ||--o{ AUDIT_EVENT : "trilha imutável"
  ORGANIZATION ||--o{ NOTIFICATION : notificações
  ORGANIZATION ||--o{ REPORT_EXPORT : exportações
  ORGANIZATION ||--o{ INTEGRATION_CONNECTION : integrações
  ORGANIZATION ||--o{ SETTING : configurações
```

## Invariantes garantidas no código
* `sale.contractedCents = grossCents − discountCents`; Σ planos = contratado; Σ parcelas = contratado.
* `sale.paidCents = Σ alocações − estornos`; `installment.status` deriva do saldo (`paid`, `partial`, `overdue`, `open`).
* Pagamento nunca excede o saldo das parcelas; `idempotencyKey` único por recebimento.
* Despesa paga uma única vez; `requiresApproval` ⇒ `approvedBy` antes de `paid`.
* `audit_events` é apenas inserção (sem update/delete; trigger no Postgres).
* Coleções `private` nunca saem do escopo da proprietária (local: `Store.canRead`; remoto: RLS `owner_id = auth.uid()`).
* Registros com `lockedAt` exigem `reason` para alterar.

## Entidades por ambiente
* **Executive**: `financial_goals`, `alerts`, `settings` (calendário, pesos, regras).
* **Business**: `financial_accounts`, `cost_centers`, `suppliers`, `sales`, `installments`, `payments`, `payment_allocations`, `reversals`, `expenses`, `transfers`, `bank_transactions`, `reconciliations`, `daily_closings`, `procedures`, `procedure_cost_versions`, `inventory_items`, `inventory_movements`.
* **Operations**: `contacts`, `leads`, `lead_stage_history`, `interactions`, `appointments`, `appointment_history`, `waitlist`, `employees`, `tasks`, `task_events`, `routines`, `review_requests`, `time_entries`.
* **Growth**: `courses`, `course_classes`, `students`, `enrollments`, `course_costs`, `model_patient_registrations`, `projects`, `project_members`, `project_entries`, `project_decisions`, `content_items`, `marketing_metrics`.
* **Private**: `personal_accounts`, `personal_transactions`, `personal_budgets`, `personal_cards`, `personal_card_purchases`, `assets`, `liabilities`, `health_entries`, `habits`, `personal_goals`, `retrospectives`.
* **Intelligence & Security**: `anomalies`, `automation_rules`, `automation_runs`, `notifications`, `report_exports`, `integration_connections`, `audit_events`, `users`, `invites`, `idempotency`.
