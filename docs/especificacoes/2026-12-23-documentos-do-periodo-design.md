# Documentos do período: design

Relatório de horas e termo de aceite, em PDF, a partir do período fechado. Escopo escolhido pelo Fabio em 23/12/2026: o gestor gera os dois documentos, e o fornecedor confirma que recebeu o termo. Sem envio ao SEI.

## O que cada um faz

Ana fechou a OS `2/2026` em dezembro. Na linha da OS aparece "Documentos". Ali ela baixa o relatório de horas, que já está pronto, e preenche o termo de aceite. O formulário vem com o que o sistema já sabe; as horas e o valor são os do fechamento e não se digitam. Emitido, o termo pode ser baixado e corrigido.

O gestor do fornecedor, na tela "Períodos", baixa os mesmos dois arquivos e confirma o recebimento do termo. A partir daí o termo não muda mais, e Ana vê quem confirmou e quando.

## Como o Riple faz, e o que muda aqui

| No Riple | Aqui |
| --- | --- |
| O relatório de horas é a fonte das horas do período, só com aprovados | Igual, lido da fotografia do fechamento |
| No termo, as horas são as do fechamento e não se alteram; o valor vem preenchido, mas o campo ainda aceita mudança | As horas e o valor são os do fechamento e não se digitam |
| O fornecedor valida o relatório de horas antes do termo, e pode recusar com motivo | Fora |
| O fornecedor envia um relatório de atividades (RST), que o gestor valida | Fora |
| O termo vai ao SEI para assinatura, e o fornecedor só o vê depois de assinado | O fornecedor vê o termo assim que é emitido |
| A tela do fornecedor pede que ele confirme o recebimento do termo; a função existe, mas nenhum botão a chama hoje | Confirmar e desfazer, com quem e quando |
| Reabrir o período apaga os documentos e os dados do termo | O termo fica no histórico, com o fechamento que foi reaberto; o fechamento novo pede outro |

## Abordagens consideradas para o PDF

1. **Biblioteca na API (escolhida: `pdfmake`).** O arquivo é igual para o gestor e o fornecedor, em qualquer computador ou celular. Repete o cabeçalho da tabela, numera as páginas e traz a fonte dentro do arquivo. Custa uma dependência.
2. Imprimir a página pelo navegador. Sem dependência, mas a margem, o cabeçalho e o nome do arquivo dependem do computador de cada um.
3. Navegador sem tela na API. Reaproveita HTML, mas a imagem publicada cresce centenas de megabytes.

O arquivo não é guardado: é montado a cada download, com os dados gravados. Só os números do fechamento e o que foi escrito no termo ficam no banco.

## Regras

- Só a OS fechada no período tem documentos (`FE_NAO_FECHADO`).
- Um termo por fechamento. O gestor corrige quantas vezes precisar até o fornecedor confirmar o recebimento (`TA_RECEBIDO`).
- Emitir vale para o fechamento e para a versão do termo que a tela mostrou (`FE_ALTERADO_AGORA`, `TA_ALTERADO_AGORA`), como já é ao fechar e ao aprovar.
- A versão conta por OS e período e continua quando ela é fechada de novo: dois termos nunca têm o mesmo número.
- O fornecedor confirma a versão que viu. Se o gestor emitiu outra nesse meio tempo, nada é confirmado.
- Objeto e entregas têm pelo menos 20 caracteres (`TA_TEXTO_CURTO`). Símbolo que a letra do PDF não tem é recusado (`TA_SIMBOLO`): ele sairia como um quadrado.
- O índice de atraso só aparece no documento. Não desconta do valor.
- Quem emite é quem assina. A matrícula não entra: o projeto não tem esse dado.
- O termo sai com o número, o processo SEI e a unidade que a OS tinha na emissão. Editar a OS depois não muda o termo emitido; corrigi-lo traz os dados atuais. Com o período fechado, a OS não troca de contrato, projeto nem ESP (`OS_NAO_EDITAVEL`), mesmo sem horas.

## Banco (migração `1766480000000`)

`termos_aceite`: um por fechamento, com o tipo (total ou parcial), as datas de emissão e de entrega, o objeto, as entregas, o índice de atraso, o local, a versão, os dados da OS na emissão, quem emitiu e quem recebeu. Horas e valor não se repetem aqui: vêm do fechamento.

## API

| Rota | O que faz |
| --- | --- |
| `GET /api/fechamento/:periodoId/ordens/:osId/documentos` | O que a tela mostra: dados da OS, o termo e as sugestões do formulário |
| `GET .../relatorio-de-horas` | O PDF do relatório |
| `PUT .../termo` | Emite ou corrige o termo |
| `GET .../termo` | O PDF do termo |
| `GET /api/fornecedor/periodos/:periodoId/ordens/:osId/relatorio-de-horas` e `GET .../termo` | Os mesmos arquivos, para o fornecedor da OS |
| `PUT .../termo/recebimento` | Confirma o recebimento, com `{ versao }` |
| `DELETE .../termo/recebimento` | Desfaz a confirmação |

Permissão nova, `termo:receber`, só do gestor do fornecedor. Emitir é de quem fecha (`periodo:fechar`). A OS de outro fornecedor responde 404, como no resto da tela dele.

## Telas

- **Gestor:** página "Documentos da OS", aberta pela linha da OS fechada. O relatório em cima, o termo embaixo. Ao reabrir uma OS que tem termo, o aviso diz que ele deixa de valer.
- **Fornecedor:** botão "Documentos" na linha da OS fechada, que abre os dois arquivos e a confirmação ali mesmo. A linha diz quando há um termo para confirmar.

## Fora

Validação do relatório pelo fornecedor, relatório de atividades (RST), termo de recebimento, assinatura e envio ao SEI, documento em lote e e-mail.
