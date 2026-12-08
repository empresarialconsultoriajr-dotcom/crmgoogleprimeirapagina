# Fórmulas e regras de cálculo

Todos os valores monetários são inteiros em centavos; percentuais com uma casa; datas em `America/Sao_Paulo`. Quando o denominador é zero o indicador exibe **n/a** (nunca 0% enganoso). Fonte: `app/js/domain/*.js` e `app/js/domain/metrics.js` (registro `METRICS`, usado por painéis, relatórios, drill-down e RG Intelligence — um único cálculo por indicador).

## Indicadores (registro `METRICS`)
| Indicador | Fórmula |
|---|---|
| Faturamento contratado | Σ valor contratado das vendas com data de contratação no período (exclui canceladas). |
| Recebimentos efetivos | Σ recebimentos líquidos de taxas no período − estornos no período. Transferências entre contas não entram. |
| Contas a receber | Σ saldo pendente das parcelas não canceladas/renegociadas na data de referência. |
| Recebíveis vencidos | Σ saldo pendente de parcelas vencidas antes da data de referência. |
| Despesas pagas | Σ despesas com data de pagamento no período (regime de caixa). |
| Resultado de caixa | Recebimentos efetivos − despesas pagas. |
| Resultado operacional estimado | DRE por competência: receita líquida − custos diretos − despesas operacionais. |
| Resultado gerencial estimado | Resultado operacional + resultado financeiro − provisões. Não substitui a contabilidade. |
| Margem de contribuição | (receita líquida − custos diretos) ÷ receita líquida × 100. |
| Ticket médio | Receita contratada ÷ nº de vendas. |
| Inadimplência | Saldo vencido ÷ carteira em aberto × 100. |
| Taxa de comparecimento | Realizados ÷ (realizados + faltas + cancelamentos). |
| Conversão comercial | Contratadas ÷ criadas no período × 100 (mesma coorte). |
| Ocupação da agenda | Minutos agendados ÷ minutos disponíveis nos dias úteis (horas/dia configuráveis). |
| Resultado dos cursos | Σ (receita contratada − custos) das turmas iniciadas no período. |
| Recebimento por hora produtiva | Recebimentos efetivos ÷ horas em Atendimento/Procedimento/Curso. |
| Procedimento mais rentável | Maior contribuição total no período com a ficha de custo vigente na data do serviço. |
| Patrimônio líquido (privado) | Ativos − passivos na última atualização. |
| Gastos pessoais (privado) | Despesas + compras no cartão pela data da compra (pagamento de fatura não soma). |

## Núcleo financeiro
* **Venda**: `contratado = bruto − desconto`. Planos de pagamento devem somar o contratado. Cada plano gera parcelas: `splitInstallments(total, n)` distribui em partes iguais e joga o resto de centavos na última; vencimentos mensais a partir do 1º vencimento (`addMonths`). Plano "à vista" gera parcela única com data da contratação e recebimento imediato.
* **Teste obrigatório**: R$ 12.000 = R$ 2.000 Pix (recebido) + 10 × R$ 1.000 no cartão → 11 parcelas, 1 paga, 10 a receber de R$ 1.000, pendente R$ 10.000 (testado em `tests/finance.test.js` e via formulário em `tests/e2e.mjs`).
* **Recebimento**: alocado nas parcelas mais antigas; recusa valor acima do saldo; `idempotencyKey` impede duplo clique. Líquido = bruto − taxa. **Antecipação**: liquida parcelas futuras pelo bruto, registra taxa, marca `anticipation`.
* **Estorno**: cria registro de estorno (nunca apaga), reabre as parcelas afetadas, exige justificativa. **Cancelamento** de venda cancela parcelas sem recebimento; o recebido exige estorno.
* **Renegociação**: parcelas atuais ficam `renegotiated` (histórico preservado) e novas parcelas são criadas para o saldo.
* **Despesas**: previstas ≠ pagas; `payExpense` recusa pagar duas vezes; aprovação exigida quando `valor ≥ limite` ou categoria sensível; sem aprovação não paga.
* **Transferências** entre contas nunca entram em receita ou despesa.
* **Saldo de conta** = saldo inicial + recebimentos líquidos − despesas pagas ± transferências.
* **Fluxo de caixa**: realizado (entradas e saídas efetivas) e projetado (parcelas a vencer e despesas previstas) separados; saldo acumulado = Σ(entradas − saídas).
* **Fechamento diário**: checklist + validações automáticas (atendimentos, vendas, recebimentos por meio, despesas, agenda) + inconsistências (atendimento realizado sem venda, venda sem agenda, etc.). Ao concluir, `lockedAt` é gravado nos lançamentos do dia; editar exige `reason` (validado no `Store`). Reabertura exige justificativa.
* **Conciliação**: sugestão por valor exato/±1% e data ±3 dias; duplicidade quando mesma data/valor/descrição; cada linha termina conciliada ou com divergência registrada.

## DRE gerencial (competência = data do serviço)
Receita bruta − descontos − deduções (% configurável) = **Receita líquida**; − materiais (fichas de custo vigentes) − comissões − taxas financeiras − outros custos diretos = **Margem de contribuição**; − despesas operacionais por categoria (competência) = **Resultado operacional**; + resultado financeiro − provisões = **Resultado gerencial**.

## Rentabilidade e fichas de custo
Ficha versionada por `validFrom`; a venda usa a versão vigente na data do serviço (mudança de preço de insumo não altera o passado).
`materiais = Σ qty × custo unitário`; `comissão = preço × %`; `taxas = preço × %`; `tributos = preço × %`; `contribuição = preço − materiais − comissão − taxas − tributos − outros diretos`; `margem % = contribuição ÷ preço`; `contribuição/hora = contribuição ÷ (minutos ÷ 60)`; `resultado = contribuição − indiretos alocados`.
Exemplo da especificação: preço 5.000, custos diretos 1.200, indiretos 300, 2 h → contribuição 3.800 antes de indiretos; com os 1.500 totais de custo: resultado 3.500 = 70% e R$ 1.750/h (`tests/domain.test.js`).

## Metas (Goal Intelligence)
`restante = meta − realizado`; `dias úteis restantes` = dias de hoje até o fim do período que são dias de trabalho configurados, excluindo feriados e bloqueios; **média diária necessária = restante ÷ dias úteis restantes**; `projeção = realizado ÷ dias decorridos × dias totais`; `desvio = projeção − meta`. Simulador: cenários −10% / atual / +15% da média diária.

## RG Education
`ocupação = matriculados ÷ capacidade`; `custos = fixos + variáveis × matriculados`; `resultado = contratado − custos`; `ponto de equilíbrio = ⌈fixos ÷ (preço − variável por aluno)⌉`; `parte do parceiro = resultado × %`.
**Simulador**: `alunos = cursos/mês × alunos/turma × ocupação`; `líquido = bruto − taxas + extras`; `margem = líquido − (alunos × custo/aluno + cursos × custo/turma + admin)`; `individual = margem × participação`; `preço mínimo para a meta = ((meta ÷ participação) + custos − extras) ÷ (alunos × (1 − taxas))`. Inviabilidade declarada quando participação 0, sem alunos, taxas ≥ 100% ou custo por aluno ≥ preço líquido. Exemplo: 12 alunos e meta R$ 100.000 exigem R$ 8.333,33 por aluno de resultado individual.

## Business Health Score
Pesos editáveis (padrão: financeira 30, metas 20, registros 15, operação 15, comercial 10, equipe 10). Score = Σ(dimensão × peso) ÷ Σ pesos das dimensões **com dados**; completude = Σ pesos com dados ÷ Σ pesos.

| Dimensão | Fórmula |
|---|---|
| Saúde financeira | média de: resultado de caixa ≥ 0 → 100 senão 100 × (1 − \|resultado\| ÷ recebimentos); 100 − inadimplência% |
| Metas | média do % atingido das metas vigentes (≤ 100) |
| Qualidade dos registros | preenchimento × 0,7 + % dias úteis com fechamento × 0,3 |
| Organização operacional | taxa de comparecimento do mês |
| Eficiência comercial | conversão 90 d × 2 (≤ 100) × 0,6 + (100 − % oportunidades paradas > 2 d) × 0,4 |
| Execução da equipe | tarefas no prazo ÷ tarefas vencidas nos últimos 30 d |

## Alertas, anomalias e automações (motor de regras)
Alertas: ritmo de meta abaixo do necessário, parcelas vencidas, contas vencidas/próximas, orçamento de categoria estourado, queda de margem > 10 p.p., turma próxima com ocupação < 50%, leads sem resposta > 2 dias, agenda ociosa, fechamento pendente, crescimento de despesa recorrente, projetos/tarefas atrasados, estoque abaixo do mínimo ou validade ≤ 30 dias, orçamento pessoal (só proprietária). Cada alerta tem chave única; reavaliação atualiza em vez de duplicar; resolvido automaticamente quando a condição some.
Anomalias: recebimentos iguais em < 2 min; despesas iguais mesmo fornecedor/vencimento; despesa > 3× média da categoria; alteração após fechamento; inadimplência/cancelamentos do mês acima do histórico; queda de margem.
Automações: QUANDO (gatilho) / SE (valor mínimo) / ENTÃO (tarefa, notificação, sugestão de lista de espera, destaque); idempotência por `regra:alerta` (`automation_runs`).

## Renata Time
`produtivas` = Atendimento + Procedimento + Curso; `receita/hora = recebimentos efetivos ÷ horas produtivas`; matriz: gestão/deslocamento > 20% → delegar; reuniões > 15% → otimizar; gravação/estudo > 25% → reavaliar; pessoal → preservar.

## Patrimônio
`líquido = ativos − passivos`; `liquidez imediata` = caixa + reserva + investimentos de liquidez não baixa; simulação: `v_{m} = v_{m−1} × (1 + r_mensal) + aporte` com `r_mensal = (1 + r_anual)^{1/12} − 1` (sem impostos; não é recomendação).
