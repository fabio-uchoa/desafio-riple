# Uso do agente

Registro de como o agente "Desafio Riple 2" do VolundOS foi usado durante o desafio: o que foi pedido, o que foi ajustado nele e o que funcionou ou não.

## Ajustes no agente

Mudanças nas instruções, skills ou artefatos do agente.

| Data | Ajuste | Motivo |
| --- | --- | --- |
| 21/12/2026 | Instaladas 10 skills do Superpowers (obra/superpowers, commit 522986d): brainstorming, writing-plans, executing-plans, subagent-driven-development, dispatching-parallel-agents, test-driven-development, systematic-debugging, verification-before-completion, requesting-code-review, receiving-code-review | Dar ao agente o fluxo de uma equipe: planejar, dividir em subagentes, testar antes, revisar e só dizer "pronto" com evidência |
| 21/12/2026 | Adaptações no Superpowers: bloco com as regras do desafio no topo de cada skill (pt-BR, não inventar regra, nada copiado do Riple, PR é decisão minha), planos em `docs/planos/` e designs em `docs/especificacoes/`, ferramenta de mockup no navegador removida, descrição do brainstorming focada nos módulos do desafio | As skills originais apontam para skills não instaladas (worktrees, finalizar branch) e para um servidor local que eu não enxergo pela conversa |
| 21/12/2026 | Não instaladas do Superpowers: using-superpowers, finishing-a-development-branch, using-git-worktrees, writing-skills, diagnosing-superpowers | A primeira obriga usar skill antes de qualquer resposta; a segunda fecha a branch sozinha; as outras não servem ao desafio |
| 21/12/2026 | Instalado o Impeccable (pbakaus/impeccable, versão 4.13.16) sem a pasta `scripts/`, com instrução para Angular, modo de sistema de trabalho e conferência visual pela prévia | O lançador original baixa e executa um programa fechado; a skill tem um modo que funciona só com as referências |
| 21/12/2026 | Instaladas as 6 skills oficiais do NestJS (@nestjs/skills 0.1.4), com nota de que o `@nestjs/observe` foi removido de propósito | Já vinham no `backend/`, mas o agente só usa as que estão na pasta de skills dele |
| 21/12/2026 | Decidido não instalar: Security Audit da Cloudflare, claude-mem, UI UX Pro Max, Hallmark, Unslop | A auditoria da Cloudflare já vem na skill `seguranca-do-codigo`; claude-mem depende de ganchos e serviço que o agente não tem; as três de design se sobrepõem ao Impeccable |

## Diário de uso

Mais recente primeiro.

| Data | O que pedi | O que o agente fez | Funcionou? | Observação |
| --- | --- | --- | --- | --- |
| 21/12/2026 | Montar uma "equipe" num agente só com skills de terceiros (Superpowers, claude-mem, Cloudflare, UI UX Pro Max, Hallmark, Unslop, Impeccable) | Conferiu cada repositório, recomendou um conjunto sem sobreposição, leu cada skill e instalou com ajustes | Sim | Os comandos de instalação das páginas (npx, /plugin) valem para o Claude Code local, não para o agente do VolundOS |
| 21/12/2026 | Montar o esqueleto: Angular, NestJS e PostgreSQL via Docker Compose, com README de como subir | Gerou os dois projetos com os CLIs oficiais, ligou API e banco com uma rota de saúde e a tela inicial a ela, escreveu testes e subiu tudo junto para conferir | Sim | Precisou contornar um erro do npm no NestJS 12 e removeu a telemetria externa que o gerador do NestJS inclui |
| 21/12/2026 | Criar o commit inicial com README, .gitignore e estes arquivos de docs | Criou a estrutura inicial e enviou para a `main` | Sim | |
| 21/12/2026 | Primeiros passos do desafio e conferir o repositório | Leu a página do desafio, viu que o repositório estava vazio e propôs os primeiros passos | Sim | O agente só consegue trabalhar no repositório depois do primeiro commit na `main` |

## Lições

O que aprendi sobre conduzir o agente.

-
