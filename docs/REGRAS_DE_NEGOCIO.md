# Regras de negócio

Regras descobertas sobre como o Riple funciona e onde cada uma foi encontrada. As regras são descritas com palavras próprias, sem trechos de código do Riple original.

Fontes possíveis: código do repositório de referência, curso "Riple para baixinhos", conversa com Victor ou João Pedro.

## Como registrar

| Campo | O que vai |
| --- | --- |
| ID | RN-01, RN-02, ... |
| Módulo | Um dos módulos de [Prioridades](PRIORIDADES.md) |
| Regra | O comportamento, em uma ou duas frases |
| Fonte | Arquivo do repositório de referência, aula do curso ou conversa (com data) |
| Status | Implementada, Parcial (com o que falta), Pendente ou Fora do escopo |

## Regras

| ID | Módulo | Regra | Fonte | Status |
| --- | --- | --- | --- | --- |
| RN-01 | Cadastros | O CNPJ do fornecedor é único. | `docs/REGRAS_NEGOCIO_COMPLETO.md` §5 (RN-F001) | Parcial: o banco garante (CNPJ único, 14 dígitos). Falta o cadastro de fornecedor |
| RN-02 | Cadastros | Fornecedor inativo não recebe contrato novo. | `docs/REGRAS_NEGOCIO_COMPLETO.md` §5 (RN-F002) | Pendente: o banco guarda se o fornecedor está ativo, mas ainda não há cadastro de contrato. Para a OS, ver DN-02 |
| RN-03 | Cadastros | O número do contrato é único. O contrato é de um fornecedor e tem vigência de início e fim. | `docs/REGRAS_NEGOCIO_COMPLETO.md` §5 (RN-C001) | Parcial: o banco garante número único, fornecedor obrigatório e fim não anterior ao início. Falta o cadastro de contrato |
| RN-04 | Cadastros | Cada item de contrato tem perfil profissional, quantidade de horas e valor unitário. O valor do item é a quantidade vezes o valor unitário, e os totais do contrato são a soma dos itens. | `docs/REGRAS_NEGOCIO_COMPLETO.md` §5 (itens de contrato, RN-C003) | Parcial: o banco guarda perfil, horas (maiores que zero) e valor unitário. O valor do item e os totais do contrato ainda não são calculados |
| RN-05 | Cadastros | A ESP é o orçamento de um cliente, com número único. O saldo disponível é o valor total menos o valor já comprometido em OS. | `docs/REGRAS_NEGOCIO_COMPLETO.md` §6 (RN-E001, cálculo de saldo) | Parcial: número único no banco. O saldo é calculado e mantido pela OS (RN-17). Falta o cadastro de ESP |
| RN-06 | Cadastros | O código do projeto é único. O projeto tem ao menos uma ESP, e todas as ESPs dele são do mesmo cliente. | `docs/REGRAS_NEGOCIO_COMPLETO.md` §7 (RN-P001 a RN-P003) | Parcial: código único no banco. "Ao menos uma ESP" e "todas do mesmo cliente" ainda não são checados; só os dados de exemplo respeitam |
| RN-07 | Cadastros | O projeto define se aceita apontamento sem OS. Se não aceita, todo apontamento precisa de uma OS. | `docs/REGRAS_NEGOCIO_COMPLETO.md` §7 (RN-P004, RN-P005) | Pendente: o banco já guarda a opção no projeto. A regra é do apontamento |
| RN-08 | Cadastros | Unidades formam uma hierarquia sem limite de níveis (diretoria, superintendência, gerência, coordenadoria, assessoria, departamento, seção). | `docs/REGRAS_NEGOCIO_COMPLETO.md` §4 (RN-U002); tipos nas migrations de unidades | Implementada: hierarquia e tipos no banco, usada na alocação (RN-19) com teste. Falta o cadastro de unidade |
| RN-09 | Ordem de serviço | O número da OS é único, no formato `N/AAAA`, e é digitado: o número oficial vem do cliente pelo SEI. | `docs/REGRAS_NEGOCIO_COMPLETO.md` §8 (RN-OS001); formato na migration `20260826120000_os_termo_contrato.sql` | Implementada: banco e servidor, com teste |
| RN-10 | Ordem de serviço | O processo SEI da OS segue o formato `359.NNNNNNNN/AAAA-NN`. | Restrição de formato nas migrations de `ordens_servico` | Implementada: banco e servidor, com teste |
| RN-11 | Ordem de serviço | A OS se liga a um contrato, a um projeto, a uma ESP e a uma unidade. A ESP tem de ser uma das ESPs do projeto. | `docs/REGRAS_NEGOCIO_COMPLETO.md` §8 (campos, RN-OS002) | Implementada: a ESP fora do projeto é recusada no servidor, com teste. Ver DN-05 e DN-06 |
| RN-12 | Ordem de serviço | A vigência da OS fica dentro da vigência do contrato. | `docs/user_stories/US-067_CRUD_Ordem_Servico.md` (RN-002) | Implementada: servidor, com teste unitário e de ponta a ponta. Sem trava no banco, porque compara duas tabelas |
| RN-13 | Ordem de serviço | A OS tem uma situação: ativa, suspensa, concluída ou cancelada. Ao ser criada, fica ativa. | `docs/REGRAS_NEGOCIO_COMPLETO.md` §8 (status de OS) | Implementada, com teste |
| RN-14 | Ordem de serviço | Os itens da OS saem dos itens do contrato, cada um com horas alocadas. O valor unitário é copiado do contrato na criação. | `docs/REGRAS_NEGOCIO_COMPLETO.md` §8 (itens de OS, RN-C005) | Implementada: o preço gravado se mantém na edição, com teste |
| RN-15 | Ordem de serviço | As horas alocadas num item da OS não passam do que sobra no item do contrato, descontado o que outras OS já alocaram. | `docs/user_stories/US-068_Gestao_Itens_OS.md` | Implementada, com teste |
| RN-16 | Ordem de serviço | O valor da OS é a soma dos itens, e as horas totais são a soma das horas alocadas. | `docs/REGRAS_NEGOCIO_COMPLETO.md` §8 (RN-OS005, RN-OS006) | Implementada: soma no banco, com teste de horas fracionadas e arredondamento ao centavo |
| RN-17 | Ordem de serviço | Criar a OS compromete o valor dela na ESP, e cancelar libera esse valor. Não se cria OS maior que o saldo disponível da ESP. | `docs/REGRAS_NEGOCIO_COMPLETO.md` §6 e §8 (RN-E003, RN-E004, RN-OS008 a RN-OS010); `docs/user_stories/US-067_CRUD_Ordem_Servico.md` (RN-001, RN-003) | Implementada, com teste de concorrência (só uma de duas OS passa quando o saldo não dá para as duas) |
| RN-18 | Ordem de serviço | Toda movimentação da ESP fica num histórico com o valor, o saldo anterior e o saldo novo. | `docs/REGRAS_NEGOCIO_COMPLETO.md` §6 (transações de ESP) | Implementada, com teste |
| RN-19 | Ordem de serviço | Só pessoas da unidade da OS, ou de unidades abaixo dela, podem ser alocadas. A alocação liga a pessoa a um item da OS, sem horas por pessoa. Só quem está alocado aponta na OS. | `docs/REGRAS_NEGOCIO_COMPLETO.md` §4 e §8 (RN-U005, RN-OS011, RN-OS012); migration que cria `colaborador_item_os` | Parcial: a alocação pela unidade está implementada e testada. "Só quem está alocado aponta" depende do apontamento |
| RN-20 | Ordem de serviço | O saldo de horas da OS é horas totais menos horas consumidas. O consumo arredonda cada apontamento ao minuto antes de somar e conta os apontamentos enviados, validados, nas duas exceções de lançamento manual e importados pendentes. | `docs/CALCULO_SALDO_OS.md` §1 e §2 | Parcial: a fórmula do saldo está pronta, mas o consumo vale sempre 0 porque ainda não há apontamento |
| RN-21 | Ordem de serviço | A OS pode ser por horas, por pontos de função, mista ou provisória (cadastrada antes do número oficial, com aprovação do admin). | `docs/REGRAS_NEGOCIO_COMPLETO.md` §8 (OS provisória); `docs/CALCULO_SALDO_OS.md` §1 | Fora do escopo: só OS por horas |
| RN-22 | Ordem de serviço | A OS ativa gera alerta de consumo a partir de um percentual das horas totais (parâmetro do sistema, 70% por padrão) e o alerta é crítico a partir de 85%. O Riple avisa também por notificação e, a partir de 80%, por e-mail. Não há alerta por prazo da vigência. | `supabase/functions/check-os-alerts` (só OS ativas; parâmetro `percentual_alerta_os`); `docs/user_stories/US-073_Edge_Check_OS_Alerts.md` | Parcial: a lista e o detalhe marcam a OS ativa em atenção a partir de 70% e em crítico a partir de 85%, com teste. O percentual é fixo, sem parâmetro, e não há notificação nem e-mail. Como o consumo ainda é 0 (RN-20), nenhum alerta aparece nos dados de exemplo |
| RN-23 | Acesso e perfis | A pessoa entra com e-mail e senha, os dois obrigatórios. Conta inativa não entra e recebe a orientação de procurar o administrador. O Riple também aceita Gov.br. | `docs/user_stories/US-026_Login_Usuario.md` (RN-001, RN-002) | Implementada para e-mail e senha: API e tela, com teste. Gov.br fora do escopo |
| RN-24 | Acesso e perfis | Os quatro perfis principais são administrador, gestor, gestor do fornecedor e ATE. Gestor e gestor do fornecedor são paralelos: nenhum está acima do outro. | `docs/REGRAS_NEGOCIO_COMPLETO.md` §3 | Implementada: perfis e permissões na API, com teste de cada perfil em cada rota |
| RN-25 | Acesso e perfis | O gestor alcança a própria unidade e as que ficam abaixo dela; o administrador alcança tudo. | `docs/REGRAS_NEGOCIO_COMPLETO.md` §3 | Parcial: o administrador, sim. O gestor vê e altera as OS de todas as unidades (DN-09) |

## Decisões nossas

Comportamentos que o Riple não documenta e que decidimos de forma provisória. Valem até o cliente confirmar ou corrigir.

| ID | Decisão | Por quê | Data |
| --- | --- | --- | --- |
| DN-01 | Ativa pode ir para suspensa, concluída ou cancelada. Suspensa pode voltar a ativa ou ir para cancelada. Concluída e cancelada são finais. Só OS ativa ou suspensa pode ser editada ou receber alocação. | A documentação só define o efeito de cancelar | 21/12/2026 |
| DN-02 | Contrato de fornecedor inativo não recebe OS nova, nem OS que muda para ele na edição. A OS que já está nesse contrato continua editável se ficar nele. | Segue o espírito da RN-02, sem travar o que já existe | 21/12/2026 |
| DN-03 | Um item da OS pode ser reduzido ou tirado, desde que não fique abaixo das horas já consumidas. A diferença de valor volta para o saldo da ESP. Hoje o consumo vale sempre 0, então a trava do consumo ainda não dispara e não tem teste; passa a valer com o apontamento. | A documentação não trata a edição de itens | 21/12/2026 |
| DN-04 | A regra da unidade (RN-19) vale só no momento de alocar. Mudar a lotação depois não desfaz a alocação. | A documentação não trata o caso | 21/12/2026 |
| DN-05 | A unidade da OS é obrigatória. No Riple ela é opcional, mas fortemente recomendada (`docs/REGRAS_NEGOCIO_COMPLETO.md` §8, RN-OS004). | A regra de alocação (RN-19) depende da unidade: sem ela não há como saber quem pode ser alocado | 21/12/2026 |
| DN-06 | A ESP da OS é obrigatória. No Riple ela é opcional, mas recomendada (`docs/REGRAS_NEGOCIO_COMPLETO.md` §8, RN-OS003). | A trava de saldo (RN-17) precisa de uma ESP onde comprometer o valor da OS | 21/12/2026 |
| DN-07 | Com pessoas alocadas, a OS não troca de contrato, projeto nem ESP. A pessoa remove as alocações antes. A tela já mostra esses campos travados com o motivo. | Trocar o contrato tiraria os itens, e com eles as alocações. Para projeto e ESP usamos a mesma trava, por simplicidade. A documentação não trata o caso | 21/12/2026 |
| DN-08 | Os perfis do contrato são uma lista simples, sem grupos. No Riple há grupos de perfil, e só os subperfis recebem alocação (`docs/user_stories/US-068_Gestao_Itens_OS.md`). | Simplificação para caber na semana: com lista simples, todo perfil pode receber alocação | 21/12/2026 |
| DN-09 | O gestor vê e altera as OS de todas as unidades, sem o recorte da RN-25. | Simplificação aceita pelo Fabio para esta entrega | 22/12/2026 |
| DN-10 | O ATE só consulta as OS em que está alocado. As outras respondem "não encontrada", como se não existissem. | Não revela a existência de uma OS a quem não participa dela | 22/12/2026 |
| DN-11 | As permissões de cada perfil ficam no código (`backend/src/acesso/permissoes.ts`). Quem tem mais de um perfil soma as permissões. No Riple elas ficam no banco e são editáveis pela tela. | Não há tela de permissões nesta entrega | 22/12/2026 |
| DN-12 | A sessão termina após 8 horas sem uso ou 7 dias no total. São aceitas 10 tentativas de entrada por e-mail e IP, e 60 por IP, a cada 15 minutos. | Valores nossos, não encontrados na documentação do Riple | 22/12/2026 |

## Dúvidas em aberto

Comportamentos que ainda não foram confirmados. Vão para Victor ou João Pedro.

- [ ] A ESP pode ser modelada com valores em reais fictícios? As regras do desafio dizem "nada de valores ou números comerciais". Se não puder, a trava da RN-17 passa a usar horas.
- [ ] As decisões DN-01 a DN-04 e DN-07 batem com o que o Riple faz na prática?
- [ ] DN-05: tornar a unidade da OS obrigatória é aceitável? No Riple ela é opcional.
- [ ] Mudar a unidade de uma OS que já tem pessoas alocadas: o Riple recusa a mudança, tira quem fica fora da nova unidade ou mantém todo mundo? Hoje o projeto mantém, no espírito da DN-04.
- [ ] Ao concluir uma OS, a parte do valor que não foi usada volta para a ESP? Hoje só o cancelamento devolve.
- [ ] DN-06: tornar a ESP da OS obrigatória é aceitável? No Riple ela é opcional.
- [ ] DN-08: dá para seguir sem grupos de perfil na demonstração, ou os grupos mudam alguma regra que o cliente vai querer ver?
- [ ] Quem pode ser alocado: a regra de unidades fala em pessoas da unidade do contrato (RN-U005), e a regra da OS fala em pessoas da unidade da OS (RN-OS012). Qual vale? Hoje o projeto segue a unidade da OS.
- [ ] O ATE pode ver, dentro da OS em que está alocado, os valores em reais e os saldos do contrato e da ESP? Hoje ele vê o detalhe completo.
