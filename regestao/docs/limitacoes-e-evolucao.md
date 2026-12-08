# Limitações conhecidas e plano de evolução

## Limitações desta versão
1. **Persistência**: na versão em nuvem (artefato Claude) os dados ficam na base do artefato e sincronizam entre aparelhos; no site Netlify ficam só no aparelho (backup manual). Escritas simultâneas no mesmo registro: vence a última.
2. **Autenticação**: na nuvem, pela conta Claude (2 fatores e recuperação pelo claude.ai); no site, conta local com senha, sem MFA. A matriz fina de permissões é aplicada pelo app; na base, a plataforma garante compartilhamento controlado e coleções privadas exclusivas da dona.
3. **Integrações externas não configuradas**: WhatsApp, Instagram, Google Agenda, adquirentes, Open Finance, e-mail. O sistema registra tudo manualmente e explica o que cada integração exige.
4. **RG Intelligence é baseada em regras**: responde com indicadores calculados e fontes; não interpreta linguagem livre além do catálogo de perguntas. Isso é declarado na tela.
5. **Importação em massa**: só extrato bancário (CSV/OFX). Pacientes/vendas históricos devem ser lançados ou importados em uma fase posterior.
6. **Sem anexos analisados**: nenhum material da clínica foi recebido; estrutura de categorias, procedimentos e metas são exemplos a ajustar na implantação.
7. **Tema único (escuro)**; sem versão em outro idioma.
8. **Impressão** usa o layout de tela (CSS print simplificado).

## Riscos
* Perda de dados por limpeza do navegador → mitigado pelo backup; eliminado com Supabase.
* Erro humano em lançamentos → mitigado por fechamento diário, trava, auditoria e anomalias.
* Confusão demo × real → mitigada por faixa visível, workspaces separados e ambiente real vazio por padrão.

## Evolução recomendada
| Fase | Entrega | Pré-requisito |
|---|---|---|
| 1 (imediata) | Implantação guiada (13 passos), importar categorias, procedimentos, equipe, metas; 30 dias de uso real | Nenhum |
| 2 | Supabase: aplicar migração, Auth com MFA, sincronização multi-aparelho, backups automáticos | Projeto Supabase da proprietária |
| 3 | WhatsApp Business API (lembretes e confirmações), Google Agenda bidirecional | Conta Meta Business, Google Cloud |
| 4 | Adquirente/Open Finance para conciliação automática | Credenciais Mercado Pago/Stone/banco |
| 5 | Instagram Insights automáticos no Marketing Content OS | App Meta aprovado |
| 6 | Camada de IA generativa opcional sobre os indicadores (com fonte obrigatória) | Chave de API e política de privacidade |
| 7 | Multi-unidade completo, tema claro, relatórios em PDF nativo | — |
