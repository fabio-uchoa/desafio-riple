# Ordem de Serviço: plano de implementação

> **Histórico:** plano já executado. As caixas não foram marcadas durante a execução. O comportamento atual está em [Regras de negócio](../REGRAS_DE_NEGOCIO.md).

> **Para agentes que executam:** use a skill `subagent-driven-development` ou `executing-plans` para seguir este plano tarefa por tarefa. Os passos usam caixas (`- [ ]`) para acompanhar o progresso.

**Objetivo:** banco da cadeia inteira com dados fictícios, e a Ordem de Serviço completa (API e tela) com itens, alocação de pessoas, saldo de horas e trava pelo saldo da ESP.

**Arquitetura:** uma migration TypeORM com SQL cria todas as tabelas e restrições. As regras de negócio puras ficam em funções testáveis sem banco. O serviço da OS grava tudo numa transação que trava a linha da ESP e as linhas dos itens de contrato. O front tem três telas (lista, formulário, detalhe) que conversam só com `/api`.

**Stack:** NestJS 12 (ESM, Vitest), TypeORM 1.1 com PostgreSQL 16, zod para validar entrada, Angular 22 (componentes standalone, signals, Vitest).

**Design:** `docs/especificacoes/2026-12-21-ordem-de-servico-design.md`. Regras numeradas em `docs/REGRAS_DE_NEGOCIO.md` (RN-01 a RN-20, DN-01 a DN-04). O plano cita os IDs desse arquivo.

**Fora deste plano:** telas de cadastro de fornecedor, contrato, cliente, ESP, projeto, unidade e pessoa. Elas ganham um plano próprio depois que este terminar.

## Restrições globais

- Branch `feature/ordem-de-servico`. Nada vai para a `main` sem PR aprovada pelo Fabio.
- Nenhum código do `volund-ia/riple` é copiado. Todo dado de exemplo é inventado: CNPJs com dígitos fictícios, nomes de empresas e pessoas inventados, valores redondos.
- Horas em `numeric(15,6)`. Valores em reais em `numeric(14,2)`. Nunca `float`/`double precision`. Somas de valor e horas feitas em SQL, não em `number` do JavaScript.
- Schema só por migration (`synchronize: false`). A migration roda na subida da API (`migrationsRun: true`).
- Toda rota sob `/api`. Erro de regra de negócio responde **422** com corpo `{ "codigo": string, "mensagem": string }`, mensagem em português. Entrada malformada responde **400** com `codigo` `ENTRADA_INVALIDA` (mensagem cita os campos). Recurso inexistente na rota responde **404** com `codigo` `NAO_ENCONTRADO`; id inexistente no corpo é regra (**422**). Todo erro, inclusive os do framework, sai no formato `{ codigo, mensagem }` (filtro global); erro inesperado responde **500** `ERRO_INTERNO` sem detalhes no corpo.
- Textos da interface e mensagens em português do Brasil.
- Testes e2e rodam contra o banco `riple_test` (nunca `riple`), limpo antes de cada teste.
- Comandos de verificação ao fim de cada tarefa de back: `npm test`, `npm run test:e2e`, `npm run lint` em `backend/`. Nas de front: `npx ng test --watch=false` e `npx ng build` em `frontend/`.

## Códigos de erro

| Código | Regra | Quando |
| --- | --- | --- |
| `OS_NUMERO_INVALIDO` | RN-09 | número fora de `^(0\|[1-9][0-9]*)/[0-9]{4}$` |
| `OS_NUMERO_DUPLICADO` | RN-09 | número já usado por outra OS |
| `OS_SEI_INVALIDO` | RN-10 | processo fora de `^359\.\d{8}/\d{4}-\d{2}$` |
| `OS_ESP_FORA_DO_PROJETO` | RN-11 | ESP não está entre as ESPs do projeto |
| `OS_VIGENCIA_FORA_DO_CONTRATO` | RN-12 | início antes do contrato ou fim depois dele, ou início depois do fim |
| `OS_FORNECEDOR_INATIVO` | DN-02 | fornecedor do contrato inativo (na criação, ou na edição que muda a OS para outro contrato) |
| `OS_CONTRATO_INEXISTENTE` | — | `contratoId` do corpo não existe |
| `OS_UNIDADE_INEXISTENTE` | — | `unidadeId` do corpo não existe |
| `OS_ITEM_DE_OUTRO_CONTRATO` | RN-14 | item informado não pertence ao contrato da OS |
| `OS_ITEM_REPETIDO` | RN-14 | mesmo item de contrato duas vezes na OS |
| `OS_SEM_ITENS` | RN-14 | lista de itens vazia |
| `OS_ITEM_SEM_SALDO` | RN-15 | horas pedidas maiores que o que sobra no item do contrato |
| `OS_ESP_SEM_SALDO` | RN-17 | valor novo comprometido maior que o saldo disponível da ESP |
| `OS_ITEM_ABAIXO_DO_CONSUMO` | DN-03 | item reduzido ou tirado abaixo das horas consumidas |
| `OS_TRANSICAO_INVALIDA` | DN-01 | mudança de situação não permitida |
| `OS_NAO_EDITAVEL` | DN-01 | edição ou alocação em OS concluída ou cancelada |
| `OS_PESSOA_FORA_DA_UNIDADE` | RN-19 | pessoa não lotada na unidade da OS nem abaixo dela |
| `OS_PESSOA_JA_ALOCADA` | RN-19 | pessoa já alocada no mesmo item |
| `OS_PESSOA_INEXISTENTE` | — | `pessoaId` do corpo da alocação não existe |

## Foco de revisão

1. Duas OS gravadas ao mesmo tempo na mesma ESP não podem, juntas, passar do saldo: a segunda recebe `OS_ESP_SEM_SALDO`. Teste na Tarefa 5.
2. Horas fracionadas (por exemplo 0,5 h e 7,25 h) somam sem erro de arredondamento, e o valor do item fica com 2 casas. Testes nas Tarefas 3 e 5.
3. Editar a OS reduzindo um item devolve a diferença à ESP, e aumentar consome; o histórico da ESP registra o valor da diferença, não o total. Teste na Tarefa 6.
4. Cancelar uma OS já cancelada, ou editar uma OS cancelada, não mexe na ESP e responde com o código certo. Teste na Tarefa 6.
5. A OS de outra OS cancelada não conta no saldo do item do contrato: horas de OS cancelada voltam a ficar disponíveis. Teste na Tarefa 5.

---

### Task 1: Banco de teste e migration da cadeia

**Arquivos:**
- Criar: `docker/initdb/01-banco-de-teste.sql` (cria o banco `riple_test` para o usuário `riple`)
- Modificar: `docker-compose.yml` (montar `./docker/initdb` em `/docker-entrypoint-initdb.d`)
- Criar: `backend/src/database/migrations/1766340000000-cadeia-ordem-servico.ts`
- Criar: `backend/src/database/migrations/index.ts` (exporta `migrations = [CadeiaOrdemServico1766340000000]`)
- Modificar: `backend/src/app.module.ts` (`migrations`, `migrationsRun: true`)
- Modificar: `backend/vitest.config.e2e.ts` (`test.env.DATABASE_NAME = 'riple_test'`, `fileParallelism: false`)
- Criar: `backend/test/helpers/banco.ts`
- Teste: `backend/test/migration.e2e-spec.ts`

**Interfaces:**
- Produz as tabelas abaixo (nomes e colunas valem para todas as tarefas seguintes). Toda tabela tem `id uuid primary key default gen_random_uuid()` e `criado_em timestamptz not null default now()`.
  - `unidades`: `nome text not null`, `tipo text not null check (tipo in ('diretoria','superintendencia','gerencia','coordenadoria','assessoria','departamento','secao'))`, `unidade_mae_id uuid null references unidades`.
  - `pessoas`: `nome text not null`, `email text not null unique`, `unidade_id uuid not null references unidades`.
  - `fornecedores`: `cnpj text not null unique check (cnpj ~ '^\d{14}$')`, `razao_social text not null`, `ativo boolean not null default true`.
  - `contratos`: `numero text not null unique`, `fornecedor_id uuid not null references fornecedores`, `vigencia_inicio date not null`, `vigencia_fim date not null`, `check (vigencia_fim >= vigencia_inicio)`.
  - `itens_contrato`: `contrato_id uuid not null references contratos`, `perfil text not null`, `horas numeric(15,6) not null check (horas > 0)`, `valor_unitario numeric(14,2) not null check (valor_unitario >= 0)`.
  - `clientes`: `nome text not null unique`.
  - `esps`: `numero text not null unique`, `cliente_id uuid not null references clientes`, `valor_total numeric(14,2) not null check (valor_total >= 0)`, `valor_comprometido numeric(14,2) not null default 0 check (valor_comprometido >= 0)`.
  - `projetos`: `codigo text not null unique`, `nome text not null`, `permite_apontamento_sem_os boolean not null default true`.
  - `projetos_esps`: `projeto_id uuid references projetos`, `esp_id uuid references esps`, `primary key (projeto_id, esp_id)` (sem `id`).
  - `ordens_servico`: `numero text not null unique check (numero ~ '^(0|[1-9][0-9]*)/[0-9]{4}$')`, `processo_sei text not null check (processo_sei ~ '^359\.\d{8}/\d{4}-\d{2}$')`, `contrato_id`, `projeto_id`, `esp_id`, `unidade_id` (todos `uuid not null references`), `vigencia_inicio date not null`, `vigencia_fim date not null`, `situacao text not null default 'ativa' check (situacao in ('ativa','suspensa','concluida','cancelada'))`.
  - `itens_os`: `os_id uuid not null references ordens_servico on delete cascade`, `item_contrato_id uuid not null references itens_contrato`, `horas numeric(15,6) not null check (horas > 0)`, `valor_unitario numeric(14,2) not null`, `unique (os_id, item_contrato_id)`.
  - `alocacoes`: `item_os_id uuid not null references itens_os on delete cascade`, `pessoa_id uuid not null references pessoas`, `unique (item_os_id, pessoa_id)`.
  - `esp_movimentacoes`: `esp_id uuid not null references esps`, `os_id uuid null references ordens_servico`, `tipo text not null check (tipo in ('criacao_os','edicao_os','cancelamento_os'))`, `valor numeric(14,2) not null`, `saldo_anterior numeric(14,2) not null`, `saldo_novo numeric(14,2) not null`.
- Produz `limparBanco(ds: DataSource): Promise<void>` em `test/helpers/banco.ts`: `TRUNCATE` de todas as tabelas acima com `RESTART IDENTITY CASCADE`.
- Produz `criarApp(): Promise<INestApplication>` em `test/helpers/app.ts`: monta o `AppModule`, aplica `setGlobalPrefix('api')` e devolve o app iniciado (substitui a montagem que hoje está em `test/app.e2e-spec.ts`).

- [ ] **Passo 1: Recriar o container do banco para o script de init rodar**

Run: `docker compose down -v && docker compose up -d` (apaga só o volume local de desenvolvimento, que ainda não tem dados).
Expected: `docker exec desafio-riple-db psql -U riple -lqt` lista `riple` e `riple_test`.

- [ ] **Passo 2: Escrever o teste que falha**

`test/migration.e2e-spec.ts`, teste `cria as tabelas da cadeia`: depois de `criarApp()`, a consulta a `information_schema.tables` do schema `public` contém as 13 tabelas acima. Teste `recusa número de OS fora do formato`: `INSERT` direto em `ordens_servico` com `numero = '12-2026'` falha com código Postgres `23514`.

- [ ] **Passo 3: Rodar e ver falhar**

Run: `npm run test:e2e` em `backend/`
Expected: FAIL (tabelas não existem).

- [ ] **Passo 4: Escrever a migration** com o SQL das tabelas acima no `up` e os `DROP TABLE` em ordem reversa no `down`. Registrar em `app.module.ts`.

- [ ] **Passo 5: Rodar e ver passar** (os três comandos de back). Expected: PASS, incluindo o teste de saúde que já existia.

- [ ] **Passo 6: Commit** `git commit -m "Banco de teste e migration da cadeia da OS"`

---

### Task 2: Dados de exemplo fictícios

**Arquivos:**
- Criar: `backend/src/database/seed.ts`, `backend/src/database/executar-seed.ts`
- Modificar: `backend/package.json` (script `"seed": "nest build && node dist/database/executar-seed.js"`)
- Teste: `backend/test/seed.e2e-spec.ts`

**Interfaces:**
- Consome: tabelas da Tarefa 1, `limparBanco`.
- Produz `semear(ds: DataSource): Promise<void>`: limpa e insere sempre o mesmo conjunto (rodar duas vezes dá o mesmo resultado):
  - Unidades: "Diretoria de Tecnologia" (diretoria) com filha "Gerência de Sistemas" (gerencia), que tem filha "Coordenadoria de Apoio" (coordenadoria); e "Diretoria Administrativa" (diretoria), sem filhas.
  - Pessoas: 3 lotadas na árvore de Tecnologia (uma em cada nível) e 1 na Diretoria Administrativa.
  - Fornecedores: "Alfa Sistemas Ltda" ativo, CNPJ `11111111000111`; "Beta Serviços Ltda" inativo, CNPJ `22222222000122`.
  - Contrato `0001` da Alfa, vigência 01/01/2026 a 31/12/2027, itens: "Analista de Sistemas" 1000 h a R$ 100,00; "Desenvolvedor" 2000 h a R$ 80,00; "Gerente de Projetos" 500 h a R$ 150,00. Contrato `0002` da Beta, mesma vigência, item "Suporte" 100 h a R$ 50,00.
  - Cliente "Secretaria Exemplo" com ESPs `ESP-001` (R$ 200.000,00) e `ESP-002` (R$ 50.000,00), ambas sem nada comprometido.
  - Projeto `PRJ-001` "Portal de Serviços", ligado às duas ESPs, `permite_apontamento_sem_os = false`.
  - Nenhuma OS.
- `executar-seed.ts`: cria um `DataSource` com as mesmas variáveis de ambiente do `app.module.ts`, roda as migrations, chama `semear` e fecha.

- [ ] **Passo 1: Teste que falha** `semear cria a cadeia de exemplo`: depois de `semear`, há 3 itens no contrato `0001`, o projeto `PRJ-001` tem 2 ESPs, e a soma de `valor_total` das ESPs é `250000.00`. Teste `semear é idempotente`: rodar duas vezes deixa 2 fornecedores.
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar** `semear` com `ds.query` (SQL parametrizado) numa transação.
- [ ] **Passo 4: Rodar e ver passar.** Depois `npm run seed` com o banco `riple` e conferir `select count(*) from itens_contrato` = 4.
- [ ] **Passo 5: Commit** `git commit -m "Dados de exemplo fictícios da cadeia"`. Atualizar o README ("Como subir": rodar `npm run seed` depois de subir o banco) no mesmo commit.

---

### Task 3: Regras puras da OS

**Arquivos:**
- Criar: `backend/src/ordens-servico/regras.ts`
- Teste: `backend/src/ordens-servico/regras.spec.ts`

**Interfaces:**
- Produz (todas puras, sem banco):
  - `type SituacaoOs = 'ativa' | 'suspensa' | 'concluida' | 'cancelada'`
  - `numeroOsValido(numero: string): boolean` (RN-09)
  - `processoSeiValido(processo: string): boolean` (RN-10)
  - `vigenciaDentroDoContrato(os: { inicio: string; fim: string }, contrato: { inicio: string; fim: string }): boolean` (RN-12; datas `AAAA-MM-DD`; falso também se o início da OS for depois do fim)
  - `transicaoPermitida(de: SituacaoOs, para: SituacaoOs): boolean` (DN-01)
  - `osEditavel(situacao: SituacaoOs): boolean` (DN-01: só `ativa` e `suspensa`)
  - `horasConsumidas(horasPorApontamento: number[]): number` (RN-20: cada valor arredondado ao minuto, `Math.round(h * 60)`, soma em minutos inteiros, resultado em horas `minutos / 60`)

- [ ] **Passo 1: Testes que falham**, um `describe` por função:
  - `numeroOsValido`: `'12/2026'` e `'0/2026'` verdadeiros; `'012/2026'`, `'12-2026'`, `'12/26'`, `''` falsos.
  - `processoSeiValido`: `'359.00001234/2026-01'` verdadeiro; `'358.00001234/2026-01'` e `'359.1234/2026-01'` falsos.
  - `vigenciaDentroDoContrato`: OS 2026-02-01 a 2026-12-31 dentro de contrato 2026-01-01 a 2027-12-31 é verdadeiro; OS começando 2025-12-31 é falso; OS terminando 2028-01-01 é falso; OS com início 2026-05-01 e fim 2026-04-01 é falso.
  - `transicaoPermitida`: as 4 permitidas de `ativa` para `suspensa`, `concluida`, `cancelada` e de `suspensa` para `ativa` e `cancelada` são verdadeiras; de `concluida` ou `cancelada` para qualquer uma é falso; de uma situação para ela mesma é falso.
  - `osEditavel`: verdadeiro para `ativa` e `suspensa`, falso para as outras.
  - `horasConsumidas`: `[]` dá `0`; `[0.5, 7.25]` dá `7.75`; `[0.3333333]` dá `20/60`; `[1/3, 1/3, 1/3]` dá `1`.
- [ ] **Passo 2: Rodar e ver falhar.** Run: `npx vitest run src/ordens-servico/regras.spec.ts`
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar e ver passar.**
- [ ] **Passo 5: Commit** `git commit -m "Regras puras da OS"`

---

### Task 4: Consultas de apoio ao formulário da OS

**Arquivos:**
- Criar: `backend/src/consultas/consultas.module.ts`, `consultas.controller.ts`, `consultas.service.ts`
- Modificar: `backend/src/app.module.ts`
- Teste: `backend/test/consultas.e2e-spec.ts`

**Interfaces:**
- Consome: `semear` (nos testes).
- Produz rotas só de leitura (campos em camelCase; números decimais como **string**, do jeito que o Postgres devolve):
  - `GET /api/contratos` → `[{ id, numero, fornecedor: { id, razaoSocial, ativo }, vigenciaInicio, vigenciaFim, itens: [{ id, perfil, horas, valorUnitario, horasDisponiveis }] }]`. `horasDisponiveis` = horas do item menos a soma de `itens_os.horas` de OS não canceladas (RN-15).
  - `GET /api/projetos` → `[{ id, codigo, nome, esps: [{ id, numero, cliente, valorTotal, valorComprometido, saldoDisponivel }] }]`
  - `GET /api/unidades` → `[{ id, nome, tipo, unidadeMaeId }]`
  - `GET /api/pessoas` → `[{ id, nome, email, unidadeId }]`

- [ ] **Passo 1: Testes que falham** (banco semeado): `GET /api/contratos` traz 2 contratos e o item "Desenvolvedor" com `horasDisponiveis` `"2000.000000"`; `GET /api/projetos` traz `PRJ-001` com 2 ESPs e `saldoDisponivel` `"200000.00"` na `ESP-001`; `GET /api/unidades` traz 4; `GET /api/pessoas` traz 4.
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar** com SQL via `DataSource.query` (sem entidades TypeORM nesta tarefa).
- [ ] **Passo 4: Rodar e ver passar.**
- [ ] **Passo 5: Commit** `git commit -m "Consultas de apoio ao formulário da OS"`

---

### Task 5: Criar OS

**Arquivos:**
- Criar: `backend/src/ordens-servico/ordens-servico.module.ts`, `ordens-servico.controller.ts`, `ordens-servico.service.ts`, `dto.ts`, `erro-regra.ts`
- Modificar: `backend/src/app.module.ts`, `backend/package.json` (dependência `zod`)
- Teste: `backend/test/ordens-servico-criar.e2e-spec.ts`

**Interfaces:**
- Consome: regras da Tarefa 3; consultas da Tarefa 4 (só nos testes, para achar ids).
- Produz:
  - `class ErroRegra extends UnprocessableEntityException` com construtor `(codigo: string, mensagem: string)` e corpo `{ codigo, mensagem }`.
  - `entradaOsSchema` (zod) em `dto.ts`: `{ numero: string, processoSei: string, contratoId: uuid, projetoId: uuid, espId: uuid, unidadeId: uuid, vigenciaInicio: 'AAAA-MM-DD', vigenciaFim: 'AAAA-MM-DD', itens: [{ itemContratoId: uuid, horas: number > 0 }] }`. Tipo `EntradaOs`.
  - `POST /api/ordens-servico` com `EntradaOs` → `201` e `{ id }`.
  - `OrdensServicoService.criar(entrada: EntradaOs): Promise<{ id: string }>`.
- Ordem das validações no `criar` (a primeira que falhar responde): formato do número e do SEI; número duplicado; `OS_SEM_ITENS`; `OS_ITEM_REPETIDO`; ESP no projeto; vigência; fornecedor ativo; itens do contrato; saldo de cada item; saldo da ESP.
- Dentro de uma transação: `SELECT ... FOR UPDATE` na linha da ESP e nas linhas de `itens_contrato` usadas, antes de calcular os saldos. Valor da OS = soma de `round(horas * valor_unitario, 2)` por item, calculado em SQL. Insere OS (situação `ativa`), itens (copiando `valor_unitario`, RN-14), soma o valor em `esps.valor_comprometido` e grava `esp_movimentacoes` tipo `criacao_os` com `valor`, `saldo_anterior` e `saldo_novo` (RN-17, RN-18).

- [ ] **Passo 1: Testes que falham** (banco semeado, OS base: `1/2026`, `359.00000001/2026-01`, contrato `0001`, `PRJ-001`, `ESP-001`, "Gerência de Sistemas", 2026-02-01 a 2026-12-31, itens "Analista de Sistemas" 100 h e "Desenvolvedor" 50 h):
  - `cria a OS e compromete a ESP`: 201; `ESP-001` com `valor_comprometido` `14000.00`; uma movimentação `criacao_os` com `valor` `14000.00`, `saldo_anterior` `200000.00`, `saldo_novo` `186000.00`.
  - Um teste por código de erro de criação, cada um mudando um campo da OS base: `OS_NUMERO_INVALIDO` (`1-2026`), `OS_NUMERO_DUPLICADO` (criar duas vezes), `OS_SEI_INVALIDO`, `OS_SEM_ITENS`, `OS_ITEM_REPETIDO`, `OS_ESP_FORA_DO_PROJETO` (ESP de outro projeto criada no teste), `OS_VIGENCIA_FORA_DO_CONTRATO` (fim 2028-01-01), `OS_FORNECEDOR_INATIVO` (contrato `0002`), `OS_ITEM_DE_OUTRO_CONTRATO` (item "Suporte" com contrato `0001`), `OS_ITEM_SEM_SALDO` ("Gerente de Projetos" 501 h), `OS_ESP_SEM_SALDO` (`ESP-002` com "Desenvolvedor" 700 h = R$ 56.000,00). Cada um: 422, o `codigo` esperado, e a ESP sem nenhuma movimentação.
  - `horas fracionadas`: item "Analista de Sistemas" 7,25 h gera `valor_comprometido` `725.00`.
  - `OS cancelada libera horas do item`: com uma OS de 500 h de "Gerente de Projetos" marcada `cancelada` direto no banco, uma OS nova de 500 h do mesmo item é aceita.
  - `concorrência na ESP`: duas requisições em paralelo (`Promise.all`) na `ESP-002`, cada uma com "Desenvolvedor" 400 h (R$ 32.000,00, juntas R$ 64.000,00): exatamente uma recebe 201 e a outra 422 `OS_ESP_SEM_SALDO`; `valor_comprometido` final `32000.00`.
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar.** Validação de formato pelo `@Body({ schema })` com zod (skill `nestjs-feature`); as regras de negócio lançam `ErroRegra`.
- [ ] **Passo 4: Rodar e ver passar** (os três comandos de back).
- [ ] **Passo 5: Commit** `git commit -m "Criação de OS com trava de saldo"`

---

### Task 6: Editar OS e mudar a situação

**Arquivos:**
- Modificar: `backend/src/ordens-servico/ordens-servico.controller.ts`, `ordens-servico.service.ts`, `dto.ts`
- Teste: `backend/test/ordens-servico-editar.e2e-spec.ts`

**Interfaces:**
- Consome: `ErroRegra`, `EntradaOs`, `criar` (Tarefa 5).
- Produz:
  - `PUT /api/ordens-servico/:id` com `EntradaOs` → `200` e `{ id }`. Os itens enviados substituem os atuais. Contrato, projeto e ESP podem mudar só se a OS ainda não tem alocações; com alocações, mudar qualquer um dos três responde 422 `OS_NAO_EDITAVEL`.
  - `PATCH /api/ordens-servico/:id/situacao` com `{ situacao: SituacaoOs }` → `200` e `{ id, situacao }`.
  - `OrdensServicoService.editar(id: string, entrada: EntradaOs)` e `mudarSituacao(id: string, para: SituacaoOs)`.
- Regras: só OS editável (DN-01); as mesmas validações da criação, com o saldo do item e o da ESP desconsiderando a própria OS; nenhum item abaixo das horas consumidas (DN-03; consumo vem de `horasConsumidas` com lista vazia até o apontamento existir); a ESP recebe só a diferença de valor, movimentação `edicao_os` com essa diferença (positiva ou negativa), e nenhuma movimentação quando a diferença é zero. Ao mudar para `cancelada`: tira o valor da OS do comprometido e grava `cancelamento_os` com valor negativo. Item removido leva junto as alocações dele.

- [ ] **Passo 1: Testes que falham** (partindo da OS base da Tarefa 5 já criada):
  - `reduzir item devolve a diferença`: "Desenvolvedor" de 50 h para 30 h deixa `valor_comprometido` `12400.00` e grava `edicao_os` com `valor` `-1600.00`.
  - `aumentar item consome a diferença`: "Analista de Sistemas" de 100 h para 150 h grava `edicao_os` com `valor` `5000.00`.
  - `editar sem mudar valor não grava movimentação`.
  - `cancelar libera a ESP`: `valor_comprometido` volta a `0.00` e grava `cancelamento_os` com `valor` `-14000.00`.
  - `cancelar duas vezes`: a segunda responde 422 `OS_TRANSICAO_INVALIDA` e a ESP não muda.
  - `editar OS cancelada`: 422 `OS_NAO_EDITAVEL`.
  - `suspensa volta a ativa`: 200; `concluida` para `ativa`: 422 `OS_TRANSICAO_INVALIDA`.
  - `OS inexistente`: `PUT` e `PATCH` com uuid novo respondem 404.
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar**, reaproveitando as validações da criação numa função privada comum, com a mesma transação e os mesmos travamentos.
- [ ] **Passo 4: Rodar e ver passar.**
- [ ] **Passo 5: Commit** `git commit -m "Edição e situação da OS"`

---

### Task 7: Alocar pessoas

**Arquivos:**
- Modificar: `backend/src/ordens-servico/ordens-servico.controller.ts`, `ordens-servico.service.ts`
- Teste: `backend/test/ordens-servico-alocacao.e2e-spec.ts`

**Interfaces:**
- Produz:
  - `GET /api/ordens-servico/:id/pessoas-elegiveis` → `[{ id, nome, unidadeId }]`: pessoas lotadas na unidade da OS ou em qualquer unidade abaixo dela (consulta recursiva `WITH RECURSIVE` em `unidades`), em ordem de nome.
  - `POST /api/ordens-servico/:id/itens/:itemOsId/alocacoes` com `{ pessoaId }` → `201`.
  - `DELETE /api/ordens-servico/:id/itens/:itemOsId/alocacoes/:pessoaId` → `204`.
- Regras: OS editável (DN-01); pessoa elegível (RN-19); sem repetir (RN-19); item precisa ser da OS (senão 404).

- [ ] **Passo 1: Testes que falham** (OS base na "Gerência de Sistemas"):
  - `pessoas elegíveis`: devolve as pessoas da "Gerência de Sistemas" e da "Coordenadoria de Apoio" (2), e não as das duas diretorias.
  - `aloca pessoa da unidade de baixo`: 201 para a pessoa da "Coordenadoria de Apoio".
  - `recusa pessoa de cima`: pessoa da "Diretoria de Tecnologia" recebe 422 `OS_PESSOA_FORA_DA_UNIDADE`.
  - `recusa repetida`: segunda alocação da mesma pessoa no mesmo item recebe 422 `OS_PESSOA_JA_ALOCADA`; no outro item da mesma OS é aceita.
  - `recusa em OS cancelada`: 422 `OS_NAO_EDITAVEL`.
  - `remove alocação`: 204, e a pessoa pode ser alocada de novo.
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar e ver passar.**
- [ ] **Passo 5: Commit** `git commit -m "Alocação de pessoas na OS"`

---

### Task 8: Listar e detalhar OS

**Arquivos:**
- Modificar: `backend/src/ordens-servico/ordens-servico.controller.ts`, `ordens-servico.service.ts`
- Teste: `backend/test/ordens-servico-consulta.e2e-spec.ts`

**Interfaces:**
- Produz:
  - `GET /api/ordens-servico` → `[{ id, numero, processoSei, projeto: { codigo, nome }, fornecedor: { razaoSocial }, situacao, horasTotais, horasConsumidas, saldoHoras, valorTotal }]`, mais recente primeiro.
  - `GET /api/ordens-servico/:id` → os campos da lista mais `contrato: { id, numero, vigenciaInicio, vigenciaFim }`, `esp: { id, numero, saldoDisponivel }`, `unidade: { id, nome }`, `vigenciaInicio`, `vigenciaFim`, `itens: [{ id, itemContratoId, perfil, horas, valorUnitario, valorTotal, alocados: [{ pessoaId, nome }] }]`. 404 se não existir.
- `horasConsumidas` vem `"0"` até o módulo de apontamento existir; `saldoHoras` = `horasTotais` − `horasConsumidas` (RN-20).

- [ ] **Passo 1: Testes que falham**: com a OS base criada, a lista traz 1 OS com `horasTotais` `"150.000000"`, `saldoHoras` `"150.000000"` e `valorTotal` `"14000.00"`; o detalhe traz 2 itens com seus `valorTotal` (`"10000.00"` e `"4000.00"`) e a pessoa alocada no item certo; uuid inexistente dá 404.
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar** com uma consulta por rota (sem N+1).
- [ ] **Passo 4: Rodar e ver passar.**
- [ ] **Passo 5: Commit** `git commit -m "Lista e detalhe de OS"`

---

### Task 9: Tela de lista de OS

**Arquivos:**
- Criar: `frontend/src/app/ordens-servico/ordens-servico.api.ts` (cliente HTTP de todas as rotas das Tarefas 4 a 8, com os tipos das respostas)
- Criar: `frontend/src/app/ordens-servico/lista/lista-os.ts`, `.html`, `.scss`, `.spec.ts`
- Criar: `frontend/src/app/erro-api.ts` (`mensagemDeErro(erro: unknown): string`: devolve `mensagem` do corpo 422/400, ou "Não foi possível falar com o servidor." para falha de rede)
- Modificar: `frontend/src/app/app.routes.ts`, `app.html` (menu com "Ordens de serviço"; a página de situação dos serviços vira a rota `/`)

**Interfaces:**
- Produz `OrdensServicoApi` (`@Injectable({ providedIn: 'root' })`) com `listar()`, `detalhar(id)`, `criar(entrada)`, `editar(id, entrada)`, `mudarSituacao(id, situacao)`, `pessoasElegiveis(id)`, `alocar(id, itemOsId, pessoaId)`, `desalocar(id, itemOsId, pessoaId)`, `contratos()`, `projetos()`, `unidades()`. Todos devolvem `Observable`.
- Rota `/ordens-servico`.

- [ ] **Passo 1: Testes que falham** (`HttpTestingController`): a tabela mostra uma linha por OS com número, projeto, fornecedor, situação por extenso ("Ativa", "Suspensa", "Concluída", "Cancelada") e saldo de horas no formato `150,00 h`; lista vazia mostra "Nenhuma ordem de serviço cadastrada."; erro de rede mostra a mensagem de `mensagemDeErro`; o botão "Nova OS" leva a `/ordens-servico/nova`.
- [ ] **Passo 2: Rodar e ver falhar.** Run: `npx ng test --watch=false`
- [ ] **Passo 3: Implementar** seguindo a skill `impeccable` (modo Operate: tabela clara, `<table>` real com `<th scope="col">`, situação com texto e não só cor).
- [ ] **Passo 4: Rodar e ver passar**, mais `npx ng build`.
- [ ] **Passo 5: Commit** `git commit -m "Tela de lista de OS"`

---

### Task 10: Formulário de OS (criar e editar)

**Arquivos:**
- Criar: `frontend/src/app/ordens-servico/formulario/formulario-os.ts`, `.html`, `.scss`, `.spec.ts`
- Modificar: `frontend/src/app/app.routes.ts` (rotas `/ordens-servico/nova` e `/ordens-servico/:id/editar`)

**Interfaces:**
- Consome: `OrdensServicoApi`, `mensagemDeErro`.
- Formulário reativo com: número, processo SEI, contrato, projeto, ESP (só as do projeto escolhido), unidade, vigência, e a lista de itens (escolher item do contrato escolhido, horas). Mostra, ao lado de cada item, as horas disponíveis no contrato, e no rodapé o valor total da OS e o saldo da ESP escolhida. Ao salvar, volta ao detalhe da OS.

- [ ] **Passo 1: Testes que falham:**
  - Trocar o projeto troca as ESPs oferecidas.
  - Trocar o contrato limpa os itens e oferece os itens dele.
  - Valor total exibido: 100 h a R$ 100,00 mais 50 h a R$ 80,00 mostra `R$ 14.000,00`.
  - Número `1-2026` mostra "Use o formato número/ano, por exemplo 12/2026." sem chamar a API.
  - Resposta 422 `OS_ESP_SEM_SALDO` mostra a `mensagem` do servidor acima do botão salvar e não sai da tela.
  - Na edição, o formulário vem preenchido com o detalhe da OS.
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar** (cálculo de valor exibido em centavos inteiros, só para mostrar; quem decide é o servidor).
- [ ] **Passo 4: Rodar e ver passar**, mais `npx ng build`.
- [ ] **Passo 5: Commit** `git commit -m "Formulário de OS"`

---

### Task 11: Detalhe da OS com situação e alocação

**Arquivos:**
- Criar: `frontend/src/app/ordens-servico/detalhe/detalhe-os.ts`, `.html`, `.scss`, `.spec.ts`
- Modificar: `frontend/src/app/app.routes.ts` (rota `/ordens-servico/:id`)

**Interfaces:**
- Consome: `OrdensServicoApi`, `mensagemDeErro`.
- Mostra cabeçalho (número, SEI, projeto, contrato, ESP, unidade, vigência, situação), quadro de horas (totais, consumidas, saldo), itens com as pessoas alocadas, botões de situação só para as transições permitidas (DN-01) e, em cada item, "Alocar pessoa" com a lista de pessoas elegíveis.

- [ ] **Passo 1: Testes que falham:**
  - OS `ativa` mostra os botões "Suspender", "Concluir" e "Cancelar"; OS `cancelada` não mostra botões de situação, nem "Editar", nem "Alocar pessoa".
  - "Cancelar" pede confirmação ("Cancelar a OS 1/2026? O valor volta para a ESP.") e só chama o `PATCH` se confirmada.
  - Alocar uma pessoa chama o `POST` e a pessoa aparece no item; erro 422 mostra a mensagem do servidor.
  - Remover uma pessoa chama o `DELETE`.
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar e ver passar**, mais `npx ng build`.
- [ ] **Passo 5: Commit** `git commit -m "Detalhe da OS com situação e alocação"`

---

### Fechamento

- [ ] Subir banco, `npm run seed`, API e front pela prévia. Percorrer: criar a OS base pela tela, editar reduzindo um item, alocar uma pessoa, suspender, reativar, cancelar. Conferir na lista o saldo e a situação a cada passo.
- [ ] Marcar como "Implementada" em `docs/REGRAS_DE_NEGOCIO.md` as regras RN-09 a RN-20 cobertas por teste. RN-01 a RN-08 continuam "Pendente" até as telas de cadastro (exceto o que o banco já garante: CNPJ, número de contrato, de ESP e código de projeto únicos).
- [ ] Atualizar o README: rotas da API e como usar a tela de OS.
- [ ] Linha nova em `docs/USO_DO_AGENTE.md` com o que foi pedido, como foi executado e o que deu certo ou não.
- [ ] Revisão da branch inteira (skill `requesting-code-review`), commit e push da branch. A PR fica para o Fabio decidir.
