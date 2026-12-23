# Desafio Riple

Reconstrução do Riple do zero, em uma semana (21 a 24/12/2026). O Riple é a plataforma de apontamento de horas de terceirizados, ordens de serviço, cotas de esforço, esteira de aprovação e faturamento de fornecedores.

O código do Riple original serve apenas como referência para entender as regras de negócio. Nenhum código dele é copiado para cá.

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
| Administrador | `admin@exemplo.test` | `Admin@2026` | Vê todas as OS, cria e altera. Não lança nem aprova horas |
| Gestor | `gestor@exemplo.test` | `Gestor@2026` | Ana Souza. Vê todas as OS, cria e altera. Nas OS da unidade dela e das abaixo, aprova ou corrige as horas, fecha o período e emite o termo de aceite |
| Gestor do Fornecedor | `fornecedor@exemplo.test` | `Fornecedor@2026` | Gestor da Alfa. Consulta, por período, as OS dos contratos da Alfa Sistemas: horas e, depois de fechada, o valor e os documentos. A única coisa que faz é confirmar que recebeu o termo de aceite |
| ATE | `ate@exemplo.test` | `Ate@2026` | Bruno Lima. Lança as horas dele e abre só as OS em que está alocado (3/2026 e 6/2026), sem valores |
| ATE | `carla@exemplo.test` | `Carla@2026` | Carla Dias. Lança as horas dela e abre só a OS em que está alocada (2/2026), sem valores |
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

## O que já funciona: Ordem de Serviço, Apontamento, Aprovação, Fechamento e Documentos

### Dados de exemplo

Os cadastros (fornecedor, contrato, ESP, projeto, unidade e pessoa) por enquanto só existem pelos dados de exemplo do `npm run seed`, que também cria seis OS (1/2026 a 6/2026) pelas mesmas regras da API, uma em cada situação.

O seed também cria quatro pessoas: Ana Souza e Diego Alves são gestores, Bruno Lima e Carla Dias são alocados. Ana, Bruno e Carla têm login (veja [Logins de teste](#logins-de-teste)); a conta do Diego é a inativa, então ele não entra. Há lançamentos de exemplo, todos com entrada e saída, nas três situações (pendente, aprovado e recusado): Carla, na OS `2/2026`, e Bruno, nas OS `3/2026` e `6/2026`. A OS `2/2026` fica com 96,00 h consumidas de 127,25 h, 75%, em atenção.

Os períodos de fechamento também vêm do seed: 13, de 21/12/2025 a 20/01/2027. Cada um vai do dia 21 ao dia 20 e leva o nome do mês em que termina. Num banco que já tem dados, `CARREGAR_EXEMPLOS=true` cria os períodos que faltarem, sem mexer no resto.

### Telas

| Endereço | O que a pessoa faz |
| --- | --- |
| `/entrar` | Entra com e-mail e senha e volta à página que tinha pedido |
| `/ordens-servico` | Lê a conta das OS ativas e suspensas (horas alocadas − consumidas = saldo). Na tabela, 20 OS por página, filtra por situação e por projeto, busca pelo número e vê vigência com o prazo decorrido, horas, saldo e valor |
| `/ordens-servico/nova` | Cria a OS: número, processo SEI, contrato, projeto, ESP, unidade, vigência e os itens do contrato com as horas. A tela mostra as horas disponíveis no contrato e o saldo da ESP |
| `/ordens-servico/:id` | Lê a conta da OS e quantos dias faltam para o fim da vigência, compara o prazo decorrido com as horas consumidas, vê as horas de cada item, a parte que a OS ocupa no contrato e na ESP, os vínculos e os itens. Suspende, reativa, conclui ou cancela a OS, e aloca ou remove pessoas em cada item |
| `/ordens-servico/:id/editar` | Muda os dados e os itens da OS. Com pessoas alocadas ou horas lançadas, contrato, projeto e ESP ficam travados |
| `/apontamentos` | O ATE lança as horas do dia (data, item da OS, entrada, saída e atividade), e vê a conta com o desconto do almoço e quanto ainda cabe no item. Confere o mês com a situação de cada lançamento, vê quem alterou e por quê, e exclui o recusado |
| `/apontamentos/os/:id` | O ATE vê a OS em que está alocado: número, situação, projeto, vigência e só os itens dele, com horas e saldo. Abre pelo número da OS, na lista de lançamentos |
| `/aprovacao` | O gestor vê os lançamentos das OS da unidade dele e das abaixo, em duas abas (Pendentes e Aprovados), com filtros por OS e período que ficam no endereço. Aprova vários de uma vez, recusa um com motivo ou corrige um, pendente ou aprovado, com justificativa |
| `/fechamento` | O gestor escolhe o período e vê, em cada OS da unidade dele e das abaixo, os pendentes, as horas aprovadas, o valor e a situação. Abre as horas por item e por pessoa e fecha uma OS por vez. Com pendentes, um link leva à Aprovação já filtrada. A OS fechada pode ser reaberta com justificativa, e o detalhe guarda o histórico. Embaixo, o consolidado por fornecedor separa o que já fechou do que ainda está em aberto, e "Exportar CSV" baixa as OS fechadas do período |
| `/fechamento/:periodoId/os/:osId` | "Documentos", na linha da OS fechada. O gestor baixa o relatório de horas em PDF e emite o termo de aceite: o formulário já vem preenchido, e as horas e o valor são os do fechamento. Corrige o termo até o fornecedor confirmar que recebeu |
| `/fornecedor` | "Períodos", do gestor do fornecedor. Mostra as OS dos contratos do fornecedor dele no período, com os lançamentos que aguardam decisão, as horas aprovadas por item e por pessoa e a situação. O valor aparece depois que o gestor fecha a OS. Em "Documentos", baixa o relatório de horas e o termo de aceite e confirma o recebimento do termo |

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
2. Com a data de hoje e o item `2/2026 · Analista de Sistemas`, lance das 08:00 às 17:00 com uma atividade. Se ainda não passou das 17:00, use a data de ontem: a saída não pode ser depois de agora. A tela mostra a conta ("9:00 menos 1:00 de almoço = 8:00") e quanto ainda cabe no item, e a linha nova aparece no mês como pendente. Clique em `2/2026` na linha para abrir a OS, sem valores.
3. Tente lançar de novo no mesmo horário: a API recusa porque os horários se sobrepõem, com a mensagem junto do botão. Troque a saída para 14:00 e veja a conta sem o desconto; com 14:01, o almoço volta a ser descontado.
4. Saia e entre como Ana Souza (`gestor@exemplo.test`, senha `Gestor@2026`). Abra "Aprovação": o subtítulo mostra a unidade dela, e o lançamento da Carla está na fila com os pendentes de exemplo. Marque-o e clique em "Aprovar selecionados". Depois, recuse um lançamento do Bruno Lima com um motivo.
5. Ainda como Ana, abra a OS `2/2026`: o consumo passou de 96,00 h para 104,00 h (81%, ainda em atenção), com as 8:00 h lançadas pela Carla.
6. Volte à "Aprovação", abra a aba "Aprovados" e filtre pela OS `2/2026`. Edite o lançamento da Carla: troque a saída para uma hora antes e escreva uma justificativa de pelo menos 20 caracteres. Na OS `2/2026`, o consumo cai de 104,00 h para 103,00 h.
7. Na aba "Pendentes", escolha uma OS no filtro, clique em "Selecionar todos" e aprove: só os lançamentos dela mudam. Clique em "Limpar filtros" para conferir os outros.
8. Saia e entre de novo como Carla: o lançamento aparece como aprovado, com "Alterado por Ana Souza" e o motivo. Ela não tem mais como editar.

#### Fechamento

Rode `npm run seed` de novo antes, para partir dos dados de exemplo.

1. Entre como Ana Souza e abra "Fechamento". A tela já vem em dezembro de 2026 (21/11 a 20/12). A OS `2/2026` tem 80:00 h aprovadas e 2 pendentes que impedem fechar.
2. Clique em "Ver pendentes" na linha dela: a Aprovação abre com a OS e as datas no filtro. Aprove os dois.
3. Volte a "Fechamento": a OS tem 96:00 h e R$ 9.600,00. Veja em "Detalhar" as horas por item e por pessoa. Clique em "Fechar" e confirme. No quadro "Por fornecedor", a Alfa Sistemas passa a ter 1 de 2 OS fechadas, com 96:00 h e R$ 9.600,00; a Gama Tecnologia segue em aberto. Clique em "Exportar CSV": o arquivo traz só a `2/2026`, com os mesmos números.
4. Na Aprovação, aba "Aprovados", os lançamentos da `2/2026` mostram "Período fechado" no lugar de Editar.
5. Entre como Carla Dias e tente lançar das 18:00 às 19:00 em 10/12/2026 na `2/2026`: a API recusa porque o período está fechado. Em 21/12/2026, que já é do período de janeiro, o mesmo lançamento entra.
6. Volte como Ana Souza e clique em "Reabrir" na `2/2026`. Com menos de 20 caracteres de justificativa, a tela não envia. Com o texto completo, a OS volta a "Aberta", dizendo quem reabriu, e sai do valor fechado da Alfa Sistemas.
7. Como Carla Dias, o lançamento de 10/12/2026 agora entra. Como Ana Souza, aprove-o e feche de novo: a OS fica com 97:00 h e R$ 9.700,00, e "Detalhar" mostra o primeiro fechamento e a justificativa em "Fechamentos reabertos".
8. Entre como o Gestor do Fornecedor (`fornecedor@exemplo.test`): a tela "Períodos" mostra só a `2/2026` e a `5/2026`, da Alfa Sistemas. A fechada tem valor; a aberta, só as horas.

#### Documentos do período

Continua do roteiro acima, com a OS `2/2026` fechada.

1. Entre como Ana Souza, abra "Fechamento" e clique em "Documentos" na `2/2026`. Baixe o relatório de horas: as horas de cada perfil e de cada pessoa somam o que foi fechado.
2. O termo de aceite já vem preenchido. Clique em "Emitir termo" e baixe o PDF. As horas e o valor são os do fechamento.
3. Clique em "Corrigir termo", mude o aceite para parcial, escreva 12,5 no índice de atraso e salve. O PDF novo é a versão 2 e lembra as penalidades do contrato; o valor não muda.
4. Entre como o Gestor do Fornecedor. Em "Períodos", a `2/2026` tem um termo para confirmar. Clique em "Documentos", baixe os dois arquivos e clique em "Confirmar recebimento".
5. Volte como Ana Souza: a linha da OS diz quando o termo foi recebido, e ele não pode mais ser corrigido. O PDF passa a dizer quem confirmou e quando.
6. Clique em "Reabrir": a tela avisa que o termo deixa de valer. Se reabrir, os documentos somem para o fornecedor, o termo fica em "Fechamentos reabertos" e o fechamento novo pede outro.

### API

Toda rota começa com `/api`. Horas e valores vão e voltam como texto decimal (por exemplo `"7.250000"`), para não perder precisão.

| Método e rota | O que faz |
| --- | --- |
| `GET /api/health` | Diz se a API e o banco estão no ar |
| `POST /api/auth/entrar` | Entra com `{ email, senha }`, abre a sessão e devolve a conta, com perfis e permissões |
| `GET /api/auth/eu` | Devolve a conta da sessão |
| `POST /api/auth/sair` | Encerra a sessão |
| `GET /api/contratos` | Contratos com fornecedor, vigência e itens, com as horas ainda disponíveis em cada item |
| `GET /api/projetos` | Projetos com as ESPs e o saldo disponível de cada uma |
| `GET /api/unidades` | Unidades com a unidade-mãe |
| `GET /api/pessoas` | Pessoas com a unidade de lotação |
| `GET /api/ordens-servico` | Lista de OS, com vigência e totais de horas e valor (`os:consultar_todas`) |
| `GET /api/ordens-servico/:id` | Detalhe da OS, com itens, pessoas alocadas e a parte da OS em cada item de contrato e na ESP (esta OS, outras OS e livre) (`os:consultar_todas`) |
| `GET /api/ordens-servico/:id/alocada` | A OS para quem está alocado nela: número, situação, projeto, vigência e só os itens da pessoa, com horas, consumo e saldo. Sem valores, contrato, ESP nem outras pessoas (`os:consultar_alocadas`) |
| `POST /api/ordens-servico` | Cria a OS e compromete o valor na ESP |
| `PUT /api/ordens-servico/:id` | Edita a OS e acerta a diferença na ESP |
| `PATCH /api/ordens-servico/:id/situacao` | Muda a situação (ativa, suspensa, concluída, cancelada) |
| `GET /api/ordens-servico/:id/pessoas-elegiveis` | Pessoas que podem ser alocadas na OS |
| `POST /api/ordens-servico/:id/itens/:itemOsId/alocacoes` | Aloca uma pessoa num item |
| `DELETE /api/ordens-servico/:id/itens/:itemOsId/alocacoes/:pessoaId` | Remove a alocação. Com lançamento pendente da pessoa no item, responde `OS_PESSOA_COM_PENDENTES` |
| `GET /api/apontamentos/itens` | Itens de OS ativa onde a pessoa da conta está alocada, com o saldo de cada um (`apontamento:lancar`) |
| `GET /api/apontamentos?mes=AAAA-MM` | Lançamentos do mês da pessoa da conta, com totais por situação (`apontamento:lancar`) |
| `POST /api/apontamentos` | Lança horas num item, com `entrada` e `saida` em HH:MM; o servidor calcula os minutos e desconta 1 h de almoço acima de 6 h (`apontamento:lancar`) |
| `DELETE /api/apontamentos/:id` | Exclui um lançamento recusado: ele some das telas, e o histórico fica no banco (`apontamento:lancar`) |
| `GET /api/aprovacao?situacao=pendente` | Lançamentos das OS da unidade do gestor e das abaixo dela, na situação `pendente` ou `aprovado`, com os filtros opcionais `os` (N/AAAA), `inicio` e `fim`. Cada lançamento traz a `versao`. Devolve também as OS para o filtro e a contagem de cada situação (`apontamento:aprovar`) |
| `POST /api/aprovacao/aprovar` | Aprova um lote, tudo ou nada: `{ lancamentos: [{ id, versao }] }`. Se algum mudou desde a `versao` informada, responde `AP_ALTERADO_AGORA` (`apontamento:aprovar`) |
| `GET /api/aprovacao/:id/itens` | Itens para onde o lançamento pode ir: os da pessoa dona, nas OS ativas que o gestor alcança (`apontamento:aprovar`) |
| `PUT /api/aprovacao/:id` | Edita um lançamento pendente ou aprovado, com `justificativa` de 20 a 500 caracteres e a `versao`, e registra a alteração (`apontamento:aprovar`) |
| `POST /api/aprovacao/:id/recusar` | Recusa um lançamento, com `motivo` obrigatório e a `versao` (`apontamento:aprovar`) |
| `GET /api/fechamento?periodo=<id>` | Os períodos, o escolhido (sem `periodo`, o último que terminou) e as OS dele, com fornecedor, pendentes, minutos aprovados, valor, quem fechou e quem reabriu por último. Em `consolidado`, as mesmas OS somadas por fornecedor (`periodo:fechar`) |
| `GET /api/fechamento/:periodoId/csv` | As OS fechadas do período em CSV, um item por linha, com os números gravados no fechamento (`periodo:fechar`) |
| `GET /api/fechamento/:periodoId/ordens/:osId` | Horas e valor por item da OS no período, com as horas de cada pessoa. Em `historico`, os fechamentos já reabertos, com a justificativa (`periodo:fechar`) |
| `POST /api/fechamento/:periodoId/ordens/:osId` | Fecha a OS no período, com `{ minutos, valor }` que a tela mostrou. Com pendentes, responde `FE_COM_PENDENTES`; se os números mudaram, `FE_ALTERADO_AGORA` (`periodo:fechar`) |
| `POST /api/fechamento/:periodoId/ordens/:osId/reabrir` | Reabre a OS no período, com `{ fechamentoId, justificativa }`. Com menos de 20 caracteres, responde `FE_JUSTIFICATIVA_CURTA`; se não está fechada, `FE_NAO_FECHADO`; se já é outro fechamento, `FE_ALTERADO_AGORA` (`periodo:fechar`) |
| `GET /api/fechamento/:periodoId/ordens/:osId/documentos` | Os dados da OS fechada, o termo emitido (ou `null`) e a sugestão que preenche o formulário. OS aberta responde `FE_NAO_FECHADO` (`periodo:fechar`) |
| `GET /api/fechamento/:periodoId/ordens/:osId/relatorio-de-horas` | O relatório de horas em PDF (`periodo:fechar`) |
| `GET /api/fechamento/:periodoId/ordens/:osId/termo` | O termo de aceite em PDF. Sem termo, responde `TA_NAO_EMITIDO` (`periodo:fechar`) |
| `PUT /api/fechamento/:periodoId/ordens/:osId/termo` | Emite ou corrige o termo, com o `fechamentoId` e a `versao` que a tela mostrou (0 quando ainda não há termo). Responde `FE_ALTERADO_AGORA` ou `TA_ALTERADO_AGORA` se algum mudou, `TA_RECEBIDO` se o fornecedor já confirmou, `TA_TEXTO_CURTO` se o objeto ou as entregas têm menos de 20 caracteres e `TA_SIMBOLO` se algum texto tem um símbolo que o PDF não mostra (`periodo:fechar`) |
| `GET /api/fornecedor/periodos?periodo=<id>` | Os períodos que já começaram e as OS dos contratos do fornecedor da conta, com pendentes e minutos aprovados. `valor` é nulo até a OS fechar (`periodo:consultar_fornecedor`) |
| `GET /api/fornecedor/periodos/:periodoId/ordens/:osId` | Horas por item e por pessoa e, depois de fechada, o valor. OS de outro fornecedor responde 404 (`periodo:consultar_fornecedor`) |
| `GET /api/fornecedor/periodos/:periodoId/ordens/:osId/relatorio-de-horas` e `.../termo` | Os mesmos PDFs que o gestor baixa (`periodo:consultar_fornecedor`) |
| `PUT /api/fornecedor/periodos/:periodoId/ordens/:osId/termo/recebimento` | Confirma o recebimento da `{ versao }` que o fornecedor viu. Se o gestor emitiu outra versão depois, responde `TA_ALTERADO_AGORA` (`termo:receber`) |
| `DELETE /api/fornecedor/periodos/:periodoId/ordens/:osId/termo/recebimento` | Desfaz a confirmação (`termo:receber`) |

As rotas de consulta de OS, de apontamento, de aprovação, de fechamento e dos documentos pedem a permissão entre parênteses. `os:consultar_todas` é do administrador e do gestor; `os:consultar_alocadas` é só do ATE. `apontamento:lancar` é só do ATE e `apontamento:aprovar` e `periodo:fechar` são só do gestor, e `periodo:consultar_fornecedor` e `termo:receber` são só do gestor do fornecedor; o administrador não tem nenhuma dessas cinco, porque a conta dele não está ligada a pessoa, unidade nem fornecedor. Quem age é a pessoa ligada à conta do login, e a conta sem pessoa também recebe 403. `GET /api/auth/eu` e `POST /api/auth/entrar` devolvem a unidade dessa pessoa (`unidade: { id, nome }`, ou `null`), que a tela de Aprovação mostra no subtítulo.

Erros seguem um formato só: `{ "codigo": "...", "mensagem": "..." }`. Regra de negócio quebrada responde 422 (por exemplo `OS_ESP_SEM_SALDO`), entrada malformada responde 400, sem login responde 401, sem permissão responde 403 e registro inexistente (ou OS em que o ATE não está alocado) responde 404.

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
- Os PDFs são montados na API com o `pdfmake`, a cada download. O arquivo sai igual em qualquer computador ou celular, com a fonte dentro dele, sem precisar de um navegador no servidor. O gerador só lê as fontes do próprio pacote: não abre outro arquivo nem endereço da internet. O `fontkit`, que já vem com ele, diz se a fonte tem cada símbolo escrito no termo.
- O schema do banco é controlado por migrations (`synchronize: false`), em `backend/src/database/migrations/`.

## Documentação do desafio

- [Prioridades](docs/PRIORIDADES.md): o que entrou, o que ficou de fora e por quê.
- [Regras de negócio](docs/REGRAS_DE_NEGOCIO.md): as regras descobertas e onde cada uma foi encontrada.
- [Uso do agente](docs/USO_DO_AGENTE.md): o que foi pedido ao agente, o que foi ajustado e o que funcionou.

## Simplificações

Integrações com sistemas externos podem ser simuladas. Cada simplificação é registrada em [Prioridades](docs/PRIORIDADES.md).
