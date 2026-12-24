# Arquitetura

Como o código e o banco se organizam, para quem vai ler ou mudar o projeto. As regras de negócio estão em [Regras de negócio](REGRAS_DE_NEGOCIO.md), e as rotas, no [README](../README.md#api).

## Visão geral

- **Front** (`frontend/`): Angular, com componentes standalone e signals. Conversa só com `/api`, na mesma origem.
- **API** (`backend/`): NestJS. É ela que confere permissão, regra e saldo; a tela mostra e explica.
- **Banco**: PostgreSQL. Guarda também as sessões do login e o arquivo do RST, sem outro serviço.

Em desenvolvimento, o Angular roda na porta 4200 e encaminha `/api` para a 3000. Na publicação, a API entrega também o front compilado (`backend/src/front.ts`), numa imagem só.

## Back-end

Cada pasta de `backend/src/` é um assunto:

| Pasta | O que tem |
| --- | --- |
| `acesso/` | Login, sessão, limite de tentativas e o que cada perfil pode (`permissoes.ts`) |
| `consultas/` | Contratos, projetos, unidades e pessoas que alimentam o formulário da OS |
| `ordens-servico/` | OS, itens, situação, alocação e saldo da ESP |
| `apontamentos/` | Lançamento de horas, almoço do dia e aprovação |
| `fechamento/` | Faturamento, períodos, CSV e a consulta do fornecedor |
| `documentos/` | Relatório de horas, RST e termo de aceite, com os PDFs |
| `database/` | Conexão, espera do banco, migrations e dados de exemplo |
| `erros/` | Validação da entrada e o formato único dos erros |
| `health/` | A rota que diz se a API e o banco estão no ar |

Dentro de cada uma, os nomes se repetem:

- `*.controller.ts`: as rotas.
- `*.politica.ts`: quem pode usar cada rota.
- `dto.ts`: o formato da entrada, conferido com Zod.
- `*.service.ts`: a transação e as consultas.
- `regras.ts`: contas e regras puras, testadas sem banco.

O TypeORM cuida da conexão, das transações e das migrations. As consultas são escritas em SQL, sem classes de entidade: o que mais importa aqui são somas, travas e a árvore de unidades, que ficam mais claras em SQL.

### O caminho de um pedido

1. A sessão do cookie diz qual é a conta. Sem ela, a resposta é 401.
2. A política da rota confere a permissão do perfil. Sem ela, 403.
3. O formato da entrada é conferido. Malformada, 400.
4. O serviço abre a transação, trava o que vai mudar, confere as regras e grava. Regra quebrada responde 422, com `{ codigo, mensagem }`.

### Dois pedidos ao mesmo tempo

- Criar ou editar uma OS trava a ESP e os itens do contrato: duas OS não gastam o mesmo saldo.
- Lançar, editar, fechar, reabrir e cada passo dos documentos travam a OS: um lançamento não entra num período que acabou de fechar.
- Fechar o período inteiro trava o período e espera quem está mexendo nele.
- Quem aprova, corrige, fecha ou assina manda a versão ou os números que a tela mostrou. Se mudaram, nada é gravado, e a resposta é um código terminado em `ALTERADO_AGORA`.

## Banco

O schema vem só das migrations, em `backend/src/database/migrations/`, que rodam quando a API sobe.

### Cadastros e ordem de serviço

```mermaid
erDiagram
  unidades |o--o{ unidades : "unidade-mãe"
  unidades ||--o{ pessoas : lota
  fornecedores ||--o{ contratos : tem
  contratos ||--o{ itens_contrato : tem
  clientes ||--o{ esps : tem
  projetos ||--o{ projetos_esps : usa
  esps ||--o{ projetos_esps : atende
  contratos ||--o{ ordens_servico : autoriza
  projetos ||--o{ ordens_servico : agrupa
  esps ||--o{ ordens_servico : paga
  unidades ||--o{ ordens_servico : recebe
  ordens_servico ||--o{ itens_os : tem
  itens_contrato ||--o{ itens_os : origina
  itens_os ||--o{ alocacoes : tem
  pessoas ||--o{ alocacoes : participa
  esps ||--o{ esp_movimentacoes : registra
  ordens_servico |o--o{ esp_movimentacoes : causa
```

### Horas, faturamento e documentos

```mermaid
erDiagram
  pessoas ||--o{ apontamentos : trabalha
  itens_os ||--o{ apontamentos : consome
  apontamentos ||--o{ apontamentos_alteracoes : registra
  periodos ||--o{ periodos_fechamentos : "fecha inteiro"
  periodos ||--o{ fechamentos : tem
  ordens_servico ||--o{ fechamentos : "fecha no período"
  fechamentos ||--o{ fechamentos_itens : fotografa
  itens_os ||--o{ fechamentos_itens : origina
  fechamentos |o--o{ apontamentos : prende
  fechamentos ||--o| relatorios_horas : tem
  fechamentos ||--o| relatorios_servicos : "tem (RST)"
  fechamentos ||--o| termos_aceite : tem
```

### Acesso

```mermaid
erDiagram
  usuarios ||--o{ usuarios_perfis : tem
  usuarios ||--o{ sessoes : abre
  pessoas |o--o| usuarios : "é"
  fornecedores |o--o{ usuarios : representa
```

Os desenhos não mostram quem agiu (quem decidiu, lançou, fechou, reabriu, emitiu ou assinou), que também é uma ligação com `pessoas` ou, no que o fornecedor faz, com `usuarios`.

O que ajuda a ler as tabelas:

- **Horas** dos lançamentos são minutos inteiros. As da OS e do contrato, e todos os valores, são `NUMERIC`.
- **Consumo da OS** não é guardado: a view `consumo_itens_os` soma os lançamentos pendentes e aprovados.
- **Fechamento** guarda uma fotografia de cada item (perfil, preço, horas e valor). Reabrir não apaga: o registro ganha quem reabriu, quando e por quê, e o próximo fechamento é outro.
- **Excluir** um lançamento recusado só o marca como excluído. O histórico fica.

## Front-end

As pastas de `frontend/src/app/` seguem as da API: `acesso/`, `ordens-servico/`, `apontamentos/` (com a aprovação), `fechamento/`, `documentos/` e `situacao/`. As telas Faturamento, Períodos e a do fornecedor ficam em `fechamento/`, nome que a tela Faturamento tinha antes.

- `app.routes.ts` liga cada endereço à tela e à permissão que ela pede. As guardas ficam em `acesso/guardas.ts`.
- As telas chamam a API pelos arquivos `*.api.ts`. Ficam à parte a sessão (`acesso/sessao.ts`), o download de PDF (`documentos/baixar-pdf.ts`) e a situação dos serviços (`health.service.ts`).
- O visual está descrito em [DESIGN.md](../frontend/DESIGN.md), e o público e os princípios do produto, em [PRODUCT.md](../frontend/PRODUCT.md).

## Testes

- `backend/src/**/*.spec.ts`: regras puras, sem banco.
- `backend/test/*.e2e-spec.ts`: a API inteira contra um PostgreSQL de verdade, no banco `riple_test`, inclusive com dois pedidos ao mesmo tempo.
- `frontend/src/**/*.spec.ts`: as telas e as chamadas, com a API simulada.

Os comandos estão no [README](../README.md#testes).
