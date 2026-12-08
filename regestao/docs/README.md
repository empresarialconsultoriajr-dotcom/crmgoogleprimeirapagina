# RG | REGESTÃO RENATA — Private Intelligence & Management System

**Inteligência. Controle. Liberdade.**

**Versão em nuvem (dados sincronizados na base do artefato Claude):** https://claude.ai/artifact/3K4wdm84Gs1jJ1MNTP1v6Q — ver `docs/nuvem.md`.

**Site publicado (dados só no aparelho, PWA instalável):** https://regestao-renata.netlify.app — Compartilhar → Adicionar à Tela de Início no iPhone; menu → Instalar app no Android.

Plataforma privada de gestão e inteligência para a Dra. Renata: clínica, educação (RG Education), parcerias, marketing, equipe, tempo, vida pessoal e patrimônio, em seis ambientes:

| Ambiente | Módulos |
|---|---|
| Executive Command | Visão geral, Briefing diário, Metas (Goal Intelligence), Decision Center, RG Intelligence |
| Business | Financeiro da clínica, Contas a pagar, Fluxo de caixa, Controladoria (DRE), Rentabilidade, Procedimentos e fichas de custo, Estoque, Fornecedores, Conciliação, Fechamento diário |
| Operations | Pacientes, CRM (11 etapas), Agenda, Equipe, Tarefas, Minha jornada, Reputação, Processos internos, Renata Time |
| Growth | RG Education (cursos/turmas), Alunos, Pacientes modelo, Simulador educacional, Parcerias & projetos, Marketing & conteúdo |
| Renata Private | Finanças pessoais, Cartões, Wealth Intelligence, Renata Life, Vision 2027 & Beyond |
| Intelligence & Security | Relatórios, Automações, Anomalias, Integrações, Auditoria, Permissões & acessos, Configurações, Implantação |

## Pacote de documentação

| Documento | Conteúdo |
|---|---|
| [deploy.md](deploy.md) | Como publicar (Netlify), rodar localmente, variáveis e migração para Supabase |
| [manual-proprietaria.md](manual-proprietaria.md) | Como a Dra. Renata usa o sistema no dia a dia |
| [manual-equipe.md](manual-equipe.md) | Rotinas de recepção, financeiro, educação, marketing e parceiro |
| [calculos.md](calculos.md) | Todas as fórmulas: metas, DRE, margem, fluxo, simuladores, health score, alertas |
| [permissoes.md](permissoes.md) | Matriz de permissões por perfil e como é aplicada |
| [modelo-de-dados.md](modelo-de-dados.md) | Entidades, relações (Mermaid), coleções e invariantes |
| [arquitetura.md](arquitetura.md) | Stack, decisões, estrutura de pastas, fluxo de dados, PWA |
| [seguranca.md](seguranca.md) | Checklist de segurança e LGPD, o que está e o que não está coberto |
| [backup-restauracao.md](backup-restauracao.md) | Plano de backup, restauração e recuperação de acesso |
| [testes.md](testes.md) | Relatório de testes unitários e E2E executados |
| [status-funcionalidades.md](status-funcionalidades.md) | Status de cada funcionalidade e classificação dos requisitos |
| [limitacoes-e-evolucao.md](limitacoes-e-evolucao.md) | Limitações conhecidas, dependências externas e plano de evolução |

## Como rodar

```bash
cd regestao
npm test          # testes unitários (node --test)
npm run serve     # http://localhost:8080 (servidor estático)
npm run e2e       # testes Playwright (com o servidor rodando)
```

Não há etapa de build: `app/` é publicado como está (ES modules nativos, sem dependências em runtime).
