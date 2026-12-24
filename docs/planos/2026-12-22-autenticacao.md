# Autenticação e perfis: plano

> **Histórico:** plano já executado. O que o administrador faz mudou em 23/12 (DN-39, DN-46 e DN-47). O comportamento atual está em [Regras de negócio](../REGRAS_DE_NEGOCIO.md).

## Contexto

Hoje a API aceita qualquer chamada e toda tela age como administrador. Esta entrega cria o login (API e tela), sem cadastro de conta, e faz o perfil valer na Ordem de Serviço. Você escolheu os quatro perfis principais do Riple e permissões por perfil, sem recorte por unidade.

**Branch:** `feature/autenticacao`, criada a partir da `main`. No fim ela é enviada ao GitHub. O PR só abre quando você pedir.

## O que cada perfil faz

| Perfil | Ordens de serviço | Ao entrar |
| --- | --- | --- |
| Administrador | Vê todas, cria e altera | Lista de OS |
| Gestor | Vê todas, cria e altera | Lista de OS |
| Gestor do Fornecedor | Sem acesso | Aviso de que ainda não há telas |
| ATE | Só consulta as OS em que está alocado | Lista de OS |

"Altera" inclui editar, mudar a situação e alocar pessoas. No Riple, o gestor só alcança a própria unidade e as de baixo; aqui ele vê todas, e isso fica registrado como simplificação.

Fonte: `docs/REGRAS_NEGOCIO_COMPLETO.md` §3 e `US-026` do repositório de referência.

## Logins de teste

Dados fictícios, criados pelo `npm run seed`:

| Perfil | E-mail | Senha |
| --- | --- | --- |
| Administrador | `admin@exemplo.test` | `Admin@2026` |
| Gestor | `gestor@exemplo.test` | `Gestor@2026` |
| Gestor do Fornecedor | `fornecedor@exemplo.test` | `Fornecedor@2026` |
| ATE | `ate@exemplo.test` | `Ate@2026` |
| Conta inativa (ATE) | `inativo@exemplo.test` | `Inativo@2026` |

- O ATE é o Bruno Lima dos dados de exemplo: deve ver só as OS `3/2026` e `6/2026`.
- O gestor é a Ana Souza; o gestor do fornecedor é da Alfa Sistemas; a conta inativa é o Diego Alves.
- As senhas ficam no README e servem só para uso local. Com `NODE_ENV=production`, o seed exige a variável `SENHA_EXEMPLOS`, que substitui todas, e para com erro se ela faltar.

## Como vai funcionar

**Sessão em cookie, guardada no PostgreSQL.** O navegador recebe um cookie `HttpOnly`, que o JavaScript não lê, e sair encerra a sessão na hora. Descartei token JWT no navegador: ficaria exposto a script e só perderia a validade ao expirar. Uso os pacotes oficiais `@nestjs/authentication`, `@nestjs/authorization` e `@nestjs/throttler`.

**Regras do login**
- E-mail desconhecido e senha errada dão a mesma resposta: 401, "E-mail ou senha incorretos."
- Conta inativa só é informada depois da senha certa: 403, com orientação para procurar o administrador.
- Conta desativada com sessão aberta perde o acesso na chamada seguinte.
- Até 10 tentativas por e-mail e IP a cada 15 minutos; depois, 429.
- A sessão expira após 8 horas sem uso ou 7 dias no total. São valores nossos, não do Riple.

**Tela de entrada**, com os tokens e componentes do `DESIGN.md`:

```text
+----------------------+--------------------------------------+
| (grafite)            | (papel)                              |
| Desafio Riple        |   Entrar                             |
|                      |   E-mail                             |
|                      |   [______________________________]   |
|                      |   Senha                              |
|                      |   [______________________________]   |
| Hoje                 |   [ Entrar ]  (cobalto)              |
| 22/12/2026           |                                      |
+----------------------+--------------------------------------+
```

No celular, o grafite vira a barra do topo. O erro aparece na faixa vermelha existente, acima dos campos. Não há links de cadastro nem de "esqueci a senha". Depois de entrar, o pé do menu mostra nome, perfil e "Sair".

## Tarefas

Cada tarefa começa pelo teste que falha (`test-driven-development`) e termina em commit.

### 1. Documentos e branch
- Criar a branch, `docs/especificacoes/2026-12-22-autenticacao-design.md` e `docs/planos/2026-12-22-autenticacao.md`, a partir deste plano.

### 2. Banco e logins de teste
- Nova migration `1766400000000-acesso.ts`, registrada em `migrations/index.ts`:
  - `usuarios`: nome, e-mail único sem diferenciar maiúsculas, hash da senha, ativo, `pessoa_id` e `fornecedor_id` opcionais.
  - `usuarios_perfis`: usuário e perfil. Uma pessoa pode ter mais de um, como no Riple.
  - `sessoes`: apagadas junto com o usuário.
- `semearAcessos(ds, hasher)` em `backend/src/database/seed.ts`, chamada pelo `npm run seed`.
- Incluir as tabelas novas na limpeza do seed e de `backend/test/helpers/banco.ts`.
- **Testes:** cinco contas criadas, nenhuma senha em texto puro, seed repetível, recusa em produção sem `SENHA_EXEMPLOS`.

### 3. Login na API (`backend/src/acesso/`)
- `POST /api/auth/entrar`, `POST /api/auth/sair` e `GET /api/auth/eu`. A última devolve `{ id, nome, email, perfis, permissoes }`.
- Repositório de sessões com SQL no `DataSource` existente, validado pela suíte de contrato do próprio pacote.
- Toda rota passa a exigir login, exceto `entrar` e `/api/health`. Erros seguem o `FiltroDeErros`, no formato `{ codigo, mensagem }`.
- **Testes:** login certo, senha errada, e-mail desconhecido, conta inativa, sair, sessão expirada, conta desativada no meio da sessão, limite de tentativas.
- As receitas instaladas são da versão 0.1 dos pacotes, e a atual é a 1.x. O primeiro passo é conferir os tipos da versão instalada.

### 4. Permissões na OS
- `permissoes.ts` liga cada perfil a `os:consultar_todas`, `os:consultar_alocadas` e `os:gerenciar`; com vários perfis, as permissões se somam.
- `@Can(...)` em `ordens-servico.controller.ts` e `consultas.controller.ts`. Contratos, projetos, unidades, pessoas e pessoas elegíveis exigem `os:gerenciar`.
- `listar` e `detalhar` recebem o escopo do usuário. Para o ATE, uma OS sem alocação responde 404, sem revelar que existe.
- Os testes atuais passam a usar um administrador autenticado, por um auxiliar em `backend/test/helpers/`.
- **Testes:** cada perfil contra cada rota, incluindo 401 sem login e 403 sem permissão.

### 5. Login no front (`frontend/src/app/acesso/`)
- Serviço `Sessao` com signals, carregado antes da primeira tela.
- Tela `/entrar`, com estilos em `styles/_entrada.scss`.
- Guardas de rota: sem sessão, vai para `/entrar` e depois volta à página pedida, aceitando só endereço interno.
- Interceptor: um 401 no meio do uso limpa a sessão e leva ao login.
- **Testes:** campos vazios, erro da API, botão ocupado durante o envio, retorno à página, recusa de endereço externo.

### 6. Telas conforme o perfil
- Menu com nome, perfil e "Sair" (`app.html`, `app.ts`, `_casco.scss`); em `/entrar`, o menu não aparece.
- "Nova OS", "Editar", mudança de situação e alocação só para quem tem `os:gerenciar`. O ATE também não dispara as consultas dessas ações.
- Página de aviso para perfil sem telas ou endereço sem permissão. O Gestor do Fornecedor não vê "Ordens de serviço" no menu.
- **Testes:** o que cada perfil vê na lista, no detalhe e no menu.

### 7. Revisão e registro
- `requesting-code-review` na branch inteira, e `impeccable` para o acabamento da tela de entrada e do menu.
- Atualizar README, `REGRAS_DE_NEGOCIO.md`, `PRIORIDADES.md`, `USO_DO_AGENTE.md`, `PRODUCT.md` e `DESIGN.md`.

## Como verificar

1. `backend/`: `npm test`, `npm run test:e2e`, `npm run lint` e `npm run build`.
2. `frontend/`: `npx ng test --watch=false` e `npx ng build`.
3. No navegador, com a API real: entrar com as cinco contas e conferir a tabela de perfis, sair, abrir uma OS sem login e voltar a ela após entrar, em tela de mesa e de celular.
4. Deixar a prévia aberta para você testar.

## Fora desta entrega

Cadastro de conta, recuperação de senha, Gov.br, tela de usuários, edição de permissões pela tela e recorte do gestor por unidade.

## Pontos de atenção

- **Railway:** a branch `feature/deploy-railway` ainda não está na `main`, e o seed dela só roda com banco vazio. Num banco já carregado, as contas não seriam criadas. Quem entrar por último na `main` precisa chamar `semearAcessos` separadamente, definir `SENHA_EXEMPLOS` e configurar o proxy para o limite por IP. Não altero essa branch aqui.
- **Rodar o seed encerra as sessões**, porque ele recria as contas.
- **Dúvida para o Victor ou o João Pedro:** o ATE pode ver valores em reais e saldos do contrato e da ESP dentro da OS? A matriz do Riple nega a ele os módulos de contratos e ESPs, mas não diz o que aparece na OS. Neste plano ele vê o detalhe completo, e a dúvida fica registrada. A alternativa é esconder esses blocos já nesta entrega, na API e na tela.
