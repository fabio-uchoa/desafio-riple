# Apontamento e aprovação: design

> **Mudou depois deste design:** o login substituiu os perfis simulados, a pessoa informa entrada e saída no lugar das horas, e só o gestor edita o que foi enviado. Vale o que está em [Regras de negócio](../REGRAS_DE_NEGOCIO.md) (RN-34, RN-38 a RN-41, DN-09, DN-24 a DN-33).

Data: 22/12/2026. Situação: aprovado por Fabio em 22/12/2026. Regras registradas em `docs/REGRAS_DE_NEGOCIO.md` como RN-23 a RN-34, e decisões como DN-09 a DN-18.

## Intenção

A pessoa alocada num item de OS lança as horas que trabalhou no dia, e o gestor da unidade da OS aprova ou recusa. Com isso o consumo da OS deixa de ser 0: o saldo, as barras e o alerta de consumo (RN-22) que já existem na lista e no detalhe passam a mostrar o que foi lançado.

Serve à entrega de 24/12, que deve mostrar a cadeia do Riple andando: OS, apontamento, aprovação e, num design próprio depois deste, o fechamento.

## Metas

- **Perfis simulados.** Um seletor "Agindo como", no menu lateral, escolhe uma pessoa dos dados de exemplo. O papel dela (pessoa alocada ou gestor) decide o menu que aparece e o que a API aceita dela. Não é login: a tela diz isso.
- **Tela "Apontamentos"**, para quem lança:
  - formulário do dia com data, item de OS (só os itens onde a pessoa está alocada), horas e atividade;
  - quanto ainda cabe no item escolhido;
  - lista dos lançamentos do mês, com total e situação de cada um (pendente, aprovado, recusado com o motivo);
  - editar ou excluir o pendente, e excluir o recusado.
- **Tela "Aprovação"**, para o gestor:
  - os lançamentos pendentes das OS da unidade dele e das unidades abaixo;
  - aprovar um ou vários de uma vez;
  - recusar com motivo.
- **A OS passa a consumir.** Horas consumidas, saldo e alerta na lista e no detalhe da OS, e a coluna "Consumidas" dos itens, todos lendo os lançamentos.
- **Dados de exemplo.** Lançamentos pendentes, aprovados e um recusado, com uma OS perto de 75% de consumo para o alerta de atenção aparecer na demo.

## Fora do escopo

Os cortes de módulo estão em `docs/PRIORIDADES.md` (registro de 22/12). Dentro do apontamento, ficam de fora:

- Entrada, saída e pausas, e o desconto de 1 h de almoço quando a jornada passa de 6 h.
- Horas extras com percentual, banco de horas e a aprovação em vários níveis das horas extras.
- A divisão automática do lançamento quando falta saldo, e o apontamento sem OS. A RN-07 continua pendente.
- Rascunho, relógio (iniciar e encerrar a sessão) e anexos.
- Tolerância de dias depois do fim da vigência da OS.
- Gestor lançando em nome de outra pessoa.
- Desfazer uma aprovação.
- A trava de período fechado, que chega com o fechamento.
- Notificação ao gestor, login de verdade e o papel de administrador.

## Anti-metas

- Uma pessoa sem alocação no item conseguir lançar nele.
- Um lançamento passar do saldo do item, inclusive com dois pedidos ao mesmo tempo.
- A soma de horas sair com erro de arredondamento.
- Um gestor aprovar lançamento de OS fora da árvore de unidades dele.
- O seletor de perfil parecer segurança. Ele não é, e a tela e o README dizem isso.

## Restrições

- Mesma pilha e padrões da OS: NestJS com TypeORM e SQL, PostgreSQL, migrations, Angular standalone. Horas trafegam como texto decimal na API.
- Identidade visual da organização C2 (`frontend/DESIGN.md`).
- Só dados inventados.
- Prazo: back e front prontos na quarta, 23/12, para o fechamento caber na quinta.

## Abordagens

Forma de lançar:

| | Abordagem | Troca |
| --- | --- | --- |
| **Escolhida** | Formulário do dia e lista do mês | Como o Riple pensa o lançamento, com atividade por lançamento; a mais barata |
| | Grade da semana | Lança a semana de uma vez, mas custa mais e perde a atividade por lançamento |
| | Dentro do detalhe da OS | Menos telas, mas quem está em várias OS abre uma por uma |

Perfis simulados:

| | Abordagem | Troca |
| --- | --- | --- |
| **Escolhida** | Escolher a pessoa, que tem um papel | Fiel ao Riple: a aprovação respeita a árvore de unidades |
| | Alternar entre dois modos | Mais simples, mas o gestor aprovaria tudo, sem recorte por unidade |

As duas escolhas são do Fabio, feitas em 22/12/2026.

## Regras aplicadas (do Riple)

Registradas em `docs/REGRAS_DE_NEGOCIO.md` como RN-23 a RN-31; o que fica de fora, como RN-32 a RN-34.

- **Alocação.** Só quem está alocado no item da OS lança nele. Já registrado na RN-19, que passa a valer por inteiro. Fonte: migration `20260917101200_enforce_situacao_aprovacao_apontamento.sql`; RN-OS011.
- **Situação da OS.** Só se lança em OS ativa. Fonte: `src/utils/osValidation.ts`.
- **Data.** A data do lançamento fica dentro da vigência da OS e não pode ser futura. Fontes: `src/utils/osValidation.ts`; `src/pages/Apontamento.tsx` e `src/utils/dateValidation.ts`.
- **Mais de um por dia.** Pode haver mais de um lançamento no mesmo dia. Fonte: migration `20260527234537_fix_unique_index_exclude_rejeitado.sql`.
- **Limite de horas.** O lançamento tem no máximo 20 h, valor que no Riple é um parâmetro (`max_horas_dia`). Fonte: `src/pages/Apontamento.tsx`, validação de limite máximo diário.
- **Saldo.** O lançamento não passa do saldo de horas do item da OS; o banco recusa. Fonte: migration `20260828110000_horas_para_minutos_empate_para_baixo.sql`.
- **Consumo.** O consumo do item soma os lançamentos pendentes e os aprovados, cada um em minutos inteiros antes de somar. Recusados não contam. Já registrado na RN-20, que passa a valer por inteiro. Fontes: a mesma migration; `docs/CALCULO_HORAS.md`, Regra 2.
- **Quem aprova.** Aprova quem é gestor da unidade da OS ou de uma unidade acima dela. Fonte: migration `20251211150000_refactor_hours_precision.sql`.
- **Recusado.** O recusado não volta para análise: a pessoa exclui e lança de novo. Fontes: migration `20260527234538_rls_ate_delete_rejeitado.sql`; `src/utils/apontamentoStatus.ts`.
- **Desalocar.** Quem já tem lançamentos num item da OS não pode ser desalocado dele. Fontes: `src/hooks/useAteAllocationHandlers.ts`; `src/pages/wiki/content/regrasMarkdown.ts`.
- **Faturamento.** Só os aprovados contam para o faturamento. Vale para o fechamento, no próximo design. Fonte: `docs/CALCULO_HORAS.md`, Regra 4.

Com o consumo real, a DN-03 passa a valer: um item da OS não pode ser reduzido abaixo das horas já consumidas.

## Decisões nossas

Valem até o cliente confirmar ou corrigir.

- **DN-09.** Cada pessoa dos dados de exemplo tem um papel: pessoa alocada ou gestor.
  - Ana Souza é gestora da Diretoria de TI, que fica acima da gerência das OS de exemplo.
  - Bruno Lima e Carla Dias são pessoas alocadas.
  - Diego Alves é gestor de outra diretoria. Ele mostra o recorte: não vê nada para aprovar.
  - Uma pessoa tem um papel só.
- **DN-10.** A pessoa informa as horas do lançamento direto, em horas e minutos, sem entrada e saída. No Riple ela informa entrada e saída, e o sistema calcula as horas.
- **DN-11.** O limite de 20 h vale para o dia, somando os lançamentos da pessoa naquela data.
  - No Riple o limite vale para cada lançamento, e a regra de horários sem sobreposição impede o dia de passar de 24 h.
  - Sem horários aqui, a soma do dia faz esse papel.
- **DN-12.** O lançamento nasce pendente, sem rascunho.
  - A pessoa edita ou exclui o pendente; o aprovado fica travado; o recusado só pode ser excluído.
  - No Riple, quem lança só edita o rascunho, e depois de enviado só o gestor ou o administrador altera.
- **DN-13.** O motivo da recusa é obrigatório. No Riple é opcional, exceto com o período fechado.
- **DN-14.** Lançamento que passa do saldo do item é recusado, e a mensagem diz quanto ainda cabe. Não há divisão automática nem apontamento sem OS.
- **DN-15.** O menu muda pelo papel:
  - gestor vê "Ordens de serviço" e "Aprovação";
  - pessoa alocada vê "Apontamentos";
  - os dois veem "Situação dos serviços".
  - As rotas da OS continuam abertas na API, sem conferir papel, como hoje. Restringir a OS por papel é do módulo "Acesso e perfis".
- **DN-16.** OS com horas lançadas não muda de situação sem antes resolver os lançamentos. Escolha do Fabio em 22/12/2026; não achamos essa regra no Riple.
  - Concluir só é aceito sem lançamentos pendentes: o gestor aprova ou recusa antes.
  - Cancelar só é aceito sem lançamentos pendentes ou aprovados. Assim o valor que o cancelamento devolve à ESP (RN-17) não conflita com horas que vão ao faturamento.
- **DN-17.** Um item da OS com qualquer lançamento, inclusive recusado, não sai da OS na edição, para não apagar o histórico. A redução de horas segue a DN-03. Uma edição de vigência que deixaria lançamentos fora dela também é recusada.

## Lançamentos quando a OS muda (DN-18)

Para a fila do gestor nunca ficar presa:

- Lançar, editar e excluir um pendente: só com a OS ativa.
- Excluir um recusado: em qualquer situação da OS.
- Aprovar e recusar: em qualquer situação da OS. Com a DN-16, só a OS suspensa pode chegar a ter pendentes fora de ativa.
- Desalocar quem tem lançamentos no item é recusado (regra do Riple, acima).

## O que já está decidido sobre o como

- Uma tabela de apontamentos guarda pessoa, item da OS, data, minutos, atividade, situação (pendente, aprovado, recusado), motivo da recusa, quem decidiu e quando.
- O consumo é calculado na consulta, somando minutos inteiros. Ele substitui o 0 fixo que a lista e o detalhe da OS usam hoje.
- A trava de saldo roda na transação e trava a linha do item da OS, como a criação de OS faz com a ESP. Assim, dois lançamentos ao mesmo tempo não passam do saldo.
- A pessoa que está agindo chega à API num cabeçalho da requisição, preenchido pelo seletor. A API aplica as regras de alocação e de unidade com ela.
- Pedido sem o cabeçalho, ou com uma pessoa que não existe, é recusado nas rotas de apontamento e aprovação.
- A tabela de pessoas ganha o papel.
- O seletor começa agindo como a Ana Souza (gestora), para a tela de OS abrir como hoje. A escolha fica guardada no navegador.
- As telas novas seguem a C2 (conta, barras, situação com ponto) e os mesmos estados da OS: carregando, vazio, erro e recusa de regra com a mensagem do servidor.

## O que fica com quem constrói

- Nomes de rotas e de endpoints.
- O campo de horas: máscara HH:MM ou número decimal, desde que a tela mostre horas e minutos.
- Como a lista troca de mês.
- O layout fino das duas telas, dentro da C2.
- A quantidade exata de lançamentos de exemplo, desde que apareçam as três situações e uma OS em atenção.

## Esboço das telas

Apontamentos, agindo como Carla Dias:

```text
Apontamentos                                   Agindo como: Carla Dias (pessoa alocada)

Lançar horas
  Data [22/12/2026]   Item [2/2026 · Analista de Sistemas  v]   Horas [07:30]
  Atividade [...........................................................]
  Cabem 112:00 h neste item                                         [Lançar]

Dezembro de 2026         38:30 h lançadas · 30:00 aprovadas · 8:30 pendentes
  22/12  2/2026 · Analista de Sistemas   7:30   ● Pendente     Editar  Excluir
  21/12  2/2026 · Analista de Sistemas   8:00   ● Aprovado
  18/12  2/2026 · Analista de Sistemas   8:00   ● Recusado: "falta detalhar a atividade"   Excluir
```

Aprovação, agindo como Ana Souza:

```text
Aprovação                                      Agindo como: Ana Souza (gestora)
Pendentes das OS da Diretoria de TI e abaixo          3 lançamentos · 23:30 h

  [ ] 22/12  Carla Dias   2/2026 · Analista de Sistemas   7:30   "Ajuste no relatório..."   Aprovar  Recusar
  [ ] 22/12  Bruno Lima   3/2026 · Desenvolvedor          8:00   "Correção do cadastro..."  Aprovar  Recusar
  ...
  [Aprovar selecionados]

Recusar abre o campo de motivo (obrigatório) antes de confirmar.
```

## Perguntas para o cliente

- As decisões DN-09 a DN-18 batem com o que o Riple faz na prática?
- O gestor do Riple também lança horas? Aqui uma pessoa tem um papel só.
