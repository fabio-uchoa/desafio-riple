# Plano das 7 tarefas, divididas em 4 conversas

> **Histórico:** plano já executado. O acompanhamento de 23/12 mudou a reabertura e o que o administrador faz. O comportamento atual está em [Regras de negócio](../REGRAS_DE_NEGOCIO.md).

## Contexto

A reunião de 22/12 pediu correções no que já está pronto e apontou o fechamento como próxima etapa. A entrega é em 24/12. As tarefas serão tocadas em conversas separadas. A divisão abaixo junta o que mexe nos mesmos arquivos e separa o que pode andar ao mesmo tempo.

## A divisão

| Conversa | Tarefas | Começa |
|---|---|---|
| 1. Lançamento | Entrada e saída com almoço | Hoje |
| 2. Telas de OS | Proposta, acesso do ATE, tela aprovada | Hoje, junto com a 1 |
| 3. Gestor | Gestor edita, filtros na aprovação | Quando a 1 entrar na `main` |
| 4. Fechamento | Fechamento | Quando a 3 entrar na `main` |

**Por que assim**
- **A 1 fica sozinha:** ela muda o formato do lançamento, que as conversas 3 e 4 usam.
- **A 2 junta três tarefas:** a proposta e a tela aprovada são o mesmo assunto. O acesso do ATE mexe na mesma lista e preenche a espera pelo ok do Guilherme.
- **A 3 junta duas:** edição pelo gestor e filtros mudam a mesma tela de aprovação. Separadas, dariam conflito.
- **A 4 vem por último:** ela trava lançamento, edição e aprovação. O desenho dela pode ser discutido antes; o código espera a 3.

**Caminho crítico:** 1, 3 e 4, em sequência. A 2 corre por fora e não atrasa a entrega.

**Para as conversas não se atropelarem**
- Cada uma usa branch e pasta de trabalho próprias, saindo da `main` atualizada.
- Os números de regra e de migração já ficam reservados. O login e o apontamento colidiram nisso e as regras tiveram de ser renumeradas.

| Conversa | Branch | Regras reservadas | Migração |
|---|---|---|---|
| 1 | `feature/entrada-saida` | RN-38 e 39, DN-24 a 26 | `1766450000000` |
| 2 | `feature/telas-os` | DN-27 a 29 | nenhuma |
| 3 | `feature/gestor-edita` | RN-40 e 41, DN-30 a 33 | `1766460000000` |
| 4 | `feature/fechamento` | RN-42 a 45, DN-34 a 39 | `1766470000000` |

## Conversa 1: entrada e saída com almoço

**Regras** (as três primeiras vêm do Riple)
- A pessoa informa entrada e saída, e o servidor calcula os minutos. Acima de 6 h, desconta 1 h: 08:00 às 17:00 dá 8 h.
- Horários da mesma pessoa não se sobrepõem. Encostar pode: 08:00 às 12:00 e 12:00 às 14:00.
- Se a data é hoje, a saída não pode ser depois de agora.
- Continuam valendo o limite de 20 h por dia e a recusa por falta de saldo.

**Cortes a registrar:** saída no dia seguinte, hora extra e banco de horas. O desconto é por lançamento, então quem divide o dia em dois blocos de até 6 h não tem desconto.

**O que muda**
- **Banco:** `hora_entrada` e `hora_saida` em `apontamentos`, com o banco conferindo que os minutos batem com os horários. Os lançamentos antigos ficam sem horário e aparecem com "—".
- **API:** o corpo de lançar troca `minutos` por `entrada` e `saida`. O cálculo entra em `apontamentos/regras.ts` e as conferências em `conferir()`, de `apontamentos.service.ts`.
- **Tela de apontamentos:** dois campos de hora no lugar de "Horas", com a conta à vista: "9:00 menos 1:00 de almoço = 8:00".
- **Tela de aprovação:** mostra o horário ao lado das horas.
- **Dados de exemplo:** todos com horário, mantendo os mesmos totais.

**Pronto quando:** a Carla lança 08:00 às 17:00 e a OS consome 8 h; o segundo lançamento no mesmo horário é recusado; 6 h exatas não têm desconto e 6 h 01 têm.

## Conversa 2: telas de OS

### 2a. Proposta (hoje, sem código)
- Protótipo navegável com cerca de 40 OS fictícias, em computador e celular.
- **Sai:** o gráfico "Horas por OS" e o quadro "Por situação". As abas já mostram a contagem.
- **Fica:** a linha de resumo no topo.
- **A tabela passa de 9 para 7 colunas:** OS, situação, projeto e fornecedor, vigência com prazo decorrido, horas (barra e "300 de 400 h"), saldo e valor.
- 20 OS por página e busca por número.
- Uma segunda opção de linha, mais compacta, para o Guilherme comparar.

### 2b. Acesso do ATE às OS (enquanto espera o ok)
- O ATE perde o menu e a lista de OS. A tela inicial dele passa a ser Apontamentos.
- Ele abre a OS a partir do lançamento, numa tela própria: número, situação, projeto, vigência e só os itens em que está alocado, com horas e saldo.
- Valores em reais, ESP, contrato e outras pessoas **não saem da API** para ele. Só esconder na tela não basta.
- **Onde:** rota nova em `ordens-servico.controller.ts`, lista restrita a quem vê todas as OS, `app.routes.ts`, `app.html` e `sessao.ts`. O link em `lancamentos.html` é o último passo, depois que a conversa 1 entrar.

### 2c. Tela aprovada (depois da reunião de amanhã)
- Construir em `ordens-servico/lista/` o que o Guilherme aprovar, removendo o código do gráfico.
- A paginação é feita na tela, porque a API já devolve a lista inteira. Registrar como simplificação.

**Pronto quando:** a Carla recebe "sem acesso" na lista e "não encontrada" numa OS alheia; a resposta da API para ela não tem nenhum valor em reais; com 40 OS a tabela não rola para o lado em 390 px nem em 1.080 px.

## Conversa 3: gestor edita e filtra

### 3a. ATE não edita, gestor edita
- O ATE deixa de editar e de excluir o pendente. Continua podendo excluir o recusado, para lançar de novo.
- O gestor edita data, item, entrada, saída e atividade, nas OS da unidade dele e das abaixo. Nunca os próprios lançamentos.
- **Pendente e aprovado** podem ser editados, sem mudar de situação. É o que o Riple faz enquanto o período está aberto.
- A justificativa é obrigatória, com no mínimo 20 caracteres, como no Riple.
- Cada alteração guarda quem, quando, antes e depois. O ATE vê "Alterado por Ana Souza em 22/12" e o motivo.
- **Onde:** tabela `apontamentos_alteracoes`. A edição sai de `/apontamentos/:id` e vai para `/aprovacao/:id`, reaproveitando `conferir()` com a pessoa dona do lançamento.

### 3b. Filtros na aprovação
- Filtros por OS, data inicial e data final, guardados no endereço da página, como na lista de OS.
- Abas "Pendentes" e "Aprovados". Sem a segunda, o gestor não teria onde achar um aprovado para corrigir.
- "Selecionar todos" marca só o que está filtrado. Mudar o filtro limpa a seleção.
- **Onde:** a busca passa a filtrar no servidor, em `aprovacao.service.ts`, e devolve as OS disponíveis para o seletor.

**Pronto quando:** o ATE recebe recusa ao tentar editar pela API; o gestor corrige um aprovado e o consumo da OS acompanha; filtrar uma OS e aprovar em lote não toca nas outras.

## Conversa 4: fechamento

**Regras** (do Riple)
- O período tem início e fim próprios e leva o nome do mês em que termina. Dezembro de 2026, no exemplo, vai de 21/11 a 20/12.
- Fecha-se uma OS por período. Só os aprovados entram na soma.
- Com pendente no intervalo, não fecha, e a mensagem diz quantos são.
- Depois de fechado, nada do período muda: nem lançar, nem editar, nem excluir.
- Reabrir exige justificativa de 20 caracteres.

**O que muda**
- **Banco:** períodos, sem sobreposição; fechamentos, com a fotografia de horas e valor por item; e o vínculo do lançamento com o fechamento.
- **API:** módulo novo `backend/src/fechamento/`, só para o gestor, nas unidades dele. `conferir()` ganha a trava de período fechado.
- **Tela "Fechamento":** escolher o período, ver cada OS com pendentes, horas aprovadas, valor e situação, e fechar ou reabrir. O detalhe mostra horas por item e por pessoa.

**Ordem de construção, do essencial ao que pode cair**
1. Fechar, com o bloqueio por pendente e a trava depois de fechado.
2. Consolidado por fornecedor.
3. Reabertura com justificativa.
4. Tela do gestor do fornecedor, que hoje não tem nenhuma.

**Cortes a registrar:** cadastro de períodos (vêm dos dados de exemplo), fechamento em lote, divergências, documentos e envio ao SEI. No Riple, um fechamento também captura aprovados de meses anteriores ainda soltos; aqui cada período fecha só o seu intervalo.

**Pronto quando:** fechar a OS 2/2026 é recusado pelos 2 pendentes da Carla; aprovados, ela fecha com 96 h; lançar em 10/12 nessa OS passa a ser recusado.

## Como verificar cada conversa

- Em `backend/`: `npm test`, `npm run test:e2e` e `npm run lint`. Em `frontend/`: `npm test -- --watch=false`.
- Teste escrito antes do código, inclusive com dois pedidos ao mesmo tempo onde há saldo, horário ou fechamento.
- Passar no app o roteiro de "Pronto quando", com as contas de teste.
- Atualizar `REGRAS_DE_NEGOCIO.md`, `PRIORIDADES.md`, `USO_DO_AGENTE.md` e o README na mesma branch.

## Se o tempo apertar

Corte nesta ordem: itens 4, 3 e 2 do fechamento, depois a tela aprovada (2c), ficando só com a proposta. O fechamento básico fica, porque completa o fluxo.

## Decisões aprovadas

Confirmadas pelo Fabio em 22/12/2026, junto com este plano.

1. **Excluir pendente:** o ATE não exclui. No Riple ele só exclui rascunho e recusado. Alternativa: deixar excluir enquanto pendente.
2. **Editar aprovado:** o gestor edita, com justificativa. Alternativa: só pendente, sem a aba "Aprovados".
3. **Lançamentos antigos no Railway:** ficam sem horário. Alternativa: recarregar os dados de exemplo lá, o que apaga o que foi criado em teste.
4. **Valor em reais no fechamento:** aparece, com os valores fictícios que a OS já usa. A dúvida sobre isso segue aberta nas suas regras, para o Victor. Alternativa: só horas.
