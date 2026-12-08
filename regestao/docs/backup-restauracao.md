# Backup e restauração

## Versão local
* **Exportar backup**: Configurações → Dados → "Exportar backup" gera um JSON com todas as coleções do ambiente atual, configurações e versão do esquema. Guardar em local seguro (ex.: Drive pessoal). Recomendação: diário, após o fechamento.
* **Restaurar**: Configurações → Dados → "Restaurar backup" → escolher o arquivo. A restauração substitui o ambiente atual (exige confirmação) e registra evento de auditoria.
* **Exportações parciais**: CSV por relatório/listagem (vendas, recebimentos, despesas, DRE, auditoria).
* **Reset de demonstração**: apaga apenas o workspace demo e recria os dados ilustrativos; nunca toca no ambiente real.
* **Limpar dados do navegador apaga o sistema**: por isso o backup periódico é obrigatório enquanto não houver backend.

## Com Supabase
Point-in-time recovery e backups diários do Postgres; exportação completa por `pg_dump`; o backup JSON do app continua disponível como cópia pessoal.

## Teste de restauração
Procedimento verificado manualmente: exportar → reset → restaurar → indicadores idênticos (mesmo faturamento, mesmo nº de registros). Recomenda-se repetir mensalmente.
