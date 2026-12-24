# Prioridades

O escopo do desafio é maior que a semana. Este arquivo registra o que entra, em que ordem, o que fica de fora e o motivo de cada corte.

## Cardápio do desafio

| Módulo | O que o usuário faz | Decisão | Ordem | Motivo |
| --- | --- | --- | --- | --- |
| Acesso e perfis | Entra no sistema e vê só o que o perfil dele permite | Entra simplificado | 2 | Pronto na `main` em 22/12: login por e-mail e senha e quatro perfis, valendo na OS, no apontamento (o ATE lança) e na aprovação (o gestor aprova). Desde 23/12, o administrador abre todas as telas: aprova, fecha, cuida dos períodos, lança por outra pessoa e responde pelo fornecedor. Sem cadastro de conta |
| Cadastros | Mantém fornecedores, contratos, perfis profissionais, pessoas | Fica de fora | | Os cadastros existem só pelos dados de exemplo. As telas são parecidas entre si e mostram menos do Riple que a cadeia de apontamento |
| Ordem de serviço | Cadastra a OS, os itens e o saldo disponível | Entra simplificado | 1 | Só OS por horas. Pronta: API e telas na `main` desde 22/12 |
| Apontamento de horas | Registra as horas trabalhadas por pessoa e por OS | Entra simplificado | 2 | Pronto (simplificado) na `main` desde 22/12. O ATE lança as horas do dia num item da OS em que está alocado. A pessoa informa entrada e saída, e o almoço do dia é descontado, também em blocos. A saída pode ser no dia seguinte. Sem horas extras e banco de horas, sem divisão automática quando falta saldo |
| Aprovação | Valida ou recusa o que foi apontado | Entra simplificado | 3 | Pronta (simplificada) na `main` desde 22/12. O gestor aprova, recusa com motivo ou corrige com justificativa os lançamentos das OS da unidade dele e das abaixo, com filtros por OS e período. Sem a aprovação em vários níveis das horas extras |
| Períodos e fechamento | Fecha o período e consolida o que foi aprovado | Entra simplificado | 4 | Fechar uma OS por período, com as travas, o consolidado por fornecedor, a reabertura com justificativa e a tela do gestor do fornecedor estão prontos na `main` desde 23/12. O administrador cadastra os períodos, fecha o período inteiro e o reabre. Os documentos do período estão em Faturamento |
| Faturamento | Gera o que o fornecedor fatura a partir do período fechado | Entra simplificado | 4 | Junto com o fechamento: o consolidado por fornecedor e por OS do período, em horas e em reais fictícios, está na tela Faturamento, com filtros por OS e projeto, na `main` desde 23/12. Os documentos do período ficaram prontos em 23/12, na ordem do Riple: o fornecedor valida o relatório de horas e envia o RST; o gestor valida o RST, emite o termo de aceite e assina. A assinatura é simulada: nada vai ao SEI |
| Cotas e solicitação de OS | Controla cotas de esforço e pede novas OS | Fica de fora | | Não cabe na semana junto com a cadeia de apontamento, que é o centro do Riple |
| Relatórios | Consulta e exporta os números do que foi feito | Entra simplificado | 5 | Pronto em 23/12: a tela Faturamento exporta em CSV as OS fechadas do período, e cada OS fechada tem o relatório de horas em PDF. Sem os relatórios de conferência nem painel |

Decisão: Entra, Entra simplificado, Fica de fora.

## Registro de decisões

Uma linha por decisão de corte ou mudança de escopo, mais recente primeiro.

| Data | Decisão | Motivo |
| --- | --- | --- |
| 23/12/2026 | O administrador abre todas as telas, inclusive Apontamentos, por outra pessoa, e a visão do fornecedor (DN-47). As telas de cadastro ficam fora. Fora também: mostrar na Aprovação quem lançou | Decisão do Fabio: os cadastros não entram, e tudo o que foi pedido no acompanhamento de 23/12 entra |
| 23/12/2026 | Entra a saída no dia seguinte, no lançamento e na correção do gestor (DN-25). As horas ficam todas no dia da entrada. Fora: dividir o lançamento à meia-noite | O Riple já faz assim. Era o primeiro item da lista "se der tempo"; as telas de cadastro seguem fora |
| 23/12/2026 | O administrador aprova, corrige e fecha em todas as unidades, e só ele reabre uma OS (DN-39). As telas do gestor do fornecedor vieram depois: ver a linha da DN-47 | Pedido do acompanhamento de 23/12, que pôs as telas do fornecedor com menos prioridade |
| 23/12/2026 | Tela Períodos, só do administrador: criar, editar, excluir, fechar o período inteiro e reabrir com justificativa (DN-46). Fora: criar vários de uma vez e fechar todas as OS do período num clique | Pedido do acompanhamento de 23/12: um a um basta |
| 23/12/2026 | O almoço olha o dia inteiro, também em blocos (DN-24). Fora: recalcular os lançamentos antigos | Pedido do acompanhamento, com a regra confirmada pelo Victor. Recalcular mudaria horas já aprovadas e fechadas |
| 23/12/2026 | "Fechamento" passa a se chamar "Faturamento", com filtros por OS e projeto que valem também para o CSV. O endereço antigo leva ao novo | Pedido do acompanhamento de 23/12 |
| 23/12/2026 | Sai a tela da OS para o ATE: o número fica na tabela, sem link (DN-28) | Pedido do acompanhamento de 23/12 |
| 23/12/2026 | Ficam para depois, se der tempo: a saída no dia seguinte (DN-25) e as telas de cadastro | O que muda o fluxo da apresentação vem antes |
| 23/12/2026 | Com o banco desligado, a API espera ele voltar, por até 30 segundos, em vez de responder "Erro interno". Fora: repetir sozinha a ação que estava no meio quando o banco caiu; essa responde 503, e a pessoa tenta de novo | Pedido do Fabio. No Railway o banco desliga sozinho e volta em uns 5 segundos. Antes de haver conexão nada foi enviado, então esperar é seguro até para gravar; no meio de uma ação, a gravação pode já ter acontecido |
| 23/12/2026 | Os documentos do período seguem o caminho do Riple de hoje em OS por horas: o fornecedor valida o relatório de horas e envia o RST, o gestor valida o RST, emite o termo e assina, e só então o fornecedor vê o termo (RN-48 a RN-50, DN-42 a DN-45). Sai a confirmação de recebimento do termo. Fora: retirar um documento sem enviar outro, concluir o período à mão, fiscal da OS e segunda assinatura, envio ao SEI, termo de recebimento, documentos em lote e aviso por e-mail | Decisão do Fabio, depois de uma nota mostrar que no Riple o fornecedor valida o relatório de horas, e não o termo. O que ficou de fora depende do SEI ou é exceção ao caminho principal |
| 23/12/2026 | Relatório de horas e termo de aceite em PDF para a OS fechada, e o fornecedor confirma que recebeu o termo (DN-42 a DN-44). Fora: validação do relatório de horas pelo fornecedor, relatório de atividades (RST), termo de recebimento, assinatura e envio ao SEI, documentos em lote e aviso por e-mail | Escolha do Fabio entre as opções de próximos passos, a um dia da entrega. São os dois documentos que o gestor gera em OS por horas; o resto depende do SEI ou abre outro ciclo de aprovação. Mudou no mesmo dia: ver a linha acima |
| 23/12/2026 | Só o lançamento pendente impede desalocar a pessoa; com tudo aprovado ou recusado ela sai, e as horas aprovadas ficam na OS (DN-41). Fora: mostrar no detalhe da OS quem já saiu dela; as horas por pessoa continuam no Fechamento | Decisão do Fabio, seguindo a regra dita no acompanhamento de 22/12 |
| 23/12/2026 | Relatórios entra só com a exportação do fechamento em CSV (DN-40). Fora: Excel com formatação, PDF, horas por pessoa no arquivo, exportação para o fornecedor e os relatórios de conferência | A exportação em CSV é decisão do Fabio, a um dia da entrega. É a versão mais barata que tira os números do sistema |
| 23/12/2026 | Os valores em reais continuam na OS e no fechamento, com preços fictícios | Decisão do Fabio |
| 23/12/2026 | O gestor continua podendo reabrir sozinho qualquer fechamento da unidade dele e das abaixo (DN-39) | Decisão do Fabio, que vai avisar no acompanhamento de 23/12. Mudou no mesmo dia, no acompanhamento: só o administrador reabre |
| 22/12/2026 | Tela do gestor do fornecedor só de consulta: as OS dos contratos dele por período, com horas por item e pessoa, e valor só depois de fechada. Fora: histórico de cada lançamento com filtros, gerência de saldos, confirmação do termo de aceite e exportação | O fornecedor vê o que vai faturar, que é o fim do fluxo. O valor em aberto ainda pode mudar. O termo depende dos documentos, que o projeto não gera |
| 22/12/2026 | Reabertura feita pelo próprio gestor, com justificativa e histórico (DN-39). Fora: pedir a reabertura ao administrador e reabrir depois do envio ao SEI | Os dois casos dependem do documento no SEI, que o projeto não tem |
| 22/12/2026 | Consolidado por fornecedor na própria tela Fechamento, com o fechado separado do que está em aberto (DN-38). Fora: exportar para Excel ou PDF, filtro por fornecedor e comparação entre períodos | O gestor vê o efeito do fechamento na hora. O resto não é necessário para o fluxo de ponta a ponta |
| 22/12/2026 | Fechamento em etapas: primeiro fechar uma OS por período, com as travas; depois consolidado, reabertura e tela do fornecedor | Plano do acompanhamento 1, aprovado pelo Fabio. O primeiro item já completa o fluxo |
| 22/12/2026 | Fora do fechamento: cadastro de períodos (vêm dos dados de exemplo), fechamento em lote, divergências, documentos e envio ao SEI. Aprovado de período anterior não é capturado (DN-34) | Cortes do plano aprovado. Não são necessários para o fluxo de ponta a ponta |
| 22/12/2026 | O valor em reais aparece no fechamento, com os preços fictícios da OS | Decisão 4 do plano. A dúvida sobre valores fictícios segue aberta para o Victor |
| 22/12/2026 | O gestor corrige o lançamento enviado, inclusive o aprovado, com justificativa; o ATE deixa de editar e de excluir o pendente | Plano do acompanhamento 1, aprovado pelo Fabio. Aproxima do Riple (RN-40) |
| 22/12/2026 | O recusado excluído fica guardado no banco com o histórico, e a aprovação avisa quando o lançamento mudou com a tela aberta. Fora: tela para consultar os excluídos | Respostas do Fabio às duas dúvidas da conversa 3 (DN-31 e DN-32) |
| 22/12/2026 | Aviso da alteração só na tela Apontamentos, com a última alteração. Fora: notificação, e-mail e tela de histórico | O histórico completo já fica no banco; a tela pode vir depois sem refazer nada |
| 22/12/2026 | Aprovação com abas e filtros por OS e período. Fora: filtro por pessoa, aba de recusados e paginação | O plano pediu OS e período. Com o volume dos exemplos, a paginação não muda o uso |
| 22/12/2026 | A lista de OS nova entra na linha "Confortável": 7 colunas, 20 por página, busca pelo número. Saem o gráfico "Horas por OS" e o quadro "Por situação". A paginação é só na tela (DN-29) | O Guilherme aprovou o protótipo. As abas já mostram a contagem por situação |
| 22/12/2026 | O ATE perde a lista de OS e ganha uma tela própria da OS, sem valores (DN-27 e DN-28). Ele abre a OS pelo número, no próprio lançamento | Pedido da reunião de 22/12 |
| 22/12/2026 | A nova lista de OS (sem gráficos, 7 colunas, 20 por página) fica só em protótipo até a aprovação do Guilherme | Decidir o visual antes de gastar código |
| 22/12/2026 | O lançamento passa a ter entrada e saída, com 1 h de almoço descontada acima de 6 h, no lugar das horas digitadas | Pedido da reunião de 22/12, no plano aprovado pelo Fabio. É como o Riple faz |
| 22/12/2026 | Fora da entrada e saída: saída no dia seguinte, hora extra e banco de horas. O desconto do almoço é por lançamento, então dois blocos de até 6 h no mesmo dia não têm desconto | Não são necessários para o fluxo até o fechamento, e a entrega é em 24/12 |
| 22/12/2026 | Lançamentos feitos antes da mudança ficam sem horário ("—"), inclusive no Railway | Recarregar os dados de exemplo apagaria o que foi criado em teste |
| 22/12/2026 | Apontamento e aprovação usam o login (ATE lança, gestor aprova) no lugar dos perfis simulados; conta de teste da Carla criada | Decisão do Fabio ao juntar com a autenticação |
| 22/12/2026 | Login com sessão em cookie que o JavaScript não lê, guardada no PostgreSQL, em vez de token JWT no navegador | Sair encerra o acesso na hora, e um script na página não alcança a credencial |
| 22/12/2026 | Fora do login nesta entrega: cadastro de conta, recuperação de senha, Gov.br, tela de usuários, edição de permissões e recorte do gestor por unidade | O Fabio pediu o login sem cadastro; o resto não é necessário para usar os perfis na OS |
| 22/12/2026 | Quatro perfis (administrador, gestor, gestor do fornecedor e ATE), com efeito na OS. O gestor do fornecedor entra, mas ainda não tem telas | Escolha do Fabio. As telas do fornecedor vêm com o faturamento |
| 22/12/2026 | Plano até a entrega de 24/12: apontamento, aprovação e fechamento simplificados, nessa ordem, com perfis simulados. Telas de cadastro e cotas e solicitação de OS ficam de fora. Se faltar tempo, o fechamento cai primeiro | Aprovado pelo Fabio. Mostra a cadeia do Riple inteira na entrega (OS, apontamento, aprovação e fechamento). Os cadastros já existem pelos dados de exemplo |
| 22/12/2026 | Publicação no Railway com um serviço só: a API entrega o front compilado | Um endereço, sem CORS e sem um segundo serviço para manter |
| 22/12/2026 | Telas de OS refeitas na organização C2 (conta com sinais de menos e igual, menu em aba com a contagem de OS, barras arredondadas, situação com ponto), mantendo a tipografia Archivo e a paleta grafite e cobalto | Pedido do Fabio depois de ver a versão C1 construída. A troca custou um ciclo de telas, mas só no front: a API ganhou apenas o cliente da ESP no detalhe |
| 22/12/2026 | Alerta de consumo da OS só na tela (atenção a partir de 70%, crítico a partir de 85%, RN-22), sem notificação nem e-mail | Os números vêm do Riple e cabem nas telas novas sem custo; notificação e e-mail seguem fora |
| 21/12/2026 | Identidade visual nova: Archivo com números estreitos, casco grafite e cobalto, conta de horas e gráficos no lugar de cartões de métrica. Substitui o visual sóbrio da primeira versão | O Fabio achou a primeira versão "sem graça". Das direções propostas, escolheu a prática (C) com tipografia mais ousada, e depois a paleta grafite e cobalto no lugar do rosa |
| 21/12/2026 | Visual próprio e sóbrio, com o saldo de horas e a situação da OS em destaque | Escolha do Fabio. As telas são da reconstrução, não cópia das do Riple |
| 21/12/2026 | Perfis do contrato sem grupos (DN-08) | Simplificação para caber na semana; todo perfil pode receber alocação |
| 21/12/2026 | Sem login até o módulo "Acesso e perfis": a API não exige login e a tela age como administrador | A OS vem antes; login e permissões são um módulo próprio |
| 21/12/2026 | Fora da OS nesta semana: PDF da OS, alertas de consumo (80%, 90%, 100%), renovação de ESP e termo do contrato | Não são necessários para o fluxo de ponta a ponta |
| 21/12/2026 | OS só do tipo horas. Por pontos de função, mista e provisória ficam de fora | O tipo horas basta para o fluxo de ponta a ponta |
| 21/12/2026 | Abordagem C: banco da cadeia inteira com dados de exemplo, OS completa primeiro, telas de cadastro depois | O fluxo de ponta a ponta e as regras aplicadas pesam mais; as telas de cadastro são parecidas entre si |
| 21/12/2026 | Banco de dados: PostgreSQL | Decimais exatos para horas e saldos, transações e dado relacional (detalhe no README) |

## Simplificações

O que no Riple depende de sistema externo e aqui foi simulado.

| Item | Como é no Riple | Como ficou aqui |
| --- | --- | --- |
| Processo SEI da OS | Integração com o SEI, o sistema de processos do governo | O número do processo é só um texto com o formato conferido. Não há consulta ao SEI |
| Documentos do período | Relatório de horas, RST e termo de aceite vão ao SEI, onde o gestor e o fiscal da OS assinam o termo | Os mesmos três documentos, na mesma ordem. Nada vai ao SEI: o gestor assina o termo no próprio sistema, e não há fiscal nem segunda assinatura |
| Login pelo Gov.br | O Riple entra também pelo Gov.br | Só e-mail e senha, com contas de exemplo criadas pelo `npm run seed` |
