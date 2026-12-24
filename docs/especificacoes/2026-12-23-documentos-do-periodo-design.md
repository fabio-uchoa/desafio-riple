# Documentos do período: design

> **Mudou depois deste design:** só o administrador reabre uma OS, em qualquer etapa; ele também responde pelo fornecedor (`documento:responder`); e a tela Fechamento se chama Faturamento. Vale o que está em [Regras de negócio](../REGRAS_DE_NEGOCIO.md) (DN-39 e DN-47).

Relatório de horas, RST e termo de aceite de uma OS fechada. Em 23/12/2026 o Fabio escolheu começar pelos dois PDFs e, no mesmo dia, pediu para seguir o caminho que o Riple tem hoje em OS por horas. Não há envio ao SEI: a assinatura é simulada.

## O caminho

| Etapa | De quem é a vez | O que acontece |
| --- | --- | --- |
| Relatório a disponibilizar | Gestor | Com a OS fechada, disponibiliza o relatório de horas ao fornecedor, que antes disso não o vê |
| Relatório a validar | Fornecedor | Baixa e aprova, ou rejeita com motivo. Rejeitado, volta para o gestor |
| RST a enviar | Fornecedor | Envia o relatório de serviços técnicos em PDF. Pode substituir até o gestor validar |
| RST a validar | Gestor | Baixa e aprova, ou rejeita com motivo. Rejeitado, volta para o fornecedor |
| Termo a emitir | Gestor | Preenche e emite o termo de aceite. As horas e o valor são os do fechamento |
| Termo a assinar | Gestor | Corrige, se precisar, e assina |
| Concluído | Ninguém | O fornecedor passa a ver o termo, que não muda mais |

A etapa não é gravada: sai do que existe em cada documento, então nunca discorda deles.

## Como o Riple faz, e o que muda aqui

| No Riple, em OS por horas | Aqui |
| --- | --- |
| O gestor gera o relatório de horas só para baixar ou para disponibilizar ao fornecedor | Igual: baixar não muda nada; disponibilizar passa a vez |
| O fornecedor aprova ou rejeita o relatório com motivo. Aprovado, não volta atrás. Rejeitado, some da tela dele até vir outro | Igual |
| O fornecedor envia o RST em PDF de até 10 MB, e substitui ou remove até o gestor validar | Envia e substitui. Remover sem enviar outro fica de fora |
| O gestor aprova ou rejeita o RST com motivo | Igual |
| O termo só é gerado depois do RST validado | Igual |
| Os três documentos vão ao SEI, e o termo recebe duas assinaturas, a do gestor e a do fiscal da OS | Simulado: o gestor assina no sistema, com quem e quando. O projeto não tem fiscal |
| O fornecedor só vê o termo com todas as assinaturas, e não o valida nem confirma | Igual, com a assinatura simulada |
| O gestor pode concluir o período à mão, com motivo, sem os documentos | Fora |
| Depois do envio ao SEI, só o administrador reabre | O gestor reabre em qualquer etapa (DN-39, decidida pelo Fabio em 23/12) |
| Reabrir o período apaga os documentos | Eles ficam com o fechamento reaberto, e o caminho recomeça no fechamento novo |

## Abordagens consideradas para o PDF

1. **Biblioteca na API (escolhida: `pdfmake`).** O arquivo é igual para o gestor e o fornecedor, em qualquer computador ou celular. Repete o cabeçalho da tabela, numera as páginas e traz a fonte dentro do arquivo. Custa uma dependência.
2. Imprimir a página pelo navegador. Sem dependência, mas a margem, o cabeçalho e o nome do arquivo dependem do computador de cada um.
3. Navegador sem tela na API. Reaproveita HTML, mas a imagem publicada cresce centenas de megabytes.

O relatório e o termo não são guardados: são montados a cada download, com os dados gravados. O RST é o arquivo que o fornecedor enviou, então esse fica no banco.

## Abordagens consideradas para guardar o RST

1. **No banco (escolhida).** Sem serviço novo: o arquivo entra na mesma transação da etapa e segue o backup do banco. Serve para poucos arquivos de até 10 MB.
2. No disco do servidor. Na publicação, o disco some a cada versão nova.
3. Em armazenamento de objetos. É o certo com volume, mas pede mais um serviço e mais uma credencial.

## Regras

- Só a OS fechada no período tem documentos (`FE_NAO_FECHADO`).
- Cada passo só vale na etapa dele. Fora dela, a resposta diz em que pé a OS está, e nada é gravado (`DO_FORA_DA_ETAPA`).
- Quem responde, disponibiliza de novo ou troca o arquivo age sobre o documento que viu. Se ele foi trocado ou respondido nesse meio-tempo, nada é gravado (`DO_ALTERADO_AGORA`): uma rejeição não se apaga sem ser lida.
- Rejeitar exige motivo (`DO_MOTIVO_OBRIGATORIO`).
- O RST precisa ser um PDF (`RST_NAO_E_PDF`) de até 10 MB.
- O relatório de horas sai com o número, o processo SEI e a unidade que a OS tinha quando ele foi disponibilizado. Editar a OS depois não muda o que o fornecedor recebeu; se ele rejeitar, o próximo sai com os dados novos.
- Um termo por fechamento. O gestor corrige quantas vezes precisar até assinar.
- Emitir e disponibilizar valem para o fechamento que a tela mostrou (`FE_ALTERADO_AGORA`); corrigir e assinar, também para a versão do termo (`TA_ALTERADO_AGORA`).
- A versão conta por OS e período e continua quando ela é fechada de novo: dois termos nunca têm o mesmo número.
- Objeto e entregas têm pelo menos 20 caracteres (`TA_TEXTO_CURTO`). Símbolo que a letra do PDF não tem é recusado (`TA_SIMBOLO`): ele sairia como um quadrado.
- O índice de atraso só aparece no documento. Não desconta do valor.
- A matrícula de quem assina não entra: o projeto não tem esse dado.
- O termo sai com o número, o processo SEI e a unidade que a OS tinha na emissão. Editar a OS depois não muda o termo emitido; corrigi-lo traz os dados atuais. Com o período fechado, a OS não troca de contrato, projeto nem ESP (`OS_NAO_EDITAVEL`), mesmo sem horas.

Fechar, reabrir e cada passo dos documentos seguram a mesma trava da OS: dois pedidos no mesmo instante acontecem um depois do outro, e o segundo encontra a etapa já mudada.

## Banco (migração `1766480000000`)

Três tabelas, cada uma com uma linha por fechamento:

- `relatorios_horas`: os dados da OS de quando ele foi disponibilizado, quem disponibilizou e quando, e a resposta do fornecedor (aprovado ou não, motivo, quem e quando).
- `relatorios_servicos`: o RST, com o nome e o conteúdo do arquivo, quem enviou e quando, e a resposta do gestor.
- `termos_aceite`: o que o gestor preencheu, a versão, os dados da OS na emissão, quem emitiu e quem assinou. Horas e valor não se repetem aqui: vêm do fechamento.

O relatório e o RST têm um `id` que muda a cada envio e a cada resposta. É ele que diz qual documento estava na tela de quem age.

## API

Do gestor, em `/api/fechamento/:periodoId/ordens/:osId`:

| Rota | O que faz |
| --- | --- |
| `GET documentos` | O que a tela mostra: dados da OS, a etapa, os três documentos e as sugestões do formulário |
| `GET relatorio-de-horas`, `GET rst` e `GET termo` | Os arquivos |
| `POST relatorio-de-horas/disponibilizar` | Passa a vez ao fornecedor, com `{ fechamentoId, relatorioId }` |
| `POST rst/responder` | Aprova ou rejeita, com `{ id, aprovado, motivo }` |
| `PUT termo` | Emite ou corrige o termo |
| `POST termo/assinar` | Assina a `{ versao }` que está na tela |

Do fornecedor, em `/api/fornecedor/periodos/:periodoId/ordens/:osId`:

| Rota | O que faz |
| --- | --- |
| `GET relatorio-de-horas` | O arquivo, a partir de quando foi disponibilizado (`RH_NAO_DISPONIVEL`) |
| `POST relatorio-de-horas/responder` | Aprova ou rejeita, com `{ id, aprovado, motivo }` |
| `PUT rst` e `GET rst` | Envia ou substitui o arquivo, com o `rstId` que estava na tela, e baixa o que enviou |
| `GET termo` | O arquivo, depois de assinado (`TA_NAO_ASSINADO`) |

A etapa e a situação dos documentos vêm junto da lista de OS, nas duas telas.

Permissão nova, `documento:responder`, só do gestor do fornecedor: valida o relatório de horas e envia o RST. Do lado do gestor, tudo é de quem fecha (`periodo:fechar`). A OS de outro fornecedor responde 404, como no resto da tela dele.

## Telas

- **Gestor:** página "Documentos da OS", aberta pela linha da OS fechada, com os três documentos na ordem do caminho. Cada um diz em que pé está e só mostra o botão quando é a vez dele. Na tela Fechamento, a linha da OS diz qual é o próximo passo, com destaque quando é do gestor.
- **Fornecedor:** botão "Documentos" na linha da OS fechada, que abre os três ali mesmo. O destaque na linha aparece quando a vez é dele.
- Aprovar ou rejeitar usa o mesmo formulário nas duas telas.
- Sair da lista antes de o RST terminar de subir cancela o envio: chegando depois, ele trocaria o arquivo certo pelo antigo. Enquanto ele sobe, os documentos de outra OS esperam.
- Se a tela ficou velha, a recusa de um passo ou de um download explica o motivo e traz a situação atual.

## Fora

Remover um documento sem enviar outro, conclusão manual do período, fiscal da OS e segunda assinatura, envio ao SEI, termo de recebimento (só existe em OS por ponto de função), documentos em lote e aviso por e-mail.
