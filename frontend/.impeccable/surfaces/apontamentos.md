# Superfície: Apontamentos e Aprovação

Rotas: `/apontamentos` (pessoa alocada) e `/aprovacao` (gestor). Modo **Operate**. Público, produto e tokens: `frontend/PRODUCT.md` e `frontend/DESIGN.md` (não repetidos aqui). Quem age é a conta que entrou pelo login: o ATE lança, o gestor aprova e o administrador faz os dois (lança escolhendo a pessoa, DN-47), pelas permissões do perfil (`apontamento:lancar` e `apontamento:aprovar`). Conta sem pessoa ligada, ou sem a permissão da tela, vê um alerta curto no lugar do esqueleto.

Trabalho: a pessoa alocada lança as horas do dia num item de OS, confere o mês e vê o que o gestor alterou. O gestor aprova em lote, recusa com motivo ou corrige com justificativa os lançamentos das OS da unidade dele e das abaixo. Frequência: todo dia para quem lança, algumas vezes por semana para quem aprova. Estados importantes: carregando, vazio, erro de rede com "Tentar de novo", recusa de regra (422) com a mensagem do servidor junto do botão, pessoa sem item para lançar, fila que mudou em outra aba.

Origem: plano de 22/12/2026 (`docs/especificacoes/2026-12-22-apontamento-e-aprovacao-design.md`). As duas telas não têm esboço próprio: seguem o mundo C2 já decidido para as OS (`ordens-servico.md`) e só compõem componentes do sistema.

## Direction contract

- **THESIS:** Lançar horas é preencher uma linha e ver na hora quanto ainda cabe; aprovar é ler uma fila e decidir. Os números de horas são a voz, em Archivo estreita, direto no papel. Recusa cartões, painéis e qualquer enfeite além do que o sistema C2 já tem.
- **OWN-WORLD:** o mesmo das OS: casco grafite (#161a20) com a aba de papel, papel branco frio (#f4f5f7), uma folha branca só (a tabela), cobalto (#1652c8) só na ação principal, na seleção e no foco. Situação do lançamento com ponto e texto colorido: pendente em âmbar, aprovado em verde, recusado em vermelho crítico, sempre com o nome escrito.
- **STORY:** Carla abre "Apontamentos", vê "Cabem H:MM h neste item", informa 08:00 e 17:00, lê "9:00 menos 1:00 de almoço = 8:00", descreve a atividade, lança e vê a linha nova no mês como pendente. Ana abre "Aprovação", lê a fila com pessoa, OS, horas e atividade, marca o que confere e aprova em lote, recusa um com motivo ou corrige um com justificativa. A OS passa a mostrar o consumo.
- **FIRST VIEWPORT:** Apontamentos: título; "Lançar horas" com data, item, entrada e saída numa linha, a conta das horas e a atividade embaixo, "Cabem H:MM h neste item" ao lado do "Lançar"; o mês com navegação, o resumo "lançadas · aprovadas · pendentes" e a tabela. Aprovação: título com a unidade e o resumo "N lançamentos · H:MM h"; a folha com as abas Pendentes e Aprovados e os filtros de OS e período, depois "Selecionar todos" e "Aprovar selecionados (N)" na barra, e a fila.
- **FORM:** ferramenta de trabalho padrão, sem componente novo: formulário em linha, folha com barra de ferramentas, tabela empilhada no celular, confirmação no lugar. seed: none (unavailable), herdado do contrato das OS.
- **FINISH:** revisão de acabamento em 22/12/2026, com as capturas em `frontend/.impeccable/review/` (`apontamentos-*.png` e `aprovacao-*.png`, fora do git).

## Decisões de tela

- A linha em edição e a linha em recusa (Aprovação) ganham o fundo de linha sob o ponteiro, sem tarja de lado. O botão daquela linha mostra o estado: "Editar" em cobalto com `aria-expanded="true"`, "Recusar" no desenho de hover do perigo com `aria-expanded="true"`.
- "Selecionar todos" fica na barra da folha, não no cabeçalho da tabela, para existir também no celular, onde o cabeçalho some. Cada linha no celular mostra "Selecionar" ao lado da caixa.
- No celular, os botões de cada cartão dividem a linha em partes iguais, até 12rem cada.
- No pé do casco ficam o nome da conta e o botão de sair. Conta sem pessoa mostra "Sua conta não está ligada a uma pessoa dos dados de exemplo."; conta com pessoa mas sem a permissão mostra "Sua conta não tem acesso a esta tela.".
- O horário tem coluna própria em Apontamentos. Na Aprovação ele fica sob as horas, na mesma célula: uma coluna a mais faria a tabela rolar para o lado em 1.080 px. Lançamento sem horário mostra "—".
- Edição e recusa abrem na linha de baixo do lançamento, uma de cada vez. O erro do servidor aparece dentro do formulário e o que foi preenchido fica.
- Exceção: se o lançamento mudou desde que a tela o mostrou, o formulário fecha, o aviso vai para o alerta do topo com o foco e a fila traz os valores novos. Vale igual para aprovar e recusar.
- Na aba Aprovados não há caixas nem Aprovar e Recusar: só Editar.
- Abas e filtros ficam na tela em qualquer estado da lista (carregando, vazia, erro). Data digitada pela metade não filtra, e o campo volta ao filtro que está valendo.
- Com a área da tela abaixo de 54rem, Editar desce para uma segunda linha de botões: três lado a lado fariam a tabela rolar para o lado em 1.080 px.
- O lançamento alterado mostra "Alterado por Ana Souza em 22/12" e o motivo sob a situação, em Apontamentos.
- A fila do gestor não traz os lançamentos dele mesmo (DN-23).

## Decisões em aberto

- O resumo do mês ("lançadas · aprovadas · pendentes") e o da fila ficam em linha de texto com números estreitos, sem a conta com sinais. Se a demonstração pedir mais peso, a conta das OS é o caminho.
