# Apontamento e aprovação: plano de implementação

> **Histórico:** plano já executado. Os perfis simulados, as horas digitadas e a edição pelo ATE foram substituídos no mesmo dia. O comportamento atual está em [Regras de negócio](../REGRAS_DE_NEGOCIO.md).

> **Para agentes que executam:** use a skill `subagent-driven-development` ou `executing-plans` para seguir este plano tarefa por tarefa. Os passos usam caixas (`- [ ]`) para acompanhar o progresso.

**Objetivo:** a pessoa alocada lança as horas do dia num item de OS, o gestor da unidade aprova ou recusa, e a OS passa a mostrar o consumo real. Quem age é escolhido num seletor "Agindo como", sem login.

**Arquitetura:**
- Uma migration cria a tabela `apontamentos` (horas em minutos inteiros), o papel da pessoa e uma view com o consumo de cada item de OS.
- Um guard global lê a pessoa do cabeçalho `X-Pessoa-Id` e confere o papel nas rotas que o declaram.
- Dois serviços novos, lançamento e aprovação, gravam em transação, travando a OS antes de conferir saldo, limite do dia e situação.
- O serviço da OS passa a ler o consumo da view e ganha as travas das DN-16, DN-17 e RN-30.
- No front, um serviço guarda a pessoa escolhida e um interceptor manda o cabeçalho. Há duas telas novas: "Apontamentos" e "Aprovação".

**Stack:** NestJS 12 (ESM, Vitest), TypeORM com SQL, PostgreSQL 16, zod, Angular 22 (standalone, signals, Vitest).

**Design:** `docs/especificacoes/2026-12-22-apontamento-e-aprovacao-design.md`. As regras estão numeradas em `docs/REGRAS_DE_NEGOCIO.md` (RN-23 a RN-31, DN-09 a DN-18), e o plano cita esses IDs.

**Fora deste plano:** fechamento de período e faturamento, que terão design e plano próprios.

## Restrições globais

- **Branch:** `feature/apontamento`, criada a partir de `docs/plano-da-semana`, ou da `main` se o PR dessa branch já tiver entrado. Nada vai para a `main` sem PR aprovado pelo Fabio.
- **Sem cópia:** nenhum código do `volund-ia/riple` é copiado. Todo dado de exemplo é inventado.
- **Horas:**
  - O lançamento guarda `minutos` inteiros. A API recebe e devolve o lançamento em `minutos`.
  - Horas de OS e de item (totais, consumidas, saldo) seguem em texto decimal `numeric(15,6)`, como hoje.
  - Somas de minutos e horas são feitas em SQL.
- **Limites:**
  - Um lançamento tem de 1 a 1200 minutos.
  - A soma do dia por pessoa vai até 1200 minutos (DN-11). Lançamentos recusados não contam na soma.
  - A atividade tem de 1 a 1000 caracteres depois do `trim`. O motivo da recusa tem de 1 a 500.
- **Situações do lançamento:** `pendente`, `aprovado`, `recusado`. O consumo e o limite do dia contam `pendente` e `aprovado`.
- **Hoje:** a data de hoje no servidor é sempre `(now() AT TIME ZONE 'America/Sao_Paulo')::date`, calculada no banco.
- **Perfis simulados:**
  - Cabeçalho `X-Pessoa-Id`. Papéis: `gestor` e `alocada`.
  - As rotas da OS, de consultas e de saúde continuam sem exigir cabeçalho (DN-15).
- **Ordem das travas** em qualquer transação nova: linhas de `ordens_servico` (em ordem de id), depois a linha de `pessoas`, depois as linhas de `apontamentos`.
  - O design fala em travar a linha do item. O plano trava a OS inteira porque a edição da OS já faz isso (`travarOs`). Assim, lançar e reduzir as horas de um item não se cruzam.
  - A trava da pessoa serializa a soma do dia.
- **Erros:** o mesmo formato `{ codigo, mensagem }` da OS. Regra de negócio responde 422, entrada malformada 400 `ENTRADA_INVALIDA`, id inexistente na rota 404, id inexistente no corpo 422. Os de perfil respondem 401 e 403 (tabela abaixo).
- **Interface:**
  - Textos em português do Brasil.
  - Identidade C2 (`frontend/DESIGN.md`): só tokens de `_tokens.scss`, situação com ponto, números em Archivo estreito.
  - Menu com os rótulos "Ordens de serviço", "Apontamentos", "Aprovação" e "Situação dos serviços".
- **Verificação ao fim de cada tarefa:**
  - Back, em `backend/`: `npm test`, `npm run test:e2e`, `npm run lint`.
  - Front, em `frontend/`: `npx ng test --watch=false` e `npx ng build --output-path=/tmp/build-apontamento`.

## Códigos de erro

| Código | Status | Regra |
| --- | --- | --- |
| `PERFIL_NAO_INFORMADO` | 401 | Guard |
| `PERFIL_INEXISTENTE` | 401 | Guard |
| `PERFIL_SEM_PERMISSAO` | 403 | Guard |
| `AP_ITEM_INEXISTENTE` | 422 | Corpo |
| `AP_SEM_ALOCACAO` | 422 | RN-19 |
| `AP_OS_NAO_ATIVA` | 422 | RN-23, DN-18 |
| `AP_DATA_FUTURA` | 422 | RN-24 |
| `AP_DATA_FORA_DA_VIGENCIA` | 422 | RN-24 |
| `AP_LIMITE_DO_DIA` | 422 | RN-26, DN-11 |
| `AP_SEM_SALDO` | 422 | RN-27, DN-14 |
| `AP_NAO_EDITAVEL` | 422 | DN-12 |
| `AP_NAO_EXCLUIVEL` | 422 | DN-12 |
| `AP_LANCAMENTO_INEXISTENTE` | 422 | Corpo |
| `AP_FORA_DA_UNIDADE` | 422 | RN-28 |
| `AP_NAO_PENDENTE` | 422 | RN-29 |
| `AP_MOTIVO_OBRIGATORIO` | 422 | DN-13 |
| `OS_COM_APONTAMENTOS_PENDENTES` | 422 | DN-16 |
| `OS_COM_APONTAMENTOS` | 422 | DN-16 |
| `OS_ITEM_COM_APONTAMENTOS` | 422 | DN-17 |
| `OS_VIGENCIA_DEIXA_APONTAMENTOS` | 422 | DN-17 |
| `OS_PESSOA_COM_APONTAMENTOS` | 422 | RN-30 |

Mensagens que o plano fixa, para a tela mostrar como vieram (as demais ficam com quem implementa, no mesmo tom):
- **`PERFIL_NAO_INFORMADO`:** "Escolha com quem agir no seletor "Agindo como"."
- **`PERFIL_INEXISTENTE`:** "A pessoa escolhida não existe mais. Escolha outra no seletor "Agindo como"."
- **`AP_SEM_SALDO`:** "O lançamento passa do saldo do item. Cabem H:MM h neste item."
- **`AP_LIMITE_DO_DIA`:** "Com este lançamento, o dia dd/mm/aaaa passa de 20:00 h. Já lançadas no dia: H:MM h."
- **`AP_DATA_FORA_DA_VIGENCIA`:** "A data fica fora da vigência da OS (dd/mm/aaaa a dd/mm/aaaa)."
- **`OS_COM_APONTAMENTOS_PENDENTES`:** "Há lançamentos pendentes nesta OS: aprove ou recuse antes de concluir."
- **`OS_COM_APONTAMENTOS`:** "A OS tem horas lançadas pendentes ou aprovadas e não pode ser cancelada."

## Foco de revisão

Situações que o design não cita e que mais podem incomodar quem usa. Cada uma tem teste na tarefa dona do código.

1. **Horas digitadas fora do formato** ("8:60", "25:00", "7h30", vazio): o campo mostra o erro e nenhuma requisição sai (Tarefa 9).
2. **Trocar a pessoa no seletor com uma tela aberta:** a tela recarrega com os dados da nova pessoa, e as requisições levam o cabeçalho novo (Tarefas 8 e 9).
3. **Data de hoje no fuso de São Paulo:** o lançamento com a data de hoje de São Paulo é aceito e o de amanhã é recusado, mesmo quando a data em UTC já virou (Tarefa 3).
4. **Aprovar em lote quando um dos lançamentos já foi recusado em outra aba:** 422, nada é aprovado, e a tela mostra a mensagem e recarrega a fila (Tarefas 5 e 10).
5. **Pessoa guardada no navegador que não existe mais** (o seed recria os ids): o seletor volta para a gestora padrão, sem erro na tela (Tarefa 8).

---

### Task 1: Banco do apontamento e papéis das pessoas

**Arquivos:**
- Criar: `backend/src/database/migrations/1766430000000-apontamentos.ts` (classe `Apontamentos1766430000000`), `backend/test/helpers/apontamentos.ts`
- Modificar: `backend/src/database/migrations/index.ts`, `backend/src/database/seed.ts` (papéis e lista de tabelas), `backend/test/helpers/banco.ts` (`apontamentos` primeiro na lista de tabelas)
- Teste: `backend/test/migration.e2e-spec.ts`, `backend/test/seed.e2e-spec.ts`

**Interfaces:**
- Produz:
  - Coluna `pessoas.papel text NOT NULL DEFAULT 'alocada' CHECK (papel IN ('gestor','alocada'))`.
  - Tabela `apontamentos`:
    - `id uuid` (chave), `criado_em timestamptz`;
    - `pessoa_id → pessoas`, `item_os_id → itens_os`, sem `ON DELETE CASCADE`;
    - `data date`;
    - `minutos integer CHECK (minutos BETWEEN 1 AND 1200)`;
    - `atividade text CHECK (length(btrim(atividade)) BETWEEN 1 AND 1000)`;
    - `situacao text DEFAULT 'pendente' CHECK (situacao IN ('pendente','aprovado','recusado'))`;
    - `motivo_recusa text NULL`, `decidido_por uuid NULL → pessoas`, `decidido_em timestamptz NULL`.
    - Restrições: `CHECK ((situacao = 'recusado') = (motivo_recusa IS NOT NULL))` e `CHECK ((situacao = 'pendente') = (decidido_por IS NULL AND decidido_em IS NULL))`.
    - Índices em `(item_os_id)` e `(pessoa_id, data)`.
  - View `consumo_itens_os (item_os_id uuid, minutos bigint)`: um registro por item de OS, com a soma dos minutos `pendente` e `aprovado` (0 quando não há).
  - Ajudante de teste: `inserirApontamento(ds: DataSource, a: { pessoaId: string; itemOsId: string; data: string; minutos: number; situacao?: 'pendente' | 'aprovado' | 'recusado'; decididoPor?: string; motivo?: string; atividade?: string }): Promise<string>`. Grava direto no banco, sem regra, e devolve o id.

- [ ] **Passo 1: Testes que falham**
  - Migration:
    - `aceita um apontamento válido`.
    - `recusa minutos 0 e 1201`.
    - `recusa recusado sem motivo`.
    - `recusa aprovado sem decidido_por`.
    - `a view soma pendente e aprovado e ignora recusado`: 60 pendente, 30 aprovado e 120 recusado no mesmo item dão `90`; outro item sem lançamento dá `0`.
    - `papel aceita só gestor e alocada`.
  - Seed: `papéis das pessoas`. Ana Souza e Diego Alves são `gestor`; Bruno Lima e Carla Dias são `alocada` (DN-09).
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar** a migration com `up` e `down`, e os papéis no `INSERT` de pessoas do seed.
- [ ] **Passo 4: Rodar e ver passar** (comandos de back).
- [ ] **Passo 5: Commit** `git commit -m "Banco do apontamento e papéis das pessoas"`

---

### Task 2: Perfis simulados na API

**Arquivos:**
- Criar em `backend/src/perfis/`:
  - `perfis.module.ts`, que registra o guard como `APP_GUARD`;
  - `pessoas.controller.ts`;
  - `perfil.guard.ts`;
  - `agindo.ts`, com tipos e decoradores.
- Modificar: `backend/src/app.module.ts`
- Teste: `backend/test/perfis.e2e-spec.ts`

**Interfaces:**
- Produz:
  - `type Papel = 'gestor' | 'alocada'`.
  - `interface PessoaAgindo { id: string; nome: string; papel: Papel; unidadeId: string }`.
  - `const CABECALHO_PESSOA = 'x-pessoa-id'`.
  - Decorador `Papeis(...papeis: Papel[])`, de classe ou método. Rota sem ele não passa pelo guard.
  - Decorador de parâmetro `Agindo()`, que devolve a `PessoaAgindo` que o guard pôs na requisição.
  - `PerfilGuard`. Numa rota com `@Papeis`:
    - cabeçalho ausente ou fora do formato UUID: 401 `PERFIL_NAO_INFORMADO`;
    - UUID sem pessoa: 401 `PERFIL_INEXISTENTE`;
    - papel fora da lista: 403 `PERFIL_SEM_PERMISSAO`.
  - `GET /api/pessoas` → `{ id, nome, papel, unidade: { id, nome } }[]`, em ordem de nome, sem exigir cabeçalho.

- [ ] **Passo 1: Testes que falham.** O spec monta o `AppModule` mais um controller de teste `GET /api/teste-perfil` com `@Papeis('gestor')`, que devolve `@Agindo()`.
  - `lista as quatro pessoas com papel e unidade`.
  - Na rota de teste:
    - `sem cabeçalho responde 401 PERFIL_NAO_INFORMADO`;
    - `cabeçalho "abc" responde 401 PERFIL_NAO_INFORMADO`;
    - `UUID sem pessoa responde 401 PERFIL_INEXISTENTE`;
    - `Carla (alocada) responde 403 PERFIL_SEM_PERMISSAO`;
    - `Ana (gestora) responde 200 com o próprio id, papel e unidade`.
  - `GET /api/ordens-servico sem cabeçalho continua 200` (DN-15).
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar.**
  - O guard usa o `Reflector` para ler os papéis e o `DataSource` para buscar a pessoa. A skill `nestjs-auth` serve de referência de guard global.
  - Os erros saem como `new UnauthorizedException({ codigo, mensagem })` e `new ForbiddenException({ codigo, mensagem })`. O `FiltroDeErros` já repassa qualquer corpo nesse formato, mantendo o status.
- [ ] **Passo 4: Rodar e ver passar.**
- [ ] **Passo 5: Commit** `git commit -m "Perfis simulados: pessoa agindo pelo cabeçalho e papéis"`

---

### Task 3: Lançar horas e consultar o mês

**Arquivos:**
- Criar em `backend/src/apontamentos/`: `apontamentos.module.ts`, `apontamentos.controller.ts`, `apontamentos.service.ts`, `dto.ts`, `regras.ts` e `regras.spec.ts`.
- Modificar: `backend/src/app.module.ts`
- Teste: `backend/test/apontamentos-lancar.e2e-spec.ts`

**Interfaces:**
- Consome: `Papeis`, `Agindo` e `PessoaAgindo` (Tarefa 2); a view `consumo_itens_os` e `inserirApontamento` (Tarefa 1).
- Produz:
  - Em `dto.ts`:
    - `entradaApontamentoSchema = { itemOsId: uuid, data: 'AAAA-MM-DD', minutos: inteiro 1..1200, atividade: string com trim, 1..1000 }`, tipo `EntradaApontamento`;
    - `mesSchema`, a query `mes` no formato `^\d{4}-(0[1-9]|1[0-2])$`.
  - Em `regras.ts`:
    - `LIMITE_MINUTOS_DIA = 1200`;
    - `formatarMinutos(minutos: number): string`, que dá `'0:45'`, `'7:30'`, `'96:00'`;
    - `formatarDataBr(data: string): string`, que dá `'dd/mm/aaaa'`.
  - Rotas do controller `apontamentos`, com `@Papeis('alocada')` na classe:
    - `GET /api/apontamentos/itens` → `ItemDisponivel[]`;
    - `GET /api/apontamentos?mes=AAAA-MM` → `LancamentosDoMes`;
    - `POST /api/apontamentos` → 201 `{ id }`.
  - Tipos de resposta:
    - `ItemDisponivel { itemOsId, os: { id, numero }, perfil, vigenciaInicio, vigenciaFim, horas: string, horasConsumidas: string, saldoHoras: string, saldoMinutos: number }`. Só itens onde a pessoa está alocada, em OS `ativa`, em ordem de número da OS e perfil. `saldoMinutos = floor(horas * 60) - consumo`.
    - `Lancamento { id, data, minutos, atividade, situacao, motivoRecusa: string | null, itemOsId, os: { id, numero, situacao }, perfil }`.
    - `LancamentosDoMes { mes, totais: { minutos, aprovados, pendentes, recusados }, lancamentos: Lancamento[] }`. `totais.minutos` soma pendentes e aprovados. Só lançamentos da pessoa no mês, em ordem de `data` decrescente e depois `criado_em` decrescente.
  - Métodos do `ApontamentosService`:
    - `itensDisponiveis(p: PessoaAgindo): Promise<ItemDisponivel[]>`;
    - `doMes(p: PessoaAgindo, mes: string): Promise<LancamentosDoMes>`;
    - `lancar(p: PessoaAgindo, e: EntradaApontamento): Promise<{ id: string }>`.
- Ordem das conferências no `lancar`, numa transação. A primeira que falhar responde.
  1. Trava a OS do item (`FOR UPDATE`). Sem item: `AP_ITEM_INEXISTENTE`.
  2. Trava a pessoa.
  3. Alocação: `AP_SEM_ALOCACAO`.
  4. OS ativa: `AP_OS_NAO_ATIVA`.
  5. Data maior que hoje: `AP_DATA_FUTURA`.
  6. Data fora da vigência da OS: `AP_DATA_FORA_DA_VIGENCIA`.
  7. Soma do dia mais o novo acima de 1200: `AP_LIMITE_DO_DIA`.
  8. Minutos acima de `saldoMinutos`: `AP_SEM_SALDO`.

- [ ] **Passo 1: Testes que falham.**
  - **Base:** `semear`; OS `1/2026` criada pela API como no spec de alocação (vigência 2026-02-01 a 2026-12-31, "Analista de Sistemas" 100 h, "Desenvolvedor" 7,25 h); Carla alocada nos dois itens. Cabeçalho com o id da Carla, salvo onde o teste diz outro.
  - Unitários, em `regras.spec.ts`: `formatarMinutos` (0:45, 7:30, 96:00, 20:00) e `formatarDataBr`.
  - Lançamento e consulta:
    - `lança 450 minutos`: 201. O mês `2026-12` traz o lançamento `pendente` com `totais.minutos` 450. O item "Analista de Sistemas" em `/itens` traz `horasConsumidas` `7.500000`, `saldoHoras` `92.500000` e `saldoMinutos` 5550.
    - `dois lançamentos no mesmo dia são aceitos` (RN-25).
    - `o mês traz só os da própria pessoa e só do mês pedido`.
    - `/itens não traz item de OS suspensa nem item sem alocação`.
  - Perfil e entrada malformada:
    - `Ana (gestora) recebe 403`.
    - `sem cabeçalho recebe 401`.
    - `400 para minutos 0, 1201 e 7.5, atividade "   ", data "2026-13-01" e mes "2026-1"`.
  - Um teste por código, cada um com a OS e o banco sem mudança:
    - `AP_ITEM_INEXISTENTE`: UUID aleatório.
    - `AP_SEM_ALOCACAO`: Bruno, alocado em nada.
    - `AP_OS_NAO_ATIVA`: OS suspensa pela API.
    - `AP_DATA_FUTURA`: amanhã em São Paulo, obtido com `SELECT ((now() AT TIME ZONE 'America/Sao_Paulo')::date + 1)::text`, numa OS cuja vigência cobre amanhã (ver o teste de hoje abaixo).
    - `AP_DATA_FORA_DA_VIGENCIA`: 2026-01-31. A mensagem cita "01/02/2026 a 31/12/2026".
    - `AP_LIMITE_DO_DIA`: 720 minutos aceitos, depois 540 no mesmo dia recusados, com "Já lançadas no dia: 12:00 h". Depois de o primeiro ficar recusado direto no banco (`situacao`, `motivo_recusa`, `decidido_por` e `decidido_em` juntos, por causa das restrições), os 540 passam.
    - `AP_SEM_SALDO`: no "Desenvolvedor", 420 minutos aceitos e 30 recusados, com "Cabem 0:15 h neste item".
  - `hoje em São Paulo é aceito`: a data vem do mesmo SQL, sem o `+ 1`.
    - A OS desse teste e a do de amanhã têm vigência de hoje − 30 a hoje + 30 dias, calculada pelo banco.
    - Antes de criar a OS, o teste leva a vigência dos contratos para 2099-12-31 direto no banco.
    - Assim os dois testes não vencem com o calendário. A OS da base vence em 31/12/2026.
  - `concorrência no saldo`: item com 600 minutos de saldo (OS nova com 10 h). Duas requisições de 360 minutos em dias diferentes, em `Promise.all`: uma recebe 201, a outra 422 `AP_SEM_SALDO`, e o consumo final é `6.000000`.
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar.** A validação de forma fica no `@Body({ schema })` e no `@Query('mes', { schema })`; as regras lançam `ErroRegra` (o de `ordens-servico/erro-regra.ts`).
- [ ] **Passo 4: Rodar e ver passar.**
- [ ] **Passo 5: Commit** `git commit -m "Lançamento de horas com trava de saldo e limite do dia"`

---

### Task 4: Editar e excluir lançamento

**Arquivos:**
- Modificar: `backend/src/apontamentos/apontamentos.controller.ts`, `apontamentos.service.ts`
- Teste: `backend/test/apontamentos-editar.e2e-spec.ts`

**Interfaces:**
- Consome: o que a Tarefa 3 produz.
- Produz:
  - Rotas:
    - `PUT /api/apontamentos/:id` com `EntradaApontamento` → 200 `{ id }`;
    - `DELETE /api/apontamentos/:id` → 204.
  - Métodos:
    - `ApontamentosService.editar(p: PessoaAgindo, id: string, e: EntradaApontamento): Promise<{ id: string }>`;
    - `ApontamentosService.excluir(p: PessoaAgindo, id: string): Promise<void>`.
- Regras:
  - Lançamento que não existe ou é de outra pessoa: 404.
  - **Editar** (DN-12, DN-18):
    - só o `pendente`; aprovado ou recusado: `AP_NAO_EDITAVEL`;
    - a OS atual e a do item novo precisam estar ativas;
    - as conferências do `lancar` valem de novo, sem contar o próprio lançamento no saldo nem na soma do dia;
    - trava as duas OS em ordem de id.
  - **Excluir:**
    - `aprovado` responde `AP_NAO_EXCLUIVEL`;
    - `pendente` só com a OS ativa (`AP_OS_NAO_ATIVA`);
    - `recusado` sai em qualquer situação da OS.

- [ ] **Passo 1: Testes que falham.** Mesma base da Tarefa 3.
  - `edita horas e atividade do pendente`.
  - `editar sem mudar as horas num item que está cheio é aceito`: o próprio lançamento não conta no saldo.
  - `mover para o outro item em que a pessoa está alocada`.
  - `editar aprovado ou recusado responde AP_NAO_EDITAVEL`.
  - `editar lançamento de outra pessoa responde 404`.
  - `editar com a OS suspensa responde AP_OS_NAO_ATIVA`.
  - `exclui pendente e o consumo cai`.
  - `exclui recusado com a OS suspensa`.
  - `excluir aprovado responde AP_NAO_EXCLUIVEL`.
  - `excluir pendente com a OS suspensa responde AP_OS_NAO_ATIVA`.
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar e ver passar.**
- [ ] **Passo 5: Commit** `git commit -m "Edição e exclusão de lançamento"`

---

### Task 5: Aprovação pelo gestor

**Arquivos:**
- Criar: `backend/src/apontamentos/aprovacao.controller.ts`, `aprovacao.service.ts`
- Modificar: `backend/src/apontamentos/apontamentos.module.ts`, `dto.ts`
- Teste: `backend/test/apontamentos-aprovacao.e2e-spec.ts`

**Interfaces:**
- Consome: `Papeis` e `Agindo` (Tarefa 2), `inserirApontamento` (Tarefa 1).
- Produz:
  - Schemas: `aprovarSchema = { ids: uuid[] com 1 a 200 itens }`, `recusarSchema = { motivo: string até 500 }`.
  - Rotas do controller `aprovacao`, com `@Papeis('gestor')`:
    - `GET /api/aprovacao/pendentes` → `Pendente[]`;
    - `POST /api/aprovacao/aprovar` → 200 `{ aprovados: number }`;
    - `POST /api/aprovacao/:id/recusar` → 200 `{ id }`.
  - `Pendente { id, data, minutos, atividade, pessoa: { id, nome }, os: { id, numero }, perfil }`. Só de OS cuja unidade é a do gestor ou uma abaixo dela (RN-28), em ordem de data, nome da pessoa e `criado_em`.
  - Métodos do `AprovacaoService`:
    - `pendentes(g: PessoaAgindo): Promise<Pendente[]>`;
    - `aprovar(g: PessoaAgindo, ids: string[]): Promise<{ aprovados: number }>`;
    - `recusar(g: PessoaAgindo, id: string, motivo: string): Promise<{ id: string }>`.
- Regras:
  - **Aprovar** é tudo ou nada, com os ids repetidos tirados antes:
    - trava os lançamentos em ordem de id;
    - id que não existe: `AP_LANCAMENTO_INEXISTENTE`;
    - OS fora da árvore: `AP_FORA_DA_UNIDADE`;
    - lançamento que não está pendente: `AP_NAO_PENDENTE`.
  - **Recusar:**
    - id da rota que não existe: 404;
    - motivo vazio depois do `trim`: `AP_MOTIVO_OBRIGATORIO`;
    - valem também `AP_FORA_DA_UNIDADE` e `AP_NAO_PENDENTE`.
  - As duas gravam `decidido_por` e `decidido_em = now()`.
  - Valem em qualquer situação da OS (DN-18).

- [ ] **Passo 1: Testes que falham.**
  - **Base:** `semear`; OS da gerência com Carla e Bruno alocados; três pendentes inseridos com `inserirApontamento`.
  - Fila:
    - `Ana vê os três pendentes em ordem de data`.
    - `Diego vê lista vazia`.
    - `Carla recebe 403`.
  - Aprovar:
    - `aprova dois de uma vez`: `{ aprovados: 2 }`, situação `aprovado` e `decidido_por` com o id da Ana.
    - `lote com um já recusado responde AP_NAO_PENDENTE e nenhum muda`.
    - `lote com id inexistente responde AP_LANCAMENTO_INEXISTENTE`.
    - `Diego aprovando lançamento da gerência responde AP_FORA_DA_UNIDADE`.
    - `aprova lançamento de OS suspensa` (DN-18).
  - Recusar:
    - `recusa com motivo`: o motivo fica gravado e o consumo do item cai.
    - `motivo "  " responde AP_MOTIVO_OBRIGATORIO`.
    - `recusar duas vezes responde AP_NAO_PENDENTE`.
    - `motivo com 501 caracteres responde 400`.
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar.** A árvore de unidades usa CTE recursiva, como a de `elegiveis` no serviço da OS, mas a partir da unidade do gestor.
- [ ] **Passo 4: Rodar e ver passar.**
- [ ] **Passo 5: Commit** `git commit -m "Aprovação e recusa de lançamentos pelo gestor"`

---

### Task 6: A OS passa a consumir

**Arquivos:**
- Modificar:
  - `backend/src/ordens-servico/ordens-servico.service.ts`;
  - `backend/src/ordens-servico/regras.ts` e `regras.spec.ts`: tirar `horasConsumidas`, que deixa de ser usada.
- Teste: `backend/test/ordens-servico-consulta.e2e-spec.ts`, `ordens-servico-editar.e2e-spec.ts`, `ordens-servico-alocacao.e2e-spec.ts`

**Interfaces:**
- Consome: a view `consumo_itens_os` e `inserirApontamento` (Tarefa 1).
- Produz, sem mudar a forma das respostas:
  - Em `listar()` e `detalhar()`, `horasConsumidas` da OS e de cada item passa a ser `minutos / 60.0` da view, em `numeric(15,6)`; `saldoHoras` passa a ser o total menos as consumidas.
  - **DN-03 por item:** o item editado não fica abaixo do consumo dele: `OS_ITEM_ABAIXO_DO_CONSUMO`, código que já existe.
  - **DN-17:**
    - item que sai da OS com qualquer lançamento, inclusive recusado: `OS_ITEM_COM_APONTAMENTOS`;
    - nova vigência que deixa de fora algum lançamento da OS: `OS_VIGENCIA_DEIXA_APONTAMENTOS`.
  - **DN-16:**
    - concluir com pendente: `OS_COM_APONTAMENTOS_PENDENTES`;
    - cancelar com pendente ou aprovado: `OS_COM_APONTAMENTOS`.
  - **RN-30:** desalocar quem tem lançamento no item, em qualquer situação: `OS_PESSOA_COM_APONTAMENTOS`.

- [ ] **Passo 1: Testes que falham.**
  - Consulta:
    - `lista e detalhe somam pendente e aprovado e ignoram recusado`: 450 pendente, 60 aprovado e 480 recusado dão `horasConsumidas` `8.500000` na OS e no item.
    - `OS sem lançamento continua com 0.000000`.
  - Edição:
    - `reduzir item abaixo do consumo responde OS_ITEM_ABAIXO_DO_CONSUMO`.
    - `tirar item que só tem recusado responde OS_ITEM_COM_APONTAMENTOS`.
    - `vigência que deixa lançamento de fora responde OS_VIGENCIA_DEIXA_APONTAMENTOS`.
  - Situação:
    - `concluir com pendente responde OS_COM_APONTAMENTOS_PENDENTES; depois de aprovar, conclui`.
    - `cancelar com aprovado responde OS_COM_APONTAMENTOS e a ESP não muda`.
    - `cancelar com só recusados é aceito`.
  - Alocação:
    - `desalocar com lançamento responde OS_PESSOA_COM_APONTAMENTOS`.
    - `desalocar sem lançamento continua 204`.
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar.** Tirar os comentários que dizem que não há apontamento.
- [ ] **Passo 4: Rodar e ver passar.** Os testes que já existem da OS continuam passando.
- [ ] **Passo 5: Commit** `git commit -m "OS com consumo real e travas com lançamentos (DN-16, DN-17, RN-30)"`

---

### Task 7: Lançamentos de exemplo e rotas no README

**Arquivos:**
- Modificar: `backend/src/database/seed.ts` (`semearApontamentos`, chamada em `semearComOrdens` depois das OS), `README.md` (tabela de rotas da API, papéis no texto do seed)
- Teste: `backend/test/seed.e2e-spec.ts`

**Interfaces:**
- Consome: `ApontamentosService.lancar` e `AprovacaoService.aprovar`/`recusar` (Tarefas 3 e 5), com a `PessoaAgindo` montada a partir do banco.
- Dados fixos. As atividades são frases inventadas e curtas, como "Ajuste no relatório de horas" ou "Correção de validação no formulário".
  - **Carla, OS 2/2026, "Analista de Sistemas":**
    - 480 minutos em cada dia útil de 2026-11-30 a 2026-12-15, que são 12 dias;
    - os 10 primeiros aprovados pela Ana, os 2 últimos pendentes;
    - mais 240 minutos em 2026-12-16, recusados pela Ana com o motivo "Falta detalhar a atividade.".
    - Resultado: 96:00 h de 127,25 h na OS, 75%, em atenção (RN-22).
  - **Bruno, OS 3/2026, "Desenvolvedor":** 480 minutos aprovados em 2026-12-14, 480 pendentes em 2026-12-15 e 390 pendentes em 2026-12-16.
  - **Bruno, OS 6/2026, "Desenvolvedor":** 420 minutos pendentes em 2026-12-17.

- [ ] **Passo 1: Testes que falham.**
  - `situações dos lançamentos`: Carla com 10 aprovados, 2 pendentes e 1 recusado; Bruno com 1 aprovado e 3 pendentes.
  - `a OS 2/2026 fica com 96.000000 consumidas`.
  - `Ana vê 5 pendentes e Diego nenhum`.
  - `o seed roda duas vezes seguidas sem erro`.
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar.**
  - Seed.
  - No README:
    - as rotas `/api/pessoas`, `/api/apontamentos` e `/api/aprovacao`, com uma linha sobre o cabeçalho `X-Pessoa-Id`;
    - a frase: "É uma simulação de perfil, não é segurança".
- [ ] **Passo 4: Rodar e ver passar.**
- [ ] **Passo 5: Commit** `git commit -m "Lançamentos de exemplo nas três situações"`

---

### Task 8: Perfil no front: seletor, cabeçalho e menu por papel

**Arquivos:**
- Criar em `frontend/src/app/perfis/`, cada um com o seu `.spec.ts`:
  - `perfil-atual.ts`;
  - `cabecalho-pessoa.interceptor.ts`;
  - `exige-papel.guard.ts`.
- Modificar: `frontend/src/app/app.config.ts` (`withInterceptors([cabecalhoPessoa])`), `app.ts`, `app.html`, `app.spec.ts`, `frontend/src/styles/_casco.scss`

**Interfaces:**
- Consome: `GET /api/pessoas` (Tarefa 2).
- Produz:
  - `type Papel = 'gestor' | 'alocada'`.
  - `interface PessoaPerfil { id: string; nome: string; papel: Papel; unidade: { id: string; nome: string } }`.
  - `PerfilAtual`, `providedIn: 'root'`:
    - `pessoas: Signal<readonly PessoaPerfil[]>`, `atual: Signal<PessoaPerfil | null>`, `erro: Signal<boolean>`;
    - `garantirCarregado(): Promise<void>`: busca a lista uma vez só, compartilhada entre quem chamar;
    - `escolher(id: string): void`: grava o id em `localStorage` na chave `riple.agindoComo`;
    - `inicioDoPapel(papel: Papel): string`: `/ordens-servico` para gestor, `/apontamentos` para alocada.
    - Escolha inicial: o id guardado, se ele está na lista; senão, o primeiro `gestor` em ordem de nome (Ana Souza); senão, a primeira pessoa.
  - `cabecalhoPessoa: HttpInterceptorFn`: põe `X-Pessoa-Id` em toda URL que começa com `/api/` quando `atual()` não é nulo.
  - `exigePapel(papel: Papel): CanActivateFn`: espera `garantirCarregado()`. Com outro papel, devolve `UrlTree` para `inicioDoPapel(papelAtual)`.
- Na tela:
  - O casco ganha, acima do pé "Hoje", o rótulo "Agindo como" com um `<select>`. Cada opção é "Nome (gestor)" ou "Nome (pessoa alocada)". Embaixo, em texto secundário, "Simulação de perfil, sem login".
  - Trocar a pessoa navega para `inicioDoPapel` do papel novo.
  - O menu segue a DN-15. A contagem de OS só aparece para gestor.

- [ ] **Passo 1: Testes que falham.**
  - `PerfilAtual`:
    - `sem nada guardado, escolhe Ana Souza`.
    - `respeita o id guardado`.
    - `id guardado que não está na lista volta para Ana sem erro` (foco de revisão 5).
    - `escolher grava no localStorage`.
  - Interceptor:
    - `põe o cabeçalho depois de escolher`.
    - `não põe antes de carregar`.
    - `não põe em URL fora de /api/`.
  - Guard: `Carla na rota de gestor vai para /apontamentos`.
  - `App`:
    - `o seletor lista as quatro pessoas com o papel`.
    - `gestor vê Ordens de serviço, Aprovação e Situação dos serviços`.
    - `pessoa alocada vê Apontamentos e Situação dos serviços, sem contagem de OS`.
    - `trocar para Carla navega para /apontamentos e a próxima requisição leva o id dela` (foco de revisão 2).
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar.** Os links de "Apontamentos" e "Aprovação" apontam para rotas que as Tarefas 9 e 10 registram.
- [ ] **Passo 4: Rodar e ver passar** (comandos de front).
- [ ] **Passo 5: Commit** `git commit -m "Seletor Agindo como, cabeçalho da pessoa e menu por papel"`

---

### Task 9: Tela Apontamentos

**Arquivos:**
- Criar:
  - `frontend/src/app/apontamentos/apontamentos.api.ts` e `.spec.ts`;
  - `frontend/src/app/apontamentos/lancamentos/lancamentos.ts`, `.html`, `.scss` e `.spec.ts` (componente `Lancamentos`).
- Modificar:
  - `frontend/src/app/app.routes.ts`: `apontamentos` com `canActivate: [exigePapel('alocada')]`;
  - `frontend/src/app/formatacao.ts` e `.spec.ts`.

**Interfaces:**
- Consome: as rotas e tipos das Tarefas 3 e 4; `PerfilAtual` (Tarefa 8); `RELOGIO` (`ordens-servico/situacao-os.ts`).
- Produz:
  - Em `apontamentos.api.ts`:
    - os tipos `ItemDisponivel`, `Lancamento`, `LancamentosDoMes` e `EntradaLancamento { itemOsId; data; minutos; atividade }`, iguais aos da API;
    - `SituacaoLancamento = 'pendente' | 'aprovado' | 'recusado'`;
    - `ApontamentosApi`, com os métodos:
      - `itensDisponiveis(): Observable<ItemDisponivel[]>`;
      - `doMes(mes: string): Observable<LancamentosDoMes>`;
      - `lancar(e: EntradaLancamento): Observable<{ id: string }>`;
      - `editar(id: string, e: EntradaLancamento): Observable<{ id: string }>`;
      - `excluir(id: string): Observable<void>`.
  - Em `formatacao.ts`:
    - `formatarMinutos(minutos: number): string`, que dá `'7:30'`;
    - `lerMinutos(texto: string): number | null`, que aceita `H:MM`, `HH:MM` com minutos de 00 a 59, e horas inteiras (`'8'` dá 480); qualquer outra coisa dá `null`.
- Na tela, seguindo o esboço do design e a C2:
  - **Formulário:**
    - campos: data (padrão: hoje pelo `RELOGIO`), item ("2/2026 · Analista de Sistemas"), horas e atividade;
    - "Cabem H:MM h neste item", a partir do `saldoMinutos`;
    - botão "Lançar", que vira "Salvar alteração" com "Cancelar edição" quando um pendente está sendo editado;
    - erros de campo: horas com formato inválido mostram "Use horas e minutos, como 7:30."; fora de 1 a 1200 minutos, "O lançamento vai de 0:01 a 20:00 h.";
    - o erro 422 aparece junto do botão com a mensagem do servidor.
  - **Mês:**
    - navegação de mês anterior e próximo;
    - linha-resumo "H:MM h lançadas · H:MM aprovadas · H:MM pendentes";
    - linhas com data, OS · perfil, horas e situação com ponto. O recusado mostra o motivo.
    - Editar e Excluir no pendente; Excluir no recusado. Excluir pede confirmação.
  - **Sem itens disponíveis:** "Você não está alocado em nenhum item de OS ativa." e o formulário desabilitado.
  - **Troca de pessoa:** recarrega itens e mês, num `effect` sobre `PerfilAtual.atual`.

- [ ] **Passo 1: Testes que falham.**
  - `formatarMinutos` e `lerMinutos`: casos válidos, mais `'8:60'`, `'25:00'` (dá 1500, recusado pela faixa), `'7h30'` e `''` (foco de revisão 1).
  - Na tela, com `fixarHoje('2026-12-22')`:
    - `mostra os três lançamentos com situação e o motivo do recusado`.
    - `lançar envia { itemOsId, data, minutos: 450, atividade } e recarrega o mês`.
    - `horas "8:60" mostram o erro e nenhuma requisição sai`.
    - `422 mostra a mensagem do servidor junto do botão`.
    - `editar pendente preenche o formulário e envia PUT`.
    - `excluir pede confirmação e envia DELETE`.
    - `sem itens mostra o aviso e desabilita o formulário`.
    - `mês anterior pede mes=2026-11`.
    - `trocar de pessoa recarrega itens e mês`.
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar e ver passar.**
- [ ] **Passo 5: Commit** `git commit -m "Tela de apontamentos: lançar, editar e excluir horas"`

---

### Task 10: Tela Aprovação

**Arquivos:**
- Criar: `frontend/src/app/apontamentos/aprovacao/aprovacao.ts`, `.html`, `.scss` e `.spec.ts` (componente `Aprovacao`).
- Modificar:
  - `frontend/src/app/apontamentos/apontamentos.api.ts`: `Pendente` e `AprovacaoApi`;
  - `frontend/src/app/app.routes.ts`: `aprovacao` com `canActivate: [exigePapel('gestor')]`.

**Interfaces:**
- Consome: as rotas da Tarefa 5, `PerfilAtual` (Tarefa 8) e `formatarMinutos` (Tarefa 9).
- Produz: `AprovacaoApi`, com os métodos:
  - `pendentes(): Observable<Pendente[]>`;
  - `aprovar(ids: string[]): Observable<{ aprovados: number }>`;
  - `recusar(id: string, motivo: string): Observable<{ id: string }>`.
- Na tela, seguindo o esboço do design e a C2:
  - **Cabeçalho:**
    - título "Aprovação";
    - "Pendentes das OS da <unidade da pessoa> e abaixo";
    - resumo "N lançamentos · H:MM h".
  - **Tabela:** seleção, data, pessoa, OS · perfil, horas e atividade, com "Aprovar" e "Recusar" por linha, e o botão "Aprovar selecionados (N)".
  - **Recusar:** abre na linha o campo de motivo (obrigatório, até 500 caracteres) com "Confirmar recusa".
  - **Depois de cada ação:** recarrega a fila. No 422, mostra a mensagem do servidor e recarrega.
  - **Vazio:** "Nenhum lançamento pendente nas OS das suas unidades."

- [ ] **Passo 1: Testes que falham.**
  - `lista os pendentes com o resumo`.
  - `aprovar uma linha envia { ids: [id] }`.
  - `aprovar selecionados envia os ids marcados`.
  - `recusar sem motivo não envia e mostra o erro do campo`.
  - `recusar com motivo envia e recarrega`.
  - `422 no lote mostra a mensagem e recarrega a fila` (foco de revisão 4).
  - `vazio mostra o aviso`.
  - `trocar de gestor recarrega`.
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar.**
- [ ] **Passo 4: Rodar e ver passar.**
- [ ] **Passo 5: Commit** `git commit -m "Tela de aprovação: aprovar em lote e recusar com motivo"`

---

### Task 11: Revisão de acabamento, docs e verificação final

**Arquivos:**
- Modificar:
  - `README.md`: telas novas; perfis simulados; roteiro de demonstração com a troca para Carla, o lançamento, a aprovação pela Ana e a OS com consumo;
  - `docs/REGRAS_DE_NEGOCIO.md`: status de RN-19, RN-20, RN-23 a RN-30 e DN-03 com o que foi implementado e testado;
  - `docs/USO_DO_AGENTE.md`, `docs/PRIORIDADES.md`;
  - `frontend/DESIGN.md`, só se as telas novas criarem um componente que o sistema ainda não tem.

- [ ] **Passo 1:** capturar as telas Apontamentos e Aprovação a 1440 e a 375 px, com os dados de exemplo e o seletor na Carla e na Ana. Depois, rodar a revisão de acabamento do Impeccable (`reference/degraded/finish-reviewer.md`) até sair "ship".
- [ ] **Passo 2:** aplicar as correções pedidas e capturar de novo.
- [ ] **Passo 3:** atualizar os docs.
- [ ] **Passo 4:** verificação final, com os três comandos de back e os dois de front, e o roteiro do README seguido na prévia.
- [ ] **Passo 5: Commit** `git commit -m "Docs e acabamento do apontamento e da aprovação"`. Depois, enviar a branch. Abrir PR é decisão do Fabio.
