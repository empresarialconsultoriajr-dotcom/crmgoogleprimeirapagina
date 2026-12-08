# Base de dados em nuvem (artefato Claude)

**Link da versão em nuvem:** https://claude.ai/artifact/3K4wdm84Gs1jJ1MNTP1v6Q (abrir com a conta Claude da proprietária; funciona no app Claude do celular e no navegador).

## O que muda em relação ao site local
| | Site Netlify (https://regestao-renata.netlify.app) | Artefato Claude (nuvem) |
|---|---|---|
| Onde os dados ficam | Só no navegador do aparelho | Base de dados do artefato (nuvem) + cópia no aparelho |
| Vários aparelhos | Não (backup manual) | Sim: celular e computador leem a mesma base |
| Login | Conta própria com senha (PBKDF2) | Conta Claude (login, 2 fatores e recuperação pelo claude.ai) |
| Equipe | Convite por código + senha | Compartilhar o artefato como **Contributor** + código de convite para vincular o perfil |
| Dados privados da proprietária | Segregados no app | Segregados no app **e** regra na base: somente a dona do artefato lê/escreve (`real_personal_*`, `real_assets`, `real_liabilities`, `real_health_entries`, `real_habits`, `real_personal_goals`, `real_retrospectives`, `real_time_entries`) |
| Instalação como app | PWA (ícone na tela inicial) | Pelo app Claude |
| Exportar CSV/backup | Download direto | Download pela capacidade do artefato (confirmação do visualizador) |
| Impressão | Navegador | Indisponível dentro do Claude (exportar ou usar o site) |

## Como funciona (`app/js/core/cloud.js`)
* **Local-first**: cada gravação acontece primeiro no aparelho (resposta imediata, uso offline) e entra em uma **fila persistente**; a fila é enviada à nuvem em seguida. O indicador no topo mostra "Nuvem sincronizada", "Enviando N…", "Sem conexão · N pendentes" ou "Erro na nuvem" (clique para detalhes e "Sincronizar agora").
* **Leitura**: ao abrir, ao voltar à aba e a cada 2 minutos, todas as coleções são lidas da nuvem e fundidas com a cópia local; para o mesmo registro vence o `updatedAt` mais recente; alterações locais ainda não enviadas prevalecem.
* **Mapeamento**: coleção `X` do ambiente real → coleção `real_X` na base, um documento por registro (id preservado). Auditoria: um documento por aparelho e dia (`real_audit_events/{data}_{aparelho}_{n}`), rotacionado a ~180 KB, para que aparelhos nunca sobrescrevam eventos uns dos outros. Usuários e convites: `real_kv/rg:auth:users` e `real_kv/rg:auth:invites` (sem hashes de senha). Foto da proprietária: `real_kv/rg:owner:photo`.
* **Demonstração** nunca sincroniza: fica apenas no aparelho.
* **Identidade**: a dona do artefato (`isOwner`) é reconhecida como proprietária automaticamente. Outra conta Claude sem perfil vinculado vê a tela "Vincular acesso" e informa o código de convite gerado em Permissões & acessos; o vínculo (id da conta Claude → perfil) é gravado na base.

## Limites e honestidade
* A matriz de permissões detalhada (perfil × módulo × ação) é aplicada pelo app em cada leitura/escrita; na base, o que a plataforma garante é: só quem a proprietária compartilhar acessa; Viewers não escrevem; coleções privadas são exclusivas da dona. Um colaborador com nível Contributor que use ferramentas técnicas poderia ler coleções não privadas diretamente na base. Para RBAC estrito no servidor, o caminho continua sendo o Supabase (migração pronta).
* Escritas simultâneas no **mesmo registro** em dois aparelhos: vence a última (last-writer-wins); a auditoria preserva ambas as versões.
* Capacidade da base: 25.000 documentos por artefato. Estimativa: ~2.000 vendas/ano geram ~20.000 parcelas em 1 ano; antes disso, arquivar/compactar ou migrar para o Supabase. O sistema exibe "Erro na nuvem" com a mensagem da plataforma se a cota for atingida, sem perder dados locais.
* Sem conexão, tudo continua funcionando no aparelho; a fila é enviada quando a conexão volta.

## Testes
* `node tests/cloud.mjs`: 25 verificações com nuvem simulada (gravação de venda/parcelas/auditoria, convite, exportação, modo sem conexão e reenvio, restauração em outro aparelho, vínculo de colaboradora, demonstração isolada).
* Verificação no visualizador real do artefato com as capacidades `db`, `user` e `downloads`: proprietária reconhecida, registro gravado na base, indicador "Nuvem sincronizada", sem erros de console.
