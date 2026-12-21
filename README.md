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

4. Abra http://localhost:4200. A tela mostra se a API e o banco estão funcionando.

O front encaminha toda chamada `/api` para a API (`frontend/proxy.conf.json`), então não há configuração de CORS.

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
- O schema do banco será controlado por migrations (`synchronize: false`).

## Documentação do desafio

- [Prioridades](docs/PRIORIDADES.md): o que entrou, o que ficou de fora e por quê.
- [Regras de negócio](docs/REGRAS_DE_NEGOCIO.md): as regras descobertas e onde cada uma foi encontrada.
- [Uso do agente](docs/USO_DO_AGENTE.md): o que foi pedido ao agente, o que foi ajustado e o que funcionou.

## Simplificações

Integrações com sistemas externos podem ser simuladas. Cada simplificação é registrada em [Prioridades](docs/PRIORIDADES.md).
