# Fechamento: design

> **Mudou depois deste design:** a tela se chama Faturamento, só o administrador reabre uma OS, e há a tela Períodos para fechar o período inteiro. Vale o que está em [Regras de negócio](../REGRAS_DE_NEGOCIO.md) (DN-39 e DN-46).

Conversa 4 do [plano de acompanhamento 1](../planos/2026-12-22-acompanhamento-1.md), aprovado pelo Fabio em 22/12/2026. Este documento detalha os quatro itens: fechar com as travas, consolidado por fornecedor, reabertura com justificativa e tela do gestor do fornecedor.

## O que o gestor faz

Ana abre "Fechamento". A tela já vem no último período que terminou (dezembro de 2026, de 21/11 a 20/12). Ela vê cada OS das unidades dela com os pendentes, as horas aprovadas, o valor e a situação. Na OS `2/2026` há 2 pendentes: no lugar do botão, um link leva à Aprovação já filtrada. Aprovados os dois, ela fecha a OS com 96:00 h. A partir daí ninguém lança, edita nem exclui nada daquela OS naquele período.

## Regras

| Regra | Onde fica |
| --- | --- |
| RN-42: o período tem início e fim próprios e leva o nome do mês em que termina | tabela `periodos`, `fechamento/regras.ts` |
| RN-43: fecha-se uma OS por período; só os aprovados entram na soma; com pendente, não fecha | `fechamento.service.ts` |
| RN-44: depois de fechado, nada do período muda | `apontamentos/periodo-fechado.ts`, usado ao lançar, editar e excluir |
| RN-45: reabrir exige justificativa | `fechamento.service.ts`; a conferência do texto, em `erros/justificativa.ts`, é a mesma de editar um lançamento |

Decisões nossas (DN-34 a DN-37): cada período fecha só o seu intervalo; que OS aparecem e quando dá para fechar; a conta do valor; fechar só o que o gestor viu.

## Banco (migração `1766470000000`)

- `periodos`: início e fim, sem sobreposição (o banco recusa).
- `fechamentos`: período, OS, quem, quando, minutos e valor. Um só em vigor por OS e período.
- `fechamentos_itens`: a fotografia de cada item, com perfil, preço, minutos e valor.
- `apontamentos.fechamento_id`: o vínculo. Só o aprovado pode ter.

A conversa tem um número de migração só. Por isso as colunas da reabertura (`reaberto_por`, `reaberto_em`, `justificativa_reabertura`) já nascem aqui e só são preenchidas ao reabrir.

## API

Permissão nova, `periodo:fechar`, só do gestor com pessoa ligada à conta.

| Rota | O que faz |
| --- | --- |
| `GET /api/fechamento?periodo=<id>` | Os períodos para o seletor, o escolhido (sem `periodo`, o último que terminou) e as OS dele |
| `GET /api/fechamento/:periodoId/ordens/:osId` | Horas e valor por item, com as horas de cada pessoa |
| `POST /api/fechamento/:periodoId/ordens/:osId` | Fecha, com `{ minutos, valor }` que a tela mostrou |
| `POST /api/fechamento/:periodoId/ordens/:osId/reabrir` | Reabre, com `{ fechamentoId, justificativa }` |

Ordem das recusas ao fechar: `FE_FORA_DA_UNIDADE`, `FE_PERIODO_FUTURO`, `FE_OS_CANCELADA`, `FE_OS_FORA_DO_PERIODO`, `FE_JA_FECHADO`, `FE_COM_PENDENTES`, `FE_ALTERADO_AGORA`. Período ou OS que não existe responde 404. Mexer em lançamento de período fechado responde `AP_PERIODO_FECHADO`.

## Consolidado por fornecedor (item 2, DN-38)

Um quadro abaixo das OS, na mesma tela e no mesmo período: por fornecedor, as OS fechadas ("1 de 2"), as horas e o valor fechados e, à parte, o que ainda está em aberto. Com mais de um fornecedor, uma linha soma tudo.

`GET /api/fechamento` ganha `fornecedor` em cada OS e o campo `consolidado`. Ele é somado a partir da mesma lista de OS da resposta (`consolidar`, em `fechamento/regras.ts`), sem segunda consulta: os dois quadros nunca mostram momentos diferentes. A soma é feita em centavos inteiros. A OS fechada entra com a fotografia, então mudar o preço depois não muda o consolidado.

## Reabertura com justificativa (item 3, DN-39)

A OS fechada tem o botão "Reabrir", que abre um formulário abaixo da linha: o que deixa de contar no valor fechado, a justificativa com contador e os botões. Com erro, o texto escrito continua lá.

Reabrir preenche quem, quando e por que no fechamento e solta os lançamentos dele. O fechamento e a fotografia ficam no banco, e o detalhe da OS os mostra em "Fechamentos reabertos", do mais recente ao mais antigo, mesmo depois de fechar de novo. A tela manda o `id` do fechamento que mostrou: se outro gestor reabriu e fechou nesse meio tempo, nada muda.

Ordem das recusas: `FE_FORA_DA_UNIDADE`, `FE_JUSTIFICATIVA_CURTA`, `FE_NAO_FECHADO`, `FE_ALTERADO_AGORA`.

## Tela do gestor do fornecedor (item 4)

"Períodos", em `/fornecedor`, é a tela inicial desse perfil, que não tinha nenhuma. É só consulta. Em cada período que já começou, mostra as OS dos contratos do fornecedor ligado à conta: quantos lançamentos aguardam decisão, as horas aprovadas e a situação. "Detalhar" abre as horas por item e por pessoa.

O valor só aparece na OS fechada. Reaberta, o valor some e a tela diz o dia da reabertura, sem quem reabriu nem a justificativa, que são assunto do gestor. A resposta é montada campo a campo, e um teste compara a resposta inteira: um campo novo na consulta do gestor não vaza para o fornecedor.

| Rota | O que faz |
| --- | --- |
| `GET /api/fornecedor/periodos?periodo=<id>` | Os períodos, as OS do fornecedor e o total |
| `GET /api/fornecedor/periodos/:periodoId/ordens/:osId` | Horas por item e pessoa, com valor se fechada |

A permissão `periodo:consultar_fornecedor` só vale para conta ligada a um fornecedor. A OS de outro fornecedor responde 404, igual à que não existe. As consultas ao banco são as mesmas da tela do gestor, com outro alcance.

Os números de decisão reservados para esta conversa terminaram na DN-39. Por isso as escolhas deste item estão aqui e em `PRIORIDADES.md`, sem número próprio.

## Exportação em CSV (23/12/2026, DN-40)

"Exportar CSV", no quadro "Por fornecedor", baixa as OS fechadas do período que está na tela, um item por linha. `GET /api/fechamento/:periodoId/csv` lê a fotografia do fechamento numa consulta só. Sem nenhuma OS fechada, o botão fica desligado e a tela diz por quê.

O arquivo sai com ponto e vírgula, vírgula decimal e a marca de UTF-8, para abrir no Excel em português. As horas vêm em H:MM e em minutos, para somar sem perda. Texto que a planilha leria como fórmula ganha um apóstrofo na frente.

## Dois pedidos ao mesmo tempo

Fechar, reabrir, lançar e editar travam a linha da OS antes de conferir. Quem chega depois espera e lê o resultado do primeiro: um lançamento nunca entra num período que acabou de fechar, e dois gestores não fecham a mesma OS duas vezes. Aprovar e recusar não travam a OS: enquanto a decisão não é gravada, o lançamento ainda conta como pendente e segura o fechamento.

## Fora

Para o fornecedor: histórico de cada lançamento com filtros, gerência de saldos e confirmação do termo de aceite.

Pedido de reabertura ao administrador, cadastro de períodos, fechamento em lote, divergências, documentos e envio ao SEI. No Riple, um fechamento também captura aprovados de meses anteriores ainda soltos; aqui não.
