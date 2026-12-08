// Registro de telas: chave = rota (#rota). Toda tela segue o contrato { title, group, visible?, render(ctx), actions, afterRender? }.
import { authView } from './auth.js';
import { inicio, briefing, metas, decisoes, inteligencia } from './exec.js';
import { financeiro, despesas, fluxo, controladoria, rentabilidade, procedimentos, estoque, fornecedores, conciliacao, fechamento } from './business.js';
import { pacientes, crm, agenda, equipe, tarefas, jornada, avaliacoes, processos, tempo } from './ops.js';
import { cursos, alunos, pacientesModelo, simulador, projetos, marketing } from './growth.js';
import { pessoal, cartoes, patrimonio, saude, visao } from './private.js';
import { relatorios, automacoes, anomalias, integracoes, auditoria, permissoes, configuracoes, implantacao, perfil } from './intel.js';

export const VIEWS = {
  auth: authView,
  inicio, briefing, metas, decisoes, inteligencia,
  financeiro, despesas, fluxo, controladoria, rentabilidade, procedimentos, estoque, fornecedores, conciliacao, fechamento,
  pacientes, crm, agenda, equipe, tarefas, jornada, avaliacoes, processos, tempo,
  cursos, alunos, 'pacientes-modelo': pacientesModelo, simulador, projetos, marketing,
  pessoal, cartoes, patrimonio, saude, visao,
  relatorios, automacoes, anomalias, integracoes, auditoria, permissoes, configuracoes, implantacao, perfil,
};
