# Uso do agente

Registro de como o agente "Desafio Riple 2" do VolundOS foi usado durante o desafio: o que foi pedido, o que foi ajustado nele e o que funcionou ou não.

## Ajustes no agente

Mudanças nas instruções, skills ou artefatos do agente.

| Data | Ajuste | Motivo |
| --- | --- | --- |
| 21/12/2026 | Instaladas as skills selecionadas do Superpowers (brainstorming, plano, execução com subagentes, TDD, depuração, verificação e revisão), o Impeccable e as skills do NestJS | Trabalhar com o agente como uma equipe: design, plano, implementação por subagentes e revisão a cada tarefa |

## Diário de uso

Mais recente primeiro.

| Data | O que pedi | O que o agente fez | Funcionou? | Observação |
| --- | --- | --- | --- | --- |
| 22/12/2026 | Executar só a "Conversa 2: telas de OS" do plano: o protótipo da lista e, depois, o acesso do ATE às OS, numa pasta de trabalho própria | Fez o protótipo navegável com 40 OS fictícias, duas opções de linha e as visões de computador e celular. Na API, criou a rota da OS alocada e fechou a lista e o detalhe para o ATE. No front, criou a tela da OS do ATE e mudou a tela inicial e o menu dele. Os testes vieram antes do código | Sim | Medir o protótipo em sete larguras mostrou que a conta do topo não cabia com números de cinco dígitos. O link em `lancamentos.html` e a tela aprovada ficaram para depois, como o plano manda |
| 22/12/2026 | Juntar a `main` (login) na branch do apontamento, trocando os perfis simulados pelo login: o ATE lança, o gestor aprova e a Carla ganha uma conta ATE | Resolveu os conflitos juntando os dois lados, em duas etapas com subagentes (back, depois front e docs). Criou as permissões `apontamento:lancar` e `apontamento:aprovar`, as políticas das rotas, a unidade da conta em `/api/auth/eu`, a conta da Carla, as rotas e o menu por permissão, e tirou o seletor e o cabeçalho. Renumerou as regras e decisões do login que colidiam com as do apontamento | Sim | As duas branches usavam os mesmos números de regra (RN-23 a RN-25, DN-09 a DN-12); as do login viraram RN-35 a RN-37 e DN-19 a DN-22 |
| 22/12/2026 | Executar o plano do apontamento e da aprovação com subagentes, uma tarefa por vez com revisão | Em 11 tarefas, fez o banco do apontamento, os perfis simulados (seletor "Agindo como" e cabeçalho `X-Pessoa-Id`), o lançamento com as travas de saldo e de limite do dia, a aprovação em lote e a recusa com motivo, o consumo real na OS e as telas Apontamentos e Aprovação. A revisão de cada tarefa pediu correções: no banco, um CHECK para quem decidiu e quando andarem juntos; nas telas, rodadas de ajuste nas Tarefas 9 e 10 (salvamento, troca de pessoa, acessibilidade, foco no erro). A revisão de acabamento final tirou as tarjas de lado das linhas em edição e em recusa, levou o "Selecionar todos" para o celular e fez o seletor de pessoa caber no menu | Sim, com ajustes | Uma tarefa por vez com revisão pegou o que os testes não pegavam, como respostas da pessoa anterior chegando depois da troca. O roteiro do README foi seguido na prévia e o seed refeito no fim |
| 22/12/2026 | Login no back e no front, sem cadastro, com contas de vários perfis; primeiro só o plano | Leu os perfis e o login no repositório de referência, fez duas perguntas (alcance das permissões e quais perfis) e escreveu o plano. Depois de aprovado, fez banco, API, permissões e telas com os testes antes do código, conferiu as cinco contas no navegador e pediu revisão a um agente sem o contexto | Sim | Pedir o plano antes deixou as decisões (cookie em vez de JWT, gestor sem recorte por unidade) claras antes do código |
| 22/12/2026 | "Na realidade eu quero que você faça C2 Archivo na mesma paleta de cores" | Montou um esboço novo juntando a organização do C2, a tipografia Archivo e o cobalto. Refez a base visual e, com três subagentes em paralelo, a lista, o detalhe e o formulário. A revisão de acabamento comparou com o esboço e pediu cinco ajustes (escala das barras por item, cliente da ESP, contagem no menu e a lista no celular) | Sim, com ajustes | Ter o esboço escolhido como referência deixou a revisão objetiva: cada diferença precisava de motivo. O agente só não seguiu o esboço onde ele mostrava dado que o sistema ainda não tem (consumo e alertas) |
| 21 e 22/12/2026 | Redesenhar as telas de OS: "sem graça, sem sal" | Com o Impeccable, propôs três direções em esboço (Linhas do Metrô, Concreto paulista e O usual). Com a C escolhida e o pedido de tipografia mais ousada, fez duas variações (Archivo e Funnel) e depois trocou o rosa por três paletas. Com a escolha (Archivo, grafite e cobalto), completou a API, montou a base visual e reescreveu as telas com subagentes em paralelo, seguido de revisão de acabamento e de código | Sim, com ajustes | Os esboços em HTML com dados de exemplo ajudaram a decidir rápido. O agente não reproduziu o aviso de prazo do esboço porque o Riple não avisa por vigência, e trouxe do Riple os limites do alerta de consumo (RN-22). O consumo ainda é 0, então os gráficos aparecem vazios até existir apontamento |
| 21/12/2026 | Telas Angular da OS (lista, formulário e detalhe), com subagentes, uma tarefa por vez com revisão e o Impeccable; depois, rever o fluxo e comparar com as regras | Fez as três telas e o contexto de design. Cada tarefa passou por revisão de código, e no fim houve revisão de código e revisão visual da branch, seguidas de ondas de correção. Conferiu o fluxo no navegador com a API real e comparou cada regra com a fonte | Sim, com ajustes | A revisão achou problemas que os testes não pegavam (resposta antiga sobrescrevendo outra OS, foco perdido, rolagem horizontal no celular). O agente também achou regras do Riple que divergem das nossas decisões, registradas como DN-06 a DN-08 |
| 21/12/2026 | Executar o plano da OS no backend com subagentes, uma tarefa por vez com revisão | Fez a cadeia no banco, os dados de exemplo, as consultas, a criação com trava de saldo, a edição, a situação e a alocação, com testes de ponta a ponta | Sim | |
| 21/12/2026 | Brainstorming do módulo de OS, design curto e plano | Propôs três abordagens. Com a C escolhida, escreveu o design, o plano e as regras em `REGRAS_DE_NEGOCIO.md` | Sim | |
| 21/12/2026 | Montar o esqueleto: Angular, NestJS e PostgreSQL via Docker Compose, com README de como subir | Gerou os dois projetos com os CLIs oficiais, ligou API e banco com uma rota de saúde e a tela inicial a ela, escreveu testes e subiu tudo junto para conferir | Sim | Precisou contornar um erro do npm no NestJS 12 e removeu a telemetria externa que o gerador do NestJS inclui |
| 21/12/2026 | Criar o commit inicial com README, .gitignore e estes arquivos de docs | Criou a estrutura inicial e enviou para a `main` | Sim | |
| 21/12/2026 | Primeiros passos do desafio e conferir o repositório | Leu a página do desafio, viu que o repositório estava vazio e propôs os primeiros passos | Sim | O agente só consegue trabalhar no repositório depois do primeiro commit na `main` |

## Lições

O que aprendi sobre conduzir o agente.

-
