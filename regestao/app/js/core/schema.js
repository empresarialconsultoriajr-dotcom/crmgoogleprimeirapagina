// Registro de coleções (espelha a modelagem relacional em supabase/migrations). group define a área de permissão.
export const COLLECTIONS = {
  // identidade
  users: { group: 'admin', label: 'Usuários' }, organizations: { group: 'admin', label: 'Organização' }, units: { group: 'admin', label: 'Unidades' },
  invites: { group: 'admin', label: 'Convites' }, sessions_log: { group: 'admin', label: 'Sessões' },
  // financeiro
  financial_accounts: { group: 'finance', label: 'Contas' }, financial_categories: { group: 'finance', label: 'Categorias' }, cost_centers: { group: 'finance', label: 'Centros de custo' },
  sales: { group: 'finance', label: 'Vendas', financial: true }, installments: { group: 'finance', label: 'Parcelas', financial: true }, payments: { group: 'finance', label: 'Recebimentos', financial: true },
  payment_allocations: { group: 'finance', label: 'Alocações', financial: true }, expenses: { group: 'finance', label: 'Despesas', financial: true }, transfers: { group: 'finance', label: 'Transferências', financial: true },
  reversals: { group: 'finance', label: 'Estornos', financial: true }, bank_transactions: { group: 'finance', label: 'Extrato bancário' }, reconciliations: { group: 'finance', label: 'Conciliações', financial: true },
  daily_closings: { group: 'finance', label: 'Fechamentos diários', financial: true }, financial_goals: { group: 'goals', label: 'Metas' }, suppliers: { group: 'finance', label: 'Fornecedores' },
  // clínica e operação
  contacts: { group: 'crm', label: 'Contatos' }, leads: { group: 'crm', label: 'Oportunidades' }, lead_stage_history: { group: 'crm', label: 'Histórico de etapas' }, interactions: { group: 'crm', label: 'Interações' },
  appointments: { group: 'agenda', label: 'Agenda' }, appointment_history: { group: 'agenda', label: 'Histórico da agenda' }, waitlist: { group: 'agenda', label: 'Lista de espera' },
  procedures: { group: 'procedures', label: 'Procedimentos' }, procedure_cost_versions: { group: 'procedures', label: 'Fichas de custo' },
  inventory_items: { group: 'inventory', label: 'Insumos' }, inventory_movements: { group: 'inventory', label: 'Movimentos de estoque' },
  // cursos e parcerias
  courses: { group: 'education', label: 'Cursos' }, course_classes: { group: 'education', label: 'Turmas' }, students: { group: 'education', label: 'Alunos' }, enrollments: { group: 'education', label: 'Matrículas' },
  course_costs: { group: 'education', label: 'Custos de turma' }, model_patient_registrations: { group: 'education', label: 'Pacientes modelo' },
  projects: { group: 'projects', label: 'Projetos' }, project_members: { group: 'projects', label: 'Membros de projeto' }, project_entries: { group: 'projects', label: 'Lançamentos de projeto' }, project_decisions: { group: 'projects', label: 'Decisões de projeto' },
  // marketing
  content_items: { group: 'marketing', label: 'Conteúdos' }, marketing_metrics: { group: 'marketing', label: 'Métricas de marketing' }, review_requests: { group: 'marketing', label: 'Avaliações' },
  // equipe
  employees: { group: 'team', label: 'Colaboradores' }, tasks: { group: 'team', label: 'Tarefas' }, task_events: { group: 'team', label: 'Eventos de tarefa' }, routines: { group: 'team', label: 'Rotinas' }, time_entries: { group: 'time', label: 'Registros de tempo' },
  // privado (segregado)
  personal_accounts: { group: 'private', private: true, label: 'Contas pessoais' }, personal_transactions: { group: 'private', private: true, label: 'Lançamentos pessoais' }, personal_budgets: { group: 'private', private: true, label: 'Orçamentos pessoais' },
  personal_cards: { group: 'private', private: true, label: 'Cartões' }, personal_card_purchases: { group: 'private', private: true, label: 'Compras no cartão' },
  assets: { group: 'private', private: true, label: 'Ativos' }, liabilities: { group: 'private', private: true, label: 'Passivos' }, health_entries: { group: 'private', private: true, label: 'Registros de saúde' },
  habits: { group: 'private', private: true, label: 'Hábitos' }, personal_goals: { group: 'private', private: true, label: 'Objetivos' }, retrospectives: { group: 'private', private: true, label: 'Retrospectivas' },
  // inteligência e segurança
  alerts: { group: 'intel', label: 'Alertas' }, automation_rules: { group: 'intel', label: 'Automações' }, automation_runs: { group: 'intel', label: 'Execuções' }, anomalies: { group: 'intel', label: 'Anomalias' },
  notifications: { group: 'intel', label: 'Notificações' }, report_exports: { group: 'intel', label: 'Exportações' }, integration_connections: { group: 'admin', label: 'Integrações' },
  audit_events: { group: 'audit', label: 'Auditoria', append: true }, settings: { group: 'admin', label: 'Configurações' }, idempotency: { group: 'system', label: 'Idempotência' },
};
export const PAYMENT_METHODS = [['pix', 'Pix'], ['cash', 'Dinheiro'], ['credit', 'Cartão de crédito'], ['debit', 'Cartão de débito'], ['boleto', 'Boleto'], ['transfer', 'Transferência'], ['other', 'Outro']];
export const EXPENSE_CATEGORIES = ['Aluguel', 'Folha de pagamento', 'Encargos', 'Fornecedores', 'Materiais', 'Insumos', 'Equipamentos', 'Manutenção', 'Marketing', 'Comissões', 'Impostos', 'Serviços', 'Cursos', 'Investimentos', 'Outros'];
export const DIRECT_COST_CATEGORIES = new Set(['Materiais', 'Insumos', 'Comissões']);
export const PERSONAL_CATEGORIES = ['Casa', 'Família', 'Filhos', 'Alimentação', 'Restaurantes', 'Vestuário', 'Viagens', 'Saúde', 'Academia', 'Estética', 'Transporte', 'Seguros', 'Educação', 'Impostos', 'Presentes', 'Lazer', 'Assinaturas'];
export const LEAD_STAGES = [['new', 'Novo contato'], ['waiting', 'Aguardando resposta'], ['contacted', 'Contato realizado'], ['scheduled', 'Agendamento'], ['confirmed', 'Confirmação'], ['attended', 'Comparecimento'], ['proposal', 'Proposta apresentada'], ['won', 'Contratação'], ['followup', 'Acompanhamento'], ['reactivation', 'Reativação'], ['closed', 'Oportunidade encerrada']];
export const APPT_TYPES = [['consultation', 'Consulta'], ['procedure', 'Procedimento'], ['course', 'Curso'], ['meeting', 'Reunião'], ['recording', 'Gravação'], ['event', 'Evento'], ['travel', 'Viagem'], ['study', 'Estudo'], ['family', 'Família'], ['rest', 'Descanso'], ['personal', 'Compromisso pessoal']];
export const APPT_STATUS = [['scheduled', 'Agendado'], ['confirmed', 'Confirmado'], ['done', 'Realizado'], ['cancelled', 'Cancelado'], ['noshow', 'Não compareceu'], ['rescheduled', 'Remarcado']];
export const TIME_CATEGORIES = ['Atendimento', 'Procedimento', 'Gestão', 'Reunião', 'Curso', 'Gravação', 'Estudo', 'Deslocamento', 'Família', 'Saúde', 'Descanso', 'Atividades pessoais'];
export const CHANNELS = ['Instagram', 'TikTok', 'YouTube', 'Google', 'Podcast', 'Evento', 'Palestra', 'Indicação', 'WhatsApp', 'Site'];
export const CONTENT_STAGES = [['idea', 'Ideia'], ['planning', 'Planejamento'], ['script', 'Roteiro'], ['recording', 'Gravação'], ['editing', 'Edição'], ['approval', 'Aprovação'], ['scheduled', 'Agendamento'], ['published', 'Publicação'], ['analysis', 'Análise']];
export const SEVERITIES = [['critical', 'Crítico'], ['attention', 'Atenção'], ['opportunity', 'Oportunidade'], ['info', 'Informação']];
export const labelOf = (list, key) => (list.find((x) => x[0] === key) || [key, key])[1];
