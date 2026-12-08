-- RG | Regestão Renata — esquema Postgres (Supabase) com RLS.
-- Estado: PREPARADO, NÃO APLICADO. A aplicação publicada opera com persistência local; este arquivo documenta a migração
-- para backend real. Cada coleção local vira uma tabela com o mesmo nome; registros guardam o JSON do app em `data`
-- (colunas críticas são extraídas para índices e políticas). Valores monetários em centavos (bigint).

create extension if not exists pgcrypto;

-- ---------- organizações, unidades, usuários ----------
create table if not exists organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  tz text not null default 'America/Sao_Paulo',
  currency text not null default 'BRL',
  created_at timestamptz not null default now()
);
create table if not exists units (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  name text not null, city text, address text,
  archived_at timestamptz
);
-- perfis: um por auth.users; o papel define a matriz de permissões (espelho de app/js/core/permissions.js)
create type user_role as enum ('owner','admin','finance','reception','marketing','education','partner','auditor');
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  org_id uuid not null references organizations(id) on delete cascade,
  name text not null,
  role user_role not null,
  active boolean not null default true,
  photo_url text,
  created_at timestamptz not null default now()
);
create table if not exists invites (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  email text not null, name text not null, role user_role not null,
  code_hash text not null, expires_at timestamptz not null, used_at timestamptz, revoked_at timestamptz,
  created_by uuid references profiles(id), created_at timestamptz not null default now()
);

-- ---------- função genérica de tabela de domínio ----------
-- Cada tabela: id, org_id, data jsonb (registro como no app), created_at/updated_at, archived_at + colunas extraídas.
create or replace function rg_touch() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ---------- financeiro ----------
create table if not exists financial_accounts (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, name text not null, type text not null default 'bank', opening_balance_cents bigint not null default 0, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists cost_centers (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, name text not null, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists suppliers (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, name text not null, category text, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists contacts (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, name text not null, phone text, channel text, consent_contact boolean not null default false, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists students (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, name text not null, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists procedures (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, name text not null, price_cents bigint not null, duration_min int not null default 60, active boolean not null default true, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists procedure_cost_versions (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, procedure_id uuid not null references procedures(id), valid_from date not null, data jsonb not null default '{}', created_at timestamptz default now());
create table if not exists sales (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, contact_id uuid references contacts(id), student_id uuid references students(id), procedure_id uuid references procedures(id), class_id uuid, contract_date date not null, service_date date, gross_cents bigint not null, discount_cents bigint not null default 0, contracted_cents bigint not null, paid_cents bigint not null default 0, status text not null default 'open', data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz, check (contracted_cents = gross_cents - discount_cents));
create table if not exists installments (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, sale_id uuid not null references sales(id), number int not null, total int not null, due_date date not null, amount_cents bigint not null, method text not null, status text not null default 'open', data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now());
create table if not exists payments (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, date date not null, method text not null, account_id uuid references financial_accounts(id), amount_cents bigint not null, fee_cents bigint not null default 0, net_cents bigint not null, anticipation boolean not null default false, idempotency_key text, locked_at timestamptz, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), unique (org_id, idempotency_key));
create table if not exists payment_allocations (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, payment_id uuid not null references payments(id), installment_id uuid not null references installments(id), sale_id uuid not null references sales(id), amount_cents bigint not null, created_at timestamptz default now());
create table if not exists reversals (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, payment_id uuid not null references payments(id), date date not null, amount_cents bigint not null, reason text not null, data jsonb not null default '{}', created_at timestamptz default now());
create table if not exists expenses (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, description text not null, category text not null, supplier_id uuid references suppliers(id), cost_center_id uuid references cost_centers(id), competence date, due_date date not null, amount_cents bigint not null, status text not null default 'open', paid_date date, paid_cents bigint, requires_approval boolean not null default false, approved_by uuid references profiles(id), locked_at timestamptz, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists transfers (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, from_account_id uuid references financial_accounts(id), to_account_id uuid references financial_accounts(id), date date not null, amount_cents bigint not null, data jsonb not null default '{}', created_at timestamptz default now());
create table if not exists bank_transactions (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, account_id uuid references financial_accounts(id), date date not null, amount_cents bigint not null, description text, source text, reconciled_with uuid, reconciled_type text, data jsonb not null default '{}', created_at timestamptz default now());
create table if not exists reconciliations (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, bank_id uuid references bank_transactions(id), internal_type text, internal_id uuid, divergence boolean not null default false, note text, confirmed_by uuid references profiles(id), confirmed_at timestamptz default now());
create table if not exists daily_closings (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, date date not null, status text not null default 'open', responsible_id uuid references profiles(id), quality int, data jsonb not null default '{}', closed_at timestamptz, created_at timestamptz default now(), updated_at timestamptz default now(), unique (org_id, date));
create table if not exists financial_goals (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, title text not null, type text not null, period text not null, target numeric not null, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
-- ---------- operação ----------
create table if not exists leads (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, contact_id uuid references contacts(id), stage text not null, owner_id uuid, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists lead_stage_history (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, lead_id uuid references leads(id), from_stage text, to_stage text not null, at timestamptz not null default now(), by_user uuid references profiles(id));
create table if not exists interactions (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, contact_id uuid references contacts(id), lead_id uuid references leads(id), type text, note text, at timestamptz not null default now(), data jsonb not null default '{}');
create table if not exists appointments (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, contact_id uuid references contacts(id), procedure_id uuid references procedures(id), professional_id uuid, unit_id uuid references units(id), type text not null, title text not null, date date not null, start_time time not null, duration_min int not null, status text not null default 'scheduled', confirmed boolean default false, sale_id uuid references sales(id), data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists appointment_history (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, appointment_id uuid references appointments(id), at timestamptz default now(), event text, reason text, by_user text);
create table if not exists waitlist (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, contact_id uuid references contacts(id), procedure_id uuid references procedures(id), status text default 'waiting', since date, consent boolean default false, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now());
create table if not exists inventory_items (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, name text not null, unit text, cost_cents bigint not null default 0, min_qty numeric default 0, supplier_id uuid references suppliers(id), data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists inventory_movements (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, item_id uuid references inventory_items(id), type text not null, qty numeric not null, date date not null, unit_cost_cents bigint, lot text, expiry date, data jsonb not null default '{}', created_at timestamptz default now());
create table if not exists employees (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, name text not null, role user_role, title text, user_id uuid references profiles(id), active boolean default true, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists tasks (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, title text not null, assignee_id uuid, due_date date, priority text, status text default 'todo', data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists task_events (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, task_id uuid references tasks(id), at timestamptz default now(), event text, by_user text, kind text);
create table if not exists routines (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, name text not null, role user_role, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists time_entries (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, user_id uuid references profiles(id), date date not null, category text not null, minutes int not null, note text, created_at timestamptz default now(), updated_at timestamptz default now());
create table if not exists review_requests (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, contact_id uuid references contacts(id), channel text, requested_at date, status text, rating int, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now());
-- ---------- growth ----------
create table if not exists courses (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, name text not null, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists course_classes (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, course_id uuid references courses(id), name text not null, start_date date not null, end_date date, capacity int, price_cents bigint, partner_id uuid, partner_share_pct numeric default 0, status text default 'open', data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists enrollments (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, class_id uuid references course_classes(id), student_id uuid references students(id), sale_id uuid references sales(id), date date, status text default 'active', data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), unique (class_id, student_id));
create table if not exists course_costs (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, class_id uuid references course_classes(id), kind text, description text, amount_cents bigint not null, created_at timestamptz default now());
create table if not exists model_patient_registrations (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, class_id uuid references course_classes(id), name text not null, status text, consent boolean default false, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists projects (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, name text not null, status text default 'active', member_ids uuid[] not null default '{}', data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists project_entries (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, project_id uuid references projects(id), kind text, date date, amount_cents bigint default 0, data jsonb not null default '{}', created_at timestamptz default now());
create table if not exists project_decisions (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, project_id uuid references projects(id), at date, text text not null, by_user text, created_at timestamptz default now());
create table if not exists content_items (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, title text not null, channel text, stage text, due_date date, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists marketing_metrics (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, month text not null, channel text not null, data jsonb not null default '{}', created_at timestamptz default now(), unique (org_id, month, channel));
-- ---------- privado (somente proprietária) ----------
create table if not exists personal_accounts (id uuid primary key default gen_random_uuid(), owner_id uuid not null references profiles(id) on delete cascade, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists personal_transactions (id uuid primary key default gen_random_uuid(), owner_id uuid not null references profiles(id) on delete cascade, kind text not null, date date not null, amount_cents bigint not null, category text, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists personal_budgets (id uuid primary key default gen_random_uuid(), owner_id uuid not null references profiles(id) on delete cascade, category text not null, limit_cents bigint not null, month text, created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists personal_cards (id uuid primary key default gen_random_uuid(), owner_id uuid not null references profiles(id) on delete cascade, name text not null, limit_cents bigint, closing_day int, due_day int, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists personal_card_purchases (id uuid primary key default gen_random_uuid(), owner_id uuid not null references profiles(id) on delete cascade, card_id uuid references personal_cards(id), date date not null, amount_cents bigint not null, installments int default 1, category text, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists assets (id uuid primary key default gen_random_uuid(), owner_id uuid not null references profiles(id) on delete cascade, name text not null, type text, value_cents bigint not null, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists liabilities (id uuid primary key default gen_random_uuid(), owner_id uuid not null references profiles(id) on delete cascade, name text not null, type text, value_cents bigint not null, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists health_entries (id uuid primary key default gen_random_uuid(), owner_id uuid not null references profiles(id) on delete cascade, date date not null, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now());
create table if not exists habits (id uuid primary key default gen_random_uuid(), owner_id uuid not null references profiles(id) on delete cascade, name text not null, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists personal_goals (id uuid primary key default gen_random_uuid(), owner_id uuid not null references profiles(id) on delete cascade, title text not null, area text, due_date date, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists retrospectives (id uuid primary key default gen_random_uuid(), owner_id uuid not null references profiles(id) on delete cascade, month text not null, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), unique (owner_id, month));
-- ---------- inteligência e sistema ----------
create table if not exists alerts (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, key text not null, severity text, status text default 'open', private_only boolean default false, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), unique (org_id, key));
create table if not exists anomalies (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, key text not null, rule text, status text default 'open', data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), unique (org_id, key));
create table if not exists automation_rules (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, name text not null, trigger text not null, action text not null, enabled boolean default true, data jsonb not null default '{}', created_at timestamptz default now(), updated_at timestamptz default now(), archived_at timestamptz);
create table if not exists automation_runs (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, rule_id uuid references automation_rules(id), alert_key text, at timestamptz default now(), ok boolean, error text, unique (rule_id, alert_key));
create table if not exists notifications (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, to_user_id uuid, title text, body text, read boolean default false, source text, created_at timestamptz default now());
create table if not exists report_exports (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, type text, period jsonb, at timestamptz default now(), by_user uuid references profiles(id));
create table if not exists integration_connections (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, key text not null, name text, status text default 'not_configured', last_sync timestamptz, data jsonb not null default '{}', unique (org_id, key));
create table if not exists settings (org_id uuid not null references organizations(id) on delete cascade, key text not null, value jsonb, updated_at timestamptz default now(), primary key (org_id, key));
-- auditoria: somente inserção; nunca atualizada ou apagada (política + trigger)
create table if not exists audit_events (id uuid primary key default gen_random_uuid(), org_id uuid not null references organizations(id) on delete cascade, user_id uuid, user_name text, user_role text, action text not null, collection text not null, record_id uuid, before jsonb, after jsonb, reason text, detail jsonb, at timestamptz not null default now());
create or replace function rg_audit_immutable() returns trigger language plpgsql as $$ begin raise exception 'audit_events é imutável'; end $$;
drop trigger if exists audit_immutable_upd on audit_events; create trigger audit_immutable_upd before update or delete on audit_events for each row execute function rg_audit_immutable();

-- ---------- helpers de autorização ----------
create or replace function rg_role() returns user_role language sql stable as $$ select role from profiles where id = auth.uid() and active $$;
create or replace function rg_org() returns uuid language sql stable as $$ select org_id from profiles where id = auth.uid() and active $$;
-- matriz view/write por grupo (espelha permissions.js; manter sincronizado)
create or replace function rg_can(p_action text, p_group text) returns boolean language plpgsql stable as $$
declare r text := rg_role()::text; begin
  if r is null then return false; end if;
  if r = 'owner' then return true; end if;
  if p_group = 'private' or p_group = 'time' then return false; end if;
  if p_group = 'system' then return true; end if;
  return case p_group
    when 'admin' then (r = 'admin') or (p_action = 'view' and r in ('finance','reception','marketing','education','auditor'))
    when 'finance' then (r in ('admin','finance')) or (r = 'reception' and p_action in ('view','create')) or (r in ('education','auditor') and p_action in ('view','export'))
    when 'controlling' then (r in ('admin','finance') and p_action in ('view','edit','export')) or (r = 'auditor' and p_action in ('view','export'))
    when 'goals' then (r in ('admin','finance')) or (r = 'education' and p_action in ('view','create','edit')) or (r in ('reception','marketing','auditor') and p_action = 'view')
    when 'crm' then (r in ('admin','reception')) or (r = 'marketing' and p_action in ('view','create','edit')) or (r in ('finance','education') and p_action = 'view')
    when 'agenda' then (r in ('admin','reception')) or (r = 'education' and p_action in ('view','create','edit')) or (r in ('finance','marketing') and p_action = 'view')
    when 'procedures' then (r = 'admin') or (r = 'finance' and p_action in ('view','edit')) or (r in ('reception','marketing','education','auditor') and p_action in ('view','export'))
    when 'inventory' then (r = 'admin') or (r = 'finance' and p_action in ('view','create','edit')) or (r = 'reception' and p_action in ('view','create')) or (r in ('education','auditor') and p_action in ('view','export'))
    when 'education' then (r in ('admin','education')) or (r = 'reception' and p_action in ('view','create')) or (r in ('finance','marketing','auditor') and p_action in ('view','export'))
    when 'projects' then (r = 'admin') or (r = 'education' and p_action in ('view','create','edit')) or (r in ('finance','marketing','partner','auditor') and p_action in ('view','export'))
    when 'marketing' then (r in ('admin','marketing')) or (r = 'reception' and p_action in ('view','create','edit')) or (r = 'education' and p_action = 'view')
    when 'team' then (r = 'admin') or (r in ('finance','reception','marketing','education') and p_action in ('view','create','edit')) or (r in ('partner','auditor') and p_action = 'view')
    when 'intel' then (r = 'admin') or (r = 'finance' and p_action in ('view','create','edit')) or (r in ('reception','marketing','education') and p_action in ('view','edit')) or (r = 'auditor' and p_action = 'view')
    when 'audit' then (r = 'admin' and p_action in ('view','export')) or (r in ('finance','auditor') and p_action in ('view','export'))
    else false end;
end $$;

-- ---------- RLS: política padrão por grupo ----------
-- Aplicada a cada tabela organizacional: SELECT exige rg_can('view', grupo); INSERT 'create'; UPDATE 'edit'; DELETE nunca (arquivamento via archived_at).
create or replace function rg_apply_policies(tbl text, grp text) returns void language plpgsql as $$
begin
  execute format('alter table %I enable row level security', tbl);
  execute format('drop policy if exists %I_sel on %I', tbl, tbl);
  execute format('create policy %I_sel on %I for select using (org_id = rg_org() and rg_can(''view'', %L))', tbl, tbl, grp);
  execute format('drop policy if exists %I_ins on %I', tbl, tbl);
  execute format('create policy %I_ins on %I for insert with check (org_id = rg_org() and rg_can(''create'', %L))', tbl, tbl, grp);
  execute format('drop policy if exists %I_upd on %I', tbl, tbl);
  execute format('create policy %I_upd on %I for update using (org_id = rg_org() and rg_can(''edit'', %L)) with check (org_id = rg_org())', tbl, tbl, grp);
end $$;
select rg_apply_policies(t, g) from (values
  ('units','admin'),('employees','team'),('financial_accounts','finance'),('cost_centers','finance'),('suppliers','finance'),('contacts','crm'),('students','education'),('procedures','procedures'),('procedure_cost_versions','procedures'),
  ('sales','finance'),('installments','finance'),('payments','finance'),('payment_allocations','finance'),('reversals','finance'),('expenses','finance'),('transfers','finance'),('bank_transactions','finance'),('reconciliations','finance'),('daily_closings','finance'),('financial_goals','goals'),
  ('leads','crm'),('lead_stage_history','crm'),('interactions','crm'),('appointments','agenda'),('appointment_history','agenda'),('waitlist','agenda'),('inventory_items','inventory'),('inventory_movements','inventory'),('tasks','team'),('task_events','team'),('routines','team'),('review_requests','marketing'),
  ('courses','education'),('course_classes','education'),('enrollments','education'),('course_costs','education'),('model_patient_registrations','education'),('project_entries','projects'),('project_decisions','projects'),('content_items','marketing'),('marketing_metrics','marketing'),
  ('alerts','intel'),('anomalies','intel'),('automation_rules','system'),('automation_runs','system'),('notifications','system'),('report_exports','system'),('integration_connections','system')
) as v(t, g);
-- projetos: parceiro só vê os que o incluem
alter table projects enable row level security;
drop policy if exists projects_sel on projects; create policy projects_sel on projects for select using (org_id = rg_org() and rg_can('view','projects') and (rg_role() <> 'partner' or auth.uid() = any(member_ids)));
drop policy if exists projects_ins on projects; create policy projects_ins on projects for insert with check (org_id = rg_org() and rg_can('create','projects'));
drop policy if exists projects_upd on projects; create policy projects_upd on projects for update using (org_id = rg_org() and rg_can('edit','projects'));
-- tempo: somente proprietária
alter table time_entries enable row level security; drop policy if exists time_own on time_entries; create policy time_own on time_entries for all using (user_id = auth.uid() and rg_role() = 'owner') with check (user_id = auth.uid());
-- privado: somente a própria proprietária
do $$ declare t text; begin
  foreach t in array array['personal_accounts','personal_transactions','personal_budgets','personal_cards','personal_card_purchases','assets','liabilities','health_entries','habits','personal_goals','retrospectives'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I_own on %I', t, t);
    execute format('create policy %I_own on %I for all using (owner_id = auth.uid() and rg_role() = ''owner'') with check (owner_id = auth.uid())', t, t);
  end loop; end $$;
-- settings e profiles
alter table settings enable row level security; drop policy if exists settings_sel on settings; create policy settings_sel on settings for select using (org_id = rg_org()); drop policy if exists settings_w on settings; create policy settings_w on settings for all using (org_id = rg_org() and rg_can('admin','admin')) with check (org_id = rg_org());
alter table profiles enable row level security; drop policy if exists profiles_sel on profiles; create policy profiles_sel on profiles for select using (org_id = rg_org()); drop policy if exists profiles_self on profiles; create policy profiles_self on profiles for update using (id = auth.uid() or rg_role() = 'owner');
alter table organizations enable row level security; drop policy if exists org_sel on organizations; create policy org_sel on organizations for select using (id = rg_org());
alter table invites enable row level security; drop policy if exists inv_owner on invites; create policy inv_owner on invites for all using (org_id = rg_org() and rg_role() in ('owner','admin'));
-- auditoria: leitura por grupo audit; inserção por qualquer usuário autenticado da organização (feita por trigger/servidor); sem update/delete
alter table audit_events enable row level security; drop policy if exists audit_sel on audit_events; create policy audit_sel on audit_events for select using (org_id = rg_org() and rg_can('view','audit')); drop policy if exists audit_ins on audit_events; create policy audit_ins on audit_events for insert with check (org_id = rg_org());
-- índices principais
create index if not exists idx_sales_org_date on sales(org_id, contract_date); create index if not exists idx_inst_due on installments(org_id, due_date, status); create index if not exists idx_pay_date on payments(org_id, date); create index if not exists idx_exp_due on expenses(org_id, due_date, status); create index if not exists idx_appt_date on appointments(org_id, date); create index if not exists idx_audit_rec on audit_events(org_id, record_id); create index if not exists idx_leads_stage on leads(org_id, stage);
