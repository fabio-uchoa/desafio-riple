# Módulo de Ordem de Serviço: design

> **Mudou depois deste design:** o login e o apontamento foram feitos, então a API exige login e o consumo de horas é real; o alerta de consumo entrou, só na tela; as telas de cadastro ficaram de fora; e os valores fictícios em reais ficaram, por decisão do Fabio. Vale o que está em [Regras de negócio](../REGRAS_DE_NEGOCIO.md) (RN-20, RN-22, RN-35 a RN-37) e em [Prioridades](../PRIORIDADES.md).

Data: 21/12/2026. Situação: aprovado por Fabio em 21/12/2026, com as decisões provisórias registradas em `docs/REGRAS_DE_NEGOCIO.md`.

## Intenção

Um gestor cadastra uma Ordem de Serviço (OS) que autoriza um fornecedor a trabalhar. A OS fica ligada a um contrato, a um projeto, a uma ESP (orçamento do cliente) e a uma unidade. O gestor escolhe os itens do contrato que entram na OS (perfil profissional e horas), aloca as pessoas que vão apontar e vê o saldo de horas. A OS sai pronta para receber apontamento, que é o próximo módulo do fluxo de ponta a ponta.

## Metas

- Banco com a cadeia inteira: fornecedor, contrato e itens, cliente, ESP e movimentações, projeto, unidade (com hierarquia), pessoa e OS com itens e alocações.
- Dados de exemplo fictícios para toda a cadeia, carregados por um comando.
- OS completa, com API e tela: listar, criar, editar, mudar a situação, ver o saldo e alocar pessoas.
- As regras da seção "Regras aplicadas" valem na API, com testes, e a tela mostra as mensagens de erro em português.
- Depois da OS: telas de cadastro de fornecedor, contrato, cliente, ESP, projeto, unidade e pessoa.

## Fora do escopo (cortes registrados em `docs/PRIORIDADES.md`)

- OS por pontos de função, mista (HH/PF) e provisória. Só o tipo **horas** existe.
- Login e permissões por perfil: são do módulo "Acesso e perfis". Até lá, a API não exige login e toda tela age como administrador.
- PDF da OS, alertas de consumo (80%, 90%, 100%), renovação de ESP, termo do contrato e integração com o SEI.
- Apontamento: o consumo de horas fica zero até o módulo de apontamento existir.

## Anti-metas

- Copiar tela ou código do Riple original.
- Usar qualquer dado real (nomes, CNPJs, valores, processos). Todo dado de exemplo é inventado.

## Restrições

- Stack do esqueleto: NestJS 12 com TypeORM e PostgreSQL 16 no `backend/`, Angular 22 no `frontend/`.
- Schema por migrations (`synchronize: false`).
- Horas e valores em `numeric`, nunca `float`.
- **Dúvida em aberto:** a ESP controla saldo em reais, e as regras do desafio dizem "nada de valores ou números comerciais". O design assume que modelar o mecanismo com valores fictícios é permitido. Confirmar com Victor ou João Pedro. Se não for, a trava da ESP passa a usar horas em vez de reais.

## Abordagens

| | Abordagem | Troca |
| --- | --- | --- |
| **C (escolhida)** | Banco da cadeia inteira com dados de exemplo, OS completa primeiro, telas de cadastro depois | A demo mostra a OS com regras reais cedo. Os outros cadastros só existem pelos dados de exemplo até as telas ficarem prontas. |
| A | Cada cadastro completo, na ordem da cadeia, com a OS no fim | Partes fechadas uma a uma, mas a OS é a primeira a sair se o tempo apertar. |
| B | Banco e API de tudo, telas no fim | Modelo coerente, mas nada aparece na tela até tarde. |

Escolhida por Fabio em 21/12/2026: o fluxo de ponta a ponta e as regras aplicadas pesam mais na avaliação, e as telas de cadastro são parecidas entre si e podem ser feitas em paralelo depois.

## Regras aplicadas

Fonte: documentação do repositório de referência (`docs/REGRAS_NEGOCIO_COMPLETO.md` seções 4 a 8, `docs/CALCULO_SALDO_OS.md` seções 1 e 2, `docs/user_stories/US-067_CRUD_Ordem_Servico.md`) e migrations de formato da OS. Descritas com palavras próprias.

**Cadastros da cadeia**

1. Fornecedor: CNPJ único. Fornecedor inativo não recebe contrato novo.
2. Contrato: número único, de um fornecedor, com vigência (início e fim) e itens. Cada item tem perfil profissional (descrição), quantidade de horas e valor unitário, e o valor do item é quantidade vezes valor unitário. Os totais do contrato são a soma dos itens.
3. Cliente: dono das ESPs.
4. ESP: número único, de um cliente, com valor total e valor comprometido. Saldo disponível é valor total menos comprometido.
5. Projeto: código único. Tem ao menos uma ESP, e todas as ESPs do projeto são do mesmo cliente. Guarda se aceita apontamento sem OS (usado pelo módulo de apontamento).
6. Unidade: hierarquia sem limite de níveis (diretoria, superintendência, gerência, coordenadoria, assessoria, departamento, seção). Cada unidade tem uma unidade-mãe opcional.
7. Pessoa: nome, e-mail único e unidade de lotação. Ainda sem login.

**Ordem de Serviço**

8. Número único, no formato `N/AAAA` (exemplo `12/2026`), digitado pelo gestor: o número oficial vem do cliente, pelo SEI.
9. Processo SEI no formato `359.NNNNNNNN/AAAA-NN`, também digitado.
10. A OS tem contrato, projeto, ESP e unidade. A ESP tem de ser uma das ESPs do projeto.
11. A vigência da OS (início e fim, obrigatórios) fica dentro da vigência do contrato.
12. Situações: ativa (padrão), suspensa, concluída e cancelada. Transições na seção "Decisões nossas".
13. Itens da OS saem dos itens do contrato que ela usa, com uma quantidade de horas alocada. O valor unitário é copiado do item do contrato no momento da criação. Um item de contrato aparece no máximo uma vez por OS.
13a. A quantidade alocada num item não passa do que sobra no item do contrato: a quantidade contratada menos o que as outras OS não canceladas já alocaram nele (fonte: `docs/user_stories/US-068_Gestao_Itens_OS.md`).
14. Valor total da OS é a soma dos itens. Horas totais da OS é a soma das horas alocadas.
15. Ao criar a OS, o valor dela entra no comprometido da ESP. Ao editar, entra só a diferença. Ao cancelar, o valor sai do comprometido.
16. Não se cria nem se aumenta uma OS além do saldo disponível da ESP.
17. Toda movimentação da ESP (criação, edição, cancelamento) fica num histórico com valor, saldo anterior e saldo novo.
18. Só pessoas lotadas na unidade da OS, ou em unidades abaixo dela, podem ser alocadas nos itens da OS. A alocação liga a pessoa a um item, sem horas por pessoa; a mesma pessoa entra no máximo uma vez por item e pode estar em vários itens e em várias OS (fonte: migration que cria a alocação no repositório de referência).
19. Saldo de horas da OS é horas totais menos horas consumidas. O consumo arredonda cada apontamento ao minuto antes de somar. Até existir apontamento, o consumo é zero.

## Decisões nossas (não achadas no Riple; confirmar com o cliente)

| Ponto | Decisão provisória | Por quê |
| --- | --- | --- |
| Transições de situação | Ativa pode ir para suspensa, concluída ou cancelada. Suspensa volta para ativa ou vai para cancelada. Concluída e cancelada são finais. Só OS ativa ou suspensa é editada ou recebe alocação. | A documentação só define o efeito de cancelar. Tornar cancelada final evita recomprometer a ESP numa reativação. |
| Fornecedor inativo | OS nova de contrato de fornecedor inativo é recusada. | Segue o espírito da regra 1; a documentação não fala da OS. |
| Reduzir ou tirar item | Pode reduzir ou tirar item enquanto a OS é ativa ou suspensa, desde que não fique abaixo das horas já consumidas. A diferença de valor ajusta o comprometido da ESP (regra 15). | O consumo é zero até o apontamento existir, mas a regra já fica certa para depois. |
| Mudança de lotação | A regra 18 vale na hora de alocar. Mudar a lotação depois não desfaz alocações. | Mais simples; a documentação não trata o caso. |

## O que já está decidido sobre o como

- Ordem de construção: migrations e dados de exemplo; API da OS com as regras e testes; tela da OS; depois as telas de cadastro.
- As regras 15 a 17 rodam numa transação, para o comprometido da ESP nunca ficar pela metade quando duas OS são gravadas ao mesmo tempo.
- Tela da OS: lista com número, projeto, fornecedor, situação e saldo de horas; formulário com os itens e a alocação de pessoas.
- Textos da interface e mensagens de erro em português.

## O que fica com quem constrói

- Nomes de tabelas, colunas e rotas, e a forma da validação na API.
- Layout das telas, desde que siga o modo de sistema de trabalho (clareza antes de enfeite) e seja acessível.
- O conteúdo dos dados de exemplo, desde que fictício e que cubra: duas unidades em hierarquia, dois fornecedores, um contrato com três itens, um cliente com duas ESPs, um projeto e quatro pessoas.
