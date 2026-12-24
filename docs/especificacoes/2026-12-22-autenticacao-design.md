# Autenticação e perfis: design

> **Mudou depois deste design:** o ATE não consulta OS nenhuma e recebe 403, o administrador abre todas as telas, e na aprovação e no faturamento o gestor só alcança a unidade dele e as abaixo. Vale o que está em [Regras de negócio](../REGRAS_DE_NEGOCIO.md) (RN-28, RN-37, DN-27, DN-28 e DN-47).

Data: 22/12/2026. Situação: aprovado por Fabio em 22/12/2026. Plano de execução: `docs/planos/2026-12-22-autenticacao.md`, que traz a tabela de perfis, os logins de teste e o esboço da tela.

## Intenção

A pessoa entra com e-mail e senha e só encontra o que o perfil dela permite. Até aqui, toda chamada e toda tela agiam como administrador.

## Metas

- Login, saída e consulta da própria conta, na API e na tela.
- Quatro perfis do Riple: administrador, gestor, gestor do fornecedor e ATE, com logins fictícios.
- Permissões conferidas no servidor em toda rota. A tela só deixa de mostrar o que o servidor recusaria.

## Fora do escopo

Cadastro de conta, recuperação de senha, Gov.br, tela de usuários, edição de permissões pela tela e recorte do gestor por unidade.

## Abordagens

| | Abordagem | Troca |
| --- | --- | --- |
| **Escolhida** | Sessão no PostgreSQL com cookie `HttpOnly` | Uma leitura no banco por chamada; em troca, sair e desativar a conta valem na hora |
| Descartada | Token JWT guardado no navegador | Sem leitura de sessão, mas exposto a script e válido até expirar |

## Decisões

- Os perfis ficam no banco (uma conta pode ter vários) e o que cada perfil permite fica no código, em `backend/src/acesso/permissoes.ts`. No Riple as permissões também ficam no banco e são editáveis.
- A OS que o ATE não alcança responde 404, sem revelar que existe.
- A conta inativa só é informada depois da senha certa, para não revelar quais e-mails existem.
