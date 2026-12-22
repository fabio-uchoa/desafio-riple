# Superfície: Ordens de serviço (lista, formulário, detalhe)

Rotas: `/ordens-servico`, `/ordens-servico/nova`, `/ordens-servico/:id/editar`, `/ordens-servico/:id`. Modo **Operate**. Público, produto e tokens: `frontend/PRODUCT.md` e `frontend/DESIGN.md` (não repetidos aqui).

Trabalho: o gestor cadastra a OS, ajusta itens, aloca pessoas, muda a situação e acompanha horas e prazo. Frequência: várias vezes por semana. Estados importantes: carregando, vazio, erro de rede, recusa de regra (422) com a mensagem do servidor, OS final (concluída ou cancelada) sem ações.

Origem: redesenho de 21/12/2026. O Fabio achou a primeira versão "sem graça". Das direções A (Linhas do Metrô), B (Concreto paulista) e C (O usual), escolheu a C pela praticidade e pediu tipografia mais ousada e nenhum "retângulo" de métrica. Na segunda rodada escolheu a variação C1 (Archivo) com a paleta grafite e cobalto. Os esboços estão em `frontend/.impeccable/mocks/decision/c-archivo/`, fora do git; a paleta é o bloco `cobalto` de `c-archivo/paleta.css`.

## Direction contract

- **THESIS:** A OS se lê como uma conta: horas alocadas, consumidas e saldo, e quanto do prazo já passou. Os números são a voz da tela, escritos grandes e estreitos direto no papel. Recusa a fileira de cartões de métrica e o painel genérico de IA.
- **OWN-WORLD:** Casco lateral grafite (#161a20), papel branco frio (#f4f5f7), uma única folha branca, a da tabela. Cobalto (#1652c8) só na ação principal, na seleção e no que foi consumido ou é "esta OS". Archivo variável: números em largura estreita (66%) e peso alto, títulos um pouco largos, interface em largura normal. Fios finos no lugar de caixas, barras retas sem raio sobre trilho vazio contornado, situação como quadradinho de cor mais texto.
- **STORY:** O gestor abre a lista e lê a conta das OS em andamento, vê quais têm mais horas e quais pedem atenção, filtra por situação ou projeto e abre uma. No detalhe vê quanto do prazo já passou contra quanto das horas já foi usado, quanto cada item pesa, que parte do contrato e da ESP a OS ocupa, os vínculos, quem está alocado, e muda a situação com confirmação.
- **FIRST VIEWPORT:** Lista: casco lateral; título "Ordens de serviço" com "Nova OS"; linha de resumo tipográfico (OS em andamento, ativas e suspensas: horas alocadas, consumidas e saldo); "Horas por OS" em barras, com o prazo decorrido de cada uma, e "Por situação"; tabela com abas por situação e filtro de projeto. Detalhe: "OS 2/2026", com "OS" leve e o número estreito e pesado, a situação e as ações; linha de vínculos; prazo x consumo ao lado de horas por item.
- **FORM:** Ferramenta de trabalho padrão (casco lateral, tabela, formulário em grupos). O mundo empresta só tipografia, paleta, densidade e o movimento-assinatura: o número estreito e pesado ao lado da barra reta de consumo. seed: none (unavailable).
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

## Decisões de tela

- O casco não tem bloco de usuário: não há login. No pé do casco fica a data de hoje, que serve de referência para o prazo.
- Alerta de consumo segue o Riple (RN-22): só para OS ativa, atenção a partir de 70% das horas, crítico a partir de 85%, sempre com texto além da cor. Hoje o consumo é sempre 0 (RN-20), então nenhum alerta aparece na demonstração.
- Prazo não gera alerta: o Riple não avisa por vigência. A tela mostra os dias que faltam como informação neutra.

## Decisões em aberto

- Nenhuma tela de cadastro de apoio ainda: contratos, projetos, ESPs, unidades e pessoas vêm do seed.
