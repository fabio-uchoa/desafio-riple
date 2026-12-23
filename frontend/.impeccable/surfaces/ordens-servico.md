# Superfície: Ordens de serviço (lista, formulário, detalhe)

Rotas: `/ordens-servico`, `/ordens-servico/nova`, `/ordens-servico/:id/editar`, `/ordens-servico/:id`. Modo **Operate**. Público, produto e tokens: `frontend/PRODUCT.md` e `frontend/DESIGN.md` (não repetidos aqui).

Trabalho: o gestor cadastra a OS, ajusta itens, aloca pessoas, muda a situação e acompanha horas e prazo. Frequência: várias vezes por semana. Estados importantes: carregando, vazio, erro de rede, recusa de regra (422) com a mensagem do servidor, OS final (concluída ou cancelada) sem ações.

Origem: redesenho de 21/12/2026. O Fabio achou a primeira versão "sem graça". Das direções A (Linhas do Metrô), B (Concreto paulista) e C (O usual), escolheu a C pela praticidade e pediu tipografia mais ousada e nenhum "retângulo" de métrica. Na segunda rodada escolheu a variação C1 (Archivo) com a paleta grafite e cobalto. Em 22/12/2026, depois de ver C1 construída, pediu: "na realidade eu quero que você faça C2 Archivo na mesma paleta de cores". Vale a organização e os componentes do esboço C2 (conta com sinais de menos e igual, menu com a aba ativa presa ao papel, "N dias" ao lado da conta, barras arredondadas, situação com ponto e texto colorido, voltar com seta) com a tipografia Archivo do C1 e a paleta grafite e cobalto. O esboço que junta as três coisas está em `frontend/.impeccable/mocks/decision/c2-archivo/` (captura em `captura.jpg`), fora do git.

## Direction contract

- **THESIS:** A OS se lê como uma conta: horas alocadas, consumidas e saldo, e quanto do prazo já passou. Os números são a voz da tela, escritos grandes e estreitos direto no papel. Recusa a fileira de cartões de métrica e o painel genérico de IA.
- **OWN-WORLD:** Casco lateral grafite (#161a20) com o link ativo virando uma aba da cor do papel, presa à borda direita; papel branco frio (#f4f5f7); uma única folha branca, a da tabela, com cabeçalho cinza claro em caixa normal. Cobalto (#1652c8) só na ação principal, na seleção e no que foi consumido ou é "esta OS". Archivo variável: números em largura estreita (64%) e peso 800, títulos largos (112%), interface em largura normal. A conta se escreve com os sinais: alocadas − consumidas = saldo, e no detalhe "N dias" separado por um fio vertical. Fios finos no lugar de caixas, barras arredondadas (raio 3px) sobre trilho cinza, saldo em azul-claro, situação como ponto de cor mais texto colorido.
- **STORY:** O gestor abre a lista e lê a conta das OS em andamento, vê quais têm mais horas e quais pedem atenção, filtra por situação ou projeto e abre uma. No detalhe vê quanto do prazo já passou contra quanto das horas já foi usado, quanto cada item pesa, que parte do contrato e da ESP a OS ocupa, os vínculos, quem está alocado, e muda a situação com confirmação.
- **FIRST VIEWPORT:** Lista: casco lateral; título "Ordens de serviço" com "Nova OS"; linha de resumo tipográfico (OS em andamento, ativas e suspensas: horas alocadas, consumidas e saldo); tabela de 7 colunas com abas por situação, busca pelo número, filtro de projeto e 20 OS por página. Detalhe: voltar "< Ordens de serviço"; "OS 2/2026", com "OS" leve e o número estreito e pesado, a situação com ponto ao lado e as ações à direita; linha de processo SEI, projeto e fornecedor; a conta da OS com "N dias para o fim da vigência"; prazo x consumo ao lado de horas por item.
- **FORM:** Ferramenta de trabalho padrão (casco lateral, tabela, formulário em grupos). O mundo empresta só tipografia, paleta, densidade e o movimento-assinatura: a conta escrita com sinais em números estreitos e pesados, sobre barras arredondadas de consumo e saldo. seed: none (unavailable).
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

## Decisões de tela

- O casco tem o login: no pé ficam o nome da conta com o botão de sair e a data de hoje, que serve de referência para o prazo. O menu e as telas seguem as permissões do perfil (gestor e administrador gerenciam; o ATE não tem a lista e abre a OS em que está alocado numa tela própria, `/apontamentos/os/:id`, sem valores).
- Alerta de consumo segue o Riple (RN-22): só para OS ativa, atenção a partir de 70% das horas, crítico a partir de 85%, sempre com texto além da cor. Com o apontamento, o consumo é real (RN-20): nos dados de exemplo, a OS 2/2026 aparece em atenção (75%).
- Prazo não gera alerta: o Riple não avisa por vigência. A tela mostra os dias que faltam como informação neutra.

## Decisões em aberto

- Nenhuma tela de cadastro de apoio ainda: contratos, projetos, ESPs, unidades e pessoas vêm do seed.
