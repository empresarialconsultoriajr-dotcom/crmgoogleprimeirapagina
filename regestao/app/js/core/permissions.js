// Matriz de permissões por papel. Validada na camada de dados (store), não apenas na interface.
// Em uma implantação com Supabase, estas mesmas regras são expressas como políticas RLS (ver supabase/migrations).
export const ROLES = {
  owner: { label: 'Proprietária', desc: 'Acesso integral, incluindo o ambiente privado.' },
  admin: { label: 'Administrador empresarial', desc: 'Gestão da clínica e operação, sem acesso à vida pessoal.' },
  finance: { label: 'Financeiro', desc: 'Receitas, despesas, conciliação, fechamento e relatórios financeiros.' },
  reception: { label: 'Recepção', desc: 'Agenda, relacionamento, cadastros administrativos e lançamentos permitidos.' },
  marketing: { label: 'Marketing', desc: 'Conteúdo, planejamento e indicadores autorizados.' },
  education: { label: 'Gestor educacional', desc: 'Cursos, alunos, turmas e resultados permitidos.' },
  partner: { label: 'Parceiro estratégico', desc: 'Somente projetos compartilhados.' },
  auditor: { label: 'Auditor / contador', desc: 'Leitura limitada aos registros autorizados.' },
};
export const ACTIONS = ['view', 'create', 'edit', 'approve', 'reverse', 'archive', 'export', 'share', 'admin'];
const ALL = new Set(ACTIONS);
const RO = new Set(['view', 'export']);
const CRUD = new Set(['view', 'create', 'edit', 'archive']);
const CRUDX = new Set(['view', 'create', 'edit', 'archive', 'export']);
// grupo -> papel -> ações
const MATRIX = {
  admin:      { owner: ALL, admin: new Set(['view', 'create', 'edit', 'archive', 'admin']), finance: new Set(['view']), reception: new Set(['view']), marketing: new Set(['view']), education: new Set(['view']), partner: new Set(), auditor: new Set(['view']) },
  finance:    { owner: ALL, admin: new Set(['view', 'create', 'edit', 'approve', 'archive', 'export']), finance: new Set(['view', 'create', 'edit', 'approve', 'reverse', 'archive', 'export']), reception: new Set(['view', 'create']), marketing: new Set(), education: new Set(['view']), partner: new Set(), auditor: RO },
  controlling:{ owner: ALL, admin: new Set(['view', 'export']), finance: new Set(['view', 'edit', 'export']), reception: new Set(), marketing: new Set(), education: new Set(), partner: new Set(), auditor: RO },
  goals:      { owner: ALL, admin: CRUDX, finance: CRUDX, reception: new Set(['view']), marketing: new Set(['view']), education: new Set(['view', 'create', 'edit']), partner: new Set(), auditor: new Set(['view']) },
  crm:        { owner: ALL, admin: CRUDX, finance: new Set(['view']), reception: CRUD, marketing: new Set(['view', 'create', 'edit']), education: new Set(['view']), partner: new Set(), auditor: new Set() },
  agenda:     { owner: ALL, admin: CRUDX, finance: new Set(['view']), reception: CRUD, marketing: new Set(['view']), education: new Set(['view', 'create', 'edit']), partner: new Set(), auditor: new Set() },
  procedures: { owner: ALL, admin: CRUDX, finance: new Set(['view', 'edit']), reception: new Set(['view']), marketing: new Set(['view']), education: new Set(['view']), partner: new Set(), auditor: RO },
  inventory:  { owner: ALL, admin: CRUDX, finance: new Set(['view', 'create', 'edit']), reception: new Set(['view', 'create']), marketing: new Set(), education: new Set(['view']), partner: new Set(), auditor: RO },
  education:  { owner: ALL, admin: CRUDX, finance: new Set(['view', 'export']), reception: new Set(['view', 'create']), marketing: new Set(['view']), education: new Set(['view', 'create', 'edit', 'approve', 'archive', 'export']), partner: new Set(), auditor: RO },
  projects:   { owner: ALL, admin: CRUDX, finance: new Set(['view']), reception: new Set(), marketing: new Set(['view']), education: new Set(['view', 'create', 'edit']), partner: new Set(['view']), auditor: RO },
  marketing:  { owner: ALL, admin: CRUDX, finance: new Set(), reception: new Set(['view', 'create', 'edit']), marketing: new Set(['view', 'create', 'edit', 'approve', 'archive', 'export']), education: new Set(['view']), partner: new Set(), auditor: new Set() },
  team:       { owner: ALL, admin: new Set(['view', 'create', 'edit', 'approve', 'archive', 'export']), finance: new Set(['view', 'create', 'edit']), reception: new Set(['view', 'create', 'edit']), marketing: new Set(['view', 'create', 'edit']), education: new Set(['view', 'create', 'edit']), partner: new Set(['view']), auditor: new Set(['view']) },
  time:       { owner: ALL, admin: new Set(['view']), finance: new Set(), reception: new Set(), marketing: new Set(), education: new Set(), partner: new Set(), auditor: new Set() },
  private:    { owner: ALL, admin: new Set(), finance: new Set(), reception: new Set(), marketing: new Set(), education: new Set(), partner: new Set(), auditor: new Set() },
  intel:      { owner: ALL, admin: new Set(['view', 'create', 'edit', 'archive']), finance: new Set(['view', 'create', 'edit']), reception: new Set(['view', 'edit']), marketing: new Set(['view', 'edit']), education: new Set(['view', 'edit']), partner: new Set(), auditor: new Set(['view']) },
  audit:      { owner: ALL, admin: new Set(['view', 'export']), finance: new Set(['view']), reception: new Set(), marketing: new Set(), education: new Set(), partner: new Set(), auditor: RO },
  system:     { owner: ALL, admin: ALL, finance: ALL, reception: ALL, marketing: ALL, education: ALL, partner: ALL, auditor: ALL },
};
export function can(user, action, group, opts = {}) {
  if (!user) return false;
  const row = MATRIX[group]; if (!row) return false;
  const allowed = row[user.role]; if (!allowed) return false;
  if (user.role === 'owner') return true;
  if (!allowed.has(action)) return false;
  // parceiro: somente projetos aos quais foi convidado
  if (user.role === 'partner' && group === 'projects' && opts.record) {
    return Array.isArray(opts.record.memberIds) && opts.record.memberIds.includes(user.id);
  }
  return true;
}
export function allowedGroups(user) { return Object.keys(MATRIX).filter((g) => can(user, 'view', g)); }
export function matrixRows() { return Object.entries(MATRIX).map(([g, roles]) => ({ group: g, roles: Object.fromEntries(Object.entries(roles).map(([r, s]) => [r, [...s]])) })); }
export const GROUP_LABELS = { admin: 'Administração', finance: 'Financeiro empresarial', controlling: 'Controladoria (DRE, fluxo, rentabilidade)', goals: 'Metas', crm: 'CRM', agenda: 'Agenda', procedures: 'Procedimentos', inventory: 'Estoque', education: 'Cursos', projects: 'Projetos/Parcerias', marketing: 'Marketing', team: 'Equipe/Tarefas', time: 'Tempo', private: 'Renata Private', intel: 'Inteligência', audit: 'Auditoria', system: 'Sistema' };
