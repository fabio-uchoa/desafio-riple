# Superfície: Ordens de serviço (lista, formulário, detalhe)

Rotas: `/ordens-servico`, `/ordens-servico/nova`, `/ordens-servico/:id/editar`, `/ordens-servico/:id`. Modo **Operate**. Público, produto e tokens: `frontend/PRODUCT.md` e `frontend/DESIGN.md` (não repetidos aqui).

Trabalho: o gestor cadastra a OS, ajusta itens, aloca pessoas, muda a situação e acompanha o saldo de horas. Frequência: várias vezes por semana. Estados importantes: carregando, vazio, erro de rede, recusa de regra (422) com a mensagem do servidor, OS final (concluída ou cancelada) sem ações.

## Direction contract

- **THESIS:** A OS é lida pelo que sobra. Toda tela mostra primeiro o saldo de horas e a situação; recusa o painel genérico de cartões com número grande.
- **OWN-WORLD:** Casco azul-petróleo, fundo claro esverdeado, superfícies brancas com borda fina, um petróleo mais claro para ação, selos de situação tingidos com borda, números tabulares. Sem sombra, sem gradiente.
- **STORY:** O gestor bate o olho na lista, vê qual OS está ativa e quanto sobra, abre uma, entende vínculos e itens, aloca quem vai trabalhar e muda a situação com confirmação quando o efeito volta dinheiro para a ESP.
- **FIRST VIEWPORT:** Lista: casco; título "Ordens de serviço" com "Nova OS" à direita; tabela com Número, Projeto, Fornecedor, Situação (selo), Saldo de horas (número e régua fina). Detalhe: título "OS 1/2026" com selo e ações de situação; logo abaixo a régua larga do quadro de horas; depois vínculos e itens.
- **FORM:** Ferramenta de trabalho padrão (casco superior, tabela, formulário em grupos); movimento-assinatura: régua de saldo. seed: none (unavailable).
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

## Decisões em aberto

- Nenhuma tela de cadastro de apoio ainda: contratos, projetos, ESPs, unidades e pessoas vêm do seed.
