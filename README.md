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

   Com o banco no ar, carregue os dados de exemplo (fictícios) em `backend/`. O comando limpa as tabelas e insere sempre o mesmo conjunto, então pode rodar de novo quando quiser:

   ```bash
   npm run seed
   ```

3. Em outro terminal, suba o front, na porta 4200:

   ```bash
   cd frontend
   npm install
   npm start
   ```

4. Abra http://localhost:4200. A tela inicial, "Situação dos serviços", mostra se a API e o banco estão funcionando. O menu muda conforme a pessoa escolhida em "Agindo como" (veja [Perfis simulados](#perfis-simulados)).

O front encaminha toda chamada `/api` para a API (`frontend/proxy.conf.json`), então não há configuração de CORS. A API aplica as migrations sozinha ao subir.

## Publicação no Railway

O `Dockerfile` da raiz gera uma imagem só: a API entrega também o front compilado, na mesma origem, então não há CORS nem segundo serviço. O `railway.json` diz ao Railway para usar esse arquivo e conferir `/api/health` antes de trocar de versão.

O projeto no Railway precisa de um PostgreSQL e de um serviço ligado a este repositório, com estas variáveis:

| Variável | Valor |
| --- | --- |
| `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER`, `DATABASE_PASSWORD`, `DATABASE_NAME` | Os dados do PostgreSQL do projeto |
| `CARREGAR_EXEMPLOS` | `true` para inserir os dados fictícios quando o banco estiver vazio. Banco com dados nunca é alterado |

As migrations rodam sozinhas ao subir. Como não há login (os perfis são simulados), quem tiver o endereço pode ver e alterar os dados: use só dados fictícios.

Um banco criado antes desta versão recebe os papéis (gestor e pessoa alocada) pela migration, mas os lançamentos de exemplo só aparecem depois de recarregar os dados de exemplo (seed sem `--se-vazio`), o que apaga os dados.

## O que já funciona: Ordem de Serviço, Apontamento e Aprovação

### Perfis simulados

Não há login. No pé do menu lateral (no topo, no celular), o seletor "Agindo como" escolhe com quem agir entre as pessoas dos dados de exemplo. A escolha fica guardada no navegador, e toda chamada à API leva o cabeçalho `X-Pessoa-Id` com o id da pessoa.

| Papel | Pessoas | O que vê no menu |
| --- | --- | --- |
| Gestor | Ana Souza, Diego Alves | Ordens de serviço, Aprovação e Situação dos serviços |
| Pessoa alocada | Bruno Lima, Carla Dias | Apontamentos e Situação dos serviços |

A API confere o papel nas rotas de apontamento e de aprovação. É uma simulação de perfil, não é segurança: qualquer um pode mandar o cabeçalho com o id de outra pessoa. As telas de OS seguem abertas, como antes.

### Dados de exemplo

Os cadastros (fornecedor, contrato, ESP, projeto, unidade e pessoa) por enquanto só existem pelos dados de exemplo do `npm run seed`, que também cria seis OS (1/2026 a 6/2026) pelas mesmas regras da API, uma em cada situação.

O seed também cria quatro pessoas: Ana Souza e Diego Alves são gestores, Bruno Lima e Carla Dias são alocados. Há lançamentos de exemplo nas três situações (pendente, aprovado e recusado): Carla, na OS `2/2026`, e Bruno, nas OS `3/2026` e `6/2026`. A OS `2/2026` fica com 96,00 h consumidas de 127,25 h, 75%, em atenção.

### Telas

| Endereço | O que a pessoa faz |
| --- | --- |
| `/ordens-servico` | Lê a conta das OS ativas e suspensas (horas alocadas − consumidas = saldo), as horas de cada OS em barras e quantas OS há em cada situação. Na tabela, filtra por situação e por projeto e vê vigência, consumo, saldo e valor |
| `/ordens-servico/nova` | Cria a OS: número, processo SEI, contrato, projeto, ESP, unidade, vigência e os itens do contrato com as horas. A tela mostra as horas disponíveis no contrato e o saldo da ESP |
| `/ordens-servico/:id` | Lê a conta da OS e quantos dias faltam para o fim da vigência, compara o prazo decorrido com as horas consumidas, vê as horas de cada item, a parte que a OS ocupa no contrato e na ESP, os vínculos e os itens. Suspende, reativa, conclui ou cancela a OS, e aloca ou remove pessoas em cada item |
| `/ordens-servico/:id/editar` | Muda os dados e os itens da OS. Com pessoas alocadas, contrato, projeto e ESP ficam travados |
| `/apontamentos` | A pessoa alocada lança as horas do dia (data, item da OS, horas em H:MM e atividade) e vê quanto ainda cabe no item. Confere o mês com a situação de cada lançamento, edita ou exclui o pendente e exclui o recusado |
| `/aprovacao` | O gestor vê os lançamentos pendentes das OS da unidade dele e das abaixo, aprova vários de uma vez ou recusa um com motivo |

Erros de regra aparecem em português, perto do campo ou do botão que os causou. As regras e as decisões provisórias estão em [Regras de negócio](docs/REGRAS_DE_NEGOCIO.md).

### Roteiro de demonstração (com os dados de exemplo)

Rode `npm run seed` em `backend/` antes, para começar dos dados de exemplo.

1. Agindo como Ana Souza (a pessoa padrão), mostre na lista a conta das OS em andamento, o gráfico de horas por OS e os filtros da tabela.
2. Abra a OS `2/2026`: prazo quase no fim, 96,00 h consumidas de 127,25 h (75%, em atenção), e a parte dela no contrato `0001` e na `ESP-001`.
3. Em "Nova OS", crie a OS `7/2026` no contrato `0001`, projeto `PRJ-001`, ESP `ESP-001`, com dois itens. O saldo da ESP cai no valor da OS.
4. Tente o contrato `0002`: o fornecedor dele está inativo e a tela não deixa escolher. Na API, a criação é recusada com `OS_FORNECEDOR_INATIVO`.
5. No detalhe, aloque uma pessoa num item. Só aparecem pessoas da unidade da OS ou de unidades abaixo dela.
6. Suspenda, reative e cancele: o valor volta para a ESP e a OS cancelada fica só para consulta. Use uma OS sem lançamentos, como a `7/2026` criada no passo 3: a OS com horas pendentes ou aprovadas não pode ser cancelada.

#### Apontamento e aprovação

1. Em "Agindo como", troque para Carla Dias. O menu passa a mostrar "Apontamentos", e a tela abre nele.
2. Com a data de hoje e o item `2/2026 · Analista de Sistemas`, lance 7:30 h com uma atividade. A tela mostra antes quanto ainda cabe no item, e a linha nova aparece no mês como pendente.
3. Tente lançar 13:00 h no mesmo dia: a soma do dia passaria de 20:00 h e a API recusa, com a mensagem junto do botão.
4. Troque para Ana Souza e abra "Aprovação". O lançamento da Carla está na fila com os pendentes de exemplo. Marque-o e clique em "Aprovar selecionados". Depois, recuse um lançamento do Bruno Lima com um motivo.
5. Volte a Carla: o lançamento de hoje aparece no mês como aprovado.
6. Como Ana, abra a OS `2/2026`: o consumo passou de 96,00 h para 103,50 h (81%, ainda em atenção), com as 7:30 h lançadas pela Carla.

### API

Toda rota começa com `/api`. Horas e valores vão e voltam como texto decimal (por exemplo `"7.250000"`), para não perder precisão.

| Método e rota | O que faz |
| --- | --- |
| `GET /api/health` | Diz se a API e o banco estão no ar |
| `GET /api/contratos` | Contratos com fornecedor, vigência e itens, com as horas ainda disponíveis em cada item |
| `GET /api/projetos` | Projetos com as ESPs e o saldo disponível de cada uma |
| `GET /api/unidades` | Unidades com a unidade-mãe |
| `GET /api/pessoas` | Pessoas com a unidade de lotação e o papel (gestor ou alocada). Não exige o cabeçalho `X-Pessoa-Id` |
| `GET /api/ordens-servico` | Lista de OS, com vigência e totais de horas e valor |
| `GET /api/ordens-servico/:id` | Detalhe da OS, com itens, pessoas alocadas e a parte da OS em cada item de contrato e na ESP (esta OS, outras OS e livre) |
| `POST /api/ordens-servico` | Cria a OS e compromete o valor na ESP |
| `PUT /api/ordens-servico/:id` | Edita a OS e acerta a diferença na ESP |
| `PATCH /api/ordens-servico/:id/situacao` | Muda a situação (ativa, suspensa, concluída, cancelada) |
| `GET /api/ordens-servico/:id/pessoas-elegiveis` | Pessoas que podem ser alocadas na OS |
| `POST /api/ordens-servico/:id/itens/:itemOsId/alocacoes` | Aloca uma pessoa num item |
| `DELETE /api/ordens-servico/:id/itens/:itemOsId/alocacoes/:pessoaId` | Remove a alocação |
| `GET /api/apontamentos/itens` | Itens de OS ativa onde a pessoa está alocada, com o saldo de cada um (alocada) |
| `GET /api/apontamentos?mes=AAAA-MM` | Lançamentos do mês da pessoa, com totais por situação (alocada) |
| `POST /api/apontamentos` | Lança horas (em minutos) num item (alocada) |
| `PUT /api/apontamentos/:id` | Edita um lançamento pendente (alocada) |
| `DELETE /api/apontamentos/:id` | Exclui um lançamento pendente ou recusado (alocada) |
| `GET /api/aprovacao/pendentes` | Lançamentos pendentes das OS da unidade do gestor e das abaixo dela (gestor) |
| `POST /api/aprovacao/aprovar` | Aprova um lote de lançamentos, tudo ou nada (gestor) |
| `POST /api/aprovacao/:id/recusar` | Recusa um lançamento, com motivo obrigatório (gestor) |

As rotas de `/api/apontamentos` e `/api/aprovacao` pedem o cabeçalho `X-Pessoa-Id` com o id de uma pessoa de `/api/pessoas`. Ele diz quem age e qual é o papel dela: sem o cabeçalho a resposta é 401, e com o papel errado é 403. É uma simulação de perfil, não é segurança. As rotas de OS, de consultas e de saúde seguem sem o cabeçalho.

Erros seguem um formato só: `{ "codigo": "...", "mensagem": "..." }`. Regra de negócio quebrada responde 422 (por exemplo `OS_ESP_SEM_SALDO`), entrada malformada responde 400 e registro inexistente responde 404.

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
- O schema do banco é controlado por migrations (`synchronize: false`), em `backend/src/database/migrations/`.

## Documentação do desafio

- [Prioridades](docs/PRIORIDADES.md): o que entrou, o que ficou de fora e por quê.
- [Regras de negócio](docs/REGRAS_DE_NEGOCIO.md): as regras descobertas e onde cada uma foi encontrada.
- [Uso do agente](docs/USO_DO_AGENTE.md): o que foi pedido ao agente, o que foi ajustado e o que funcionou.

## Simplificações

Integrações com sistemas externos podem ser simuladas. Cada simplificação é registrada em [Prioridades](docs/PRIORIDADES.md).
