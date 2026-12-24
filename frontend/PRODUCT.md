# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Gestores da contratante que acompanham o trabalho de fornecedores terceirizados: cadastram ordens de serviço (OS), escolhem os perfis e as horas de cada uma, alocam as pessoas que vão apontar horas e acompanham o saldo. Usam o sistema no escritório, em monitor de mesa, várias vezes por semana, entre outras tarefas administrativas. (Inferido da documentação do Riple e confirmado pelo Fabio em 21/12/2026: o que precisa saltar aos olhos é o saldo de horas e a situação da OS.)

As mesmas pessoas gestoras aprovam, recusam e corrigem as horas e fecham o período de cada OS. Os colaboradores alocados (ATE) lançam as próprias horas, todo dia. O gestor do fornecedor consulta, por período, as OS dos contratos do fornecedor dele, valida o relatório de horas e envia o RST. O administrador abre todas as telas, em todas as unidades.

## Product Purpose

Reconstrução, do zero, do Riple: plataforma de apontamento de horas de terceirizados, ordens de serviço, aprovação e faturamento de fornecedores. Sucesso é a pessoa conseguir fazer o mesmo trabalho que faria no Riple, com as regras de negócio aplicadas, não reproduzir as telas dele.

## Operating Context

- Fluxo principal: cadastros (fornecedor, contrato, ESP, projeto, unidade, pessoa) → OS com itens e alocação → apontamento → aprovação → fechamento do período → faturamento.
- A OS nasce de um processo no SEI (sistema de processos do governo). O número da OS e o processo SEI são digitados.
- A OS compromete valor de um orçamento do cliente (ESP) e horas de itens de um contrato. O servidor é quem decide saldo e travas; a tela mostra e explica.

## Capabilities and Constraints

- Stack: Angular 22 (componentes standalone, signals, Vitest) no front; NestJS na API, sob `/api`.
- Erros de regra vêm da API como `{ codigo, mensagem }` com mensagem em português, prontos para exibir.
- Login por e-mail e senha, sem cadastro de conta. A tela mostra só as ações que o perfil permite; quem decide é a API. Administrador e gestor criam e alteram OS. O gestor também aprova horas, fecha as OS no período e cuida dos documentos. Só o administrador reabre uma OS e cuida dos períodos; ele também lança por outra pessoa e tem a visão do fornecedor. O ATE lança horas e não abre a OS. O gestor do fornecedor consulta os períodos, com valor depois de fechados, e responde os documentos.
- Só OS por horas. OS por pontos de função, mista e provisória estão fora.
- Todos os dados são fictícios.

## Brand Commitments

Identidade própria do projeto, prática e com voz tipográfica: Archivo variável com números estreitos e pesados, casco grafite, papel branco frio e cobalto só na ação e no consumo. Escolha do Fabio em 21/12/2026, depois de achar a primeira versão, sóbria demais, "sem graça": nada de cartões de métrica nem cara de painel de IA, e nada de rosa. Não imitar o visual do Riple nem a identidade do Governo de SP. Textos em português do Brasil, no vocabulário do domínio: OS, item, perfil, ESP, saldo, alocação, situação.

## Evidence on Hand

Dados de exemplo fictícios gerados pelo `npm run seed` do backend. Não há logotipo, fotos nem depoimentos; não inventar.

## Product Principles

1. Saldo e situação à vista: quem gerencia decide pelo que sobra.
2. O servidor decide, a tela explica: toda recusa mostra a mensagem da regra, sem jargão técnico.
3. Vocabulário do domínio, sem tradução nem apelido.
4. Densidade de ferramenta de trabalho: tabelas reais, números alinhados, pouco enfeite.

## Accessibility & Inclusion

WCAG 2.1 AA: rótulo visível em todo campo, foco visível, navegação por teclado, situação com texto e não só cor, tabelas com cabeçalho real.
