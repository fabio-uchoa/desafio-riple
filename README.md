# Desafio Riple

Reconstrução do Riple do zero, de 21 a 24/12/2026. O Riple é a plataforma de apontamento de horas de terceirizados, ordens de serviço, cotas de esforço, esteira de aprovação e faturamento de fornecedores.

O código do Riple original serve apenas como referência para entender as regras de negócio. Nenhum código dele é copiado para cá.

## Por onde começar

- **Ver funcionando:** https://desafio-riple-production.up.railway.app, com os e-mails dos [logins de teste](#logins-de-teste). A senha do site é outra e não fica no repositório: peça ao Fabio.
- **Rodar na sua máquina:** [Como subir](#como-subir) e, depois, o [roteiro de demonstração](#roteiro-de-demonstração-com-os-dados-de-exemplo).
- **O que entrou e o que ficou de fora:** [Prioridades](docs/PRIORIDADES.md). O fluxo vai da OS aos documentos do faturamento. Ficaram de fora as telas de cadastro e as cotas de esforço.
- **As regras e de onde vieram:** [Regras de negócio](docs/REGRAS_DE_NEGOCIO.md), com as [dúvidas em aberto](docs/REGRAS_DE_NEGOCIO.md#dúvidas-em-aberto) no fim.
- **Como o código e o banco se organizam:** [Arquitetura](docs/ARQUITETURA.md).
- **Como o agente foi usado:** [Uso do agente](docs/USO_DO_AGENTE.md).

## Stack

| Camada | Tecnologia | Pasta |
| --- | --- | --- |
| Front-end | Angular 22 | `frontend/` |
| Back-end | NestJS 12 com TypeORM | `backend/` |
| Banco de dados | PostgreSQL 16 | `docker-compose.yml` |

### Por que PostgreSQL

- O domínio é feito de horas, saldos e valores que se somam e se comparam. O PostgreSQL tem o tipo `NUMERIC`, que guarda decimais sem erro de arredondamento.
- Apontamento, aprovação, fechamento e faturamento mudam vários registros ligados entre si. Transações e chaves estrangeiras garantem que nada fica pela metade.
- O dado é relacional por natureza: fornecedor, contrato, OS, item da OS, pessoa e apontamento.
- Sobe em um comando com Docker, e o NestJS tem suporte oficial via `@nestjs/typeorm`.

## Como subir

Pré-requisitos: Node.js 22 ou mais novo, npm e Docker com Docker Compose.

1. Suba o banco (porta 5432, usuário, senha e base `riple`):

   ```bash
   docker compose up -d
   ```

2. Suba a API, na porta 3000:

   ```bash
   cd backend
   npm install
   npm run start:dev
   ```

   A conexão usa os valores padrão do `docker-compose.yml`. Para mudar, copie `backend/.env.example` para `backend/.env` e ajuste.

   Com o banco no ar, carregue os dados de exemplo (fictícios) e os [logins de teste](#logins-de-teste) em `backend/`. O comando limpa as tabelas e insere sempre o mesmo conjunto, então pode rodar de novo quando quiser (quem estiver com sessão aberta precisa entrar de novo):

   ```bash
   npm run seed
   ```

3. Em outro terminal, suba o front, na porta 4200:

   ```bash
   cd frontend
   npm install
   npm start
   ```

4. Abra http://localhost:4200 e entre com um dos logins de teste. O menu "Situação dos serviços" mostra se a API e o banco estão funcionando.

O front encaminha toda chamada `/api` para a API (`frontend/proxy.conf.json`), então não há configuração de CORS. A API aplica as migrations sozinha ao subir.

## Logins de teste

Contas fictícias, criadas pelo `npm run seed`. Não há cadastro de conta nem recuperação de senha.

| Perfil | E-mail | Senha | O que faz |
| --- | --- | --- | --- |
| Administrador | `admin@exemplo.test` | `Admin@2026` | Vê todas as OS, cria e altera. Em todas as unidades, aprova ou corrige as horas, fecha as OS e cuida dos documentos. Só ele reabre uma OS fechada e cria, fecha e reabre os períodos. Também lança horas no lugar de outra pessoa e responde pelos fornecedores, sempre com o nome dele registrado |
| Gestor | `gestor@exemplo.test` | `Gestor@2026` | Ana Souza. Vê todas as OS, cria e altera. Nas OS da unidade dela e das abaixo, aprova ou corrige as horas, fecha as OS no período e cuida dos documentos: valida o RST, emite e assina o termo de aceite |
| Gestor do Fornecedor | `fornecedor@exemplo.test` | `Fornecedor@2026` | Gestor da Alfa. Consulta, por período, as OS dos contratos da Alfa Sistemas: horas e, depois de fechada, o valor. Nos documentos da OS fechada, valida o relatório de horas e envia o RST |
| ATE | `ate@exemplo.test` | `Ate@2026` | Bruno Lima. Lança as horas dele, nas OS em que está alocado (3/2026 e 6/2026) |
| ATE | `carla@exemplo.test` | `Carla@2026` | Carla Dias. Lança as horas dela, na OS em que está alocada (2/2026) |
| ATE, conta inativa | `inativo@exemplo.test` | `Inativo@2026` | Diego Alves. Não entra: vê o aviso de conta inativa |

A conta da Carla existe para a demonstração do apontamento, por decisão do Fabio (22/12/2026).

Estas senhas são públicas e servem só para uso local. Com `NODE_ENV=production`, o seed exige a variável `SENHA_EXEMPLOS`, que vira a senha de todas as contas, e para com erro se ela faltar.

### Como o login funciona

- A sessão fica no PostgreSQL, e o navegador recebe só um cookie que o JavaScript não lê. Sair encerra a sessão na hora. Ela também termina após 8 horas sem uso ou 7 dias no total.
- Toda rota da API exige login, exceto entrar, sair e `GET /api/health`. A API é quem decide o que cada perfil pode; a tela só esconde o que não vai funcionar.
- São aceitas 10 tentativas por e-mail e IP a cada 15 minutos (e 60 por IP). Depois disso, a API responde 429. Se a API ficar atrás de proxy, defina `PROXIES_CONFIAVEIS` com o número exato de proxies: sem isso, todos contam como o mesmo IP.
- O cookie exige HTTPS. O navegador abre exceção para `localhost`; por outro endereço sem HTTPS (como o IP da máquina na rede), o login não se mantém.

## Publicação no Railway

O `Dockerfile` da raiz gera uma imagem só: a API entrega também o front compilado, na mesma origem, então não há CORS nem segundo serviço. O `railway.json` diz ao Railway para usar esse arquivo e conferir `/api/health` antes de trocar de versão.

O projeto no Railway precisa de um PostgreSQL e de um serviço ligado a este repositório, com estas variáveis:

| Variável | Valor |
| --- | --- |
| `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER`, `DATABASE_PASSWORD`, `DATABASE_NAME` | Os dados do PostgreSQL do projeto |
| `CARREGAR_EXEMPLOS` | `true` para inserir os dados fictícios quando o banco estiver vazio e criar as contas de teste que faltarem. Dado que já existe nunca é alterado |
| `SENHA_EXEMPLOS` | A senha de todas as contas de teste. Obrigatória com `CARREGAR_EXEMPLOS=true` enquanto as contas não existirem: sem ela, a versão nova não sobe |
| `PROXIES_CONFIAVEIS` | Quantos proxies há entre a internet e a API, para o limite de tentativas contar por pessoa. Confira o número no ambiente antes de definir |

As migrations rodam sozinhas ao subir. O acesso exige login, com as mesmas contas dos [logins de teste](#logins-de-teste) e a senha de `SENHA_EXEMPLOS`. Use só dados fictícios.

Um banco criado antes desta versão recebe os papéis (gestor e pessoa alocada) pela migration, e a conta da Carla entra com as outras contas que faltarem. Os lançamentos de exemplo, porém, só aparecem depois de recarregar os dados de exemplo (seed sem `--se-vazio`), o que apaga os dados.

### Quando o banco desliga

Com o Serverless ligado, o Railway desliga o banco sozinho e só o religa quando alguém o procura, o que leva uns 5 segundos. A API espera: a chamada fica parada até ele voltar, por até 30 segundos, e então segue. O mesmo vale para a subida da API e para a carga dos exemplos. O log diz quando o banco parou de responder e quando voltou.

A API responde 503, com `BANCO_INDISPONIVEL`, em dois casos: o banco não voltou nesses 30 segundos ou caiu no meio de uma ação. No segundo, ela não repete a ação sozinha, porque a gravação pode já ter acontecido.

Para não haver espera, desligue o Serverless nos dois serviços (Settings > Deploy) e publique de novo.

## O que já funciona: Ordem de Serviço, Apontamento, Aprovação, Faturamento, Períodos e Documentos

### Dados de exemplo

Os cadastros (fornecedor, contrato, ESP, projeto, unidade e pessoa) só existem pelos dados de exemplo do `npm run seed`, que também cria seis OS (1/2026 a 6/2026) pelas mesmas regras da API, uma em cada situação.

O seed também cria quatro pessoas: Ana Souza e Diego Alves são gestores, Bruno Lima e Carla Dias são alocados. Ana, Bruno e Carla têm login (veja [Logins de teste](#logins-de-teste)); a conta do Diego é a inativa, então ele não entra. Há lançamentos de exemplo, todos com entrada e saída, nas três situações (pendente, aprovado e recusado): Carla, na OS `2/2026`, e Bruno, nas OS `3/2026` e `6/2026`. A OS `2/2026` fica com 96,00 h consumidas de 127,25 h, 75%, em atenção.

Treze períodos de fechamento também vêm do seed, de 21/12/2025 a 20/01/2027. Cada um vai do dia 21 ao dia 20 e leva o nome do mês em que termina. O administrador cria os outros na tela Períodos. Num banco que já tem dados, `CARREGAR_EXEMPLOS=true` cria os períodos que faltarem, sem mexer no resto.

### Telas

| Endereço | O que a pessoa faz |
| --- | --- |
| `/entrar` | Entra com e-mail e senha e volta à página que tinha pedido |
| `/ordens-servico` | Lê a conta das OS ativas e suspensas (horas alocadas − consumidas = saldo). Na tabela, 20 OS por página, filtra por situação e por projeto, busca pelo número e vê vigência com o prazo decorrido, horas, saldo e valor |
| `/ordens-servico/nova` | Cria a OS: número, processo SEI, contrato, projeto, ESP, unidade, vigência e os itens do contrato com as horas. A tela mostra as horas disponíveis no contrato e o saldo da ESP |
| `/ordens-servico/:id` | Lê a conta da OS e quantos dias faltam para o fim da vigência, compara o prazo decorrido com as horas consumidas, vê as horas de cada item, a parte que a OS ocupa no contrato e na ESP, os vínculos e os itens. Suspende, reativa, conclui ou cancela a OS, e aloca ou remove pessoas em cada item |
| `/ordens-servico/:id/editar` | Muda os dados e os itens da OS. Com pessoas alocadas ou horas lançadas, contrato, projeto e ESP ficam travados |
| `/apontamentos` | O ATE lança as horas do dia (data, item da OS, entrada, saída, que pode ser no dia seguinte, e atividade), e vê a conta com o desconto do almoço, que olha o dia inteiro, e quanto ainda cabe no item. Confere o mês com a situação de cada lançamento, vê quem alterou e por quê, e exclui o recusado. O administrador escolhe a pessoa e faz o mesmo no lugar dela; a linha mostra quem lançou |
| `/aprovacao` | O gestor vê os lançamentos das OS da unidade dele e das abaixo, e o administrador, os de todas, em duas abas (Pendentes e Aprovados), com filtros por OS e período que ficam no endereço. Aprova vários de uma vez, recusa um com motivo ou corrige um, pendente ou aprovado, com justificativa |
| `/faturamento` | O gestor escolhe o período e vê, em cada OS da unidade dele e das abaixo (o administrador, de todas), com filtros por OS e projeto, os pendentes, as horas aprovadas, o valor e a situação. Abre as horas por item e por pessoa e fecha uma OS por vez. Com pendentes, um link leva à Aprovação já filtrada. Só o administrador reabre a OS fechada, com justificativa, e o detalhe guarda o histórico. Embaixo, o consolidado por fornecedor separa o que já fechou do que ainda está em aberto, e "Exportar CSV" baixa as OS fechadas do período, com os mesmos filtros. O endereço antigo, `/fechamento`, leva a este |
| `/periodos` | Só do administrador. Cria um período com as datas que quiser, edita ou exclui o que nunca teve fechamento, fecha o período inteiro e o reabre com justificativa. Com o período fechado, nada dele muda e nenhuma OS dele fecha nem reabre |
| `/faturamento/:periodoId/os/:osId` | "Documentos", na linha da OS fechada, com os três documentos na ordem do caminho. O gestor disponibiliza o relatório de horas ao fornecedor, aprova ou rejeita o RST que ele envia, emite o termo de aceite e assina. O formulário do termo já vem preenchido, e as horas e o valor são os do fechamento. O termo pode ser corrigido até a assinatura, que é simulada: nada vai ao SEI |
| `/fornecedor` | "Períodos", do gestor do fornecedor, ou "Visão do fornecedor", para o administrador, com as OS de todos e um filtro por fornecedor. Mostra as OS dos contratos do fornecedor no período, com os lançamentos que aguardam decisão, as horas aprovadas por item e por pessoa e a situação. O valor aparece depois que o gestor fecha a OS. Em "Documentos", aprova ou rejeita o relatório de horas, envia o relatório de serviços técnicos (RST) em PDF e, depois de assinado, baixa o termo de aceite |

Erros de regra aparecem em português, perto do campo ou do botão que os causou. As regras e as decisões provisórias estão em [Regras de negócio](docs/REGRAS_DE_NEGOCIO.md).

### Roteiro de demonstração (com os dados de exemplo)

Rode `npm run seed` em `backend/` antes, para começar dos dados de exemplo. Entre como administrador.

1. Na lista, mostre a conta das OS em andamento, a busca pelo número e os filtros da tabela.
2. Abra a OS `2/2026`: prazo quase no fim, 96,00 h consumidas de 127,25 h (75%, em atenção), e a parte dela no contrato `0001` e na `ESP-001`.
3. Em "Nova OS", crie a OS `7/2026` no contrato `0001`, projeto `PRJ-001`, ESP `ESP-001`, com dois itens. O saldo da ESP cai no valor da OS.
4. Tente o contrato `0002`: o fornecedor dele está inativo e a tela não deixa escolher. Na API, a criação é recusada com `OS_FORNECEDOR_INATIVO`.
5. No detalhe, aloque uma pessoa num item. Só aparecem pessoas da unidade da OS ou de unidades abaixo dela.
6. Suspenda, reative e cancele: o valor volta para a ESP e a OS cancelada fica só para consulta. Use uma OS sem lançamentos, como a `7/2026` criada no passo 3: a OS com horas pendentes ou aprovadas não pode ser cancelada.

#### Apontamento e aprovação

1. Entre como Carla Dias (`carla@exemplo.test`, senha `Carla@2026`). Ela já começa em "Apontamentos", e o menu não tem "Ordens de serviço".
2. Com a data de hoje e o item `2/2026 · Analista de Sistemas`, lance das 08:00 às 17:00 com uma atividade. Se ainda não passou das 17:00, use a data de ontem: a saída não pode ser depois de agora. A tela mostra a conta ("9:00 menos 1:00 de almoço = 8:00") e quanto ainda cabe no item, e a linha nova aparece no mês como pendente.
3. Tente lançar de novo no mesmo horário: a API recusa porque os horários se sobrepõem, com a mensagem junto do botão. Para ver o almoço em blocos, escolha um dia sem lançamentos: 08:00 às 12:00 dá 4:00, e depois 12:00 às 17:00 dá "5:00 menos 1:00 de almoço = 4:00". Trocando a entrada do segundo para 13:00, não há desconto. Para um turno da noite, lance das 22:00 às 02:00 com "Saída no dia seguinte" marcada: são 4:00 no dia da entrada.
4. Saia e entre como Ana Souza (`gestor@exemplo.test`, senha `Gestor@2026`). Abra "Aprovação": o subtítulo mostra a unidade dela, e o lançamento da Carla está na fila com os pendentes de exemplo. Marque-o e clique em "Aprovar selecionados". Depois, recuse um lançamento do Bruno Lima com um motivo.
5. Ainda como Ana, abra a OS `2/2026`: o consumo passou de 96,00 h para 104,00 h (81%, ainda em atenção), com as 8:00 h lançadas pela Carla.
6. Volte à "Aprovação", abra a aba "Aprovados" e filtre pela OS `2/2026`. Edite o lançamento da Carla: troque a saída para uma hora antes e escreva uma justificativa de pelo menos 20 caracteres. Na OS `2/2026`, o consumo cai de 104,00 h para 103,00 h.
7. Na aba "Pendentes", escolha uma OS no filtro, clique em "Selecionar todos" e aprove: só os lançamentos dela mudam. Clique em "Limpar filtros" para conferir os outros.
8. Saia e entre de novo como Carla: o lançamento aparece como aprovado, com "Alterado por Ana Souza" e o motivo. Ela não tem mais como editar.

#### Faturamento e períodos

Rode `npm run seed` de novo antes, para partir dos dados de exemplo.

1. Entre como Ana Souza e abra "Faturamento". A tela já vem em dezembro de 2026 (21/11 a 20/12). A OS `2/2026` tem 80:00 h aprovadas e 2 pendentes que impedem fechar.
2. Clique em "Ver pendentes" na linha dela: a Aprovação abre com a OS e as datas no filtro. Aprove os dois.
3. Volte a "Faturamento": a OS tem 96:00 h e R$ 9.600,00. Veja em "Detalhar" as horas por item e por pessoa. Clique em "Fechar" e confirme. No quadro "Por fornecedor", a Alfa Sistemas passa a ter 1 de 2 OS fechadas, com 96:00 h e R$ 9.600,00; a Gama Tecnologia segue em aberto. Clique em "Exportar CSV": o arquivo traz só a `2/2026`, com os mesmos números.
4. Na Aprovação, aba "Aprovados", os lançamentos da `2/2026` mostram "Período fechado" no lugar de Editar.
5. Entre como Carla Dias e tente lançar das 18:00 às 19:00 em 10/12/2026 na `2/2026`: a API recusa porque o período está fechado. Em 21/12/2026, que já é do período de janeiro, o mesmo lançamento entra.
6. Entre como administrador: ele vê as OS de todas as unidades, e só ele tem o botão "Reabrir". Clique nele na `2/2026`. Com menos de 20 caracteres de justificativa, a tela não envia. Com o texto completo, a OS volta a "Aberta", dizendo quem reabriu, e sai do valor fechado da Alfa Sistemas.
7. Como Carla Dias, o lançamento de 10/12/2026 agora entra. Como administrador ou Ana Souza, aprove-o e feche de novo: a OS fica com 97:00 h e R$ 9.700,00, e "Detalhar" mostra o primeiro fechamento e a justificativa em "Fechamentos reabertos".
8. Entre como o Gestor do Fornecedor (`fornecedor@exemplo.test`): a tela "Períodos" mostra só a `2/2026` e a `5/2026`, da Alfa Sistemas. A fechada tem valor; a aberta, só as horas.
9. Para o período inteiro, aprove e feche também a `3/2026` e a `6/2026`. Como administrador, abra "Períodos" e clique em "Fechar" em dezembro de 2026. Em "Faturamento", as OS perdem o botão "Reabrir", e a tela diz que é preciso reabrir o período primeiro.
10. Ainda em "Períodos", clique em "Reabrir", escreva a justificativa e veja o registro em "Histórico". Em "Novo período", as datas do mês seguinte já vêm sugeridas e podem ser trocadas.

#### Administrador em todas as telas

1. Entre como administrador e abra "Apontamentos". Em "Pessoa", escolha Carla Dias e lance uma hora com data a partir de 21/12/2026 na `2/2026`: a linha mostra "Lançado por" com o nome do administrador. A Carla vê o mesmo.
2. Abra "Visão do fornecedor": aparecem as OS de todos os fornecedores. Em "Fornecedor", escolha um para ver só as dele. Nos documentos de uma OS fechada, o administrador responde o relatório de horas e envia o RST como o fornecedor faria.

#### Documentos do período

Continua do roteiro de faturamento, com a OS `2/2026` fechada. O caminho é o do Riple em OS por horas: relatório de horas, relatório de serviços técnicos (RST) e termo de aceite, um depois do outro. Como RST serve qualquer PDF fictício, até o relatório de horas baixado no passo 1.

1. Entre como Ana Souza, abra "Faturamento" e clique em "Documentos" na `2/2026`. Baixe o relatório de horas: as horas de cada perfil e de cada pessoa somam o que foi fechado. Clique em "Disponibilizar ao fornecedor".
2. Entre como o Gestor do Fornecedor. Em "Períodos", a linha da `2/2026` pede para validar o relatório de horas. Clique em "Documentos" e em "Rejeitar", escreva um motivo e confirme: o relatório some da tela dele.
3. Volte como Ana Souza: a página mostra quem rejeitou e por quê. Clique em "Disponibilizar de novo".
4. Como o Gestor do Fornecedor, clique em "Aprovar" e confirme. Escolha o arquivo do RST e clique em "Enviar RST". Um arquivo que não é PDF é recusado, e "Trocar arquivo" substitui o enviado até o gestor aprovar.
5. Como Ana Souza, baixe o RST e aprove. Só então o formulário do termo de aceite aparece, já preenchido. Clique em "Emitir termo" e baixe o PDF: as horas e o valor são os do fechamento, e ele diz que ainda está sem assinatura.
6. Clique em "Corrigir termo", mude o aceite para parcial, escreva 12,5 no índice de atraso e salve. O PDF novo é a versão 2 e lembra as penalidades do contrato; o valor não muda. O fornecedor ainda não vê o termo.
7. Clique em "Assinar termo" e confirme. O termo não pode mais ser corrigido, o PDF passa a dizer quem assinou e quando, e o fornecedor já consegue baixá-lo.
8. Como administrador, em "Faturamento", clique em "Reabrir": a tela avisa que os documentos deixam de valer. Se reabrir, eles somem para o fornecedor, o termo fica em "Fechamentos reabertos" e, depois de fechar de novo, o caminho recomeça no relatório de horas.

### API

Toda rota começa com `/api`. Horas e valores vão e voltam como texto decimal (por exemplo `"7.250000"`), para não perder precisão.

| Método e rota | O que faz |
| --- | --- |
| `GET /api/health` | Diz se a API e o banco estão no ar. Com o banco desligado, espera por ele antes de responder, como as outras rotas |
| `POST /api/auth/entrar` | Entra com `{ email, senha }`, abre a sessão e devolve a conta, com perfis e permissões |
| `GET /api/auth/eu` | Devolve a conta da sessão |
| `POST /api/auth/sair` | Encerra a sessão |
| `GET /api/contratos` | Contratos com fornecedor, vigência e itens, com as horas ainda disponíveis em cada item |
| `GET /api/projetos` | Projetos com as ESPs e o saldo disponível de cada uma |
| `GET /api/unidades` | Unidades com a unidade-mãe |
| `GET /api/pessoas` | Pessoas com a unidade de lotação |
| `GET /api/ordens-servico` | Lista de OS, com vigência e totais de horas e valor (`os:consultar_todas`) |
| `GET /api/ordens-servico/:id` | Detalhe da OS, com itens, pessoas alocadas e a parte da OS em cada item de contrato e na ESP (esta OS, outras OS e livre) (`os:consultar_todas`) |
| `POST /api/ordens-servico` | Cria a OS e compromete o valor na ESP |
| `PUT /api/ordens-servico/:id` | Edita a OS e acerta a diferença na ESP |
| `PATCH /api/ordens-servico/:id/situacao` | Muda a situação (ativa, suspensa, concluída, cancelada) |
| `GET /api/ordens-servico/:id/pessoas-elegiveis` | Pessoas que podem ser alocadas na OS |
| `POST /api/ordens-servico/:id/itens/:itemOsId/alocacoes` | Aloca uma pessoa num item |
| `DELETE /api/ordens-servico/:id/itens/:itemOsId/alocacoes/:pessoaId` | Remove a alocação. Com lançamento pendente da pessoa no item, responde `OS_PESSOA_COM_PENDENTES` |
| `GET /api/apontamentos/pessoas` | As pessoas por quem o administrador pode lançar: quem está alocado ou já lançou. Só do administrador (`apontamento:lancar`) |
| `GET /api/apontamentos/itens` | Itens de OS ativa onde a pessoa da conta está alocada, com o saldo de cada um (`apontamento:lancar`) |
| `GET /api/apontamentos?mes=AAAA-MM` | Lançamentos do mês da pessoa da conta, com totais por situação (`apontamento:lancar`) |
| `POST /api/apontamentos` | Lança horas num item, com `entrada` e `saida` em HH:MM e `saidaNoDiaSeguinte` (opcional) quando vira a noite; o servidor calcula os minutos e desconta 1 h de almoço quando o dia passa de 6 h (`apontamento:lancar`) |
| `GET /api/apontamentos/dia?data=AAAA-MM-DD` | Os horários que a pessoa da conta já lançou no dia, para a tela mostrar a conta do almoço antes de enviar (`apontamento:lancar`) |
| `DELETE /api/apontamentos/:id` | Exclui um lançamento recusado: ele some das telas, e o histórico fica no banco (`apontamento:lancar`) |
| `GET /api/aprovacao?situacao=pendente` | Lançamentos das OS da unidade do gestor e das abaixo dela, na situação `pendente` ou `aprovado`, com os filtros opcionais `os` (N/AAAA), `inicio` e `fim`. Cada lançamento traz a `versao`. Devolve também as OS para o filtro e a contagem de cada situação (`apontamento:aprovar`) |
| `POST /api/aprovacao/aprovar` | Aprova um lote, tudo ou nada: `{ lancamentos: [{ id, versao }] }`. Se algum mudou desde a `versao` informada, responde `AP_ALTERADO_AGORA` (`apontamento:aprovar`) |
| `GET /api/aprovacao/:id/itens` | Itens para onde o lançamento pode ir: os da pessoa dona, nas OS ativas que o gestor alcança (`apontamento:aprovar`) |
| `GET /api/aprovacao/:id/dia?data=AAAA-MM-DD` | Os outros horários da pessoa dona do lançamento no dia, para a conta do almoço na edição (`apontamento:aprovar`) |
| `PUT /api/aprovacao/:id` | Edita um lançamento pendente ou aprovado, com `justificativa` de 20 a 500 caracteres e a `versao`, e registra a alteração (`apontamento:aprovar`) |
| `POST /api/aprovacao/:id/recusar` | Recusa um lançamento, com `motivo` obrigatório e a `versao` (`apontamento:aprovar`) |
| `GET /api/fechamento?periodo=<id>` | Aceita também `os` (N/AAAA) e `projeto` (id). Devolve os períodos, o escolhido (sem `periodo`, o último que terminou) e as OS dele, com fornecedor, pendentes, minutos aprovados, valor, quem fechou e quem reabriu por último. Em `consolidado`, as mesmas OS somadas por fornecedor (`periodo:fechar`) |
| `GET /api/fechamento/:periodoId/csv` | As OS fechadas do período em CSV, com os mesmos filtros `os` e `projeto`, um item por linha, com os números gravados no fechamento (`periodo:fechar`) |
| `GET /api/fechamento/:periodoId/ordens/:osId` | Horas e valor por item da OS no período, com as horas de cada pessoa. Em `historico`, os fechamentos já reabertos, com a justificativa (`periodo:fechar`) |
| `POST /api/fechamento/:periodoId/ordens/:osId` | Fecha a OS no período, com `{ minutos, valor }` que a tela mostrou. Com pendentes, responde `FE_COM_PENDENTES`; se os números mudaram, `FE_ALTERADO_AGORA` (`periodo:fechar`) |
| `POST /api/fechamento/:periodoId/ordens/:osId/reabrir` | Reabre a OS no período, com `{ fechamentoId, justificativa }`. Com menos de 20 caracteres, responde `FE_JUSTIFICATIVA_CURTA`; se não está fechada, `FE_NAO_FECHADO`; se já é outro fechamento, `FE_ALTERADO_AGORA`; se o período inteiro está fechado, `PE_FECHADO` (`periodo:administrar`) |
| `GET /api/fechamento/:periodoId/ordens/:osId/documentos` | Os dados da OS fechada, a etapa, os três documentos (`null` enquanto não existem) e a sugestão que preenche o formulário do termo. OS aberta responde `FE_NAO_FECHADO` (`periodo:fechar`) |
| `GET /api/fechamento/:periodoId/ordens/:osId/relatorio-de-horas` | O relatório de horas em PDF (`periodo:fechar`) |
| `POST /api/fechamento/:periodoId/ordens/:osId/relatorio-de-horas/disponibilizar` | Passa o relatório ao fornecedor, com o `{ fechamentoId, relatorioId }` que a tela mostrou (`relatorioId` nulo quando ainda não havia). Responde `FE_ALTERADO_AGORA` se já é outro fechamento e `DO_ALTERADO_AGORA` se o fornecedor já respondeu (`periodo:fechar`) |
| `GET /api/fechamento/:periodoId/ordens/:osId/rst` | O RST que o fornecedor enviou. Sem ele, responde `RST_NAO_ENVIADO` (`periodo:fechar`) |
| `POST /api/fechamento/:periodoId/ordens/:osId/rst/responder` | Aprova ou rejeita o RST, com `{ id, aprovado, motivo }`. Rejeitar sem motivo responde `DO_MOTIVO_OBRIGATORIO`; se o fornecedor trocou o arquivo, `DO_ALTERADO_AGORA` (`periodo:fechar`) |
| `GET /api/fechamento/:periodoId/ordens/:osId/termo` | O termo de aceite em PDF. Sem termo, responde `TA_NAO_EMITIDO` (`periodo:fechar`) |
| `PUT /api/fechamento/:periodoId/ordens/:osId/termo` | Emite ou corrige o termo, com o `fechamentoId` e a `versao` que a tela mostrou (0 quando ainda não há termo). Responde `FE_ALTERADO_AGORA` ou `TA_ALTERADO_AGORA` se algum mudou, `TA_TEXTO_CURTO` se o objeto ou as entregas têm menos de 20 caracteres e `TA_SIMBOLO` se algum texto tem um símbolo que o PDF não mostra (`periodo:fechar`) |
| `POST /api/fechamento/:periodoId/ordens/:osId/termo/assinar` | Assina a `{ versao }` que a tela mostrou, no lugar da assinatura no SEI. Depois disso o termo não muda mais (`periodo:fechar`) |
| `GET /api/periodos` | Os períodos com as datas, quantas OS fecharam, quantas estão sem termo assinado, quais têm horas a fechar, se ainda dá para editar e o histórico (`periodo:administrar`) |
| `POST /api/periodos` | Cria um período, com `{ inicio, fim }`. Se bate com outro, responde `PE_SOBREPOSTO`; com o fim antes do início, `PE_DATAS_INVERTIDAS` (`periodo:administrar`) |
| `PUT /api/periodos/:id` | Muda as datas. Se o período já teve fechamento, responde `PE_EM_USO` (`periodo:administrar`) |
| `DELETE /api/periodos/:id` | Exclui o período que nunca teve fechamento (`periodo:administrar`) |
| `POST /api/periodos/:id/fechar` | Fecha o período inteiro. Antes do fim dele, responde `PE_NAO_TERMINOU`; com OS por fechar, `PE_COM_OS_ABERTA`, com os números delas; se já está fechado, `PE_JA_FECHADO` (`periodo:administrar`) |
| `POST /api/periodos/:id/reabrir` | Reabre o período, com `{ fechamentoId, justificativa }`. Com menos de 20 caracteres, responde `PE_JUSTIFICATIVA_CURTA`; se não está fechado, `PE_NAO_FECHADO`; se já é outro fechamento, `PE_ALTERADO_AGORA` (`periodo:administrar`) |
| `GET /api/fornecedor/periodos?periodo=<id>` | Os períodos que já começaram e as OS dos contratos do fornecedor da conta (para o administrador, as de todos, ou de um só com `fornecedor=<id>`), com pendentes e minutos aprovados. `valor` é nulo até a OS fechar (`periodo:consultar_fornecedor`) |
| `GET /api/fornecedor/periodos/:periodoId/ordens/:osId` | Horas por item e por pessoa e, depois de fechada, o valor. OS de outro fornecedor responde 404 (`periodo:consultar_fornecedor`) |
| `GET /api/fornecedor/periodos/:periodoId/ordens/:osId/relatorio-de-horas` | O mesmo PDF do gestor, depois de disponibilizado. Antes disso e depois de rejeitado, responde `RH_NAO_DISPONIVEL` (`periodo:consultar_fornecedor`) |
| `POST /api/fornecedor/periodos/:periodoId/ordens/:osId/relatorio-de-horas/responder` | Aprova ou rejeita o relatório de horas, com `{ id, aprovado, motivo }` (`documento:responder`) |
| `GET /api/fornecedor/periodos/:periodoId/ordens/:osId/rst` | O RST enviado (`periodo:consultar_fornecedor`) |
| `PUT /api/fornecedor/periodos/:periodoId/ordens/:osId/rst` | Envia ou substitui o RST, no campo `arquivo` de um formulário que traz também o `rstId` que a tela mostrou (vazio quando ainda não havia). Se o RST foi trocado ou respondido nesse meio-tempo, responde `DO_ALTERADO_AGORA`. O que não é PDF responde `RST_NAO_E_PDF`, e mais de 10 MB responde 413 (`documento:responder`) |
| `GET /api/fornecedor/periodos/:periodoId/ordens/:osId/termo` | O termo de aceite em PDF, depois de assinado. Antes, responde `TA_NAO_ASSINADO` (`periodo:consultar_fornecedor`) |

Cada passo dos documentos só vale na etapa dele. Fora dela, a API responde `DO_FORA_DA_ETAPA`, diz em que pé a OS está e não grava nada.

Nas rotas de `/api/apontamentos`, o administrador informa de quem são as horas em `?pessoa=<id>`. Para o ATE, informar outra pessoa responde 403.

As rotas de consulta de OS, de apontamento, de aprovação, de fechamento e dos documentos pedem a permissão entre parênteses. Criar e mudar OS, alocar pessoas e consultar contratos, projetos, unidades e pessoas pedem `os:gerenciar`. `os:consultar_todas` e `os:gerenciar` são do administrador e do gestor. `apontamento:aprovar` e `periodo:fechar` são dos dois: o administrador em todas as unidades, o gestor na dele e nas abaixo. `periodo:administrar` é só do administrador. `apontamento:lancar` é do ATE, para as horas dele, e do administrador, no lugar de outra pessoa. `periodo:consultar_fornecedor` e `documento:responder` são do gestor do fornecedor, para as OS dele, e do administrador, para as de todos. Quem age é a pessoa ligada à conta do login, e a conta sem pessoa também recebe 403. `GET /api/auth/eu` e `POST /api/auth/entrar` devolvem a unidade dessa pessoa (`unidade: { id, nome }`, ou `null`), que a tela de Aprovação mostra no subtítulo.

Erros seguem um formato só: `{ "codigo": "...", "mensagem": "..." }`. Regra de negócio quebrada responde 422 (por exemplo `OS_ESP_SEM_SALDO`), entrada malformada responde 400, sem login responde 401, sem permissão responde 403 e registro inexistente responde 404. Com o banco fora do ar, a API [espera ele voltar](#quando-o-banco-desliga) e, se não der, responde 503.

### Testes

| Onde | Comando | O que precisa |
| --- | --- | --- |
| `backend/` | `npm test` | nada |
| `backend/` | `npm run test:e2e` | banco rodando |
| `backend/` | `npm run lint` | nada |
| `frontend/` | `npm test -- --watch=false` | nada |

### Observações

- `backend/.npmrc` liga `legacy-peer-deps`: sem isso, o `npm install` do NestJS 12 falha com o npm 10 ("Cannot read properties of null (reading 'edgesOut')").
- O módulo de telemetria externa que o gerador do NestJS inclui (`@nestjs/observe`) foi removido: ele envia dados para um serviço de fora.
- O relatório de horas e o termo de aceite são montados na API com o `pdfmake`, a cada download. O arquivo sai igual em qualquer computador ou celular, com a fonte dentro dele, sem precisar de um navegador no servidor. O gerador só lê as fontes do próprio pacote: não abre outro arquivo nem endereço da internet. O `fontkit`, que já vem com ele, diz se a fonte tem cada símbolo escrito no termo.
- O RST que o fornecedor envia fica no banco, sem outro serviço para manter. A API confere se o conteúdo é de um PDF, mas não procura vírus nem lê o texto: envie só arquivos fictícios.
- O schema do banco é controlado por migrations (`synchronize: false`), em `backend/src/database/migrations/`.

## Documentação do desafio

- [Prioridades](docs/PRIORIDADES.md): o que entrou, o que ficou de fora e por quê.
- [Regras de negócio](docs/REGRAS_DE_NEGOCIO.md): as regras descobertas e onde cada uma foi encontrada.
- [Arquitetura](docs/ARQUITETURA.md): as pastas, o caminho de um pedido, as travas e o desenho do banco.
- [Uso do agente](docs/USO_DO_AGENTE.md): o que foi pedido ao agente, o que foi ajustado e o que funcionou.
- [Produto](frontend/PRODUCT.md) e [guia visual](frontend/DESIGN.md): para quem são as telas e como elas se desenham.
- [Especificações](docs/especificacoes/) e [planos](docs/planos/): o registro de como cada módulo foi pensado. São de antes de cada construção; um aviso no topo diz o que mudou depois.

## Simplificações

Integrações com sistemas externos podem ser simuladas. Cada simplificação é registrada em [Prioridades](docs/PRIORIDADES.md).
