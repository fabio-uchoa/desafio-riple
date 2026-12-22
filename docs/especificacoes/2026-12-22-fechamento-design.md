# Fechamento: design

Conversa 4 do [plano de acompanhamento 1](https://github.com/fabio-uchoa/desafio-riple/blob/docs/plano-acompanhamento-1/docs/planos/2026-12-22-acompanhamento-1.md), aprovado pelo Fabio em 22/12/2026. Este documento detalha os itens 1 (fechar, com as travas) e 2 (consolidado por fornecedor). Os itens 3 (reabertura) e 4 (tela do gestor do fornecedor) vêm depois da conferência dele.

## O que o gestor faz

Ana abre "Fechamento". A tela já vem no último período que terminou (dezembro de 2026, de 21/11 a 20/12). Ela vê cada OS das unidades dela com os pendentes, as horas aprovadas, o valor e a situação. Na OS `2/2026` há 2 pendentes: no lugar do botão, um link leva à Aprovação já filtrada. Aprovados os dois, ela fecha a OS com 96:00 h. A partir daí ninguém lança, edita nem exclui nada daquela OS naquele período.

## Regras

| Regra | Onde fica |
| --- | --- |
| RN-42: o período tem início e fim próprios e leva o nome do mês em que termina | tabela `periodos`, `fechamento/regras.ts` |
| RN-43: fecha-se uma OS por período; só os aprovados entram na soma; com pendente, não fecha | `fechamento.service.ts` |
| RN-44: depois de fechado, nada do período muda | `apontamentos/periodo-fechado.ts`, usado ao lançar, editar e excluir |
| RN-45: reabrir exige justificativa | item 3, ainda não construído |

Decisões nossas (DN-34 a DN-37): cada período fecha só o seu intervalo; que OS aparecem e quando dá para fechar; a conta do valor; fechar só o que o gestor viu.

## Banco (migração `1766470000000`)

- `periodos`: início e fim, sem sobreposição (o banco recusa).
- `fechamentos`: período, OS, quem, quando, minutos e valor. Um só em vigor por OS e período.
- `fechamentos_itens`: a fotografia de cada item, com perfil, preço, minutos e valor.
- `apontamentos.fechamento_id`: o vínculo. Só o aprovado pode ter.

A conversa tem um número de migração só. Por isso as colunas da reabertura (`reaberto_por`, `reaberto_em`, `justificativa_reabertura`) já nascem aqui, vazias, e nada as preenche até o item 3.

## API

Permissão nova, `periodo:fechar`, só do gestor com pessoa ligada à conta.

| Rota | O que faz |
| --- | --- |
| `GET /api/fechamento?periodo=<id>` | Os períodos para o seletor, o escolhido (sem `periodo`, o último que terminou) e as OS dele |
| `GET /api/fechamento/:periodoId/ordens/:osId` | Horas e valor por item, com as horas de cada pessoa |
| `POST /api/fechamento/:periodoId/ordens/:osId` | Fecha, com `{ minutos, valor }` que a tela mostrou |

Ordem das recusas ao fechar: `FE_FORA_DA_UNIDADE`, `FE_PERIODO_FUTURO`, `FE_OS_CANCELADA`, `FE_OS_FORA_DO_PERIODO`, `FE_JA_FECHADO`, `FE_COM_PENDENTES`, `FE_ALTERADO_AGORA`. Período ou OS que não existe responde 404. Mexer em lançamento de período fechado responde `AP_PERIODO_FECHADO`.

## Consolidado por fornecedor (item 2, DN-38)

Um quadro abaixo das OS, na mesma tela e no mesmo período: por fornecedor, as OS fechadas ("1 de 2"), as horas e o valor fechados e, à parte, o que ainda está em aberto. Com mais de um fornecedor, uma linha soma tudo.

`GET /api/fechamento` ganha `fornecedor` em cada OS e o campo `consolidado`. Ele é somado a partir da mesma lista de OS da resposta (`consolidar`, em `fechamento/regras.ts`), sem segunda consulta: os dois quadros nunca mostram momentos diferentes. A soma é feita em centavos inteiros. A OS fechada entra com a fotografia, então mudar o preço depois não muda o consolidado.

## Dois pedidos ao mesmo tempo

Fechar, lançar e editar travam a linha da OS antes de conferir. Quem chega depois espera e lê o resultado do primeiro: um lançamento nunca entra num período que acabou de fechar, e dois gestores não fecham a mesma OS duas vezes. Aprovar e recusar não travam a OS: enquanto a decisão não é gravada, o lançamento ainda conta como pendente e segura o fechamento.

## Fora

Exportação do consolidado, cadastro de períodos, fechamento em lote, divergências, documentos e envio ao SEI. No Riple, um fechamento também captura aprovados de meses anteriores ainda soltos; aqui não.
