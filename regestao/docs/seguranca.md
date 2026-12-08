# Segurança e privacidade

## Implementado na versão publicada (local-first)
* Nenhuma senha pré-cadastrada ou em código; a proprietária cria a conta no primeiro acesso.
* Hash PBKDF2-SHA256 (120.000 iterações, salt de 16 bytes) via WebCrypto; política de senha forte; bloqueio após 5 erros; sessões com expiração e encerramento individual.
* Convites com código de 8 caracteres e validade de 7 dias; a pessoa convidada define a própria senha.
* RBAC aplicado na camada de dados (`Store`), com registro de tentativas negadas.
* Separação do ambiente privado (coleções `private`) e filtro de parceiro por projeto.
* Auditoria imutável (quem, quando, o quê, antes/depois, justificativa, perfil, workspace); exportável; sem hash de senha nos eventos.
* Trava de fechamento: alterações posteriores exigem justificativa.
* Dados ficam no dispositivo; o site não envia nada a servidores de terceiros (apenas fontes do Google Fonts são baixadas). Service worker nunca armazena dados em cache.
* Cabeçalhos HTTP (Netlify): `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` restritivo, CSP limitando scripts à própria origem.
* Cartões: só os 4 últimos dígitos são aceitos; números completos são rejeitados.

## Versão em nuvem (artefato Claude)
* Autenticação pela conta Claude (login, MFA e recuperação pelo claude.ai); a dona do artefato é a proprietária; colaboradores precisam ser compartilhados (Contributor) **e** vincular o convite.
* Regras na base: coleções privadas e Renata Time só a dona lê/escreve; demais coleções: quem tem o artefato compartilhado com permissão de escrita. Sem hashes de senha na base.
* Ver `nuvem.md` para limites (last-writer-wins, cota de documentos, RBAC fino aplicado pelo app).

## Limites da versão local (honestamente)
* **Autenticação é local ao navegador**: protege contra uso casual do aparelho, não contra quem tem acesso técnico ao dispositivo desbloqueado. Dados não são criptografados em repouso pelo app.
* **Sem MFA, sem recuperação por e-mail/SMS** (não há servidor).
* **Sem sincronização entre aparelhos** até o Supabase ser ativado; backup/restauração manual em Configurações.
* **Auditoria imutável no app**, mas armazenada no mesmo dispositivo: a imutabilidade forte (trigger no banco) vem com o Supabase.

## Com Supabase ativado (preparado)
Login por e-mail/senha ou link mágico, MFA TOTP, RLS por perfil, auditoria com trigger de bloqueio, backups automáticos do Postgres, LGPD: dados no projeto da proprietária (região configurável), exportação e exclusão por titular.

## LGPD
* Finalidade: gestão interna da clínica; dados de pacientes limitados ao necessário (contato, histórico de atendimento, financeiro).
* Direitos do titular: exportação (CSV) e arquivamento com justificativa; exclusão definitiva deve ser feita pela proprietária na base (Supabase) com registro.
* Dados sensíveis de saúde pessoal (Renata Private) são exclusivos da proprietária e nunca entram em relatórios compartilhados.
