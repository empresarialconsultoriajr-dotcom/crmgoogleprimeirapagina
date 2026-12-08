# Status das funcionalidades

Legenda: **✅ implementado e testado** (unitário e/ou E2E) · **🟡 implementado, verificado manualmente** · **🔌 depende de configuração externa** · **⛔ não implementado**.
Classificação do requisito: **E** explícito na especificação · **I** inferido · **P** proposto pela equipe.

| Ambiente / módulo | Status | Req. | Observações |
|---|---|---|---|
| Autenticação real sem senha pré-cadastrada; criação no 1º acesso | ✅ | E | Local (PBKDF2). Supabase Auth preparado 🔌 |
| Convites por código, perfis, sessões, bloqueio, recuperação | ✅ | E | Recuperação por código gerado pela proprietária (sem e-mail) |
| MFA | ⛔ | E | Exige backend (Supabase Auth TOTP) 🔌 |
| RBAC na camada de dados + auditoria imutável | ✅ | E | |
| Dashboard executivo (saudação, KPIs, metas, alertas, health score, resumo do dia) | ✅ | E | |
| Briefing diário / Decisões (matriz) | 🟡 | E | Renderiza; conteúdo deriva dos indicadores |
| Goal Intelligence (média necessária, projeção, simulação) | ✅ | E | |
| Vendas ≠ recebimentos ≠ lucro; venda mista R$ 12.000 | ✅ | E | |
| Parcelas, baixas, antecipação, estorno, renegociação, cancelamento | ✅ | E | |
| Despesas, aprovações por limite/categoria, orçamentos | ✅ | E | |
| Contas e transferências | ✅ | E | |
| Fluxo de caixa realizado e projetado | ✅ | E | |
| DRE gerencial por competência | ✅ | E | |
| Conciliação (CSV/OFX simples), duplicidades, divergências | ✅ | E | Importação OFX simplificada (tags STMTTRN) 🟡 |
| Fechamento diário com trava e justificativa | ✅ | E | |
| Rentabilidade com fichas versionadas | ✅ | E | |
| Estoque (movimentos, mínimo, validade, histórico de preço) | 🟡 | E | Alertas de mínimo/validade testados no motor |
| Fornecedores | 🟡 | E | |
| Pacientes com linha do tempo; CRM 11 etapas, SLA, reativação | ✅ | E | |
| Agenda (dia/semana/mês, conflitos, espera, status, venda a partir do atendimento) | ✅ | E | |
| RG Education (cursos, turmas, matrículas, custos, ponto de equilíbrio, simulador R$ 100 k) | ✅ | E | |
| Pacientes modelo | 🟡 | E | |
| Parcerias (parceiro vê só o compartilhado; divisão de resultado; decisões) | ✅ | E | |
| Marketing Content OS (pipeline, calendário, métricas manuais) | 🟡 | E | Métricas via lançamento manual; APIs 🔌 |
| Reputação (pedidos de avaliação; sem avaliações falsas) | 🟡 | E | |
| Equipe, tarefas (recorrência, aprovação, comentários), processos/rotinas, Minha jornada | ✅ | E | |
| Renata Time (horas, receita/hora, matriz de decisão) | 🟡 | E | Só proprietária |
| Renata Private (pessoal, cartões, patrimônio, saúde, Vision 2027) | ✅ | E | Acesso negado a terceiros testado |
| RG Intelligence (regras, respostas com fonte, sem inventar) | ✅ | E | Sem LLM; rotulado como regras |
| Business Health Score com pesos editáveis | ✅ | E | |
| Anomalias | 🟡 | E | Scan e status testados no motor |
| Automações QUANDO/SE/ENTÃO com log e idempotência | 🟡 | E | |
| Relatórios (diário, semanal, mensal; CSV; impressão; texto WhatsApp) | ✅ | E | Envio pelo WhatsApp é manual (link wa.me) — nunca "enviado" automaticamente |
| Ação rápida (< 30 s) e busca universal | ✅ | E | |
| PWA instalável, offline do shell | 🟡 | E | Manifest + SW verificados; instalação nativa não automatizada |
| Onboarding 13 passos com detecção automática | 🟡 | E | |
| Modo demonstração separado e rotulado; reset | ✅ | E | |
| Backup/restauração JSON | 🟡 | E | |
| Sincronização em nuvem (base do artefato Claude, multi-aparelho, fila offline, identidade Claude) | ✅ | E | 25 testes com nuvem simulada + verificação no visualizador real; ver `nuvem.md` |
| Supabase (schema, RLS, trigger de auditoria) | 🔌 | E | Migração pronta, não aplicada (sem credenciais); alternativa para RBAC estrito no servidor |
| Integrações WhatsApp Business API, Instagram, Google Agenda, Mercado Pago/Stone, Open Finance, e-mail, Google Sheets | 🔌 | E | Tela de integrações lista o que cada uma exige; nenhuma conectada |
| Importação de planilhas existentes (CSV) para pacientes/vendas | 🟡 | I | Conciliação importa extrato; cadastro em massa via CSV genérico não incluído ⛔ |
| Multi-unidade | 🟡 | E | Campo `unitId` e tabela `units`; interface opera uma unidade |
| Tema claro | ⛔ | P | Apenas tema escuro premium nesta versão |
| Modo compacto / redução de movimento / foto da proprietária | ✅ | P | |

## Anexos
Nenhum anexo (planilhas, fotos, documentos) foi recebido junto ao pedido. A análise de materiais existentes, prevista na especificação, não pôde ser realizada e deve ser feita na implantação (passo "Importar dados" do onboarding).
