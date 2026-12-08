# Testes

## Unitários (`npm test`, Node 20+, `node --test`) — 21/21 passando
| Arquivo | Casos |
|---|---|
| `tests/finance.test.js` | venda R$ 12.000 (Pix 2.000 + 10×1.000) com 11 parcelas; venda à vista e ticket médio; divisão de parcelas com centavos; denominador zero → n/a; pagamento parcial, vencimento, renegociação e estorno; cancelamento e idempotência; despesa não duplica, transferência neutra, saldos por conta; fechamento trava registros e reabertura exige justificativa; DRE gerencial e fluxo projetado; dias úteis com feriados e bloqueios. |
| `tests/domain.test.js` | simulador educacional (12 alunos → R$ 8.333,33; inviabilidade); ficha de custo (5.000/1.200/300/2 h → 70%, R$ 1.750/h); versionamento não altera histórico; turma lotada rejeita matrícula; seed demo coerente (recebíveis reconciliam). |
| `tests/security.test.js` | colaborador não acessa dados pessoais (leitura vazia, escrita negada, auditoria registra); parceiro só vê projetos autorizados; recepção não altera financeiro nem exporta; métricas privadas negadas e IA respeita permissões; auditoria imutável sem hashes; transação reverte em erro. |

## Ponta a ponta (`node tests/e2e.mjs`, Playwright + Chromium) — 53/53 passando
Executado contra o servidor local e contra a URL publicada (`BASE_URL=https://… node tests/e2e.mjs`).
* **Proprietária (1440 px)**: 44 rotas renderizam sem erro de console; alertas gerados; saudação da especificação; Health Score; venda mista pelo formulário; parcelas mensais; baixa atualiza venda; fechamento trava e exige justificativa; relatório WhatsApp; RG Intelligence responde com fonte; busca universal.
* **Recepção (390 px)**: não vê controladoria/fluxo/rentabilidade/privado/auditoria; camada de dados nega privado, edição financeira e auditoria; agenda pelo formulário; conflito detectado; Minha jornada; rota privada bloqueada; sem rolagem horizontal.
* **Financeiro (1024 px)**: despesa acima do limite exige aprovação; pagamento bloqueado sem aprovação; sem acesso ao patrimônio; conciliação sugere; DRE renderiza.
* **Educação (768 px)**: ocupação e ponto de equilíbrio; turma lotada recusa; simulador explica viabilidade; não altera despesas; não vê controladoria/privado.
* **Parceiro (430 px)**: navegação restrita; vê só o projeto compartilhado; divisão de resultados.
* **Ambiente real**: primeiro acesso cria conta; senha fraca rejeitada; senha não em texto puro; convite com código; logout/login; convite aceito; senha errada falha; ambiente real vazio.
* **Larguras 360/390/430/768/1440**: sem rolagem horizontal nas telas principais.

## Nuvem simulada (`node tests/cloud.mjs`) — 25/25 passando
`window.claude` falso (db/user/downloads) com os dados guardados no Node: proprietária reconhecida sem senha; venda com 11 parcelas, auditoria, convite e contato enviados à base; exportação pela capacidade downloads; modo sem conexão com pendentes e reenvio; segundo aparelho com navegador vazio restaura tudo da nuvem com um único perfil de proprietária e sem hashes de senha; colaboradora vincula convite e vê só o permitido; demonstração não sincroniza. Verificação adicional no visualizador real do artefato (registro gravado, sem erros).

## Não testado automaticamente
Instalação PWA em iOS/Android reais (verificado manifest, ícones e service worker, não o fluxo nativo); impressão de relatório em impressora física; restauração de backup (procedimento manual descrito em `backup-restauracao.md`); leitura por leitores de tela (verificados rótulos, contraste e foco, não com NVDA/VoiceOver).
